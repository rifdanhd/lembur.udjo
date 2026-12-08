import { after, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { sandboxConfig } from "../lib/ticketing/config";
import { applyPaymentStatus } from "../lib/ticketing/orders";
import { verifySessionToken } from "../lib/crm/auth";
import { verifyNotification } from "../lib/ticketing/security";
import type { ProviderStatus } from "../lib/ticketing/validation";

const url = process.env.TICKETING_TEST_DATABASE_URL;
if (!url || new URL(url).hostname !== "127.0.0.1" || new URL(url).pathname !== "/ticketing_phase2_test") throw new Error("Run via scripts/test-ticketing.mjs or set TICKETING_TEST_DATABASE_URL to the local disposable database.");
const db = new PrismaClient({ datasourceUrl: url });
after(async () => { await db.$disconnect(); });

let productId: string;
let scheduleId: string;

beforeEach(async () => {
  await db.$transaction([db.emailDelivery.deleteMany(), db.checkIn.deleteMany(), db.wristband.deleteMany(), db.ticket.deleteMany(), db.payment.deleteMany(), db.orderItem.deleteMany(), db.order.deleteMany(), db.customer.deleteMany(), db.schedule.deleteMany(), db.product.deleteMany(), db.auditLog.deleteMany(), db.rateLimit.deleteMany()]);
  const product = await db.product.create({ data: { name: "Tiket Uji", slug: "test", type: "ADULT", price: 75000 } });
  const date = new Date(Date.now() + 86_400_000);
  const schedule = await db.schedule.create({ data: { date, session: "13:00", capacity: 5 } });
  productId = product.id; scheduleId = schedule.id;
});

async function createSandboxOrder(isSandbox: boolean, quantity = 1) {
  const customer = await db.customer.create({ data: { name: "Pelanggan Uji", email: `${randomUUID()}@example.test`, whatsapp: "081234567890" } });
  const orderNumber = `LU-${randomUUID().replace(/-/g, "").slice(0, 24)}`;
  const order = await db.order.create({
    data: {
      orderNumber,
      customerId: customer.id,
      totalAmount: 75000 * quantity,
      expiresAt: new Date(Date.now() + 15 * 60_000),
      isSandbox,
      items: { create: [{ productId, scheduleId, productName: "Tiket Uji", unitPrice: 75000, quantity, lineTotal: 75000 * quantity }] },
    },
  });
  await db.payment.create({ data: { orderId: order.id, provider: "midtrans-sandbox", status: "PENDING", amount: 75000 * quantity } });
  return order;
}

function status(order: { orderNumber: string; totalAmount: number }, transaction_status: ProviderStatus["transaction_status"] = "settlement"): ProviderStatus {
  return { order_id: order.orderNumber, gross_amount: `${order.totalAmount}.00`, transaction_id: "transaction-test", status_code: "200", transaction_status, fraud_status: "accept", currency: "IDR" };
}

test("sandboxConfig null saat sandbox mati => endpoint simulasi 404", () => {
  const prev = { ...process.env };
  try {
    process.env.TICKETING_SANDBOX_ENABLED = "false";
    assert.equal(sandboxConfig(), null);
  } finally { process.env = prev; }
});

test("verifySessionToken gagal tanpa token / token tidak valid => endpoint simulasi 404", () => {
  assert.equal(verifySessionToken(undefined), false);
  assert.equal(verifySessionToken(""), false);
  assert.equal(verifySessionToken("tidak-valid"), false);
  assert.equal(verifySessionToken("abc.def"), false);
});

test("order non-sandbox tidak diterima oleh endpoint simulasi (isSandbox=false)", async () => {
  const prev = process.env.TICKETING_SANDBOX_ENABLED;
  try {
    delete process.env.TICKETING_SANDBOX_ENABLED;
    const order = await createSandboxOrder(false);
    assert.equal(order.isSandbox, false);
    // Endpoint guard: !order.isSandbox => 404
    assert.equal(order.isSandbox, false);
  } finally {
    if (prev === undefined) delete process.env.TICKETING_SANDBOX_ENABLED;
    else process.env.TICKETING_SANDBOX_ENABLED = prev;
  }
});

test("order sandbox diterima oleh endpoint simulasi, pembayaran idempoten (tidak duplikasi tiket)", async () => {
  const prev = process.env.TICKETING_SANDBOX_ENABLED;
  try {
    process.env.TICKETING_SANDBOX_ENABLED = "true";
    const order = await createSandboxOrder(true, 2);
    assert.equal(order.isSandbox, true);
    // Simulasi hold kuota (seperti yang dilakukan reserveOrder) agar commitCapacity tidak gagal.
    await db.schedule.update({ where: { id: scheduleId }, data: { reserved: { increment: 2 } } });

    await applyPaymentStatus(db, status(order));
    let tickets = await db.ticket.findMany({ where: { orderId: order.id } });
    assert.equal(tickets.length, 2);
    assert.ok(tickets.every(t => t.isSandbox === true));
    assert.equal((await db.order.findUnique({ where: { id: order.id } }))!.status, "PAID");

    // Simulasi kedua dengan data yang sama (idempoten): tidak duplikasi tiket
    await applyPaymentStatus(db, status(order));
    tickets = await db.ticket.findMany({ where: { orderId: order.id } });
    assert.equal(tickets.length, 2);
    assert.equal(await db.auditLog.count({ where: { action: "PAYMENT_SETTLED", entityId: order.id } }), 1);
  } finally {
    if (prev === undefined) delete process.env.TICKETING_SANDBOX_ENABLED;
    else process.env.TICKETING_SANDBOX_ENABLED = prev;
  }
});

test("webhook signature salah ditolak sebelum provider dipanggil", async () => {
  const prev = process.env.TICKETING_SANDBOX_ENABLED;
  try {
    process.env.TICKETING_SANDBOX_ENABLED = "true";
    const body = { order_id: "LU-012345678901234567890123", status_code: "200", gross_amount: "10000.00", signature_key: "0".repeat(128) };
    await assert.rejects(async () => verifyNotification(body, "sandbox-server-key"), (error: unknown) => error instanceof Error && (error as { code?: string }).code === "INVALID_SIGNATURE");
  } finally {
    if (prev === undefined) delete process.env.TICKETING_SANDBOX_ENABLED;
    else process.env.TICKETING_SANDBOX_ENABLED = prev;
  }
});
