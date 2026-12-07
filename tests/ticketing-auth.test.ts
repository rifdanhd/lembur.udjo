import { spawnSync } from "node:child_process";
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID, createHmac } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { registerVisitor, loginVisitor, createVisitorSession, visitorSession, hashPassword, ownedOrder, checkPassword, registrationSchema } from "../lib/ticketing/visitor-auth";
import { sendEmailOtp, verifyEmailOtp, cleanExpiredOtps, OTP_TTL_MS } from "../lib/ticketing/email-otp";
import { authRateLimit, authClientIp } from "../lib/ticketing/auth-rate-limit";
import { staffSession, loginStaff, ticketAdminSession } from "../lib/ticketing/staff-auth";
import { assertLocalAuthDatabase, localSmtpConfig } from "../lib/ticketing/local-config";
import { localEmailTransport, configuredEmailTransport } from "../lib/ticketing/email";
import { createReset, resetPassword } from "../lib/ticketing/password-reset";
import { digest, BookingError } from "../lib/ticketing/security";
import type { EmailTransport } from "../lib/ticketing/email";

assertLocalAuthDatabase();
const db = new PrismaClient();
const suffix = `auth-${randomUUID()}.test`;
const password = "Lokal-Sandi-Unik-12345";
const ids: string[] = [], staffIds: string[] = [], orderIds: string[] = [], customerIds: string[] = [];
const isError = (code: string) => (error: unknown) => error instanceof BookingError && error.code === code;
async function account(label: string) {
  const email = `${label}@${suffix}`;
  const input = { name: `Pengunjung ${label}`, email, whatsapp: "081234567890", password, consent: true as const };
  const visitor = await registerVisitor(db, input); ids.push(visitor.id);
  let code = "";
  const transport: EmailTransport = { async send(message) { code = /\b\d{6}\b/.exec(message.text)![0]; return { id: randomUUID() }; } };
  return { visitor, email, input, transport, code: () => code };
}
const requestIp = (label: string) => `test-${label}-${suffix}`;
after(async () => {
  await db.order.deleteMany({ where: { id: { in: orderIds } } });
  await db.customer.deleteMany({ where: { id: { in: customerIds } } });
  await db.visitorAccount.deleteMany({ where: { id: { in: ids } } });
  await db.user.deleteMany({ where: { id: { in: staffIds } } });
  await db.$disconnect();
});

test("registration requires WhatsApp; password hashed; no session; unverified login/session creation denied", async () => {
  assert.equal(registrationSchema.safeParse({ name: "Tes", email: "a@example.test", password, consent: true }).success, false);
  const a = await account("unverified");
  const saved = await db.visitorAccount.findUniqueOrThrow({ where: { id: a.visitor.id } });
  assert.equal(saved.emailVerifiedAt, null); assert.equal(saved.whatsapp, a.input.whatsapp);
  assert.notEqual(saved.passwordHash, password); assert.ok(await checkPassword(password, saved.passwordHash!));
  assert.equal(await db.visitorSession.count({ where: { visitorId: saved.id } }), 0);
  await assert.rejects(loginVisitor(db, a.input), isError("EMAIL_NOT_VERIFIED"));
  await assert.rejects(createVisitorSession(db, saved.id), isError("EMAIL_NOT_VERIFIED"));
});

test("legacy account keeps nullable WhatsApp, remains unverified and old sessions cannot bypass verification", async () => {
  const user = await db.visitorAccount.create({ data: { name: "Akun lama", email: `legacy@${suffix}`, passwordHash: await hashPassword(password) } }); ids.push(user.id);
  assert.equal(user.whatsapp, null); assert.equal(user.emailVerifiedAt, null);
  const token = "a".repeat(64);
  await db.visitorSession.create({ data: { visitorId: user.id, tokenHash: digest(token), expiresAt: new Date(Date.now() + 100000) } });
  assert.equal(await visitorSession(db, token), null);
  await assert.rejects(loginVisitor(db, { email: user.email, password }), isError("EMAIL_NOT_VERIFIED"));
});

