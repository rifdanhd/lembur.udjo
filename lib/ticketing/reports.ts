import type { PrismaClient } from "@prisma/client";
import { BookingError } from "./security";
import { jakartaDate } from "./availability";

const DAY = /^\d{4}-\d{2}-\d{2}$/;

export function reportRange(from?: string | null, to?: string | null, now = new Date()) {
  const end = to && DAY.test(to) ? to : jakartaDate(now);
  const fallback = new Date(`${end}T00:00:00Z`);
  fallback.setUTCDate(fallback.getUTCDate() - 29);
  const start = from && DAY.test(from) ? from : fallback.toISOString().slice(0, 10);
  if (start > end) throw new BookingError("INVALID_DATE", 400);
  return {
    from: start,
    to: end,
    gte: new Date(`${start}T00:00:00+07:00`),
    lt: new Date(Date.parse(`${end}T00:00:00+07:00`) + 86_400_000),
  };
}

// Spreadsheet-safe: quote separators/quotes and let Excel read UTF-8 via BOM.
export function csvCell(value: unknown) {
  const text = value === null || value === undefined ? "" : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function toCsv(header: string[], rows: unknown[][]) {
  return `\uFEFF${[header, ...rows].map(row => row.map(csvCell).join(",")).join("\r\n")}\r\n`;
}

export async function ordersCsv(db: PrismaClient, from?: string | null, to?: string | null) {
  const range = reportRange(from, to);
  const orders = await db.order.findMany({
    where: { createdAt: { gte: range.gte, lt: range.lt } },
    orderBy: { createdAt: "asc" },
    take: 5_000,
    include: {
      customer: { select: { name: true, email: true, whatsapp: true } },
      items: { include: { schedule: { select: { date: true, session: true } } } },
      tickets: { select: { status: true } },
      payments: { select: { status: true } },
    },
  });
  const rows = orders.map(order => [
    order.orderNumber,
    order.createdAt.toISOString(),
    order.status,
    order.totalAmount,
    order.paidAt?.toISOString() ?? "",
    order.customer.name,
    order.customer.email,
    order.customer.whatsapp ?? "",
    order.items.map(item => `${item.productName} x${item.quantity}`).join(" | "),
    order.items.map(item => `${item.schedule.date.toISOString().slice(0, 10)} ${item.schedule.session}`).join(" | "),
    order.tickets.filter(ticket => ticket.status === "ISSUED").length,
    order.tickets.filter(ticket => ticket.status === "USED").length,
    order.payments.map(payment => payment.status).join("|"),
  ]);
  return {
    filename: `pesanan-${range.from}-${range.to}.csv`,
    csv: toCsv(["order_number", "created_at", "status", "total_amount", "paid_at", "customer_name", "customer_email", "customer_whatsapp", "items", "visits", "tickets_issued", "tickets_used", "payment_status"], rows),
  };
}

export async function checkInsCsv(db: PrismaClient, from?: string | null, to?: string | null) {
  const range = reportRange(from, to);
  const rows = await db.checkIn.findMany({
    where: { checkedAt: { gte: range.gte, lt: range.lt } },
    orderBy: { checkedAt: "asc" },
    take: 5_000,
    include: {
      checkedBy: { select: { name: true, email: true } },
      ticket: { select: { code: true, status: true, wristband: { select: { code: true } }, order: { select: { orderNumber: true } } } },
    },
  });
  return {
    filename: `check-in-${range.from}-${range.to}.csv`,
    csv: toCsv(["checked_at", "order_number", "ticket_code", "ticket_status", "wristband", "staff", "source"], rows.map(row => [
      row.checkedAt.toISOString(),
      row.ticket.order.orderNumber,
      row.ticket.code,
      row.ticket.status,
      row.ticket.wristband?.code ?? "",
      row.checkedBy?.name || row.checkedBy?.email || "",
      row.source ?? "",
    ])),
  };
}
