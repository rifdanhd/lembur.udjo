import { after, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { PrismaClient, CapacityDimension, VisitType } from "@prisma/client";
import { reserveCapacity, releaseCapacity, assertBookingDate } from "../lib/ticketing/capacity";
import { saveCapacity } from "../lib/ticketing/capacity-admin";
import { assertLocalAuthDatabase } from "../lib/ticketing/local-config";
import { BookingError } from "../lib/ticketing/security";

assertLocalAuthDatabase();
const db = new PrismaClient();
const suffix = randomUUID().slice(0, 8);
const startedAt = new Date();
const productIds: string[] = [];
const scheduleIds: string[] = [];
const days: string[] = [];
const day = new Date(Date.now() + (500 + Math.floor(Math.random() * 200)) * 86_400_000).toISOString().slice(0, 10);
days.push(day, "*");
const dateValue = (value: string) => new Date(`${value}T00:00:00Z`);
const isError = (code: string) => (error: unknown) => error instanceof BookingError && error.code === code;

async function product(label: string, extra: Record<string, unknown> = {}) {
  const row = await db.product.create({ data: { name: `${label}-${suffix}`, slug: `${label}-${suffix}-${randomUUID().slice(0, 6)}`, type: "ADULT", ticketClass: "MASUK", price: 1000, ...extra } });
  productIds.push(row.id);
  return row;
}
async function limit(dimension: CapacityDimension, refId: string, capacity: number, when = day) {
  await db.capacityLimit.create({ data: { day: when, dimension, refId, capacity } });
}
const reserve = (items: { productId: string; quantity: number }[], extra: Record<string, unknown> = {}) => reserveCapacity(db, { day, items, ...extra });

after(async () => {
  await db.capacityUsage.deleteMany({ where: { day: { in: days } } });
  await db.capacityLimit.deleteMany({ where: { day: { in: days } } });
  await db.closedDate.deleteMany({ where: { date: { in: [dateValue(day)] } } });
  await db.schedule.deleteMany({ where: { id: { in: scheduleIds } } });
  await db.bundleItem.deleteMany({ where: { bundleId: { in: productIds } } });
  await db.auditLog.deleteMany({ where: { createdAt: { gte: startedAt }, action: { in: ["CAPACITY_LIMIT_SAVED", "CAPACITY_LIMIT_REMOVED", "CLOSED_DATE_SAVED", "CLOSED_DATE_REMOVED"] } } });
  await db.product.deleteMany({ where: { id: { in: productIds } } });
  await db.$disconnect();
});

test("past dates are rejected before any capacity is touched", async () => {
  const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
  await assert.rejects(assertBookingDate(db, yesterday), isError("DATE_PAST"));
  const row = await product("past");
  await assert.rejects(reserveCapacity(db, { day: yesterday, items: [{ productId: row.id, quantity: 1 }] }), isError("DATE_PAST"));
  assert.equal(await db.capacityUsage.count({ where: { day: yesterday } }), 0);
});

test("closed dates reject new booking capacity", async () => {
  const row = await product("closed");
  await saveCapacity(db, { action: "closed-date", day, reason: "uji tutup" });
  await assert.rejects(reserve([{ productId: row.id, quantity: 1 }]), isError("DATE_CLOSED"));
  await saveCapacity(db, { action: "closed-date-remove", day });
  await reserve([{ productId: row.id, quantity: 1 }]);
});

test("product weekday rules reject disallowed days", async () => {
  const weekday = dateValue(day).getUTCDay();
  const row = await product("weekday", { allowedWeekdays: [(weekday + 1) % 7] });
  await assert.rejects(assertBookingDate(db, day, [row]), isError("DATE_WEEKDAY_DISABLED"));
  await assert.rejects(reserve([{ productId: row.id, quantity: 1 }]), isError("DATE_WEEKDAY_DISABLED"));
});

test("atomic contention lets only one request win the last quota", async () => {
  const row = await product("contend");
  await limit("PRODUCT", row.id, 1);
  const results = await Promise.allSettled([reserve([{ productId: row.id, quantity: 1 }]), reserve([{ productId: row.id, quantity: 1 }])]);
  assert.equal(results.filter(result => result.status === "fulfilled").length, 1);
  const rejected = results.find(result => result.status === "rejected");
  assert.ok(rejected && rejected.reason instanceof BookingError && rejected.reason.code === "QUOTA_FULL");
  const usage = await db.capacityUsage.findUniqueOrThrow({ where: { day_dimension_refId: { day, dimension: "PRODUCT", refId: row.id } } });
  assert.equal(usage.reserved, 1);
});

test("a bundle whose component is exhausted fails entirely without partial holds", async () => {
  const componentA = await product("bundle-a"); const componentB = await product("bundle-b");
  await limit("PRODUCT", componentA.id, 10); await limit("PRODUCT", componentB.id, 1);
  const held = await reserve([{ productId: componentB.id, quantity: 1 }]);
  const bundle = await product("bundle", { ticketClass: "BUNDLING" });
  await db.bundleItem.createMany({ data: [{ bundleId: bundle.id, componentId: componentA.id, quantity: 1 }, { bundleId: bundle.id, componentId: componentB.id, quantity: 1 }] });
  await assert.rejects(reserve([{ productId: bundle.id, quantity: 1 }]), isError("QUOTA_FULL"));
  const usageA = await db.capacityUsage.findUnique({ where: { day_dimension_refId: { day, dimension: "PRODUCT", refId: componentA.id } } });
  assert.equal(usageA?.reserved ?? 0, 0);
  assert.equal(await db.capacityUsage.findFirst({ where: { day, dimension: "BUNDLE", refId: bundle.id } }), null);
  await releaseCapacity(db, held);
});

test("a specific-day limit overrides the recurring default; release frees quota", async () => {
  const row = await product("override");
  await limit("PRODUCT", row.id, 5, "*");
  await limit("PRODUCT", row.id, 1, day);
  await assert.rejects(reserve([{ productId: row.id, quantity: 2 }]), isError("QUOTA_FULL"));
  const held = await reserve([{ productId: row.id, quantity: 1 }]);
  await assert.rejects(reserve([{ productId: row.id, quantity: 1 }]), isError("QUOTA_FULL"));
  await releaseCapacity(db, held);
  await reserve([{ productId: row.id, quantity: 1 }]);
});

test("visit type and institution dimensions are enforced", async () => {
  const row = await product("visit");
  await limit("VISIT_TYPE", "KELUARGA", 1);
  await limit("INSTITUTION", "sekolah x", 1);
  const held = await reserve([{ productId: row.id, quantity: 1 }], { visitType: VisitType.KELUARGA, institution: "  Sekolah X " });
  await assert.rejects(reserve([{ productId: row.id, quantity: 1 }], { visitType: VisitType.KELUARGA }), isError("QUOTA_FULL"));
  await assert.rejects(reserve([{ productId: row.id, quantity: 1 }], { institution: "Sekolah X" }), isError("QUOTA_FULL"));
  await releaseCapacity(db, held);
});

test("concurrent reservations contend on every capacity dimension including the ledger schedule", async () => {
  const dimensions = ["TICKET_CLASS", "PRODUCT", "VISIT_TYPE", "INSTITUTION", "SCHEDULE"] as const;
  for (const [index, dimension] of dimensions.entries()) {
    const caseDay = new Date(Date.now() + (900 + index) * 86_400_000).toISOString().slice(0, 10);
    days.push(caseDay);
    const row = await product(`alldim-${index}`, { ticketClass: "ATRAKSI" });
    const schedule = await db.schedule.create({ data: { date: dateValue(caseDay), session: "09:00", capacity: dimension === "SCHEDULE" ? 1 : 5 } });
    scheduleIds.push(schedule.id);
    if (dimension === "TICKET_CLASS") await limit("TICKET_CLASS", "ATRAKSI", 1, caseDay);
    if (dimension === "PRODUCT") await limit("PRODUCT", row.id, 1, caseDay);
    if (dimension === "VISIT_TYPE") await limit("VISIT_TYPE", "KORPORAT", 1, caseDay);
    if (dimension === "INSTITUTION") await limit("INSTITUTION", "dimension case", 1, caseDay);
    const request = { day: caseDay, items: [{ productId: row.id, quantity: 1 }], scheduleId: schedule.id, visitType: VisitType.KORPORAT, institution: "Dimension Case" };
    const results = await Promise.allSettled(Array.from({ length: 5 }, () => reserveCapacity(db, request)));
    assert.equal(results.filter(result => result.status === "fulfilled").length, 1, `${dimension} admitted more than one request`);
    const rejected = results.filter(result => result.status === "rejected");
    assert.equal(rejected.length, 4);
    assert.ok(rejected.every(result => result.status === "rejected" && result.reason instanceof BookingError && result.reason.code === "QUOTA_FULL"));
    const refId = dimension === "TICKET_CLASS" ? "ATRAKSI" : dimension === "PRODUCT" ? row.id : dimension === "VISIT_TYPE" ? "KORPORAT" : dimension === "INSTITUTION" ? "dimension case" : schedule.id;
    const usage = await db.capacityUsage.findUniqueOrThrow({ where: { day_dimension_refId: { day: caseDay, dimension, refId } } });
    assert.equal(usage.reserved, 1, `${dimension} ledger did not record the single winner`);
  }
});

test("admin capacity changes are recorded in the audit log", async () => {
  const row = await product("audit");
  await saveCapacity(db, { action: "limit", day, dimension: "PRODUCT", refId: row.id, capacity: 3 });
  const saved = await db.auditLog.findFirst({ where: { action: "CAPACITY_LIMIT_SAVED", createdAt: { gte: startedAt } } });
  assert.ok(saved);
  await saveCapacity(db, { action: "limit-remove", day, dimension: "PRODUCT", refId: row.id });
  const removed = await db.auditLog.findFirst({ where: { action: "CAPACITY_LIMIT_REMOVED", createdAt: { gte: startedAt } } });
  assert.ok(removed);
});