test("OTP is six digits, HMAC hashed with 5-minute expiry; wrong and expired codes rejected and cleaned", async () => {
  const a = await account("expiry"), now = new Date();
  await sendEmailOtp(db, a.email, requestIp("expiry"), now, a.transport);
  assert.match(a.code(), /^\d{6}$/);
  const row = await db.emailVerificationOtp.findUniqueOrThrow({ where: { visitorId: a.visitor.id } });
  assert.notEqual(row.codeHash, a.code()); assert.equal(row.codeHash.length, 64);
  assert.equal(row.expiresAt.getTime(), now.getTime() + OTP_TTL_MS);
  const wrong = a.code() === "000000" ? "000001" : "000000";
  await assert.rejects(verifyEmailOtp(db, a.email, wrong, requestIp("expiry"), now), isError("OTP_INVALID"));
  assert.equal((await db.emailVerificationOtp.findUniqueOrThrow({ where: { visitorId: a.visitor.id } })).attempts, 1);
  await assert.rejects(verifyEmailOtp(db, a.email, a.code(), requestIp("expiry"), new Date(now.getTime() + OTP_TTL_MS)), isError("OTP_INVALID"));
  assert.equal(await db.emailVerificationOtp.count({ where: { visitorId: a.visitor.id } }), 0);
});

test("OTP consumed once, concurrent replay cannot verify twice; verification itself does not log in", async () => {
  const a = await account("once"), now = new Date(); await sendEmailOtp(db, a.email, requestIp("once"), now, a.transport);
  const results = await Promise.allSettled([1, 2, 3].map(() => verifyEmailOtp(db, a.email, a.code(), requestIp("once"), now)));
  assert.equal(results.filter(r => r.status === "fulfilled").length, 1);
  assert.equal(await db.emailVerificationOtp.count({ where: { visitorId: a.visitor.id } }), 0);
  assert.equal(await db.visitorSession.count({ where: { visitorId: a.visitor.id } }), 0);
  assert.equal((await loginVisitor(db, a.input)).id, a.visitor.id);
  const session = await createVisitorSession(db, a.visitor.id);
  assert.equal((await visitorSession(db, session.token))?.visitor.id, a.visitor.id);
});

test("OTP resend enforces 60 seconds and invalidates the previous code", async () => {
  const a = await account("resend"), now = new Date(); await sendEmailOtp(db, a.email, requestIp("resend"), now, a.transport);
  const old = a.code();
  await assert.rejects(sendEmailOtp(db, a.email, requestIp("resend"), new Date(now.getTime() + 59999), a.transport), isError("OTP_RESEND_WAIT"));
  const later = new Date(now.getTime() + 60000); await sendEmailOtp(db, a.email, requestIp("resend"), later, a.transport);
  assert.notEqual(a.code(), old);
  await assert.rejects(verifyEmailOtp(db, a.email, old, requestIp("resend"), later), isError("OTP_INVALID"));
  await verifyEmailOtp(db, a.email, a.code(), requestIp("resend"), later);
});

test("five incorrect OTP attempts exhaust a code; the sixth is rejected even when correct", async () => {
  const a = await account("attempts"), now = new Date(); await sendEmailOtp(db, a.email, requestIp("attempts"), now, a.transport);
  const wrong = a.code() === "000000" ? "000001" : "000000";
  for (let i = 0; i < 5; i++) await assert.rejects(verifyEmailOtp(db, a.email, wrong, requestIp("attempts"), now), isError("OTP_INVALID"));
  await assert.rejects(verifyEmailOtp(db, a.email, a.code(), requestIp("attempts"), now), isError("OTP_ATTEMPTS"));
  assert.equal((await db.emailVerificationOtp.findUniqueOrThrow({ where: { visitorId: a.visitor.id } })).attempts, 5);
});

test("OTP rate limit is enforced per email across IPs and per IP across emails", async () => {
  const a = await account("email-limit"), now = new Date();
  for (let i = 0; i < 10; i++) await assert.rejects(verifyEmailOtp(db, a.email, "000000", requestIp(`rotating-${i}`), now), isError("OTP_INVALID"));
  await assert.rejects(verifyEmailOtp(db, a.email, "000000", requestIp("rotating-last"), now), isError("RATE_LIMITED"));
  for (let i = 0; i < 30; i++) await assert.rejects(verifyEmailOtp(db, `unknown-${i}@${suffix}`, "000000", requestIp("same-ip"), now), isError("OTP_INVALID"));
  await assert.rejects(verifyEmailOtp(db, `last@${suffix}`, "000000", requestIp("same-ip"), now), isError("RATE_LIMITED"));
});

