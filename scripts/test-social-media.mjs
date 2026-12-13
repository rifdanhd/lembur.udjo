import assert from "node:assert/strict";
import test from "node:test";
import {
  applyTransition,
  approvalIsInvalidated,
  allowedActions,
  WorkflowError,
} from "../lib/social-media/workflow.ts";
import {
  fromJakartaInput,
  toJakartaInput,
  jakartaDateKey,
  startOfJakartaMonth,
  endOfJakartaMonth,
} from "../lib/social-media/timezone.ts";
import { csvEscape, toCsv, parseTagNames, slugify } from "../lib/social-media/utils.ts";
import { createContentSchema, transitionSchema } from "../lib/social-media/validation.ts";
import { authorizeUrl, instagramRedirectUri, metaConfig, InstagramError } from "../lib/social-media/meta-oauth.ts";
import { discoverUnifiedInstagram, verifyUnifiedToken } from "../lib/social-media/meta-unified.ts";

const future = new Date(Date.now() + 7 * 86_400_000);

function state(overrides = {}) {
  return { status: "IDEA", approvalStatus: "NONE", plannedAt: future, ...overrides };
}

test("workflow: submit, approve, schedule, publish", () => {
  const submitted = applyTransition(state(), "submit_review");
  assert.deepEqual(submitted, { status: "REVIEW", approvalStatus: "PENDING" });
  const approved = applyTransition({ ...state(), ...submitted }, "approve");
  assert.deepEqual(approved, { status: "READY", approvalStatus: "APPROVED" });
  const scheduled = applyTransition({ ...state(), ...approved }, "schedule");
  assert.deepEqual(scheduled, { status: "SCHEDULED", approvalStatus: "APPROVED" });
  const published = applyTransition(
    { ...state(), ...scheduled },
    "mark_published",
    { publishedUrl: "https://www.instagram.com/p/example/" },
  );
  assert.deepEqual(published, { status: "PUBLISHED", approvalStatus: "APPROVED" });
});

test("workflow: cannot approve without review or publish without approval", () => {
  assert.throws(() => applyTransition(state(), "approve"), (error) => error instanceof WorkflowError && error.code === "INVALID_TRANSITION");
  assert.throws(
    () => applyTransition(state({ status: "READY", approvalStatus: "NONE" }), "schedule"),
    (error) => error instanceof WorkflowError && error.code === "NOT_APPROVED",
  );
  assert.throws(
    () => applyTransition(state({ status: "REVIEW", approvalStatus: "PENDING" }), "mark_published"),
    (error) => error instanceof WorkflowError && error.code === "NOT_APPROVED",
  );
});

test("workflow: scheduled requires a future planned date", () => {
  const past = state({ status: "READY", approvalStatus: "APPROVED", plannedAt: new Date(Date.now() - 10 * 86_400_000) });
  assert.throws(() => applyTransition(past, "schedule"), (error) => error.code === "DATE_IN_PAST");
  const missing = state({ status: "READY", approvalStatus: "APPROVED", plannedAt: null });
  assert.throws(() => applyTransition(missing, "schedule"), (error) => error.code === "PLANNED_AT_REQUIRED");
});

test("workflow: editing approved material invalidates approval", () => {
  const approved = state({ status: "READY", approvalStatus: "APPROVED" });
  assert.equal(approvalIsInvalidated(approved, { title: "Baru" }), true);
  assert.equal(approvalIsInvalidated(approved, { notes: "internal" }), false);
  assert.equal(approvalIsInvalidated(state(), { title: "Baru" }), false);
  assert.deepEqual(allowedActions(state({ status: "REVIEW", approvalStatus: "PENDING" })), ["approve", "reject", "request_changes"]);
});

test("timezone: Asia/Jakarta conversion round trips", () => {
  const date = fromJakartaInput("2026-12-12T19:30");
  assert.ok(date instanceof Date);
  assert.equal(date.toISOString(), "2026-12-12T12:30:00.000Z");
  assert.equal(toJakartaInput(date), "2026-12-12T19:30");
  assert.equal(jakartaDateKey("2026-12-12T18:00:00.000Z"), "2026-12-13");
  assert.equal(fromJakartaInput("not-a-date"), null);
});

