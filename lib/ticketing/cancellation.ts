import type { PrismaClient } from "@prisma/client";
import { BookingError } from "./security";
import { sessionStarts } from "./orders";
import { queueBookingEmail } from "./email-outbox";

// Independent cancellation closes 24 hours before the visit starts (WIB).
const WINDOW_MS = 24 * 3600 * 1000;

type Cancellable = {
  status: string;
  items: { quantity: number; schedule: { date: Date; session: string } }[];
  tickets: { status: string }[];
};

export function cancellationDeadline(items: Cancellable["items"]) {
  const starts = items.map(item => sessionStarts(item.schedule.date, item.schedule.session)).filter(start => Number.isFinite(start));
  return starts.length ? Math.min(...starts) - WINDOW_MS : null;
}

export function assessCancellation(order: Cancellable, now = new Date()) {
  const deadline = cancellationDeadline(order.items);
  if (order.status !== "PAID") return { eligible: false, reason: "CANCEL_NOT_AVAILABLE", deadline };
  if (order.tickets.some(ticket => ticket.status === "USED")) return { eligible: false, reason: "TICKET_USED", deadline };
  if (deadline === null || now.getTime() > deadline) return { eligible: false, reason: "CANCEL_WINDOW_CLOSED", deadline };
  return { eligible: true, reason: null, deadline };
}

export async function cancellationInfo(db: PrismaClient, orderNumber: string, now = new Date()) {
  const order = await db.order.findUnique({
    where: { orderNumber },
    select: { status: true, items: { select: { quantity: true, schedule: { select: { date: true, session: true } } } }, tickets: { select: { status: true } } },
  });
  if (!order) throw new BookingError("NOT_FOUND", 404);
  const state = assessCancellation(order, now);
  return { eligible: state.eligible, reason: state.reason, deadline: state.deadline === null ? null : new Date(state.deadline).toISOString() };
}

// Cancellation stops the tickets from being usable but never moves money or
// quota: refunds and seat reopening wait for an explicit policy decision.
export async function cancelOrderByVisitor(db: PrismaClient, orderNumber: string, now = new Date()) {
  return db.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM "ticketing"."Order" WHERE "orderNumber" = ${orderNumber} FOR UPDATE`;
    const order = await tx.order.findUnique({
      where: { orderNumber },
      include: { items: { include: { schedule: true } }, tickets: true, customer: { select: { email: true } } },
    });
    if (!order) throw new BookingError("NOT_FOUND", 404);
    const state = assessCancellation(order, now);
    if (!state.eligible) throw new BookingError(state.reason || "CANCEL_NOT_AVAILABLE", 409);
    await tx.order.update({ where: { id: order.id }, data: { status: "CANCELLED" } });
    await tx.ticket.updateMany({ where: { orderId: order.id, status: "ISSUED" }, data: { status: "CANCELLED" } });
    await queueBookingEmail(tx, order.id, order.customer.email, "CANCELLED");
    await tx.auditLog.create({
      data: { action: "ORDER_SELF_CANCELLED", entityType: "Order", entityId: order.id, metadata: { deadline: new Date(state.deadline!).toISOString() } },
    });
    return { orderNumber: order.orderNumber, status: "CANCELLED", deadline: new Date(state.deadline!).toISOString() };
  }, { maxWait: 10_000, timeout: 20_000 });
}
