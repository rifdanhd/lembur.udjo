import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { sandboxConfig, productionConfig, requireSandbox, requireProduction, sandboxBlockedReasons } from "../lib/ticketing/config";
import { BookingError } from "../lib/ticketing/security";

const origEnv = { ...process.env };

afterEach(() => {
  process.env = { ...origEnv };
});

function env(patches: Record<string, string | undefined>) {
  for (const [k, v] of Object.entries(patches)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
}

test("sandbox tertutup ketika TICKETING_SANDBOX_ENABLED bukan true", () => {
  env({ TICKETING_SANDBOX_ENABLED: "false", MIDTRANS_IS_PRODUCTION: "false", MIDTRANS_SERVER_KEY: "SB-Mid-server-abcdefghijklmnopqrstuv", TICKETING_SECRET: "a".repeat(32) });
  assert.equal(sandboxConfig(), null);
});

test("sandbox tertutup ketika MIDTRANS_IS_PRODUCTION true (guard kunci produksi)", () => {
  env({ TICKETING_SANDBOX_ENABLED: "true", MIDTRANS_IS_PRODUCTION: "true", MIDTRANS_SERVER_KEY: "SB-Mid-server-abcdefghijklmnopqrstuv", TICKETING_SECRET: "a".repeat(32) });
  assert.equal(sandboxConfig(), null);
  assert.ok(sandboxBlockedReasons().includes("MIDTRANS_IS_PRODUCTION"));
});

test("sandbox tertutup ketika kunci bukan berawalan SB-Mid-server-", () => {
  env({ TICKETING_SANDBOX_ENABLED: "true", MIDTRANS_IS_PRODUCTION: "false", MIDTRANS_SERVER_KEY: "Mid-server-abcdefghijklmnopqrstuv", TICKETING_SECRET: "a".repeat(32) });
  assert.equal(sandboxConfig(), null);
  assert.ok(sandboxBlockedReasons().includes("MIDTRANS_SERVER_KEY"));
});

test("sandbox tertutup ketika TICKETING_SECRET terlalu pendek", () => {
  env({ TICKETING_SANDBOX_ENABLED: "true", MIDTRANS_IS_PRODUCTION: "false", MIDTRANS_SERVER_KEY: "SB-Mid-server-abcdefghijklmnopqrstuv", TICKETING_SECRET: "short" });
  assert.equal(sandboxConfig(), null);
  assert.ok(sandboxBlockedReasons().includes("TICKETING_SECRET"));
});

test("sandbox terbuka hanya dengan kombinasi yang benar, terlepas dari TICKETING_SALES_APPROVED", () => {
  env({ TICKETING_SANDBOX_ENABLED: "true", TICKETING_SALES_APPROVED: "false", MIDTRANS_IS_PRODUCTION: "false", MIDTRANS_SERVER_KEY: "SB-Mid-server-abcdefghijklmnopqrstuv", TICKETING_SECRET: "a".repeat(32) });
  const cfg = sandboxConfig();
  assert.ok(cfg);
  assert.equal(typeof cfg.key, "string");
  assert.ok(cfg.key.startsWith("SB-Mid-server-"));
});

test("production config membutuhkan SALES_APPROVED dan produksi nyala dan kunci non-SB", () => {
  env({ TICKETING_SALES_APPROVED: "true", MIDTRANS_IS_PRODUCTION: "true", MIDTRANS_SERVER_KEY: "Mid-server-abcdefghijklmnopqrstuvABCD1234" });
  const cfg = productionConfig();
  assert.ok(cfg);
  assert.ok(!cfg.key.startsWith("SB-"));
});

test("production config tertutup tanpa SALES_APPROVED", () => {
  env({ TICKETING_SALES_APPROVED: "false", MIDTRANS_IS_PRODUCTION: "true", MIDTRANS_SERVER_KEY: "Mid-server-abcdefghijklmnopqrstuvABCD1234" });
  assert.equal(productionConfig(), null);
});

test("sandbox dan production saling eksklusif", () => {
  env({ TICKETING_SANDBOX_ENABLED: "true", TICKETING_SALES_APPROVED: "true", MIDTRANS_IS_PRODUCTION: "true", MIDTRANS_SERVER_KEY: "SB-Mid-server-abcdefghijklmnopqrstuv", TICKETING_SECRET: "a".repeat(32) });
  assert.equal(sandboxConfig(), null);
  assert.equal(productionConfig(), null); // kunci SB- tidak valid untuk production
  env({ TICKETING_SANDBOX_ENABLED: "false", TICKETING_SALES_APPROVED: "true", MIDTRANS_IS_PRODUCTION: "false", MIDTRANS_SERVER_KEY: "SB-Mid-server-abcdefghijklmnopqrstuv", TICKETING_SECRET: "a".repeat(32) });
  assert.equal(productionConfig(), null); // MIDTRANS_IS_PRODUCTION bukan true
});

test("sandbox checkout tidak pernah terbuka dengan MIDTRANS_IS_PRODUCTION=true", () => {
  env({ TICKETING_SANDBOX_ENABLED: "true", TICKETING_SALES_APPROVED: "false", MIDTRANS_IS_PRODUCTION: "true", MIDTRANS_SERVER_KEY: "SB-Mid-server-abcdefghijklmnopqrstuv", TICKETING_SECRET: "a".repeat(32) });
  assert.equal(sandboxConfig(), null);
  assert.throws(() => requireSandbox(), (error: unknown) => error instanceof BookingError && error.code === "CHECKOUT_CLOSED");
});

test("production path tidak terbuka saat TICKETING_SANDBOX_ENABLED=true", () => {
  env({ TICKETING_SANDBOX_ENABLED: "true", TICKETING_SALES_APPROVED: "true", MIDTRANS_IS_PRODUCTION: "true", MIDTRANS_SERVER_KEY: "Mid-server-abcdefghijklmnopqrstuvABCD1234" });
  assert.equal(productionConfig(), null);
  assert.throws(() => requireProduction(), (error: unknown) => error instanceof BookingError && error.code === "REAL_PAYMENT_CLOSED");
});

test("kunci tanpa prefix SB- tidak dapat membuka checkout sandbox", () => {
  env({ TICKETING_SANDBOX_ENABLED: "true", TICKETING_SALES_APPROVED: "false", MIDTRANS_IS_PRODUCTION: "false", MIDTRANS_SERVER_KEY: "Mid-server-abcdefghijklmnopqrstuvABCD1234", TICKETING_SECRET: "a".repeat(32) });
  assert.equal(sandboxConfig(), null);
  assert.throws(() => requireSandbox(), (error: unknown) => error instanceof BookingError && error.code === "CHECKOUT_CLOSED");
});
