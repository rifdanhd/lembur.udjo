import type { CheckoutProvider } from "./orders";
import { requireSandbox } from "./config";
import { BookingError, verifyNotification } from "./security";
import { notificationSchema, providerStatusSchema, qrisChargeSchema } from "./validation";
import { applyPaymentStatus } from "./orders";
import { validQrCodeUrl } from "./payment-qr";
import type { PrismaClient } from "@prisma/client";

// Per-transaction override only for disposable local testing. Never changes the
// merchant dashboard, and refuses any shared database or non-HTTPS receiver.
export function sandboxNotificationOverride() {
  const value = process.env.TICKETING_SANDBOX_NOTIFICATION_URL;
  if (!value) return undefined;
  const urls = [process.env.DATABASE_URL, process.env.POSTGRES_URL, process.env.DATABASE_URL_UNPOOLED].filter(Boolean);
  const local = urls.length > 0 && urls.every(value => {
    const url = new URL(value!);
    return url.hostname === "127.0.0.1" && url.pathname === "/ticketing_midtrans_e2e";
  });
  const receiver = new URL(value);
  if (process.env.TICKETING_ISOLATED_SANDBOX_TEST !== "true" || !local
    || receiver.protocol !== "https:" || receiver.username || receiver.password || receiver.port
    || receiver.search || receiver.hash || !receiver.pathname.endsWith("/api/ticketing/webhook")) throw new BookingError("CONFIGURATION_INVALID", 503);
  return receiver.toString();
}

export function midtransProvider(): CheckoutProvider {
  const { key } = requireSandbox();
  const headers = { Authorization: `Basic ${Buffer.from(`${key}:`).toString("base64")}`, "Content-Type": "application/json", Accept: "application/json" };
  return {
    async create(order, customer) {
      const notification = sandboxNotificationOverride();
      const itemsTotal = order.items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
      const serviceFee = order.totalAmount - itemsTotal;
      const itemDetails = [
        ...order.items.map((item) => ({
          id: item.productId,
          name: item.productName.slice(0, 50),
          price: item.unitPrice,
          quantity: item.quantity,
        })),
        ...(serviceFee > 0 ? [{ id: "service-fee", name: "Biaya Layanan", price: serviceFee, quantity: 1 }] : []),
      ];

      const response = await fetch("https://api.sandbox.midtrans.com/v2/charge", {
        method: "POST", headers: { ...headers, ...(notification ? { "X-Override-Notification": notification } : {}) }, redirect: "error", signal: AbortSignal.timeout(10_000), cache: "no-store",
        body: JSON.stringify({
          payment_type: "qris",
          transaction_details: { order_id: order.orderNumber, gross_amount: order.totalAmount },
          item_details: itemDetails,
          customer_details: { first_name: customer.name, email: customer.email, phone: customer.whatsapp },
          qris: { acquirer: "gopay" },
          expiry: { start_time: `${new Date(order.expiresAt.getTime() - 900_000).toISOString().slice(0, 19).replace("T", " ")} +0000`, unit: "minutes", duration: 15 },
        }),
      });
      if (!response.ok) {
        console.error("Midtrans charge error:", response.status);
        throw new BookingError("GATEWAY_UNAVAILABLE", 502);
      }
      const parsed = qrisChargeSchema.safeParse(await response.json().catch(() => null));
      if (!parsed.success || parsed.data.order_id !== order.orderNumber
        || Number(parsed.data.gross_amount) !== order.totalAmount || parsed.data.transaction_status !== "pending") {
        throw new BookingError("GATEWAY_UNAVAILABLE", 502);
      }
      const qrAction = parsed.data.actions?.find((action) => action.name === "generate-qr-code");
      const qrCodeUrl = qrAction?.url && validQrCodeUrl(qrAction.url) ? qrAction.url : undefined;
      if (!parsed.data.qr_string && !qrCodeUrl) throw new BookingError("GATEWAY_UNAVAILABLE", 502);
      return { qrString: parsed.data.qr_string, qrCodeUrl, providerPaymentId: parsed.data.transaction_id, rawResponse: parsed.data };
    },
    async status(orderNumber) {
      const response = await fetch(`https://api.sandbox.midtrans.com/v2/${encodeURIComponent(orderNumber)}/status`, {
        headers, redirect: "error", signal: AbortSignal.timeout(10_000), cache: "no-store",
      });
      const data = await response.json();
      if (data.status_code === "404") return null; // No Core API transaction exists yet.
      if (!response.ok) throw new BookingError("GATEWAY_UNAVAILABLE", 502);
      const parsed = providerStatusSchema.safeParse(data);
      if (!parsed.success || parsed.data.order_id !== orderNumber) throw new BookingError("GATEWAY_UNAVAILABLE", 502);
      return parsed.data;
    },
  };
}

export async function processNotification(db: PrismaClient, body: unknown, serverKey: string, provider: CheckoutProvider) {
  const parsed = notificationSchema.safeParse(body);
  if (!parsed.success) throw new BookingError("INVALID_INPUT");
  verifyNotification(parsed.data, serverKey);
  const exists = await db.order.findUnique({ where: { orderNumber: parsed.data.order_id }, select: { totalAmount: true } });
  if (!exists) throw new BookingError("NOT_FOUND", 404);
  if (Number(parsed.data.gross_amount) !== exists.totalAmount) throw new BookingError("AMOUNT_MISMATCH", 409);
  // The signature doesn't cover transaction_status. Fetch authoritative status
  // so a captured valid signature cannot be changed to forge a paid order.
  const status = await provider.status(parsed.data.order_id);
  if (!status) throw new BookingError("GATEWAY_UNAVAILABLE", 502);
  await applyPaymentStatus(db, status);
}
