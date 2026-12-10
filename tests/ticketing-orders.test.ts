import { after, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID, createHash } from "node:crypto";
import { PrismaClient, type CapacityDimension } from "@prisma/client";
import { reserveOrder, expireOrder, applyPaymentStatus, receipt, catalog, startCheckout, resumeCheckout, rateLimit, type CheckoutProvider } from "../lib/ticketing/orders";
import { processNotification } from "../lib/ticketing/midtrans";
import { BookingError } from "../lib/ticketing/security";
import type { CheckoutInput, ProviderStatus } from "../lib/ticketing/validation";
import { registerVisitor, loginVisitor, visitorSession, createVisitorSession, ownedOrder } from "../lib/ticketing/visitor-auth";
import { digest } from "../lib/ticketing/security";
import { bookingDates, pricedSessions, selectedPrice, jakartaDate } from "../lib/ticketing/availability";
import { checkInTicket, ticketDownloadData } from "../lib/ticketing/tickets";
import { ticketPdf } from "../lib/ticketing/ticket-pdf";
import { googleVisitor } from "../lib/ticketing/google-auth";
import { createReset, resetPassword } from "../lib/ticketing/password-reset";
import { loginStaff, staffSession } from "../lib/ticketing/staff-auth";
import { hashPassword } from "../lib/ticketing/visitor-auth";
import { dispatchEmails } from "../lib/ticketing/email-outbox";
import { checkInHistory } from "../lib/ticketing/check-in-history";
import { saveCatalog } from "../lib/ticketing/catalog-admin";

const url = process.env.TICKETING_TEST_DATABASE_URL;
if (!url || new URL(url).hostname !== "127.0.0.1" || new URL(url).pathname !== "/ticketing_phase2_test") throw new Error("Run node scripts/test-ticketing.mjs. Tests may only use the disposable local database.");
const db = new PrismaClient({ datasourceUrl: url });
after(async () => { await db.$disconnect(); });
let productId: string;
let scheduleId: string;

beforeEach(async () => {
  await db.$transaction([db.emailDelivery.deleteMany(), db.checkIn.deleteMany(), db.wristband.deleteMany(), db.offlineCheckIn.deleteMany(), db.offlineAssignment.deleteMany(), db.ticket.deleteMany(), db.payment.deleteMany(), db.orderItem.deleteMany(), db.order.deleteMany(), db.passwordReset.deleteMany(), db.oAuthAttempt.deleteMany(), db.staffSession.deleteMany(), db.user.deleteMany(), db.visitorSession.deleteMany(), db.visitorAccount.deleteMany(), db.customer.deleteMany(), db.productSchedule.deleteMany(), db.product.deleteMany(), db.bookingCategory.deleteMany(), db.schedule.deleteMany(), db.auditLog.deleteMany(), db.rateLimit.deleteMany()]);
  const product = await db.product.create({ data: { name: "Tiket Uji", slug: "test", type: "ADULT", price: 75000 } });
  const date = new Date(Date.now() + 86_400_000);
  const schedule = await db.schedule.create({ data: { date, session: "13:00", capacity: 5 } });
  productId = product.id; scheduleId = schedule.id;
});

function input(quantity = 1): CheckoutInput {
  return { requestKey: randomUUID(), scheduleId, items: [{ productId, quantity }], customer: { name: "Pelanggan Uji", email: `${randomUUID()}@example.test`, whatsapp: "081234567890" }, consent: true };
}
function status(order: { orderNumber: string; totalAmount: number }, transaction_status: ProviderStatus["transaction_status"] = "settlement"): ProviderStatus {
  return { order_id: order.orderNumber, gross_amount: `${order.totalAmount}.00`, transaction_id: "transaction-test", status_code: "200", transaction_status, fraud_status: "accept", currency: "IDR" };
}
const isError = (code: string) => (error: unknown) => error instanceof BookingError && error.code === code;

test("10 simultaneous buyers cannot oversell 5 seats; totals and 15-minute hold come from server", async () => {
  const results = await Promise.allSettled(Array.from({ length: 10 }, () => reserveOrder(db, input())));
  assert.equal(results.filter((result) => result.status === "fulfilled").length, 5);
  const schedule = await db.schedule.findUniqueOrThrow({ where: { id: scheduleId } });
  assert.equal(schedule.reserved, 5); assert.equal(schedule.sold, 0);
  const orders = await db.order.findMany();
  assert.equal(orders.length, 5);
  assert.ok(orders.every((order) => order.totalAmount === 75000 && Math.abs(order.expiresAt.getTime() - order.createdAt.getTime() - 900000) < 2000));
});

test("concurrent retries create exactly one order; changed payload cannot reuse its key", async () => {
  const data = input(2);
  const orders = await Promise.all(Array.from({ length: 5 }, () => reserveOrder(db, data)));
  assert.equal(new Set(orders.map((order) => order.id)).size, 1);
  assert.equal((await db.schedule.findUniqueOrThrow({ where: { id: scheduleId } })).reserved, 2);
  await assert.rejects(reserveOrder(db, { ...data, items: [{ productId, quantity: 3 }] }), isError("REQUEST_CONFLICT"));
});

