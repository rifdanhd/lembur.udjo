import { NextRequest } from "next/server";
import QRCode from "qrcode";
import { ticketingDb } from "@/lib/ticketing/db";
import { requireSandbox } from "@/lib/ticketing/config";
import { authorizeOrder, failure, limited } from "@/lib/ticketing/http";
import { paymentQr, validQrCodeUrl } from "@/lib/ticketing/payment-qr";
import { orderNumberSchema } from "@/lib/ticketing/validation";
import { BookingError } from "@/lib/ticketing/security";

export const runtime = "nodejs";

const headers = {
  "Content-Type": "image/png",
  "Content-Disposition": "inline; filename=\"qris.png\"",
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex, nofollow",
  "Referrer-Policy": "no-referrer",
};

export async function GET(request: NextRequest, context: { params: Promise<{ orderNumber: string }> }) {
  try {
    await limited(request, "order-qr", 60);
    const parsed = orderNumberSchema.safeParse((await context.params).orderNumber);
    if (!parsed.success) throw new BookingError("NOT_FOUND", 404);
    await authorizeOrder(request, parsed.data);

    const order = await ticketingDb().order.findUnique({
      where: { orderNumber: parsed.data },
      select: { status: true, payments: { select: { rawResponse: true } } },
    });
    if (!order || order.status !== "PENDING") throw new BookingError("NOT_FOUND", 404);
    const qr = paymentQr(order.payments[0]?.rawResponse);
    if (qr.qrString) {
      const png = await QRCode.toBuffer(qr.qrString, { type: "png", errorCorrectionLevel: "M", width: 480, margin: 1 });
      return new Response(new Uint8Array(png), { headers });
    }
    if (!qr.qrCodeUrl || !validQrCodeUrl(qr.qrCodeUrl)) throw new BookingError("NOT_FOUND", 404);

    // Fallback for responses without qr_string: proxy the signed Core API QR
    // image instead of exposing the provider URL to the browser.
    const { key } = requireSandbox();
    const response = await fetch(qr.qrCodeUrl, {
      headers: { Authorization: `Basic ${Buffer.from(`${key}:`).toString("base64")}`, Accept: "image/png,image/*" },
      redirect: "error", signal: AbortSignal.timeout(10_000), cache: "no-store",
    });
    const contentType = response.headers.get("content-type") || "";
    if (!response.ok || !/^image\/(?:png|jpeg|webp)$/i.test(contentType)) throw new BookingError("GATEWAY_UNAVAILABLE", 502);
    const image = new Uint8Array(await response.arrayBuffer());
    if (image.byteLength === 0 || image.byteLength > 1_000_000) throw new BookingError("GATEWAY_UNAVAILABLE", 502);
    return new Response(image, { headers: { ...headers, "Content-Type": contentType } });
  } catch (error) { return failure(error); }
}
