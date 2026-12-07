import { z } from "zod";
import { CapacityDimension, TicketClass, type PrismaClient } from "@prisma/client";
import { BookingError } from "./security";
import { jakartaDate } from "./availability";

const id = z.string().min(1).max(100);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$|^\*$/);
const weekday = z.number().int().min(0).max(6);
export const capacityActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("closed-date"), day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), reason: z.string().trim().max(200).optional() }).strict(),
  z.object({ action: z.literal("closed-date-remove"), day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).strict(),
  z.object({ action: z.literal("limit"), day, dimension: z.enum(CapacityDimension), refId: z.string().trim().min(1).max(100), capacity: z.number().int().min(1).max(100_000) }).strict(),
  z.object({ action: z.literal("limit-remove"), day, dimension: z.enum(CapacityDimension), refId: z.string().trim().min(1).max(100) }).strict(),
  z.object({ action: z.literal("product"), id, ticketClass: z.enum(TicketClass), allowedWeekdays: z.array(weekday).max(7) }).strict(),
  z.object({ action: z.literal("bundle"), id, components: z.array(z.object({ productId: id, quantity: z.number().int().min(1).max(100) }).strict()).max(50) }).strict(),
]);
export type CapacityAction = z.infer<typeof capacityActionSchema>;

export async function capacityAdminData(db: PrismaClient, displayDay = jakartaDate()) {
  const [closed, limits, usage, products] = await Promise.all([
    db.closedDate.findMany({ orderBy: { date: "asc" }, take: 500 }),
    db.capacityLimit.findMany({ orderBy: [{ day: "asc" }, { dimension: "asc" }, { refId: "asc" }], take: 2000 }),
    db.capacityUsage.findMany({ where: { day: displayDay }, orderBy: [{ dimension: "asc" }, { refId: "asc" }], take: 2000 }),
    db.product.findMany({ select: { id: true, name: true, slug: true, active: true, ticketClass: true, allowedWeekdays: true, bundleItems: { select: { componentId: true, quantity: true } } }, orderBy: { name: "asc" }, take: 500 }),
  ]);
  return { day: displayDay, closed: closed.map(item => ({ id: item.id, date: item.date.toISOString().slice(0, 10), reason: item.reason })),
    limits: limits.map(item => ({ day: item.day, dimension: item.dimension, refId: item.refId, capacity: item.capacity })),
    usage: usage.map(item => ({ day: item.day, dimension: item.dimension, refId: item.refId, reserved: item.reserved, sold: item.sold })),
    products: products.map(item => ({ ...item, bundleItems: item.bundleItems.map(part => ({ productId: part.componentId, quantity: part.quantity })) })) };
}

export async function saveCapacity(db: PrismaClient, input: CapacityAction) {
  return db.$transaction(async tx => {
    let entityId: string;
    let audit: { action: string; entityType: string };
    if (input.action === "closed-date") {
      const date = new Date(`${input.day}T00:00:00Z`);
      const row = await tx.closedDate.upsert({ where: { date }, create: { date, reason: input.reason }, update: { reason: input.reason } });
      entityId = row.id; audit = { action: "CLOSED_DATE_SAVED", entityType: "ClosedDate" };
    } else if (input.action === "closed-date-remove") {
      await tx.closedDate.deleteMany({ where: { date: new Date(`${input.day}T00:00:00Z`) } });
      entityId = input.day; audit = { action: "CLOSED_DATE_REMOVED", entityType: "ClosedDate" };
    } else if (input.action === "limit") {
      const row = await tx.capacityLimit.upsert({
        where: { day_dimension_refId: { day: input.day, dimension: input.dimension, refId: input.refId } },
        create: { day: input.day, dimension: input.dimension, refId: input.refId, capacity: input.capacity },
        update: { capacity: input.capacity },
      });
      entityId = row.id; audit = { action: "CAPACITY_LIMIT_SAVED", entityType: "CapacityLimit" };
    } else if (input.action === "limit-remove") {
      await tx.capacityLimit.deleteMany({ where: { day: input.day, dimension: input.dimension, refId: input.refId } });
      entityId = `${input.day}:${input.dimension}:${input.refId}`; audit = { action: "CAPACITY_LIMIT_REMOVED", entityType: "CapacityLimit" };
    } else if (input.action === "product") {
      await tx.$queryRaw`SELECT id FROM "ticketing"."Product" WHERE id = ${input.id} FOR UPDATE`;
      const product = await tx.product.update({ where: { id: input.id }, data: { ticketClass: input.ticketClass, allowedWeekdays: [...new Set(input.allowedWeekdays)].sort() }, select: { id: true } });
      entityId = product.id; audit = { action: "TICKET_CLASS_SAVED", entityType: "Product" };
    } else {
      await tx.$queryRaw`SELECT id FROM "ticketing"."Product" WHERE id = ${input.id} FOR UPDATE`;
      const bundle = await tx.product.findUnique({ where: { id: input.id }, select: { id: true, ticketClass: true } });
      if (!bundle) throw new BookingError("NOT_FOUND", 404);
      if (input.components.some(part => part.productId === input.id)) throw new BookingError("BUNDLE_SELF", 409);
      const unique = new Set(input.components.map(part => part.productId));
      if (unique.size !== input.components.length) throw new BookingError("INVALID_INPUT");
      if (input.components.length) {
        const parts = await tx.product.findMany({ where: { id: { in: input.components.map(part => part.productId) } }, select: { id: true, ticketClass: true } });
        if (parts.length !== input.components.length) throw new BookingError("NOT_FOUND", 404);
        if (parts.some(part => part.ticketClass === "BUNDLING")) throw new BookingError("BUNDLE_NESTED", 409);
      }
      await tx.bundleItem.deleteMany({ where: { bundleId: input.id } });
      if (input.components.length) await tx.bundleItem.createMany({ data: input.components.map(part => ({ bundleId: input.id, componentId: part.productId, quantity: part.quantity })) });
      entityId = input.id; audit = { action: "BUNDLE_SAVED", entityType: "Product" };
    }
    await tx.auditLog.create({ data: { action: audit.action, entityType: audit.entityType, entityId, metadata: { access: "ticket-admin" } } });
    return { saved: true };
  }, { maxWait: 10_000, timeout: 20_000 });
}