test("inactive and past sessions cannot be booked, and inactive examples remain hidden", async () => {
  await db.product.update({ where: { id: productId }, data: { active: false } });
  await assert.rejects(reserveOrder(db, input()), isError("PRODUCT_UNAVAILABLE"));
  assert.equal((await catalog(db, false)).products.length, 0);
  await db.product.update({ where: { id: productId }, data: { active: true } });
  await db.schedule.update({ where: { id: scheduleId }, data: { date: new Date("2000-01-01") } });
  await assert.rejects(reserveOrder(db, input()), isError("SCHEDULE_UNAVAILABLE"));
});

test("expired reservation releases quota exactly once under concurrent expiry", async () => {
  const order = await reserveOrder(db, input(3));
  const later = new Date(order.expiresAt.getTime() + 1);
  const results = await Promise.all(Array.from({ length: 5 }, () => expireOrder(db, order.orderNumber, later)));
  assert.equal(results.filter(Boolean).length, 1);
  assert.equal((await db.schedule.findUniqueOrThrow({ where: { id: scheduleId } })).reserved, 0);
});

test("concurrent signed webhook replay issues tickets and converts reserved quota only once", async () => {
  const order = await reserveOrder(db, input(2));
  const key = "sandbox-server-key";
  const notification = { ...status(order), signature_key: "" };
  notification.signature_key = createHash("sha512").update(notification.order_id + notification.status_code + notification.gross_amount + key).digest("hex");
  const provider: CheckoutProvider = { async create() { return "unused"; }, async status() { return status(order); } };
  await Promise.all(Array.from({ length: 5 }, () => processNotification(db, notification, key, provider)));
  const result = await receipt(db, order.orderNumber);
  assert.equal(result.status, "PAID"); assert.equal(result.tickets.length, 2);
  const schedule = await db.schedule.findUniqueOrThrow({ where: { id: scheduleId } });
  assert.equal(schedule.sold, 2); assert.equal(schedule.reserved, 0);
  assert.equal(await db.auditLog.count({ where: { action: "PAYMENT_SETTLED" } }), 1);
  await applyPaymentStatus(db, status(order, "pending"));
  assert.equal((await receipt(db, order.orderNumber)).status, "PAID");
});

test("valid signature with forged success cannot override provider pending; bad signature never calls provider", async () => {
  const order = await reserveOrder(db, input());
  const key = "sandbox-server-key";
  const body = { ...status(order), signature_key: "" };
  body.signature_key = createHash("sha512").update(body.order_id + body.status_code + body.gross_amount + key).digest("hex");
  let calls = 0;
  const provider: CheckoutProvider = { async create() { return "unused"; }, async status() { calls++; return status(order, "pending"); } };
  await processNotification(db, body, key, provider);
  assert.equal((await receipt(db, order.orderNumber)).status, "PENDING");
  await assert.rejects(processNotification(db, { ...body, signature_key: "0".repeat(128) }, key, provider), isError("INVALID_SIGNATURE"));
  assert.equal(calls, 1);
  assert.equal(await db.ticket.count(), 0);
  assert.equal((await receipt(db, order.orderNumber)).status, "PENDING");
});

test("webhook amount mismatch is rejected before the status API and never issues tickets", async () => {
  const order = await reserveOrder(db, input());
  const key = "sandbox-server-key";
  const body = { ...status(order), gross_amount: `${order.totalAmount + 1}.00`, signature_key: "" };
  body.signature_key = createHash("sha512").update(body.order_id + body.status_code + body.gross_amount + key).digest("hex");
  let calls = 0;
  const provider: CheckoutProvider = { async create() { return "unused"; }, async status() { calls++; return status(order); } };
  await assert.rejects(processNotification(db, body, key, provider), isError("AMOUNT_MISMATCH"));
  assert.equal(calls, 0);
  assert.equal(await db.ticket.count(), 0);
});

test("reading order status never issues tickets; only verified payment does", async () => {
  const order = await reserveOrder(db, input(2));
  for (let i = 0; i < 3; i++) {
    const current = await receipt(db, order.orderNumber);
    assert.equal(current.status, "PENDING");
    assert.equal(current.tickets.length, 0);
  }
  assert.equal(await db.ticket.count(), 0);
  await applyPaymentStatus(db, status(order));
  assert.equal((await receipt(db, order.orderNumber)).tickets.length, 2);
});

test("wrong amount and challenged capture cannot issue tickets", async () => {
  const order = await reserveOrder(db, input());
  await assert.rejects(applyPaymentStatus(db, { ...status(order), gross_amount: "1.00" }), isError("AMOUNT_MISMATCH"));
  await applyPaymentStatus(db, { ...status(order, "capture"), fraud_status: "challenge" });
  assert.equal((await receipt(db, order.orderNumber)).status, "PENDING");
  assert.equal(await db.ticket.count(), 0);
});

test("late settlement goes to manual review without overselling or issuing tickets", async () => {
  const order = await reserveOrder(db, input(5));
  const later = new Date(order.expiresAt.getTime() + 1);
  await expireOrder(db, order.orderNumber, later);
  await reserveOrder(db, input(5));
  await applyPaymentStatus(db, status(order), later);
  assert.equal((await receipt(db, order.orderNumber)).status, "PAYMENT_REVIEW");
  assert.equal(await db.ticket.count(), 0);
  assert.equal((await db.schedule.findUniqueOrThrow({ where: { id: scheduleId } })).reserved, 5);
});

