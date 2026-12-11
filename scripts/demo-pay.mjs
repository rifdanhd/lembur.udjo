// Local-only payment simulator. It never contacts Midtrans or any gateway.
// Refuses to run against anything except the isolated local `lembur_ticket_demo` database.
import nextEnv from "@next/env";
import { PrismaClient } from "@prisma/client";

nextEnv.loadEnvConfig(process.cwd());

const urls = [process.env.POSTGRES_URL, process.env.DATABASE_URL, process.env.DATABASE_URL_UNPOOLED].filter(Boolean);
function assertLocalDemoDatabase() {
  if (urls.length !== 3) throw new Error("POSTGRES_URL, DATABASE_URL, and DATABASE_URL_UNPOOLED must all be set in .env.local.");
  for (const value of urls) {
    const url = new URL(value);
    if (!["127.0.0.1", "localhost"].includes(url.hostname) || url.pathname !== "/lembur_ticket_demo") {
      throw new Error("Refusing to simulate payment: this script only runs against postgresql://localhost/lembur_ticket_demo.");
    }
  }
}

const args = process.argv.slice(2);
const orderArg = args.find((arg) => arg.startsWith("--order="))?.slice("--order=".length);
const showQr = args.includes("--qr");
const base = process.env.BOOKING_PUBLIC_URL || "http://localhost:3000";

const url = new URL(process.env.POSTGRES_URL);
url.searchParams.set("schema", "ticketing");
const prisma = new PrismaClient({ datasourceUrl: url.toString() });

try {
  assertLocalDemoDatabase();
  const order = orderArg
    ? await prisma.order.findUnique({ where: { orderNumber: orderArg } })
    : await prisma.order.findFirst({ where: { status: "PENDING" }, orderBy: { createdAt: "desc" } });
  if (!order) throw new Error("Tidak ada pesanan PENDING. Buat pesanan lewat checkout terlebih dahulu (atau isi --order=LU-...).");

  const payment = await prisma.payment.findFirstOrThrow({ where: { orderId: order.id, provider: "midtrans-sandbox" } });

  if (showQr) {
    await prisma.payment.update({
      where: { id: payment.id },
      data: {
        providerPaymentId: `demo-${order.orderNumber}`,
        checkoutStartedAt: payment.checkoutStartedAt || new Date(),
        rawResponse: { qr_string: `LEMBUR-UDJO-DEMO|${order.orderNumber}|${order.totalAmount}` },
      },
    });
    console.log(`QRIS simulasi siap untuk ${order.orderNumber}.`);
    console.log(`Buka dan refresh: ${base}/pesanan/${order.orderNumber}`);
    console.log("Lalu jalankan script ini tanpa --qr untuk mensimulasikan pembayaran lunas.");
    process.exitCode = 0;
  } else {
    const { applyPaymentStatus } = await import("../lib/ticketing/orders.ts");
    await applyPaymentStatus(prisma, {
      order_id: order.orderNumber,
      transaction_id: payment.providerPaymentId || `demo-${Date.now()}`,
      gross_amount: `${order.totalAmount}.00`,
      status_code: "200",
      transaction_status: "settlement",
      fraud_status: "accept",
      currency: "IDR",
    });
    const paid = await prisma.order.findUniqueOrThrow({ where: { id: order.id }, include: { tickets: true } });
    console.log(`Pembayaran simulasi lunas untuk ${paid.orderNumber} (status ${paid.status}).`);
    console.log(`Status pesanan: ${base}/pesanan/${paid.orderNumber}`);
    console.log(`Akun & e-ticket: ${base}/account/bookings/${paid.orderNumber}`);
    console.log(`PDF tiket: ${base}/api/ticketing/orders/${paid.orderNumber}/tickets`);
    console.log(`Tiket: ${paid.tickets.map((ticket) => ticket.code).join(", ") || "(belum terbit)"}`);
  }
} finally {
  await prisma.$disconnect();
}
