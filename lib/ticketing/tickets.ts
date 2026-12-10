import type { Prisma, PrismaClient } from "@prisma/client";
import { randomBytes } from "node:crypto";
import { BookingError } from "./security";
import { jakartaDate } from "./availability";
import { isolatedSandboxTestEnabled } from "./sandbox-test-access";

const qrPattern = /^LUP1:(LUT-[a-f0-9]{24}):([a-f0-9]{64})$/;
const wristbandPattern = /^LUB-[a-fA-F0-9]{16}$/i;
const wristbandCanonical = /^LUB-[a-f0-9]{16}$/;

export function parseTicketInput(value: string) {
  const qr = qrPattern.exec(value.trim());
  if (qr) return { code: qr[1], qrToken: qr[2] };
  if (/^LUT-[a-f0-9]{24}$/.test(value.trim())) return { code: value.trim() };
  throw new BookingError("TICKET_INVALID", 400);
}

// Pre-printed stock and generated codes share one shape so a gate scan can
// never be confused between a ticket and a wristband.
export function isWristbandCode(value: string) {
  return wristbandPattern.test(value.trim());
}

// Canonical form keeps the printed prefix and a lowercase hex body, so the same
// stock code entered in any case maps to one row.
export function normalizeWristband(value: string) {
  const code = value.trim();
  if (!wristbandPattern.test(code)) throw new BookingError("WRISTBAND_INVALID", 400);
  return `LUB-${code.slice(4).toLowerCase()}`;
}

function newWristbandCode() {
  const code = `LUB-${randomBytes(8).toString("hex")}`;
  if (!wristbandCanonical.test(code)) throw new BookingError("WRISTBAND_INVALID", 500);
  return code;
}

type CheckInOptions = { wristband?: string | null; source?: string; assignmentId?: string; scheduleId?: string };
type CheckInResult = { code: string; status: "USED"; sandbox: boolean; program: string; session: string; date: string; wristband: string };

// Runs inside the caller's transaction so a payment revocation and a check-in
// serialize on the same order lock.
export async function checkInWithin(tx: Prisma.TransactionClient, userId: string, value: string, now: Date, options: CheckInOptions = {}): Promise<CheckInResult> {
  const identity = parseTicketInput(value);
  const staff = await tx.user.findFirst({ where: { id: userId, active: true } });
  if (!staff) throw new BookingError("STAFF_REQUIRED", 403);
  const initial = await tx.ticket.findUnique({ where: { code: identity.code }, select: { orderId: true } });
  if (!initial) throw new BookingError("TICKET_INVALID", 404);
  await tx.$queryRaw`SELECT id FROM "ticketing"."Order" WHERE id = ${initial.orderId} FOR UPDATE`;
  const ticket = await tx.ticket.findUnique({ where: { code: identity.code }, include: { orderItem: { include: { schedule: true } }, order: { include: { items: { include: { schedule: true } }, payments: { select: { provider: true } } } } } });
  if (!ticket || (identity.qrToken && ticket.qrToken !== identity.qrToken)) throw new BookingError("TICKET_INVALID", 404);
  const sandboxTicket = ticket.isSandbox || ticket.order.isSandbox || ticket.order.payments.some(payment => payment.provider === "midtrans-sandbox");
  if (sandboxTicket && !isolatedSandboxTestEnabled("TICKETING_SANDBOX_GATE_TEST_ENABLED")) throw new BookingError("TEST_TICKET", 409);
  if (ticket.status === "USED") throw new BookingError("TICKET_USED", 409);
  if (ticket.status !== "ISSUED" || ticket.order.status !== "PAID") throw new BookingError("TICKET_INACTIVE", 409);
  const items = ticket.orderItem ? [ticket.orderItem] : ticket.order.items;
  const today = jakartaDate(now);
  if (!items.length || items.some(item => item.schedule.date.toISOString().slice(0, 10) !== today)) throw new BookingError("TICKET_DATE", 409);
  // An offline assignment only covers the session it was issued for.
  if (options.scheduleId && !items.some(item => item.scheduleId === options.scheduleId)) throw new BookingError("TICKET_DATE", 409);
  const updated = await tx.ticket.updateMany({ where: { id: ticket.id, status: "ISSUED" }, data: { status: "USED", usedAt: now } });
  if (updated.count !== 1) throw new BookingError("TICKET_USED", 409);
  const wristband = options.wristband ? normalizeWristband(options.wristband) : newWristbandCode();
  try {
    await tx.wristband.create({ data: { code: wristband, ticketId: ticket.id, issuedById: userId, issuedAt: now } });
  } catch (error) {
    if ((error as { code?: string }).code === "P2002") throw new BookingError("WRISTBAND_DUPLICATE", 409);
    throw error;
  }
  await tx.checkIn.create({ data: { ticketId: ticket.id, checkedById: userId, checkedAt: now, source: options.source ?? (identity.qrToken ? "QR_SANDBOX" : "MANUAL_SANDBOX") } });
  await tx.auditLog.create({
    data: {
      actorId: userId,
      action: options.source === "OFFLINE_DEVICE" ? "TICKET_CHECKED_IN_OFFLINE" : "TICKET_CHECKED_IN_SANDBOX",
      entityType: "Ticket",
      entityId: ticket.id,
      metadata: { wristband, ...(options.assignmentId ? { assignmentId: options.assignmentId } : {}) },
    },
  });
  return {
    code: ticket.code,
    status: "USED",
    sandbox: sandboxTicket,
    program: items.map(item => item.productName).join(", "),
    session: items.map(item => item.schedule.session).join(", "),
    date: today,
    wristband,
  };
}

export async function checkInTicket(db: PrismaClient, userId: string, value: string, now = new Date(), options: CheckInOptions = {}) {
  return db.$transaction(tx => checkInWithin(tx, userId, value, now, options));
}

// Read-only gate lookup: scanning a wristband confirms which ticket and order it
// belongs to without mutating anything or repeating a check-in.
export async function wristbandLookup(db: PrismaClient, value: string) {
  const code = normalizeWristband(value);
  const row = await db.wristband.findUnique({
    where: { code },
    include: { issuedBy: { select: { name: true } }, ticket: { include: { order: { select: { orderNumber: true } }, checkIn: { include: { checkedBy: { select: { name: true } } } } } } },
  });
  if (!row) throw new BookingError("WRISTBAND_INVALID", 404);
  return {
    wristband: row.code,
    wristbandStatus: row.status,
    ticket: row.ticket.code,
    ticketStatus: row.ticket.status,
    orderNumber: row.ticket.order.orderNumber,
    checkedInAt: row.ticket.checkIn?.checkedAt.toISOString() ?? null,
    staff: row.ticket.checkIn?.checkedBy?.name ?? row.issuedBy?.name ?? null,
  };
}

export async function ticketDownloadData(db: PrismaClient, orderNumber: string) {
  const order = await db.order.findUnique({ where: { orderNumber }, include: { tickets: { orderBy: { issuedAt: "asc" }, include: { orderItem: { include: { schedule: true } } } }, items: { include: { schedule: true } } } });
  if (!order || order.status !== "PAID" || !order.tickets.some(ticket => ticket.status === "ISSUED" || ticket.status === "USED")) throw new BookingError("TICKET_INACTIVE", 409);
  return order;
}