test("provider expiry releases hold and full refunds revoke tickets without reopening used capacity", async () => {
  const expired = await reserveOrder(db, input(2));
  await applyPaymentStatus(db, status(expired, "expire"));
  assert.equal((await db.schedule.findUniqueOrThrow({ where: { id: scheduleId } })).reserved, 0);
  const order = await reserveOrder(db, input(2));
  await applyPaymentStatus(db, { ...status(order), transaction_id: "other-payment" });
  await applyPaymentStatus(db, { ...status(order, "refund"), transaction_id: "other-payment" });
  assert.equal((await receipt(db, order.orderNumber)).status, "REFUNDED");
  assert.equal(await db.ticket.count({ where: { status: "CANCELLED" } }), 2);
  assert.equal((await db.schedule.findUniqueOrThrow({ where: { id: scheduleId } })).sold, 2);
});

test("gateway timeout never retries a possibly created payment or releases its quota early", async () => {
  const data = input(2);
  const order = await reserveOrder(db, data);
  let calls = 0;
  const provider: CheckoutProvider = { async create() { calls++; throw new Error("timeout"); }, async status() { return null; } };
  await Promise.all([startCheckout(db, order, data.customer, provider), startCheckout(db, order, data.customer, provider)]);
  assert.equal(calls, 1);
  assert.equal((await db.schedule.findUniqueOrThrow({ where: { id: scheduleId } })).reserved, 2);
  assert.equal((await receipt(db, order.orderNumber)).status, "PENDING");
});

test("payment link is created on resume only when checkout was never attempted", async () => {
  const order = await reserveOrder(db, input(2));
  let calls = 0;
  const provider: CheckoutProvider = { async create() { calls++; return "https://app.sandbox.midtrans.com/snap/v4/redirection/abc123"; }, async status() { return null; } };
  const first = await resumeCheckout(db, order.orderNumber, provider);
  assert.equal(calls, 1);
  assert.equal(first.checkoutUrl, "https://app.sandbox.midtrans.com/snap/v4/redirection/abc123");
  const second = await resumeCheckout(db, order.orderNumber, provider);
  assert.equal(calls, 1);
  assert.equal(second.checkoutUrl, first.checkoutUrl);
});

test("payment resume never duplicates a gateway attempt whose outcome is unknown", async () => {
  const order = await reserveOrder(db, input());
  let calls = 0;
  const provider: CheckoutProvider = { async create() { calls++; throw new Error("timeout"); }, async status() { return null; } };
  await startCheckout(db, order, input().customer, provider);
  const resumed = await resumeCheckout(db, order.orderNumber, provider);
  assert.equal(calls, 1);
  assert.equal(resumed.status, "PENDING");
  assert.equal(resumed.checkoutUrl, null);
});

test("payment resume on an expired order expires it without contacting the gateway", async () => {
  const order = await reserveOrder(db, input());
  let calls = 0;
  const provider: CheckoutProvider = { async create() { calls++; return "unused"; }, async status() { return null; } };
  const later = new Date(order.expiresAt.getTime() + 1);
  const resumed = await resumeCheckout(db, order.orderNumber, provider, later);
  assert.equal(calls, 0);
  assert.equal(resumed.status, "EXPIRED");
  assert.equal((await db.schedule.findUniqueOrThrow({ where: { id: scheduleId } })).reserved, 0);
});

test("buyer cannot overwrite another customer's profile and receipts never expose customer PII or QR secrets", async () => {
  const data = input();
  await db.customer.create({ data: { name: "Original", email: data.customer.email, whatsapp: "081111111111" } });
  const order = await reserveOrder(db, data);
  assert.equal((await db.customer.findUniqueOrThrow({ where: { email: data.customer.email } })).name, "Original");
  const output = JSON.stringify(await receipt(db, order.orderNumber));
  assert.ok(!output.includes(data.customer.email)); assert.ok(!output.includes("qrToken"));
});

test("database rate limiting remains atomic under concurrent requests", async () => {
  const results = await Promise.allSettled(Array.from({ length: 10 }, () => rateLimit(db, "test", "visitor", 3)));
  assert.equal(results.filter((result) => result.status === "fulfilled").length, 3);
});

test("visitor registration hashes passwords; login, session expiry and server-side revocation work", async () => {
  const data = { name: "Pengunjung Tes", email: "visitor@example.test", password: "Kata-Sandi-Uji-Panjang-123", whatsapp: "081234567890", consent: true as const };
  const visitor = await registerVisitor(db, data);
  const saved = await db.visitorAccount.findUniqueOrThrow({ where: { id: visitor.id } });
  assert.notEqual(saved.passwordHash, data.password); assert.ok(saved.passwordHash!.startsWith("scrypt-v1$"));
  await assert.rejects(loginVisitor(db, { email: data.email, password: "salah" }), isError("LOGIN_FAILED"));
  await assert.rejects(loginVisitor(db, data), isError("EMAIL_NOT_VERIFIED"));
  await db.visitorAccount.update({ where: { id: visitor.id }, data: { emailVerifiedAt: new Date() } });
  assert.equal((await loginVisitor(db, data)).id, visitor.id);
  const session = await createVisitorSession(db, visitor.id);
  assert.equal((await visitorSession(db, session.token))?.visitor.id, visitor.id);
  assert.equal(await db.visitorSession.count({ where: { tokenHash: session.token } }), 0);
  await db.visitorSession.update({ where: { tokenHash: digest(session.token) }, data: { expiresAt: new Date(0) } });
  assert.equal(await visitorSession(db, session.token), null);
  const fresh = await createVisitorSession(db, visitor.id);
  await db.visitorSession.deleteMany({ where: { tokenHash: digest(fresh.token) } });
  assert.equal(await visitorSession(db, fresh.token), null);
  await assert.rejects(registerVisitor(db, data), isError("REGISTRATION_UNAVAILABLE"));
});

