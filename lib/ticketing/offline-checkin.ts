import { randomBytes } from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import { z } from "zod";
import { BookingError, digest } from "./security";
import { jakartaDate } from "./availability";
import { checkInWithin } from "./tickets";
import { isolatedSandboxTestEnabled } from "./sandbox-test-access";

const tokenPattern = /^[a-f0-9]{64}$/;
const devicePattern = /^[A-Za-z0-9_-]{8,64}$/;

const eventSchema = z.object({
  clientEventId: z.uuid(),
  code: z.string().min(1).max(150),
  checkedAt: z.string().datetime(),
  wristband: z.string().min(1).max(32).optional(),
}).strict();
export type OfflineEvent = z.infer<typeof eventSchema>;

export function normalizeDeviceId(value: string) {
  const device = value.trim();
  if (!devicePattern.test(device)) throw new BookingError("DEVICE_INVALID", 400);
  return device;
}

type Actor = { id: string; role: string };

export async function createOfflineAssignment(db: PrismaClient, createdById: string, input: { label: string; scheduleId: string; staffId: string }) {
  const label = input.label.trim();
  if (label.length < 2 || label.length > 80) throw new BookingError("INVALID_INPUT");
  const schedule = await db.schedule.findUnique({ where: { id: input.scheduleId } });
  if (!schedule || !schedule.active) throw new BookingError("SCHEDULE_UNAVAILABLE", 409);
  const day = schedule.date.toISOString().slice(0, 10);
  if (day < jakartaDate()) throw new BookingError("DATE_PAST", 409);
  const staff = await db.user.findFirst({ where: { id: input.staffId, active: true } });
  if (!staff) throw new BookingError("STAFF_REQUIRED", 403);
  const token = randomBytes(32).toString("hex");
  const assignment = await db.offlineAssignment.create({
    data: {
      label,
      scheduleId: schedule.id,
      date: schedule.date,
      session: schedule.session,
      staffId: staff.id,
      createdById,
      tokenHash: digest(token),
      // The gate may finish after midnight; allow the next morning to sync.
      expiresAt: new Date(Date.parse(`${day}T23:59:59+07:00`) + 12 * 3600000),
    },
  });
  return { id: assignment.id, token, label, date: day, session: schedule.session, staff: staff.name || staff.email, expiresAt: assignment.expiresAt.toISOString() };
}

async function assignmentFor(db: PrismaClient, token: string) {
  if (!tokenPattern.test(token)) throw new BookingError("ASSIGNMENT_INVALID", 404);
  const assignment = await db.offlineAssignment.findUnique({ where: { tokenHash: digest(token) }, include: { staff: { select: { name: true, email: true } } } });
  if (!assignment || assignment.revokedAt) throw new BookingError("ASSIGNMENT_INVALID", 404);
  if (assignment.expiresAt < new Date()) throw new BookingError("OFFLINE_EXPIRED", 409);
  return assignment;
}

// The assignment is handed to exactly one device. Binding happens on the first
// download and can never move to another device, so a shared token is inert.
async function bindDevice(db: PrismaClient, assignment: Awaited<ReturnType<typeof assignmentFor>>, deviceId: string) {
  const device = normalizeDeviceId(deviceId);
  if (!assignment.deviceId) {
    const claimed = await db.offlineAssignment.updateMany({ where: { id: assignment.id, deviceId: null, revokedAt: null }, data: { deviceId: device, boundAt: new Date() } });
    if (claimed.count === 1) return { ...assignment, deviceId: device };
    const current = await db.offlineAssignment.findUniqueOrThrow({ where: { id: assignment.id } });
    if (current.deviceId !== device) throw new BookingError("DEVICE_MISMATCH", 403);
    return { ...assignment, deviceId: current.deviceId };
  }
  if (assignment.deviceId !== device) throw new BookingError("DEVICE_MISMATCH", 403);
  return assignment;
}

async function scopedAssignment(db: PrismaClient, actor: Actor, token: string, deviceId: string) {
  const assignment = await assignmentFor(db, token);
  if (assignment.staffId !== actor.id && actor.role !== "ADMIN") throw new BookingError("OFFLINE_FORBIDDEN", 403);
  return bindDevice(db, assignment, deviceId);
}

const summary = (assignment: { id: string; label: string; date: Date; session: string; expiresAt: Date; staff: { name: string | null; email: string } }) => ({
  id: assignment.id,
  label: assignment.label,
  date: assignment.date.toISOString().slice(0, 10),
  session: assignment.session,
  staff: assignment.staff.name || assignment.staff.email,
  expiresAt: assignment.expiresAt.toISOString(),
});

