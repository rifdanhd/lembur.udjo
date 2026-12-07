import { after, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { getCart, setCartLine, removeCartLine, expireCarts } from "../lib/ticketing/carts";
import { reserveOrder, expireOrder } from "../lib/ticketing/orders";
import { BookingError, digest } from "../lib/ticketing/security";
import type { CheckoutInput } from "../lib/ticketing/validation";

const url = process.env.TICKETING_TEST_DATABASE_URL;
if (!url || new URL(url).hostname !== "127.0.0.1" || new URL(url).pathname !== "/ticketing_phase2_test") throw new Error("Run node scripts/test-ticketing.mjs. Tests may only use the disposable local database.");
const db = new PrismaClient({ datasourceUrl: url });
const isError = (code: string) => (error: unknown) => error instanceof BookingError && error.code === code;
const token = () => randomBytes(32).toString("hex");
let productId: string;
let scheduleId: string;
let day: string;

beforeEach(async () => {
  await db.$transaction([db.cartItem.deleteMany(), db.cart.deleteMany(), db.emailDelivery.deleteMany(), db.checkIn.deleteMany(), db.ticket.deleteMany(), db.payment.deleteMany(), db.orderItem.deleteMany(), db.order.deleteMany(), db.visitorSession.deleteMany(), db.visitorAccount.deleteMany(), db.customer.deleteMany(), db.productSchedule.deleteMany(), db.product.deleteMany(), db.bookingCategory.deleteMany(), db.schedule.deleteMany(), db.capacityUsage.deleteMany(), db.auditLog.deleteMany(), db.rateLimit.deleteMany()]);
  const product = await db.product.create({ data: { name: "Tiket Keranjang", slug: `cart-${randomUUID().slice(0, 8)}`, type: "ADULT", price: 75000 } });
  const schedule = await db.schedule.create({ data: { date: new Date(Date.now() + 86_400_000), session: "13:00", capacity: 5 } });
  productId = product.id;
  scheduleId = schedule.id;
  day = schedule.date.toISOString().slice(0, 10);
});
after(async () => { await db.$disconnect(); });

function checkout(quantity = 1): CheckoutInput {
  return { requestKey: randomUUID(), scheduleId, items: [{ productId, quantity }], customer: { name: "Pembeli Keranjang", email: `${randomUUID()}@example.test`, whatsapp: "081234567890" }, consent: true };
}
function usage(dimension: "SCHEDULE" | "PRODUCT", refId: string) {
  return db.capacityUsage.findUnique({ where: { day_dimension_refId: { day, dimension, refId } } });
}

test("adding an item holds capacity immediately and reloading does not extend the window", async () => {
  const key = token();
  const first = await setCartLine(db, key, { category: "kunjungan", productId, scheduleId, quantity: 2 });
  assert.equal(first.count, 2);
  assert.equal(await db.order.count(), 0);
  assert.equal((await usage("SCHEDULE", scheduleId))?.reserved, 2);
  assert.equal((await usage("PRODUCT", productId))?.reserved, 2);
  const reloaded = await getCart(db, key);
  assert.equal(reloaded.expiresAt, first.expiresAt);
  assert.equal(reloaded.count, 2);
  assert.equal((await usage("SCHEDULE", scheduleId))?.reserved, 2);
});

test("changing quantity swaps the hold atomically and removing releases it", async () => {
  const key = token();
  await setCartLine(db, key, { category: "kunjungan", productId, scheduleId, quantity: 1 });
  await setCartLine(db, key, { category: "kunjungan", productId, scheduleId, quantity: 4, mode: "set" });
  assert.equal((await usage("SCHEDULE", scheduleId))?.reserved, 4);
  await setCartLine(db, key, { category: "kunjungan", productId, scheduleId, quantity: 0, mode: "set" });
  assert.equal((await usage("SCHEDULE", scheduleId))?.reserved ?? 0, 0);
  assert.equal((await getCart(db, key)).count, 0);
});

test("the last seat cannot be held by two carts; releasing one lets the other in", async () => {
  const small = await db.schedule.create({ data: { date: new Date(Date.now() + 2 * 86_400_000), session: "09:00", capacity: 1 } });
  const smallDay = small.date.toISOString().slice(0, 10);
  const firstToken = token(); const secondToken = token();
  await setCartLine(db, firstToken, { category: "kunjungan", productId, scheduleId: small.id, quantity: 1 });
  await assert.rejects(setCartLine(db, secondToken, { category: "kunjungan", productId, scheduleId: small.id, quantity: 1 }), isError("QUOTA_FULL"));
  await removeCartLine(db, firstToken, `kunjungan:${productId}:${smallDay}:${small.id}`);
  const admitted = await setCartLine(db, secondToken, { category: "kunjungan", productId, scheduleId: small.id, quantity: 1 });
  assert.equal(admitted.count, 1);
});

test("an expired cart releases its holds and reads as empty", async () => {
  const key = token();
  const cart = await setCartLine(db, key, { category: "kunjungan", productId, scheduleId, quantity: 2 });
  assert.equal(cart.count, 2);
  await db.cart.updateMany({ where: { tokenHash: digest(`cart:${key}`) }, data: { expiresAt: new Date(Date.now() - 1000) } });
  const expired = await getCart(db, key);
  assert.equal(expired.count, 0);
  assert.equal((await usage("SCHEDULE", scheduleId))?.reserved ?? 0, 0);
});

test("scheduled cleanup also expires carts", async () => {
  const key = token();
  await setCartLine(db, key, { category: "kunjungan", productId, scheduleId, quantity: 2 });
  await db.cart.updateMany({ where: { tokenHash: digest(`cart:${key}`) }, data: { expiresAt: new Date(Date.now() - 1000) } });
  await expireCarts(db);
  assert.equal(await db.cart.count(), 0);
  assert.equal((await usage("SCHEDULE", scheduleId))?.reserved ?? 0, 0);
});

test("a cart bound to one visitor cannot be read or ordered by another", async () => {
  const visitors = await db.visitorAccount.createManyAndReturn({ data: [
    { name: "Pemilik", email: `${randomUUID()}@example.test` },
    { name: "Penyusup", email: `${randomUUID()}@example.test` },
  ] });
  const key = token();
  await setCartLine(db, key, { category: "kunjungan", productId, scheduleId, quantity: 1 }, visitors[0].id);
  await assert.rejects(getCart(db, key, visitors[1].id), isError("CART_FORBIDDEN"));
  await assert.rejects(reserveOrder(db, checkout(), new Date(), visitors[1].id, key), isError("CART_FORBIDDEN"));
  assert.equal(await db.order.count(), 0);
});

test("creating an order consumes the cart hold, and expiry releases it", async () => {
  const key = token();
  await setCartLine(db, key, { category: "kunjungan", productId, scheduleId, quantity: 2 });
  const order = await reserveOrder(db, checkout(2), new Date(), undefined, key);
  assert.equal(await db.cart.count(), 0);
  assert.equal((await usage("SCHEDULE", scheduleId))?.reserved, 2);
  assert.equal((await db.schedule.findUniqueOrThrow({ where: { id: scheduleId } })).reserved, 2);
  await expireOrder(db, order.orderNumber, new Date(Date.now() + 16 * 60_000));
  assert.equal((await usage("SCHEDULE", scheduleId))?.reserved ?? 0, 0);
  assert.equal((await db.schedule.findUniqueOrThrow({ where: { id: scheduleId } })).reserved, 0);
});