test("orders are account-owned; matching email never claims historical orders; another account cannot replay an order", async () => {
  const data = input();
  const historical = await reserveOrder(db, data);
  const a = await registerVisitor(db, { name: "Visitor A", email: data.customer.email, password: "Kata-Sandi-Uji-Panjang-123", whatsapp: "081234567890", consent: true });
  const b = await registerVisitor(db, { name: "Visitor B", email: "other@example.test", password: "Kata-Sandi-Uji-Panjang-456", whatsapp: "081234567890", consent: true });
  await assert.rejects(ownedOrder(db, a.id, historical.orderNumber), isError("NOT_FOUND"));
  const next = { ...data, requestKey: randomUUID() };
  const order = await reserveOrder(db, next, new Date(), a.id);
  assert.equal((await ownedOrder(db, a.id, order.orderNumber)).id, order.id);
  await assert.rejects(ownedOrder(db, b.id, order.orderNumber), isError("NOT_FOUND"));
  await assert.rejects(reserveOrder(db, next, new Date(), b.id), isError("REQUEST_CONFLICT"));
});

test("date-specific prices, product sessions and checkout share authoritative configuration", async () => {
  const second = await db.schedule.create({ data: { date: new Date(Date.now() + 2 * 86400000), session: "10:00", capacity: 3 } });
  await saveCatalog(db, { action: "offer", productId, scheduleId, price: 91000, active: true });
  await saveCatalog(db, { action: "offer", productId, scheduleId: second.id, price: 62000, active: true });
  const result = await catalog(db, true);
  assert.equal(selectedPrice(result, productId, scheduleId), 91000);
  assert.equal(selectedPrice(result, productId, second.id), 62000);
  const order = await reserveOrder(db, { ...input(2), scheduleId: second.id });
  assert.equal(order.totalAmount, 124000);
  assert.equal(order.items[0].unitPrice, 62000);
  assert.equal(order.items[0].scheduleId, second.id);
  assert.equal((await receipt(db, order.orderNumber)).items[0].date, second.date.toISOString().slice(0, 10));
  await saveCatalog(db, { action: "offer", productId, scheduleId: second.id, price: 64000, active: true });
  assert.equal((await receipt(db, order.orderNumber)).totalAmount, 124000);
  assert.equal((await reserveOrder(db, { ...input(), scheduleId: second.id })).totalAmount, 64000);
});

test("disabled and unconfigured product sessions cannot bypass checkout, including stale carts", async () => {
  const second = await db.schedule.create({ data: { date: new Date(Date.now() + 2 * 86400000), session: "10:00", capacity: 3 } });
  await saveCatalog(db, { action: "offer", productId, scheduleId, price: 91000, active: false });
  assert.equal(pricedSessions(await catalog(db, true), productId).length, 0);
  await assert.rejects(reserveOrder(db, input()), isError("PRODUCT_UNAVAILABLE"));
  await assert.rejects(reserveOrder(db, { ...input(), scheduleId: second.id }), isError("PRODUCT_UNAVAILABLE"));
});

test("earliest available day skips sold out dates; unavailable days have no invented price; WIB boundary", async () => {
  const blocked = await db.schedule.findUniqueOrThrow({ where: { id: scheduleId } });
  await db.capacityUsage.upsert({ where: { day_dimension_refId: { day: blocked.date.toISOString().slice(0, 10), dimension: "SCHEDULE", refId: scheduleId } }, create: { day: blocked.date.toISOString().slice(0, 10), dimension: "SCHEDULE", refId: scheduleId, sold: 5 }, update: { sold: 5 } });
  const second = await db.schedule.create({ data: { date: new Date(Date.now() + 3 * 86400000), session: "10:00", capacity: 3 } });
  const result = await catalog(db, true);
  const days = bookingDates(result, productId);
  assert.equal(days.find(item => item.status === "available")?.date, second.date.toISOString().slice(0, 10));
  assert.equal(days.find(item => item.date === result.schedules.find(item => item.id === scheduleId)!.date)?.status, "sold_out");
  assert.ok(days.filter(item => item.status === "unavailable").every(item => item.price === null));
  assert.equal(jakartaDate(new Date("2026-11-13T17:00:00Z")), "2026-11-14");
  await assert.rejects(reserveOrder(db, input()), isError("QUOTA_FULL"));
});

test("admin cannot shrink held quota or move a reserved session; price constraints and audit are persisted", async () => {
  await reserveOrder(db, input(3));
  const schedule = await db.schedule.findUniqueOrThrow({ where: { id: scheduleId } });
  const data = { action: "schedule" as const, id: scheduleId, date: schedule.date.toISOString().slice(0, 10), session: schedule.session, capacity: 2, active: true };
  await assert.rejects(saveCatalog(db, data), isError("QUOTA_INCONSISTENT"));
  await assert.rejects(saveCatalog(db, { ...data, capacity: 5, session: "14:00" }), isError("SCHEDULE_IN_USE"));
  await assert.rejects(db.productSchedule.create({ data: { productId, scheduleId, price: -1 } }));
  await saveCatalog(db, { action: "offer", productId, scheduleId, price: 90000, active: true });
  assert.equal(await db.auditLog.count({ where: { action: "CATALOG_OFFER_SAVED" } }), 1);
});

