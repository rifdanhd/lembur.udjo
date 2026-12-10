import { after, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { reserveOrder, applyPaymentStatus } from "../lib/ticketing/orders";
import { BookingError } from "../lib/ticketing/security";
import type { CheckoutInput, ProviderStatus } from "../lib/ticketing/validation";
import { checkInTicket, wristbandLookup } from "../lib/ticketing/tickets";
import { createOfflineAssignment, offlineManifest, revokeOfflineAssignment, syncOfflineCheckIns } from "../lib/ticketing/offline-checkin";
import { checkInHistory } from "../lib/ticketing/check-in-history";
import { jakartaDate } from "../lib/ticketing/availability";
import { requireSandboxSimulationOperator } from "../lib/ticketing/sandbox-test-access";
import { digest } from "../lib/ticketing/security";
import { createSessionToken } from "../lib/crm/auth";

const url = process.env.TICKETING_TEST_DATABASE_URL;
if (!url || new URL(url).hostname !== "127.0.0.1" || new URL(url).pathname !== "/ticketing_phase2_test") throw new Error("Run node scripts/test-ticketing.mjs. Tests may only use the disposable local database.");
const db = new PrismaClient({ datasourceUrl: url });
after(async () => {
  // Leave no rows behind: other suites reset their own tables but share this database.
  await db.$transaction([db.offlineCheckIn.deleteMany(), db.offlineAssignment.deleteMany(), db.wristband.deleteMany()]);
  await db.$disconnect();
});

let productId: string;
let scheduleId: string;
let staffId: string;
let adminId: string;

beforeEach(async () => {
  await db.$transaction([
    db.emailDelivery.deleteMany(), db.checkIn.deleteMany(), db.wristband.deleteMany(),
    db.offlineCheckIn.deleteMany(), db.offlineAssignment.deleteMany(), db.ticket.deleteMany(),
    db.payment.deleteMany(), db.orderItem.deleteMany(), db.order.deleteMany(), db.passwordReset.deleteMany(),
    db.oAuthAttempt.deleteMany(), db.staffSession.deleteMany(), db.user.deleteMany(), db.visitorSession.deleteMany(),
    db.visitorAccount.deleteMany(), db.customer.deleteMany(), db.productSchedule.deleteMany(), db.product.deleteMany(),
    db.bookingCategory.deleteMany(), db.schedule.deleteMany(), db.auditLog.deleteMany(), db.rateLimit.deleteMany(),
  ]);
  const product = await db.product.create({ data: { name: "Tiket Gate", slug: "gate-test", type: "ADULT", price: 75000 } });
  // Orders only accept a session that has not started, so the gate suite uses
  // the last session of today (WIB) and checks in on the same calendar day.
  const schedule = await db.schedule.create({ data: { date: new Date(`${jakartaDate()}T00:00:00Z`), session: "23:59", capacity: 20 } });
  const staff = await db.user.create({ data: { name: "Petugas Gate", email: "gate@example.test", role: "STAFF", active: true } });
  const admin = await db.user.create({ data: { name: "Admin Gate", email: "gate-admin@example.test", role: "ADMIN", active: true } });
  productId = product.id; scheduleId = schedule.id; staffId = staff.id; adminId = admin.id;
});

function status(order: { orderNumber: string; totalAmount: number }): ProviderStatus {
  return { order_id: order.orderNumber, gross_amount: `${order.totalAmount}.00`, transaction_id: randomUUID(), status_code: "200", transaction_status: "settlement", fraud_status: "accept", currency: "IDR" };
}

async function paidTickets(quantity = 1, schedule = scheduleId) {
  const data: CheckoutInput = {
    requestKey: randomUUID(), scheduleId: schedule,
    items: [{ productId, quantity }],
    customer: { name: "Tamu Gate", email: `${randomUUID()}@example.test`, whatsapp: "081234567890" }, consent: true,
  };
  const order = await reserveOrder(db, data);
  await applyPaymentStatus(db, status(order));
  const tickets = await db.ticket.findMany({ where: { orderId: order.id }, orderBy: { code: "asc" } });
  return { order, tickets };
}

const isError = (code: string) => (error: unknown) => error instanceof BookingError && error.code === code;
const actor = () => ({ id: staffId, role: "STAFF" });
const wristband = (hex: string) => `LUB-${hex.padEnd(16, "0").slice(0, 16)}`;

test("sandbox ticket cannot be admitted by an ordinary gate, even when paid", async () => {
  const { order, tickets } = await paidTickets(1);
  const gateFlag = process.env.TICKETING_SANDBOX_GATE_TEST_ENABLED;
  delete process.env.TICKETING_SANDBOX_GATE_TEST_ENABLED;
  try {
    await assert.rejects(checkInTicket(db, staffId, tickets[0].code), isError("TEST_TICKET"));
  } finally {
    if (gateFlag === undefined) delete process.env.TICKETING_SANDBOX_GATE_TEST_ENABLED;
    else process.env.TICKETING_SANDBOX_GATE_TEST_ENABLED = gateFlag;
  }
  await db.order.update({ where: { id: order.id }, data: { isSandbox: true } });
  await db.ticket.update({ where: { id: tickets[0].id }, data: { isSandbox: true } });
  assert.equal(await db.checkIn.count(), 0);
  assert.equal((await db.ticket.findUniqueOrThrow({ where: { id: tickets[0].id } })).status, "ISSUED");
  const previous = { ...process.env };
  try {
    Object.assign(process.env, {
      TICKETING_SANDBOX_GATE_TEST_ENABLED: "true", TICKETING_SANDBOX_ENABLED: "true",
      MIDTRANS_IS_PRODUCTION: "false", MIDTRANS_SERVER_KEY: "SB-Mid-server-unit-test-key-123456789",
      TICKETING_SECRET: "unit-test-secret-12345678901234567890",
    });
    assert.equal((await checkInTicket(db, staffId, tickets[0].code)).sandbox, true);
  } finally { process.env = previous; }
});

test("simulation requires isolated local environment and ticket ADMIN session", async () => {
  const previous = { ...process.env };
  try {
    Object.assign(process.env, {
      TICKETING_SIMULATION_ENABLED: "true", TICKETING_SANDBOX_ENABLED: "true",
      MIDTRANS_IS_PRODUCTION: "false", MIDTRANS_SERVER_KEY: "SB-Mid-server-unit-test-key-123456789",
      TICKETING_SECRET: "unit-test-secret-12345678901234567890", CRM_SECRET: "crm-test-secret",
    });
    await assert.rejects(requireSandboxSimulationOperator(db, createSessionToken()), isError("STAFF_REQUIRED"));
    const token = "a".repeat(64);
    await db.staffSession.create({ data: { tokenHash: digest(token), userId: staffId, expiresAt: new Date(Date.now() + 3600000) } });
    await assert.rejects(requireSandboxSimulationOperator(db, token), isError("STAFF_REQUIRED"));
    await db.staffSession.update({ where: { tokenHash: digest(token) }, data: { userId: adminId } });
    assert.equal((await requireSandboxSimulationOperator(db, token)).id, adminId);
    Object.assign(process.env, { NODE_ENV: "production" });
    await assert.rejects(requireSandboxSimulationOperator(db, token), isError("NOT_FOUND"));
  } finally { process.env = previous; }
});

test("check-in issues exactly one unique wristband; a second scan is rejected", async () => {
  const { tickets } = await paidTickets(1);
  const first = await checkInTicket(db, staffId, tickets[0].code);
  assert.match(first.wristband, /^LUB-[a-f0-9]{16}$/);
  assert.equal(await db.wristband.count(), 1);
  await assert.rejects(checkInTicket(db, staffId, tickets[0].code), isError("TICKET_USED"));
  assert.equal(await db.wristband.count(), 1);
  assert.equal(await db.checkIn.count(), 1);
  const history = await checkInHistory(db);
  assert.equal(history[0].wristband, first.wristband);
});

test("pre-printed wristband is recorded once; reusing stock on another ticket rolls back", async () => {
  const { tickets } = await paidTickets(2);
  const code = wristband("0123456789abcdef");
  assert.equal((await checkInTicket(db, staffId, tickets[0].code, new Date(), { wristband: code.toUpperCase() })).wristband, code);
  await assert.rejects(checkInTicket(db, staffId, tickets[1].code, new Date(), { wristband: code }), isError("WRISTBAND_DUPLICATE"));
  assert.equal((await db.ticket.findUniqueOrThrow({ where: { id: tickets[1].id } })).status, "ISSUED");
  assert.equal(await db.checkIn.count(), 1);
  assert.equal(await db.wristband.count(), 1);
});

test("wristband gate lookup is read-only and unknown codes are refused", async () => {
  const { order, tickets } = await paidTickets(1);
  const { wristband: code } = await checkInTicket(db, staffId, tickets[0].code);
  const lookup = await wristbandLookup(db, code);
  assert.equal(lookup.ticket, tickets[0].code);
  assert.equal(lookup.orderNumber, order.orderNumber);
  assert.equal(lookup.ticketStatus, "USED");
  assert.equal(lookup.staff, "Petugas Gate");
  await assert.rejects(wristbandLookup(db, wristband("ffffffffffffffff")), isError("WRISTBAND_INVALID"));
  assert.equal(await db.checkIn.count(), 1);
});

test("offline assignment binds one device and refuses a second device", async () => {
  const { tickets } = await paidTickets(1);
  const assignment = await createOfflineAssignment(db, adminId, { label: "Gate utama", scheduleId, staffId });
  const manifest = await offlineManifest(db, actor(), assignment.token, "gate-deviceA");
  assert.equal(manifest.tickets.length, 1);
  assert.equal(manifest.tickets[0].code, tickets[0].code);
  assert.equal(manifest.deviceId, "gate-deviceA");
  await assert.rejects(offlineManifest(db, actor(), assignment.token, "gate-deviceB"), isError("DEVICE_MISMATCH"));
  await assert.rejects(syncOfflineCheckIns(db, actor(), assignment.token, "gate-deviceB", [{ clientEventId: randomUUID(), code: tickets[0].code, checkedAt: new Date().toISOString() }]), isError("DEVICE_MISMATCH"));
  assert.equal(await db.checkIn.count(), 0);
});

test("offline sync is idempotent under concurrent replay and issues the wristband once", async () => {
  const { tickets } = await paidTickets(1);
  const assignment = await createOfflineAssignment(db, adminId, { label: "Gate replay", scheduleId, staffId });
  await offlineManifest(db, actor(), assignment.token, "gate-deviceA");
  const event = { clientEventId: randomUUID(), code: tickets[0].code, checkedAt: new Date().toISOString(), wristband: wristband("abcdefabcdefabcd") };
  const runs = await Promise.all(Array.from({ length: 3 }, () => syncOfflineCheckIns(db, actor(), assignment.token, "gate-deviceA", [event])));
  const results = runs.flatMap(run => run.results);
  assert.equal(results.filter(result => result.result === "APPLIED").length, results.length);
  assert.equal(await db.checkIn.count(), 1);
  assert.equal(await db.wristband.count({ where: { code: event.wristband } }), 1);
  assert.equal((await db.ticket.findUniqueOrThrow({ where: { id: tickets[0].id } })).status, "USED");
  assert.equal(await db.auditLog.count({ where: { action: "TICKET_CHECKED_IN_OFFLINE" } }), 1);
});

test("offline sync rejects tickets outside the assignment session or after expiry", async () => {
  const other = await db.schedule.create({ data: { date: new Date(`${jakartaDate()}T00:00:00Z`), session: "23:58", capacity: 5 } });
  const { tickets: elsewhere } = await paidTickets(1, other.id);
  const assignment = await createOfflineAssignment(db, adminId, { label: "Gate sesi", scheduleId, staffId });
  await offlineManifest(db, actor(), assignment.token, "gate-deviceA");
  const rejected = await syncOfflineCheckIns(db, actor(), assignment.token, "gate-deviceA", [{ clientEventId: randomUUID(), code: elsewhere[0].code, checkedAt: new Date().toISOString() }]);
  assert.equal(rejected.results[0].result, "REJECTED");
  assert.equal(rejected.results[0].reason, "TICKET_DATE");
  assert.equal(await db.checkIn.count(), 0);
  await revokeOfflineAssignment(db, assignment.id);
  await assert.rejects(offlineManifest(db, actor(), assignment.token, "gate-deviceA"), isError("ASSIGNMENT_INVALID"));
  const expired = await createOfflineAssignment(db, adminId, { label: "Gate kedaluwarsa", scheduleId, staffId });
  await db.offlineAssignment.update({ where: { id: expired.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
  await assert.rejects(offlineManifest(db, actor(), expired.token, "gate-deviceC"), isError("OFFLINE_EXPIRED"));
});

test("only the assigned staff may download or sync an offline assignment", async () => {
  await paidTickets(1);
  const assignment = await createOfflineAssignment(db, adminId, { label: "Gate petugas", scheduleId, staffId });
  const other = await db.user.create({ data: { name: "Petugas Lain", email: "other-gate@example.test", role: "STAFF", active: true } });
  await assert.rejects(offlineManifest(db, { id: other.id, role: "STAFF" }, assignment.token, "gate-deviceA"), isError("OFFLINE_FORBIDDEN"));
  // Admins may inspect the assignment without changing the binding owner.
  assert.equal((await offlineManifest(db, { id: adminId, role: "ADMIN" }, assignment.token, "gate-deviceA")).tickets.length, 1);
});
