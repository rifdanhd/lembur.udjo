import { after, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { reserveOrder, applyPaymentStatus } from "../lib/ticketing/orders";
import { BookingError } from "../lib/ticketing/security";
import type { CheckoutInput, ProviderStatus } from "../lib/ticketing/validation";
import { checkInTicket } from "../lib/ticketing/tickets";
import { cancelOrderByVisitor, cancellationInfo } from "../lib/ticketing/cancellation";
import { dashboardData } from "../lib/ticketing/dashboard";
import { ordersCsv, reportRange } from "../lib/ticketing/reports";
import { auditActions, auditTrail } from "../lib/ticketing/audit";

const url = process.env.TICKETING_TEST_DATABASE_URL;
if (!url || new URL(url).hostname !== "127.0.0.1" || new URL(url).pathname !== "/ticketing_phase2_test") throw new Error("Run node scripts/test-ticketing.mjs. Tests may only use the disposable local database.");
const db = new PrismaClient({ datasourceUrl: url });
after(async () => { await db.$disconnect(); });

let productId: string;
let staffId: string;

beforeEach(async () => {
  await db.$transaction([
    db.emailDelivery.deleteMany(), db.checkIn.deleteMany(), db.wristband.deleteMany(),
    db.offlineCheckIn.deleteMany(), db.offlineAssignment.deleteMany(), db.ticket.deleteMany(),
    db.payment.deleteMany(), db.orderItem.deleteMany(), db.order.deleteMany(), db.passwordReset.deleteMany(),
    db.oAuthAttempt.deleteMany(), db.staffSession.deleteMany(), db.user.deleteMany(), db.visitorSession.deleteMany(),
    db.visitorAccount.deleteMany(), db.customer.deleteMany(), db.productSchedule.deleteMany(), db.product.deleteMany(),
    db.bookingCategory.deleteMany(), db.schedule.deleteMany(), db.auditLog.deleteMany(), db.rateLimit.deleteMany(),
  ]);
  const product = await db.product.create({ data: { name: "Tiket Laporan", slug: "stage7", type: "ADULT", price: 75000 } });
  const staff = await db.user.create({ data: { name: "Petugas Laporan", email: "stage7@example.test", role: "STAFF" } });
  productId = product.id; staffId = staff.id;
});

const wibDay = (date: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
function wibSession(date: Date) {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(date);
  const value = (type: string) => parts.find(part => part.type === type)!.value;
  return `${value("hour")}:${value("minute")}`;
}
async function scheduleAt(date: Date, session: string, capacity = 10) {
  return db.schedule.create({ data: { date: new Date(`${wibDay(date)}T00:00:00Z`), session, capacity } });
}
function input(scheduleId: string, quantity = 1, name = "Tamu Laporan"): CheckoutInput {
  return { requestKey: randomUUID(), scheduleId, items: [{ productId, quantity }], customer: { name, email: `${randomUUID()}@example.test`, whatsapp: "081234567890" }, consent: true };
}
function status(order: { orderNumber: string; totalAmount: number }): ProviderStatus {
  return { order_id: order.orderNumber, gross_amount: `${order.totalAmount}.00`, transaction_id: randomUUID(), status_code: "200", transaction_status: "settlement", fraud_status: "accept", currency: "IDR" };
}
async function paidOrder(scheduleId: string, name?: string) {
  const order = await reserveOrder(db, input(scheduleId, 1, name));
  await applyPaymentStatus(db, status(order));
  return order;
}
const isError = (code: string) => (error: unknown) => error instanceof BookingError && error.code === code;

test("cancellation closes exactly 24 hours before the visit and is refused for used or unpaid orders", async () => {
  const far = await scheduleAt(new Date(Date.now() + 3 * 86_400_000), "10:00");
  const order = await paidOrder(far.id);
  const info = await cancellationInfo(db, order.orderNumber);
  assert.equal(info.eligible, true);
  assert.equal(info.reason, null);
  const deadline = Date.parse(info.deadline!);
  const visit = Date.parse(`${far.date.toISOString().slice(0, 10)}T10:00:00+07:00`);
  assert.equal(visit - deadline, 24 * 3600 * 1000);

  const soon = await scheduleAt(new Date(Date.now() + 3 * 3600_000), wibSession(new Date(Date.now() + 3 * 3600_000)));
  const late = await paidOrder(soon.id);
  await assert.rejects(cancelOrderByVisitor(db, late.orderNumber), isError("CANCEL_WINDOW_CLOSED"));
  assert.equal((await db.order.findUniqueOrThrow({ where: { id: late.id } })).status, "PAID");

  await db.ticket.updateMany({ where: { orderId: order.id }, data: { status: "USED", usedAt: new Date() } });
  await assert.rejects(cancelOrderByVisitor(db, order.orderNumber), isError("TICKET_USED"));

  const pendingSchedule = await scheduleAt(new Date(Date.now() + 4 * 86_400_000), "11:00");
  const pending = await reserveOrder(db, input(pendingSchedule.id));
  await assert.rejects(cancelOrderByVisitor(db, pending.orderNumber), isError("CANCEL_NOT_AVAILABLE"));
});

test("self-cancellation revokes tickets, queues an email, audits, and leaves money and quota untouched", async () => {
  const schedule = await scheduleAt(new Date(Date.now() + 3 * 86_400_000), "10:00");
  const order = await paidOrder(schedule.id);
  const result = await cancelOrderByVisitor(db, order.orderNumber);
  assert.equal(result.status, "CANCELLED");
  const saved = await db.order.findUniqueOrThrow({ where: { id: order.id } });
  assert.equal(saved.status, "CANCELLED");
  assert.equal(await db.ticket.count({ where: { orderId: order.id, status: "CANCELLED" } }), 1);
  const email = await db.emailDelivery.findFirstOrThrow({ where: { orderId: order.id, kind: "CANCELLED" } });
  assert.ok(email.text.includes("Pesanan dibatalkan") && email.text.includes("kebijakan resmi"));
  assert.equal(await db.auditLog.count({ where: { action: "ORDER_SELF_CANCELLED", entityId: order.id } }), 1);
  // Refund policy is undecided: quota and money stay as they were.
  assert.equal((await db.capacityUsage.findFirstOrThrow({ where: { dimension: "SCHEDULE", refId: schedule.id } })).sold, 1);
  assert.equal((await db.schedule.findUniqueOrThrow({ where: { id: schedule.id } })).sold, 1);
  assert.equal((await cancellationInfo(db, order.orderNumber)).eligible, false);
});

test("dashboard reports today's revenue, tickets, check-ins, and ledger-based upcoming capacity", async () => {
  const far = await scheduleAt(new Date(Date.now() + 3 * 86_400_000), "10:00");
  const paid = await paidOrder(far.id);
  const today = await scheduleAt(new Date(), "23:59");
  const todayOrder = await paidOrder(today.id);
  const ticket = await db.ticket.findFirstOrThrow({ where: { orderId: todayOrder.id } });
  await checkInTicket(db, staffId, ticket.code, new Date());

  const data = await dashboardData(db);
  assert.equal(data.ordersToday, 2);
  assert.equal(data.revenueToday, 150000);
  assert.equal(data.checkIns.today, 1);
  assert.equal(data.checkIns.offlineToday, 0);
  assert.equal(data.tickets.usedToday, 1);
  assert.equal(data.tickets.issuedToday, 2);
  // The checked-in ticket is USED, so only one ticket remains active overall.
  assert.equal(data.tickets.issuedOverall, 1);
  assert.equal(data.tickets.usedOverall, 1);
  const upcoming = new Map(data.upcoming.map(session => [session.id, session]));
  assert.equal(upcoming.get(far.id)?.booked, 1);
  assert.equal(upcoming.get(far.id)?.available, 9);
  assert.equal(upcoming.get(today.id)?.booked, 1);
  assert.equal(data.totals.counts.PAID, 2);
  assert.equal(data.totals.paidTotal, 150000);
  assert.ok((await db.order.findUniqueOrThrow({ where: { id: paid.id } })).paidAt instanceof Date);
});

test("CSV export quotes separators, keeps Indonesian text, and respects the WIB range", async () => {
  const schedule = await scheduleAt(new Date(Date.now() + 3 * 86_400_000), "10:00");
  const order = await paidOrder(schedule.id, 'CV "Uji", Jakarta');
  const oldSchedule = await scheduleAt(new Date(Date.now() + 70 * 86_400_000), "12:00");
  const oldOrder = await paidOrder(oldSchedule.id);
  await db.order.update({ where: { id: oldOrder.id }, data: { createdAt: new Date(Date.now() - 60 * 86_400_000) } });

  const { csv, filename } = await ordersCsv(db);
  assert.ok(csv.startsWith("\uFEFF"));
  assert.ok(csv.includes('"CV ""Uji"", Jakarta"'));
  assert.ok(csv.includes(order.orderNumber));
  assert.ok(!csv.includes(oldOrder.orderNumber), "older orders stay outside the default 30-day window");
  assert.match(filename, /^pesanan-\d{4}-\d{2}-\d{2}-\d{4}-\d{2}-\d{2}\.csv$/);
  assert.throws(() => reportRange("2026-02-01", "2026-01-01"), isError("INVALID_DATE"));
});

test("audit trail lists actor and action filters for operational review", async () => {
  const schedule = await scheduleAt(new Date(Date.now() + 3 * 86_400_000), "10:00");
  await paidOrder(schedule.id);
  const rows = await auditTrail(db, "PAYMENT_SETTLED");
  assert.equal(rows.length, 1);
  assert.equal(rows[0].actor, "Sistem");
  assert.equal(rows[0].entityType, "Order");
  assert.equal(await auditTrail(db, "PAYMENT_REFUNDED").then(list => list.length), 0);
  const actions = await auditActions(db);
  assert.deepEqual(actions.find(item => item.action === "PAYMENT_SETTLED")?.count, 1);
});