test("legacy schedule mirror drift cannot roll back verified payment or ticket issuance", async () => {
  const order = await reserveOrder(db, input(1));
  await db.schedule.update({ where: { id: scheduleId }, data: { reserved: 0, sold: 0 } });
  await applyPaymentStatus(db, status(order));
  assert.equal((await db.order.findUniqueOrThrow({ where: { id: order.id } })).status, "PAID");
  assert.equal(await db.ticket.count({ where: { orderId: order.id } }), 1);
  const day = (await db.schedule.findUniqueOrThrow({ where: { id: scheduleId } })).date.toISOString().slice(0, 10);
  const usage = await db.capacityUsage.findUniqueOrThrow({ where: { day_dimension_refId: { day, dimension: "SCHEDULE", refId: scheduleId } } });
  assert.equal(usage.reserved, 0);
  assert.equal(usage.sold, 1);
  assert.equal(await db.auditLog.count({ where: { action: "SCHEDULE_MIRROR_DRIFT", entityId: scheduleId } }), 1);
});

test("stale legacy mirror cannot consume capacity or block a ledger-safe admin capacity update", async () => {
  await db.schedule.update({ where: { id: scheduleId }, data: { reserved: 5 } });
  const order = await reserveOrder(db, input(1));
  assert.equal(order.status, "PENDING");
  assert.equal(await db.auditLog.count({ where: { action: "SCHEDULE_MIRROR_DRIFT", entityId: scheduleId } }), 1);
  const schedule = await db.schedule.findUniqueOrThrow({ where: { id: scheduleId } });
  await saveCatalog(db, { action: "schedule", id: scheduleId, date: schedule.date.toISOString().slice(0, 10), session: schedule.session, capacity: 1, active: true });
  const updated = await db.schedule.findUniqueOrThrow({ where: { id: scheduleId } });
  assert.equal(updated.capacity, 1);
  assert.equal(updated.reserved, 5);
  await assert.rejects(reserveOrder(db, input(1)), isError("QUOTA_FULL"));
});

test("paid tickets are item-bound, downloadable PDFs contain QR; unpaid orders cannot download", async () => {
  const order = await reserveOrder(db, input(2));
  await assert.rejects(ticketDownloadData(db, order.orderNumber), isError("TICKET_INACTIVE"));
  await applyPaymentStatus(db, status(order));
  const data = await ticketDownloadData(db, order.orderNumber);
  assert.equal(data.tickets.length, 2);
  assert.ok(data.tickets.every(ticket => ticket.orderItemId === order.items[0].id));
  assert.equal(new Set(data.tickets.map(ticket => ticket.qrToken)).size, 2);
  const pdf = await ticketPdf(data);
  assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");
  assert.ok(pdf.includes(Buffer.from("/Subtype /Image")));
});

test("concurrent QR/manual check-in permits exactly one entry and records individual staff", async () => {
  const staff = await db.user.create({ data: { email: "staff@example.test", role: "STAFF", active: true } });
  const order = await reserveOrder(db, input()); await applyPaymentStatus(db, status(order));
  const ticket = await db.ticket.findFirstOrThrow();
  const schedule = await db.schedule.findUniqueOrThrow({ where: { id: scheduleId } });
  const visit = new Date(`${schedule.date.toISOString().slice(0, 10)}T10:00:00+07:00`);
  await assert.rejects(checkInTicket(db, staff.id, `LUP1:${ticket.code}:${"0".repeat(64)}`, visit), isError("TICKET_INVALID"));
  await assert.rejects(checkInTicket(db, staff.id, ticket.code, new Date("2000-01-01")), isError("TICKET_DATE"));
  const results = await Promise.allSettled(Array.from({ length: 6 }, (_, index) => checkInTicket(db, staff.id, index % 2 ? ticket.code : `LUP1:${ticket.code}:${ticket.qrToken}`, visit)));
  assert.equal(results.filter(result => result.status === "fulfilled").length, 1);
  assert.equal(await db.checkIn.count({ where: { ticketId: ticket.id, checkedById: staff.id } }), 1);
  assert.equal((await db.ticket.findUniqueOrThrow({ where: { id: ticket.id } })).status, "USED");
});

test("refunded tickets and inactive staff cannot check in; staff sessions revoke immediately", async () => {
  const password = "Staff-Sandi-Panjang-123";
  const staff = await db.user.create({ data: { email: "staff@example.test", passwordHash: await hashPassword(password), role: "STAFF", active: true } });
  const token = await loginStaff(db, staff.email, password);
  assert.equal((await staffSession(db, token))?.role, "STAFF");
  await assert.rejects(loginStaff(db, staff.email, "wrong"), isError("LOGIN_FAILED"));
  const order = await reserveOrder(db, input()); await applyPaymentStatus(db, status(order));
  const ticket = await db.ticket.findFirstOrThrow(); await applyPaymentStatus(db, status(order, "refund"));
  await assert.rejects(checkInTicket(db, staff.id, ticket.code), isError("TICKET_INACTIVE"));
  await db.user.update({ where: { id: staff.id }, data: { active: false } });
  assert.equal(await staffSession(db, token), null);
  await assert.rejects(checkInTicket(db, staff.id, ticket.code), isError("STAFF_REQUIRED"));
});