test("atomic login limiter cannot be bypassed by concurrent requests or spoofed forwarding headers", async () => {
  const results = await Promise.allSettled(Array.from({ length: 12 }, () => authRateLimit(db, "login-test", suffix, 3, 900000)));
  assert.equal(results.filter(r => r.status === "fulfilled").length, 3);
  assert.equal(authClientIp(new Request("http://localhost", { headers: { "x-real-ip": "8.8.8.8", "x-forwarded-for": "1.1.1.1" } })), "direct-connection");
});

test("visitor A cannot access visitor B's order and sessions store token hashes only", async () => {
  const a = await account("owner-a"), b = await account("owner-b");
  const customer = await db.customer.create({ data: { name: "Fixture A", email: a.email } }); customerIds.push(customer.id);
  const order = await db.order.create({ data: { orderNumber: `LU-${randomUUID().replaceAll("-", "").slice(0,24)}`, customerId: customer.id, visitorId: a.visitor.id, totalAmount: 0, expiresAt: new Date(), status: "PAID" } }); orderIds.push(order.id);
  assert.equal((await ownedOrder(db, a.visitor.id, order.orderNumber)).id, order.id);
  await assert.rejects(ownedOrder(db, b.visitor.id, order.orderNumber), isError("NOT_FOUND"));
  await db.visitorAccount.update({ where: { id: a.visitor.id }, data: { emailVerifiedAt: new Date() } });
  const session = await createVisitorSession(db, a.visitor.id);
  assert.equal(await db.visitorSession.count({ where: { tokenHash: session.token } }), 0);
  await db.visitorSession.deleteMany({ where: { tokenHash: digest(session.token) } });
  assert.equal(await visitorSession(db, session.token), null);
});

test("CRM token is not a staff/admin session; gate denied admin; disabled staff denied login and session", async () => {
  const crmRaw = String(Date.now() + 86400000), secret = "local-crm-unit-secret";
  const crmToken = `${crmRaw}.${createHmac("sha256", secret).update(crmRaw).digest("hex")}`;
  assert.equal(await ticketAdminSession(db, crmToken), null);
  for (const role of ["STAFF", "ADMIN"] as const) {
    const user = await db.user.create({ data: { email: `${role}@${suffix}`, role, name: role, passwordHash: await hashPassword(password) } }); staffIds.push(user.id);
    const token = await loginStaff(db, user.email, password);
    assert.equal(Boolean(await ticketAdminSession(db, token)), role === "ADMIN");
    await db.user.update({ where: { id: user.id }, data: { active: false } });
    assert.equal(await staffSession(db, token), null);
    await assert.rejects(loginStaff(db, user.email, password), isError("LOGIN_FAILED"));
  }
});

test("password reset does not bypass OTP for legacy unverified accounts", async () => {
  const a = await account("reset"); const token = await createReset(db, a.email); assert.ok(token);
  await resetPassword(db, token, password);
  assert.equal((await db.visitorAccount.findUniqueOrThrow({ where: { id: a.visitor.id } })).emailVerifiedAt, null);
  await assert.rejects(loginVisitor(db, a.input), isError("EMAIL_NOT_VERIFIED"));
});

test("development SMTP rejects external hosts and external Resend configuration", () => {
  for (const host of ["smtp.gmail.com", "127.0.0.1.evil.test", "https://127.0.0.1", "0.0.0.0", "192.168.1.1"]) {
    assert.throws(() => localSmtpConfig({ TICKETING_SMTP_HOST: host, TICKETING_SMTP_PORT: "11025" }), isError("LOCAL_EMAIL_REQUIRED"));
  }
  const previous = process.env.TICKETING_SMTP_HOST;
  process.env.TICKETING_SMTP_HOST = "smtp.gmail.com";
  try { assert.throws(() => configuredEmailTransport(), isError("LOCAL_EMAIL_REQUIRED")); }
  finally { process.env.TICKETING_SMTP_HOST = previous; }
  assert.equal(localSmtpConfig({ TICKETING_SMTP_HOST: "localhost", TICKETING_SMTP_PORT: "11025" }).host, "127.0.0.1");
});

