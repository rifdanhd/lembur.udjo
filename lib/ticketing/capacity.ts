import { Prisma, type CapacityDimension, type PrismaClient, type VisitType } from "@prisma/client";
import { BookingError } from "./security";
import { jakartaDate } from "./availability";

export type CapacityItem = { productId: string; quantity: number };
export type CapacityRequest = { day: string; items: CapacityItem[]; visitType?: VisitType; institution?: string };
export type CapacityDemand = { dimension: CapacityDimension; refId: string; quantity: number };
export type CapacityReservation = { day: string; demands: CapacityDemand[] };

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MAX_QUANTITY = 100_000;
const transactionOptions = { maxWait: 10_000, timeout: 20_000, isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted };
const keyOf = (dimension: CapacityDimension, refId: string) => `${dimension}:${refId}`;
const dayValue = (day: string) => new Date(`${day}T00:00:00Z`);
const weekdayOf = (day: string) => dayValue(day).getUTCDay();

function normalizeDay(input: string) {
  if (!DAY.test(input)) throw new BookingError("INVALID_DATE");
  const parsed = dayValue(input);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== input) throw new BookingError("INVALID_DATE");
  return input;
}
export function normalizeInstitution(value?: string) {
  const trimmed = (value || "").trim();
  return trimmed ? trimmed.toLowerCase().slice(0, 100) : undefined;
}

// Rejects past dates, configured holidays, and weekday rules for the chosen products.
export async function assertBookingDate(db: PrismaClient, day: string, products: { allowedWeekdays: number[] }[] = [], now = new Date()) {
  const valid = normalizeDay(day);
  if (valid < jakartaDate(now)) throw new BookingError("DATE_PAST", 409);
  const closed = await db.closedDate.findUnique({ where: { date: dayValue(valid) }, select: { id: true } });
  if (closed) throw new BookingError("DATE_CLOSED", 409);
  const weekday = weekdayOf(valid);
  if (products.some(product => product.allowedWeekdays.length > 0 && !product.allowedWeekdays.includes(weekday))) throw new BookingError("DATE_WEEKDAY_DISABLED", 409);
  return valid;
}

type ProductShape = { id: string; ticketClass: string; allowedWeekdays: number[]; active: boolean; bundleItems: { componentId: string; quantity: number }[] };

async function loadProducts(db: PrismaClient | Prisma.TransactionClient, ids: string[]): Promise<Map<string, ProductShape>> {
  const rows = await db.product.findMany({
    where: { id: { in: ids } },
    select: { id: true, ticketClass: true, allowedWeekdays: true, active: true, bundleItems: { select: { componentId: true, quantity: true } } },
  });
  return new Map(rows.map(row => [row.id, row]));
}

// Expands items into per-dimension demands. A bundle adds its own BUNDLE demand
// plus every component, so one exhausted component fails the whole bundle.
export function expandDemands(products: Map<string, ProductShape>, items: CapacityItem[], visitType?: VisitType, institution?: string) {
  const demands = new Map<string, CapacityDemand>();
  const add = (dimension: CapacityDimension, refId: string, quantity: number) => {
    const key = keyOf(dimension, refId);
    const current = demands.get(key);
    if (current) current.quantity += quantity;
    else demands.set(key, { dimension, refId, quantity });
  };
  let total = 0;
  for (const item of items) {
    const product = products.get(item.productId);
    if (!product || !product.active) throw new BookingError("PRODUCT_UNAVAILABLE", 409);
    total += item.quantity;
    add("TICKET_CLASS", product.ticketClass, item.quantity);
    if (product.ticketClass === "BUNDLING") {
      if (!product.bundleItems.length) throw new BookingError("BUNDLE_EMPTY", 409);
      add("BUNDLE", product.id, item.quantity);
      for (const component of product.bundleItems) {
        const part = products.get(component.componentId);
        if (!part || !part.active) throw new BookingError("PRODUCT_UNAVAILABLE", 409);
        const amount = item.quantity * component.quantity;
        add("PRODUCT", part.id, amount);
        add("TICKET_CLASS", part.ticketClass, amount);
      }
    } else {
      add("PRODUCT", product.id, item.quantity);
    }
  }
  if (visitType) add("VISIT_TYPE", visitType, total);
  const normalizedInstitution = normalizeInstitution(institution);
  if (normalizedInstitution) add("INSTITUTION", normalizedInstitution, total);
  return [...demands.values()].sort((a, b) => keyOf(a.dimension, a.refId).localeCompare(keyOf(b.dimension, b.refId)));
}