test("Google verified identity never links matching local email or accepts unverified email", async () => {
  await registerVisitor(db, { name: "Local", email: "local@example.test", password: "Local-Sandi-Panjang-123", whatsapp: "081234567890", consent: true });
  await assert.rejects(googleVisitor(db, { sub: "google-sub", email: "local@example.test", email_verified: true }), isError("GOOGLE_LINK_REQUIRED"));
  await assert.rejects(googleVisitor(db, { sub: "google-sub", email: "new@example.test", email_verified: false }), isError("GOOGLE_LOGIN_FAILED"));
  const user = await googleVisitor(db, { sub: "google-sub", email: "new@example.test", email_verified: true, name: "Google User" });
  const repeated = await googleVisitor(db, { sub: "google-sub", email: "changed@example.test", email_verified: true });
  assert.equal(user.id, repeated.id);
  assert.equal((await db.visitorAccount.findUniqueOrThrow({ where: { id: user.id } })).passwordHash, null);
});

test("password reset is hashed, single-use under concurrency and revokes every visitor session", async () => {
  const user = await registerVisitor(db, { name: "Reset", email: "reset@example.test", password: "Old-Sandi-Panjang-123", whatsapp: "081234567890", consent: true });
  await db.visitorAccount.update({ where: { id: user.id }, data: { emailVerifiedAt: new Date() } });
  const session = await createVisitorSession(db, user.id);
  assert.equal(await createReset(db, "unknown@example.test"), null);
  const token = await createReset(db, "reset@example.test"); assert.ok(token);
  assert.equal(await db.passwordReset.count({ where: { tokenHash: token } }), 0);
  const attempts = await Promise.allSettled([resetPassword(db, token, "New-Sandi-Panjang-123"), resetPassword(db, token, "New-Sandi-Panjang-123")]);
  assert.equal(attempts.filter(item => item.status === "fulfilled").length, 1);
  assert.equal(await visitorSession(db, session.token), null);
  assert.equal((await loginVisitor(db, { email: "reset@example.test", password: "New-Sandi-Panjang-123" })).id, user.id);
  await assert.rejects(resetPassword(db, token, "Third-Sandi-Panjang-123"), isError("RESET_INVALID"));
});

test("configured categories, program photo and policy come from DB; inactive category closes checkout", async () => {
  await saveCatalog(db, { action: "category", slug: "program-qa", name: "Program QA", description: "Kategori fixture lokal", image: "/angklung.webp", active: true, sortOrder: 1 });
  const category = await db.bookingCategory.findUniqueOrThrow({ where: { slug: "program-qa" } });
  await db.product.update({ where: { id: productId }, data: { categoryId: category.id, policy: "Ketentuan fixture", imagePath: "/angklung.webp" } });
  const result = await catalog(db, true);
  assert.equal(result.categories?.[0].slug, "program-qa");
  assert.equal(result.products[0].policy, "Ketentuan fixture");
  await saveCatalog(db, { action: "category", id: category.id, slug: category.slug, name: category.name, description: category.description, image: category.image, active: false, sortOrder: 1 });
  assert.equal((await catalog(db, true)).products.length, 0);
  await assert.rejects(reserveOrder(db, input()), isError("PRODUCT_UNAVAILABLE"));
});

test("email outbox is committed once per booking/payment/ticket event and disabled provider is harmless", async () => {
  const data = input(2);
  const order = await reserveOrder(db, data);
  await reserveOrder(db, data);
  assert.equal(await db.emailDelivery.count(), 1);
  assert.deepEqual(await dispatchEmails(db, null), { enabled: false, sent: 0, failed: 0 });
  assert.equal((await db.emailDelivery.findFirstOrThrow()).attempts, 0);
  await Promise.all(Array.from({ length: 4 }, () => applyPaymentStatus(db, status(order))));
  const emails = await db.emailDelivery.findMany({ orderBy: { kind: "asc" } });
  assert.deepEqual(emails.map(email => email.kind), ["PAYMENT", "RESERVATION", "TICKETS"]);
  assert.ok(emails.every(email => email.recipient === data.customer.email && email.text.includes(order.orderNumber) && email.text.includes("SIMULASI SANDBOX")));
  assert.ok(emails.every(email => email.text.includes(`/pesanan/${order.orderNumber}`) && email.text.includes("/tiket-saya")));
  assert.ok(emails.every(email => !email.text.includes("LUP1:") && !email.text.includes("qrToken")));
});