test("local DB guard rejects remote, another DB, schema override and alternate port", () => {
  for (const url of ["postgresql://localhost:55432/ticketing_auth_local?schema=ticketing", "postgresql://127.0.0.1:55432/other?schema=ticketing", "postgresql://127.0.0.1:5432/ticketing_auth_local?schema=ticketing", "postgresql://127.0.0.1:55432/ticketing_auth_local?schema=ticketing&host=evil.test"]) {
    assert.throws(() => assertLocalAuthDatabase({ DATABASE_URL: url, POSTGRES_URL: url, DATABASE_URL_UNPOOLED: url }), isError("LOCAL_DATABASE_REQUIRED"));
  }
});

test("OTP missing/placeholder secret fails without storing a code", async () => {
  const a = await account("secret"), previous = process.env.TICKETING_OTP_SECRET;
  process.env.TICKETING_OTP_SECRET = "replace-with-at-least-32-random-characters";
  try { await assert.rejects(sendEmailOtp(db, a.email, requestIp("secret"), new Date(), a.transport), isError("OTP_CONFIGURATION")); }
  finally { process.env.TICKETING_OTP_SECRET = previous; }
  assert.equal(await db.emailVerificationOtp.count({ where: { visitorId: a.visitor.id } }), 0);
});

test("SMTP failure rolls back new OTP; cleanup removes expired records", async () => {
  const a = await account("smtp-failure"), now = new Date();
  await assert.rejects(sendEmailOtp(db, a.email, requestIp("smtp-failure"), now, { async send() { throw Error("controlled local transport failure"); } }));
  assert.equal(await db.emailVerificationOtp.count({ where: { visitorId: a.visitor.id } }), 0);
  await sendEmailOtp(db, a.email, requestIp("smtp-failure"), now, a.transport);
  await cleanExpiredOtps(db, new Date(now.getTime() + OTP_TTL_MS));
  assert.equal(await db.emailVerificationOtp.count({ where: { visitorId: a.visitor.id } }), 0);
});

test("real OTP email reaches loopback Mailpit and contains a usable verification code", async () => {
  const a = await account("mailpit"); await sendEmailOtp(db, a.email, requestIp("mailpit"));
  const list = await (await fetch("http://127.0.0.1:18025/api/v1/messages")).json();
  const message = list.messages.find((m: { To: { Address: string }[] }) => m.To.some(r => r.Address === a.email));
  assert.ok(message, "Real SMTP message captured by Mailpit");
  const content = await (await fetch(`http://127.0.0.1:18025/api/v1/message/${message.ID}`)).json();
  const code = /\b\d{6}\b/.exec(content.Text)![0];
  await verifyEmailOtp(db, a.email, code, requestIp("mailpit"));
  assert.ok((await db.visitorAccount.findUniqueOrThrow({ where: { id: a.visitor.id } })).emailVerifiedAt);
  assert.ok(localEmailTransport());
});


test("CLI creates hashed staff accounts, refuses duplicate replacement and revokes sessions on disable", async () => {
  const email = `cli@${suffix}`;
  const command = ["--import", "tsx", "scripts/ticketing-user.mjs"];
  const created = spawnSync(process.execPath, [...command, "create", `--email=${email}`, "--name=Petugas CLI", "--role=ADMIN"], { env: process.env, input: password + "\n", encoding: "utf8" });
  assert.equal(created.status, 0, created.stderr); assert.equal(created.stdout.includes(password), false);
  const user = await db.user.findUniqueOrThrow({ where: { email } }); staffIds.push(user.id);
  assert.equal(user.role, "ADMIN"); assert.ok(await checkPassword(password, user.passwordHash!));
  const repeated = spawnSync(process.execPath, [...command, "create", `--email=${email}`, "--name=Petugas CLI", "--role=STAFF"], { env: process.env, input: password + "\n", encoding: "utf8" });
  assert.equal(repeated.status, 1); assert.equal((await db.user.findUniqueOrThrow({ where: { email } })).role, "ADMIN");
  const token = await loginStaff(db, email, password);
  const disabled = spawnSync(process.execPath, [...command, "disable", `--email=${email}`], { env: process.env, encoding: "utf8" });
  assert.equal(disabled.status, 0, disabled.stderr);
  assert.equal(await db.staffSession.count({ where: { userId: user.id } }), 0);
  assert.equal(await staffSession(db, token), null);
});
