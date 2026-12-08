import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { sendSandboxWhatsApp, sandboxWaAllowed } from "../lib/ticketing/whatsapp";
import { parseAllowlist, isAllowedRecipient } from "../lib/ticketing/security";

const origEnv = { ...process.env };

afterEach(() => {
  process.env = { ...origEnv };
});

function setEnv(patches: Record<string, string | undefined>) {
  for (const [k, v] of Object.entries(patches)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
}

test("parseAllowlist dan isAllowedRecipient cocok persis, koma-separated, lowercase", () => {
  setEnv({ TICKETING_SANDBOX_WA_ALLOWLIST: " 081234567890 , +6281299999999 , 6281288888888  " });
  const list = parseAllowlist(process.env.TICKETING_SANDBOX_WA_ALLOWLIST);
  assert.deepEqual(list, ["081234567890", "+6281299999999", "6281288888888"]);
  assert.equal(isAllowedRecipient("081234567890", list), true);
  assert.equal(isAllowedRecipient("+6281299999999", list), true);
  assert.equal(isAllowedRecipient("6281288888888", list), true);
  assert.equal(isAllowedRecipient("081234567891", list), false);
  assert.equal(isAllowedRecipient("089999999999", list), false);
});

test("allowlist kosong => semua penerima tidak diizinkan (dry-run)", () => {
  setEnv({ TICKETING_SANDBOX_WA_ALLOWLIST: "" });
  assert.equal(sandboxWaAllowed("081234567890"), false);
  assert.equal(sandboxWaAllowed("+6281299999999"), false);
});

test("sendSandboxWhatsApp tidak memanggil HTTP untuk nomor di luar allowlist", async () => {
  let called = false;
  setEnv({ TICKETING_SANDBOX_WA_ALLOWLIST: "081234567890", FONNTE_TOKEN: "dummy-token" });
  const origFetch = globalThis.fetch;
  try {
    const mockResponse = new Response(JSON.stringify({ status: true, data: { message_id: "x" } }));
    globalThis.fetch = async () => { called = true; return mockResponse; };
    const result = await sendSandboxWhatsApp("089999999999", "tes pesan");
    assert.equal(result.dryRun, true);
    assert.equal(result.sent, false);
    assert.equal(called, false);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("sendSandboxWhatsApp tidak memanggil HTTP saat allowlist kosong meski ada token", async () => {
  let called = false;
  setEnv({ TICKETING_SANDBOX_WA_ALLOWLIST: "", FONNTE_TOKEN: "dummy-token" });
  const origFetch = globalThis.fetch;
  try {
    const mockResponse = new Response(JSON.stringify({ status: true, data: { message_id: "x" } }));
    globalThis.fetch = async () => { called = true; return mockResponse; };
    const result = await sendSandboxWhatsApp("081234567890", "tes pesan");
    assert.equal(result.dryRun, true);
    assert.equal(result.sent, false);
    assert.equal(called, false);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("sendSandboxWhatsApp memanggil Fonnte hanya untuk nomor di dalam allowlist", async () => {
  let called = false;
  setEnv({ TICKETING_SANDBOX_WA_ALLOWLIST: "081234567890", FONNTE_TOKEN: "dummy-token" });
  const origFetch = globalThis.fetch;
  try {
    const mockResponse = new Response(JSON.stringify({ status: true, data: { message_id: "msg-123" } }));
    globalThis.fetch = async () => { called = true; return mockResponse; };
    const result = await sendSandboxWhatsApp("081234567890", "tes pesan");
    assert.equal(result.dryRun, false);
    assert.equal(result.sent, true);
    assert.equal(result.id, "msg-123");
    assert.equal(called, true);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("sendSandboxWhatsApp tidak melempar saat FONNTE_TOKEN tidak ada dan di luar allowlist", async () => {
  setEnv({ TICKETING_SANDBOX_WA_ALLOWLIST: "081234567890" });
  const result = await sendSandboxWhatsApp("089999999999", "tes pesan");
  assert.equal(result.dryRun, true);
  assert.equal(result.sent, false);
});