test("provider delivery failure never reverses paid status or blocks PDF; worker claims are atomic and retry idempotently", async () => {
  const order = await reserveOrder(db, input(2)); await applyPaymentStatus(db, status(order));
  const now = new Date(); let attempts = 0;
  const broken = { async send() { attempts++; throw new Error("QA provider unavailable"); } };
  await Promise.all(Array.from({ length: 4 }, () => dispatchEmails(db, broken, now)));
  assert.equal(attempts, 3);
  assert.equal((await receipt(db, order.orderNumber)).status, "PAID");
  assert.equal((await ticketDownloadData(db, order.orderNumber)).tickets.length, 2);
  assert.equal(await db.emailDelivery.count({ where: { state: "PENDING", attempts: 1 } }), 3);
  const keys = new Set<string>();
  const transport = { async send(_message: unknown, key: string) { keys.add(key); return { id: `qa-${key}` }; } };
  await Promise.all(Array.from({ length: 4 }, () => dispatchEmails(db, transport, new Date(now.getTime() + 61000))));
  assert.equal(keys.size, 3);
  assert.equal(await db.emailDelivery.count({ where: { state: "SENT", attempts: 2 } }), 3);
  assert.equal((await dispatchEmails(db, transport, new Date(now.getTime() + 120000))).sent, 0);
});

test("stale mail is not retried past the provider dedupe window; late settlement does not announce tickets", async () => {
  const order = await reserveOrder(db, input());
  await db.emailDelivery.updateMany({ data: { createdAt: new Date(Date.now() - 24 * 3600000) } });
  let sends = 0;
  await dispatchEmails(db, { async send() { sends++; return { id: "unexpected" }; } });
  assert.equal(sends, 0); assert.equal((await db.emailDelivery.findFirstOrThrow()).state, "CANCELLED");
  await applyPaymentStatus(db, status(order), new Date(order.expiresAt.getTime() + 1));
  assert.equal(await db.emailDelivery.count(), 1);
  assert.equal((await receipt(db, order.orderNumber)).status, "PAYMENT_REVIEW");
});

test("check-in history exposes staff/time/source and order reference without QR secrets", async () => {
  const staff = await db.user.create({ data: { name: "Petugas Riwayat", email: "history@example.test", role: "STAFF" } });
  const order = await reserveOrder(db, input()); await applyPaymentStatus(db, status(order));
  const ticket = await db.ticket.findFirstOrThrow();
  const session = await db.schedule.findUniqueOrThrow({ where: { id: scheduleId } });
  await checkInTicket(db, staff.id, ticket.code, new Date(`${session.date.toISOString().slice(0, 10)}T10:00:00+07:00`));
  const history = await checkInHistory(db, order.orderNumber);
  assert.equal(history.length, 1); assert.equal(history[0].staff, staff.name); assert.equal(history[0].source, "MANUAL_SANDBOX");
  assert.ok(!JSON.stringify(history).includes(ticket.qrToken));
});

test("deny, failure and cancel release pending capacity once and never issue tickets", async () => {
  for (const terminal of ["deny", "failure", "cancel"] as const) {
    const order = await reserveOrder(db, input(2));
    await applyPaymentStatus(db, { ...status(order, terminal), transaction_id: `qa-${terminal}` });
    await applyPaymentStatus(db, { ...status(order, terminal), transaction_id: `qa-${terminal}` });
    assert.equal((await receipt(db, order.orderNumber)).status, "CANCELLED");
    assert.equal(await db.ticket.count({ where: { orderId: order.id } }), 0);
    assert.equal((await db.payment.findFirstOrThrow({ where: { orderId: order.id } })).status, "FAILED");
    assert.equal((await db.schedule.findUniqueOrThrow({ where: { id: scheduleId } })).reserved, 0);
  }
});

test("pesanan sandbox disimpan dengan isSandbox=true dan tiket mewarisi penanda", async () => {
  const previous = process.env.TICKETING_SANDBOX_ENABLED;
  try {
    process.env.TICKETING_SANDBOX_ENABLED = "true";
    const order = await reserveOrder(db, input(2));
    assert.equal(order.isSandbox, true);
    await applyPaymentStatus(db, status(order));
    const tickets = await db.ticket.findMany({ where: { orderId: order.id } });
    assert.equal(tickets.length, 2);
    assert.ok(tickets.every((ticket) => ticket.isSandbox === true));
  } finally {
    if (previous === undefined) delete process.env.TICKETING_SANDBOX_ENABLED;
    else process.env.TICKETING_SANDBOX_ENABLED = previous;
  }
});

test("pesanan non-sandbox menyimpan isSandbox=false dan tiketnya juga false", async () => {
  const previous = process.env.TICKETING_SANDBOX_ENABLED;
  try {
    delete process.env.TICKETING_SANDBOX_ENABLED;
    const order = await reserveOrder(db, input(2));
    assert.equal(order.isSandbox, false);
    await applyPaymentStatus(db, status(order));
    const tickets = await db.ticket.findMany({ where: { orderId: order.id } });
    assert.equal(tickets.length, 2);
    assert.ok(tickets.every((ticket) => ticket.isSandbox === false));
  } finally {
    if (previous === undefined) delete process.env.TICKETING_SANDBOX_ENABLED;
    else process.env.TICKETING_SANDBOX_ENABLED = previous;
  }
});

async function getScheduleDay(scheduleIdParam: string): Promise<string> {
  const s = await db.schedule.findUnique({ where: { id: scheduleIdParam } });
  return s!.date.toISOString().slice(0, 10);
}

