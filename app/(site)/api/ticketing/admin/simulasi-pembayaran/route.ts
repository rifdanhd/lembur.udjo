import { NextRequest } from "next/server";
import { cookies } from "next/headers";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { verifySessionToken } from "@/lib/crm/auth";
import { ticketingDb } from "@/lib/ticketing/db";
import { sandboxConfig } from "@/lib/ticketing/config";
import { applyPaymentStatus, rateLimit } from "@/lib/ticketing/orders";
import { BookingError, boundedJson, requireSameOrigin } from "@/lib/ticketing/security";
import { failure, json } from "@/lib/ticketing/http";
import type { ProviderStatus } from "@/lib/ticketing/validation";

const schema = z.object({
  orderNumber: z.string().regex(/^LU-[a-f0-9]{24}$/),
  transaction_status: z.enum(["settlement", "deny", "cancel", "expire", "failure", "pending"]),
});

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    // Hanya aktif saat sandbox aktif.
    if (!sandboxConfig()) throw new BookingError("NOT_FOUND", 404);

    // Same-origin dan pembatasan laju (konsisten dengan endpoint admin lain).
    requireSameOrigin(request);
    const db = ticketingDb();
    await rateLimit(db, "simulasi-pembayaran", "shared", 10);

    // Hanya staf yang login CRM.
    const token = (await cookies()).get("crm_session")?.value || "";
    if (!verifySessionToken(token)) throw new BookingError("NOT_FOUND", 404);

    const parsed = schema.safeParse(await boundedJson(request));
    if (!parsed.success) throw new BookingError("INVALID_INPUT");

    const order = await db.order.findUnique({
      where: { orderNumber: parsed.data.orderNumber },
      include: { payments: true },
    });
    if (!order || !order.isSandbox) throw new BookingError("NOT_FOUND", 404);

    const payment = order.payments.find((p) => p.provider === "midtrans-sandbox");
    if (!payment) throw new BookingError("NOT_FOUND", 404);

    const status: ProviderStatus = {
      order_id: order.orderNumber,
      transaction_id: `sim-${randomBytes(8).toString("hex")}`,
      status_code: "200",
      gross_amount: `${order.totalAmount}.00`,
      transaction_status: parsed.data.transaction_status,
      fraud_status: "accept",
      currency: "IDR",
    };

    await applyPaymentStatus(db, status);

    await db.auditLog.create({
      data: {
        action: "SANDBOX_PAYMENT_SIMULATED",
        entityType: "Order",
        entityId: order.id,
        metadata: { orderNumber: order.orderNumber, transaction_status: parsed.data.transaction_status },
      },
    });

    return json({ ok: true, orderNumber: order.orderNumber, status: parsed.data.transaction_status });
  } catch (error) { return failure(error); }
}