export async function offlineManifest(db: PrismaClient, actor: Actor, token: string, deviceId: string) {
  const assignment = await scopedAssignment(db, actor, token, deviceId);
  const sandboxGateTest = isolatedSandboxTestEnabled("TICKETING_SANDBOX_GATE_TEST_ENABLED");
  const tickets = await db.ticket.findMany({
    where: { orderItem: { scheduleId: assignment.scheduleId }, order: { status: "PAID", ...(!sandboxGateTest ? { isSandbox: false, payments: { none: { provider: "midtrans-sandbox" } } } : {}) }, ...(!sandboxGateTest ? { isSandbox: false } : {}) },
    select: { code: true, qrToken: true, status: true, orderItem: { select: { productName: true } }, order: { select: { orderNumber: true } } },
    orderBy: { code: "asc" },
    take: 2000,
  });
  const issued = tickets.filter(ticket => ticket.status === "ISSUED");
  return {
    assignment: summary(assignment),
    deviceId: assignment.deviceId,
    tickets: issued.map(ticket => ({
      code: ticket.code,
      qrToken: ticket.qrToken,
      product: ticket.orderItem?.productName || "Tiket",
      orderNumber: ticket.order.orderNumber,
    })),
    used: tickets.filter(ticket => ticket.status !== "ISSUED").map(ticket => ticket.code),
  };
}

function resultOf(row: { clientEventId: string; result: string; code: string; wristband: string | null; reason: string | null }) {
  return { clientEventId: row.clientEventId, result: row.result, code: row.code, wristband: row.wristband, reason: row.reason };
}

async function recordRejection(db: PrismaClient, assignmentId: string, event: OfflineEvent, reason: string) {
  try {
    return await db.offlineCheckIn.create({ data: { assignmentId, clientEventId: event.clientEventId, code: event.code, checkedAt: new Date(event.checkedAt), wristband: event.wristband ?? null, result: "REJECTED", reason } });
  } catch (error) {
    if ((error as { code?: string }).code !== "P2002") throw error;
    return db.offlineCheckIn.findUniqueOrThrow({ where: { assignmentId_clientEventId: { assignmentId, clientEventId: event.clientEventId } } });
  }
}

export async function syncOfflineCheckIns(db: PrismaClient, actor: Actor, token: string, deviceId: string, events: OfflineEvent[]) {
  const assignment = await scopedAssignment(db, actor, token, deviceId);
  const results = [];
  for (const event of events) {
    const existing = await db.offlineCheckIn.findUnique({ where: { assignmentId_clientEventId: { assignmentId: assignment.id, clientEventId: event.clientEventId } } });
    if (existing) { results.push(resultOf(existing)); continue; }
    const checkedAt = new Date(event.checkedAt);
    // The device clock is not trusted into the future.
    if (checkedAt.getTime() > Date.now() + 300000) {
      results.push(resultOf(await recordRejection(db, assignment.id, event, "TICKET_DATE")));
      continue;
    }
    try {
      const applied = await db.$transaction(async tx => {
        const outcome = await checkInWithin(tx, assignment.staffId, event.code, checkedAt, { wristband: event.wristband, source: "OFFLINE_DEVICE", assignmentId: assignment.id, scheduleId: assignment.scheduleId });
        await tx.offlineCheckIn.create({ data: { assignmentId: assignment.id, clientEventId: event.clientEventId, code: outcome.code, checkedAt, wristband: outcome.wristband, result: "APPLIED" } });
        return outcome;
      });
      results.push({ clientEventId: event.clientEventId, result: "APPLIED", code: applied.code, wristband: applied.wristband, reason: null });
    } catch (error) {
      if ((error as { code?: string }).code === "P2002") {
        const duplicate = await db.offlineCheckIn.findUnique({ where: { assignmentId_clientEventId: { assignmentId: assignment.id, clientEventId: event.clientEventId } } });
        results.push(duplicate ? resultOf(duplicate) : { clientEventId: event.clientEventId, result: "DUPLICATE", code: event.code, wristband: null, reason: null });
        continue;
      }
      // A parallel replay may have committed the same event while this
      // transaction was running; its recorded outcome wins.
      const raced = await db.offlineCheckIn.findUnique({ where: { assignmentId_clientEventId: { assignmentId: assignment.id, clientEventId: event.clientEventId } } });
      if (raced) { results.push(resultOf(raced)); continue; }
      const reason = error instanceof BookingError ? error.code : "UNAVAILABLE";
      results.push(resultOf(await recordRejection(db, assignment.id, event, reason)));
    }
  }
  return { assignment: summary(assignment), deviceId: assignment.deviceId, results };
}

export async function listOfflineAssignments(db: PrismaClient, take = 50) {
  const rows = await db.offlineAssignment.findMany({
    orderBy: { createdAt: "desc" },
    take,
    include: { staff: { select: { name: true, email: true } }, _count: { select: { events: true } } },
  });
  return rows.map(row => ({
    id: row.id,
    label: row.label,
    date: row.date.toISOString().slice(0, 10),
    session: row.session,
    staff: row.staff.name || row.staff.email,
    device: row.deviceId ? `…${row.deviceId.slice(-4)}` : null,
    boundAt: row.boundAt?.toISOString() ?? null,
    expiresAt: row.expiresAt.toISOString(),
    revoked: Boolean(row.revokedAt),
    events: row._count.events,
  }));
}

export async function revokeOfflineAssignment(db: PrismaClient, id: string) {
  const changed = await db.offlineAssignment.updateMany({ where: { id, revokedAt: null }, data: { revokedAt: new Date() } });
  if (!changed.count) throw new BookingError("NOT_FOUND", 404);
}

export { eventSchema as offlineEventSchema };