test("timezone: month boundaries are Jakarta midnight", () => {
  assert.equal(startOfJakartaMonth(2026, 11).toISOString(), "2026-11-30T17:00:00.000Z");
  assert.equal(endOfJakartaMonth(2026, 11).toISOString(), "2026-12-31T16:59:59.999Z");
});

test("csv: escapes commas, quotes and newlines", () => {
  assert.equal(csvEscape('a,b'), '"a,b"');
  assert.equal(csvEscape('say "hi"'), '"say ""hi"""');
  assert.equal(csvEscape("line\nbreak"), '"line\nbreak"');
  assert.equal(toCsv([{ a: "x,y", b: 1 }], ["a", "b"]), 'a,b\r\n"x,y",1');
});

test("utils: slug and tags", () => {
  assert.equal(slugify("Sejarah Angklung: Buhun!"), "sejarah-angklung-buhun");
  assert.deepEqual(parseTagNames("#angklung, Budaya , angklung,, "), ["angklung", "Budaya"]);
});

test("validation: accepts create payload and rejects empty patch", () => {
  const parsed = createContentSchema.safeParse({ title: "  Cerita  ", caption: "Halo", platform: "INSTAGRAM" });
  assert.equal(parsed.success, true);
  assert.equal(createContentSchema.safeParse({ title: "" }).success, false);
  assert.equal(transitionSchema.safeParse({ action: "bogus" }).success, false);
  assert.equal(transitionSchema.safeParse({ action: "approve", note: "ok" }).success, true);
});

test("meta oauth: builds config_id URL and exact redirect URI", () => {
  const keys = ["NEXT_PUBLIC_META_APP_ID", "META_INSTAGRAM_CONFIG_ID", "META_APP_SECRET", "META_INSTAGRAM_REDIRECT_URI", "META_GRAPH_API_VERSION", "INSTAGRAM_TARGET_USERNAME"];
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  process.env.NEXT_PUBLIC_META_APP_ID = "29553958197601172";
  process.env.META_INSTAGRAM_CONFIG_ID = "2158709158124046";
  process.env.META_APP_SECRET = "test-secret";
  process.env.META_INSTAGRAM_REDIRECT_URI = "https://app.lemburudjoparahyangan.com/api/social-media/integrations/instagram/callback";
  process.env.META_GRAPH_API_VERSION = "v23.0";
  process.env.INSTAGRAM_TARGET_USERNAME = "@lembur.udjo";

  const url = new URL(authorizeUrl("https://app.lemburudjoparahyangan.com", "state-123"));
  assert.equal(url.origin, "https://www.facebook.com");
  assert.equal(url.pathname, "/dialog/oauth");
  assert.equal(url.searchParams.get("client_id"), "29553958197601172");
  assert.equal(url.searchParams.get("config_id"), "2158709158124046");
  assert.equal(url.searchParams.get("state"), "state-123");
  assert.equal(url.searchParams.get("response_type"), "code");
  assert.equal(url.searchParams.get("redirect_uri"), "https://app.lemburudjoparahyangan.com/api/social-media/integrations/instagram/callback");
  assert.equal(url.searchParams.get("override_default_response_type"), "true");
  assert.equal(url.searchParams.get("scope"), null);
  assert.equal(metaConfig().targetUsername, "lembur.udjo");
  assert.equal(metaConfig().configured, true);
  assert.throws(() => instagramRedirectUri("https://lemburudjoparahyangan.com"), (error) => error.code === "REDIRECT_MISMATCH");
  process.env.INSTAGRAM_TARGET_USERNAME = "digital.lemburudjo";
  assert.throws(() => metaConfig(), (error) => error.code === "TARGET_MISMATCH");
  process.env.INSTAGRAM_TARGET_USERNAME = "@lembur.udjo";

  for (const key of keys) {
    if (previous[key] === undefined) delete process.env[key];
    else process.env[key] = previous[key];
  }
});