async function assertItems(products: Map<string, ProductShape>, items: CapacityItem[], day: string) {
  if (!items.length) throw new BookingError("INVALID_INPUT");
  const weekday = weekdayOf(day);
  const seen = new Set<string>();
  for (const item of items) {
    if (!Number.isSafeInteger(item.quantity) || item.quantity < 1 || item.quantity > MAX_QUANTITY) throw new BookingError("INVALID_INPUT");
    if (seen.has(item.productId)) throw new BookingError("INVALID_INPUT");
    seen.add(item.productId);
    const ids = [item.productId, ...(products.get(item.productId)?.bundleItems.map(part => part.componentId) || [])];
    for (const id of ids) {
      const product = products.get(id);
      if (product && product.allowedWeekdays.length > 0 && !product.allowedWeekdays.includes(weekday)) throw new BookingError("DATE_WEEKDAY_DISABLED", 409);
    }
  }
}

async function limitFor(tx: Prisma.TransactionClient, demand: CapacityDemand, day: string) {
  const rows = await tx.capacityLimit.findMany({ where: { dimension: demand.dimension, refId: demand.refId, day: { in: [day, "*"] } }, select: { day: true, capacity: true } });
  return rows.find(row => row.day === day)?.capacity ?? rows.find(row => row.day === "*")?.capacity ?? null;
}

// Reserves every dimension atomically. Lock order is sorted so concurrent
// requests cannot deadlock; a single failure rolls the whole request back.
export async function reserveCapacity(db: PrismaClient, request: CapacityRequest, now = new Date()): Promise<CapacityReservation> {
  const day = normalizeDay(request.day);
  const ids = request.items.map(item => item.productId).flatMap(id => [id]);
  const base = await loadProducts(db, ids);
  for (const item of request.items) {
    for (const component of base.get(item.productId)?.bundleItems || []) ids.push(component.componentId);
  }
  const products = await loadProducts(db, [...new Set(ids)]);
  await assertBookingDate(db, day, [...products.values()], now);
  await assertItems(products, request.items, day);
  const demands = expandDemands(products, request.items, request.visitType, request.institution);
  return db.$transaction(async tx => {
    for (const demand of demands) await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${keyOf(demand.dimension, demand.refId) + "@" + day}, 0))`;
    for (const demand of demands) {
      const limit = await limitFor(tx, demand, day);
      const usage = await tx.capacityUsage.findUnique({ where: { day_dimension_refId: { day, dimension: demand.dimension, refId: demand.refId } }, select: { reserved: true, sold: true } });
      const used = (usage?.reserved || 0) + (usage?.sold || 0);
      if (limit !== null && used + demand.quantity > limit) throw new BookingError("QUOTA_FULL", 409);
      await tx.capacityUsage.upsert({
        where: { day_dimension_refId: { day, dimension: demand.dimension, refId: demand.refId } },
        create: { day, dimension: demand.dimension, refId: demand.refId, reserved: demand.quantity },
        update: { reserved: { increment: demand.quantity } },
      });
    }
    return { day, demands };
  }, transactionOptions);
}

export async function releaseCapacity(db: PrismaClient, reservation: Pick<CapacityReservation, "day" | "demands">) {
  await db.$transaction(async tx => {
    for (const demand of reservation.demands) {
      const changed = await tx.capacityUsage.updateMany({ where: { day: reservation.day, dimension: demand.dimension, refId: demand.refId, reserved: { gte: demand.quantity } }, data: { reserved: { decrement: demand.quantity } } });
      if (changed.count !== 1) throw new BookingError("QUOTA_INCONSISTENT", 503);
    }
  }, transactionOptions);
}

// Converts a held reservation into sold capacity (after validated payment).
export async function commitCapacity(db: PrismaClient, reservation: Pick<CapacityReservation, "day" | "demands">) {
  await db.$transaction(async tx => {
    for (const demand of reservation.demands) {
      const changed = await tx.capacityUsage.updateMany({ where: { day: reservation.day, dimension: demand.dimension, refId: demand.refId, reserved: { gte: demand.quantity } }, data: { reserved: { decrement: demand.quantity }, sold: { increment: demand.quantity } } });
      if (changed.count !== 1) throw new BookingError("QUOTA_INCONSISTENT", 503);
    }
  }, transactionOptions);
}