test("order sandbox memakai kuota publik yang sama; setelah pembersihan capacityUsage kembali ke awal", async () => {
  const prevSandbox = process.env.TICKETING_SANDBOX_ENABLED;
  try {
    process.env.TICKETING_SANDBOX_ENABLED = "true";
    const day = await getScheduleDay(scheduleId);
    const before = await db.capacityUsage.findUnique({
      where: { day_dimension_refId: { day, dimension: "SCHEDULE", refId: scheduleId } },
    });
    const beforeReserved = before?.reserved ?? 0;
    const beforeSold = before?.sold ?? 0;

    const order = await reserveOrder(db, input(2));
    assert.equal(order.isSandbox, true);

    const afterReserve = await db.capacityUsage.findUnique({
      where: { day_dimension_refId: { day, dimension: "SCHEDULE", refId: scheduleId } },
    });
    assert.equal(afterReserve!.reserved, beforeReserved + 2);
    assert.equal(afterReserve!.sold, beforeSold);

    await applyPaymentStatus(db, status(order));
    const afterPay = await db.capacityUsage.findUnique({
      where: { day_dimension_refId: { day, dimension: "SCHEDULE", refId: scheduleId } },
    });
    assert.equal(afterPay!.sold, beforeSold + 2);

    // Pembersihan simulasi: kembalikan reserved dan sold untuk capacityDay/capacityDemands order sandbox.
    const demands = order.capacityDemands as unknown as Array<{ dimension: string; refId: string; quantity: number }>;
    for (const demand of demands) {
      await db.capacityUsage.updateMany({
        where: { day: order.capacityDay!, dimension: demand.dimension as unknown as CapacityDimension, refId: demand.refId, reserved: { gte: demand.quantity } },
        data: { reserved: { decrement: demand.quantity } },
      });
      await db.capacityUsage.updateMany({
        where: { day: order.capacityDay!, dimension: demand.dimension as unknown as CapacityDimension, refId: demand.refId, sold: { gte: demand.quantity } },
        data: { sold: { decrement: demand.quantity } },
      });
    }

    const afterCleanup = await db.capacityUsage.findUnique({
      where: { day_dimension_refId: { day, dimension: "SCHEDULE", refId: scheduleId } },
    });
    assert.equal(afterCleanup!.reserved, beforeReserved);
    assert.equal(afterCleanup!.sold, beforeSold);
  } finally {
    if (prevSandbox === undefined) delete process.env.TICKETING_SANDBOX_ENABLED;
    else process.env.TICKETING_SANDBOX_ENABLED = prevSandbox;
  }
});

test("regresi: order biasa (non-sandbox) mengurangi dan mengembalikan kuota publik", async () => {
  const prevSandbox = process.env.TICKETING_SANDBOX_ENABLED;
  try {
    delete process.env.TICKETING_SANDBOX_ENABLED;
    const day = await getScheduleDay(scheduleId);
    const before = await db.capacityUsage.findUnique({
      where: { day_dimension_refId: { day, dimension: "SCHEDULE", refId: scheduleId } },
    });
    const beforeReserved = before?.reserved ?? 0;

    const order = await reserveOrder(db, input(2));
    assert.equal(order.isSandbox, false);

    const afterReserve = await db.capacityUsage.findUnique({
      where: { day_dimension_refId: { day, dimension: "SCHEDULE", refId: scheduleId } },
    });
    assert.equal(afterReserve!.reserved, beforeReserved + 2);

    const later = new Date(order.expiresAt.getTime() + 1);
    await expireOrder(db, order.orderNumber, later);

    const afterExpire = await db.capacityUsage.findUnique({
      where: { day_dimension_refId: { day, dimension: "SCHEDULE", refId: scheduleId } },
    });
    assert.equal(afterExpire!.reserved, beforeReserved);
  } finally {
    if (prevSandbox === undefined) delete process.env.TICKETING_SANDBOX_ENABLED;
    else process.env.TICKETING_SANDBOX_ENABLED = prevSandbox;
  }
});

test("email dry-run saat sandbox aktif dan penerima di luar allowlist: status DRY_RUN, tidak ada transport yang dipanggil", async () => {
  const prevSandbox = process.env.TICKETING_SANDBOX_ENABLED;
  const prevAllowlist = process.env.TICKETING_SANDBOX_EMAIL_ALLOWLIST;
  let transportCalled = false;
  try {
    process.env.TICKETING_SANDBOX_ENABLED = "true";
    process.env.TICKETING_SANDBOX_EMAIL_ALLOWLIST = "diizinkan@example.test";
    const data = input(2);
    const order = await reserveOrder(db, data);
    await applyPaymentStatus(db, status(order));
    const transport = { async send() { transportCalled = true; return { id: "x" }; } };
    const result = await dispatchEmails(db, transport);
    assert.equal(result.dryRun, 3);
    assert.equal(transportCalled, false);
    const emails = await db.emailDelivery.findMany({ where: { orderId: order.id }, orderBy: { kind: "asc" } });
    assert.equal(emails.length, 3);
    assert.ok(emails.every(e => e.state === "DRY_RUN"));
    assert.ok(emails.every(e => e.providerMessageId?.startsWith("dry-run-")));
  } finally {
    if (prevSandbox === undefined) delete process.env.TICKETING_SANDBOX_ENABLED;
    else process.env.TICKETING_SANDBOX_ENABLED = prevSandbox;
    if (prevAllowlist === undefined) delete process.env.TICKETING_SANDBOX_EMAIL_ALLOWLIST;
    else process.env.TICKETING_SANDBOX_EMAIL_ALLOWLIST = prevAllowlist;
  }
});