test("meta oauth: rejects missing app id and derives a callback path", () => {
  const previous = process.env.NEXT_PUBLIC_META_APP_ID;
  delete process.env.NEXT_PUBLIC_META_APP_ID;
  process.env.META_APP_ID = "";
  process.env.INSTAGRAM_APP_ID = "";
  assert.throws(() => authorizeUrl("https://example.com", "s"), /NEXT_PUBLIC_META_APP_ID/);
  delete process.env.META_INSTAGRAM_REDIRECT_URI;
  assert.equal(
    instagramRedirectUri("https://lemburudjoparahyangan.com/"),
    "https://lemburudjoparahyangan.com/api/social-media/integrations/instagram/callback",
  );
  if (previous === undefined) delete process.env.NEXT_PUBLIC_META_APP_ID;
  else process.env.NEXT_PUBLIC_META_APP_ID = previous;
  delete process.env.META_APP_ID;
  delete process.env.INSTAGRAM_APP_ID;
});

test("meta unified: accepts valid non-expiring SUAT without User-token exchange", () => {
  const result = verifyUnifiedToken({ app_id: "app-1", type: "SYSTEM_USER", is_valid: true, scopes: ["instagram_basic"], expires_at: 0 }, "app-1");
  assert.equal(result.expiresAt, null);
  assert.deepEqual(result.scopes, ["instagram_basic"]);
});

test("meta unified: rejects invalid, wrong-type, expired, and missing-permission tokens", () => {
  const base = { app_id: "app-1", type: "SYSTEM_USER", is_valid: true, scopes: ["instagram_basic"], expires_at: 0 };
  for (const [change, code] of [
    [{ is_valid: false }, "TOKEN_INVALID"],
    [{ type: "USER" }, "TOKEN_TYPE_MISMATCH"],
    [{ expires_at: 1 }, "TOKEN_EXPIRED"],
    [{ scopes: [] }, "SCOPE_MISSING"],
    [{ app_id: "other" }, "APP_MISMATCH"],
  ]) assert.throws(() => verifyUnifiedToken({ ...base, ...change }, "app-1"), error => error.code === code);
});

test("meta unified: discovers assigned Instagram asset and verifies exact username", async () => {
  const called = [];
  const graph = async (path) => {
    called.push(path);
    if (path === "me/assigned_instagram_accounts") return { data: [{ id: "123" }] };
    if (path === "123") return { id: "123", username: "lembur.udjo", name: "LUP" };
    throw new Error("unexpected endpoint");
  };
  assert.deepEqual(await discoverUnifiedInstagram(graph, "mock-token"), { id: "123", username: "lembur.udjo", name: "LUP" });
  assert.deepEqual(called, ["me/assigned_instagram_accounts", "123"]);
  assert(!called.includes("me/accounts"));
});

test("meta unified: falls back to client business Instagram assets", async () => {
  const graph = async (path) => {
    if (path === "me/assigned_instagram_accounts") return { data: [] };
    if (path === "me") return { client_business_id: "999" };
    if (path === "999/instagram_accounts") return { data: [{ id: "123" }] };
    if (path === "123") return { id: "123", username: "lembur.udjo" };
    throw new Error("unexpected endpoint");
  };
  assert.equal((await discoverUnifiedInstagram(graph, "mock-token")).id, "123");
});

test("meta unified: fails closed on discovery failure and wrong account", async () => {
  const failed = async () => { throw new Error("permission denied"); };
  await assert.rejects(discoverUnifiedInstagram(failed, "mock-token"), error => error.code === "DISCOVERY_FAILED");
  const wrong = async (path) => path === "me/assigned_instagram_accounts"
    ? { data: [{ id: "123" }] }
    : { id: "123", username: "digital.lemburudjo" };
  await assert.rejects(discoverUnifiedInstagram(wrong, "mock-token"), error => error.code === "TARGET_ACCOUNT_MISSING" && error.message.includes("digital.lemburudjo"));
});

test("meta unified: reports missing asset permission without adopting another account", async () => {
  const denied = async () => { throw new InstagramError("PERMISSION_MISSING", "Akses aset ditolak.", 403); };
  await assert.rejects(discoverUnifiedInstagram(denied, "mock-token"), error => error.code === "PERMISSION_MISSING");
});
