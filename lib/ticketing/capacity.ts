import { Prisma, type CapacityDimension, type PrismaClient, type VisitType } from "@prisma/client";
import { BookingError } from "./security";
import { jakartaDate } from "./availability";

export type CapacityItem = { productId: string; quantity: number };
export type CapacityRequest = { day: string; items: CapacityItem[]; visitType?: VisitType; institution?: string; scheduleId?: string };
export type CapacityDemand = { dimension: CapacityDimension; refId: string; quantity: number };
export type CapacityReservation = { day: string; demands: CapacityDemand[] };
export type PreviousReservation = { day: string; demands: CapacityDemand[] };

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
export async function assertBookingDate(db: PrismaClient | Prisma.TransactionClient, day: string, products: { allowedWeekdays: number[] }[] = [], now = new Date()) {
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
// When a schedule is supplied its capacity is tracked as the SCHEDULE dimension.
export function expandDemands(products: Map<string, ProductShape>, items: CapacityItem[], visitType?: VisitType, institution?: string, scheduleId?: string) {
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
  if (scheduleId) add("SCHEDULE", scheduleId, total);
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

export type PreparedCapacity = { day: string; demands: CapacityDemand[]; scheduleCapacity: number | null };

// Validates a request and computes its demands. The result can be applied inside
// an existing transaction (order creation) or through reserveCapacity.
export async function prepareCapacity(db: PrismaClient | Prisma.TransactionClient, request: CapacityRequest, now = new Date()): Promise<PreparedCapacity> {
  const day = normalizeDay(request.day);
  const ids = request.items.map(item => item.productId).flatMap(id => [id]);
  const base = await loadProducts(db, ids);
  for (const item of request.items) {
    for (const component of base.get(item.productId)?.bundleItems || []) ids.push(component.componentId);
  }
  const products = await loadProducts(db, [...new Set(ids)]);
  await assertBookingDate(db, day, [...products.values()], now);
  await assertItems(products, request.items, day);
  let scheduleCapacity: number | null = null;
  if (request.scheduleId) {
    const schedule = await db.schedule.findUnique({ where: { id: request.scheduleId }, select: { date: true, session: true, capacity: true, active: true } });
    if (!schedule || !schedule.active) throw new BookingError("SCHEDULE_UNAVAILABLE", 409);
    if (schedule.date.toISOString().slice(0, 10) !== day) throw new BookingError("SCHEDULE_UNAVAILABLE", 409);
    if (!(Date.parse(`${day}T${schedule.session}:00+07:00`) > now.getTime())) throw new BookingError("SCHEDULE_UNAVAILABLE", 409);
    scheduleCapacity = schedule.capacity;
  }
  return { day, demands: expandDemands(products, request.items, request.visitType, request.institution, request.scheduleId), scheduleCapacity };
}

async function limitFor(tx: Prisma.TransactionClient, demand: CapacityDemand, day: string) {
  const rows = await tx.capacityLimit.findMany({ where: { dimension: demand.dimension, refId: demand.refId, day: { in: [day, "*"] } }, select: { day: true, capacity: true } });
  return rows.find(row => row.day === day)?.capacity ?? rows.find(row => row.day === "*")?.capacity ?? null;
}

// Releases a held reservation inside an existing transaction. Fails loudly if
// stored counters drift, so a corrupted ledger cannot silently free capacity.
export async function releaseCapacityTx(tx: Prisma.TransactionClient, reservation: PreviousReservation) {
  for (const demand of reservation.demands) {
    const changed = await tx.capacityUsage.updateMany({ where: { day: reservation.day, dimension: demand.dimension, refId: demand.refId, reserved: { gte: demand.quantity } }, data: { reserved: { decrement: demand.quantity } } });
    if (changed.count !== 1) throw new BookingError("QUOTA_INCONSISTENT", 503);
  }
}

// Atomically releases an optional previous hold and reserves the prepared
// demands. Used by the cart (adjust quantity) and order creation (cart -> order).
export async function applyCapacityTx(tx: Prisma.TransactionClient, prepared: PreparedCapacity, previous?: PreviousReservation | null) {
  const keys = new Set<string>();
  for (const demand of previous?.demands || []) keys.add(`${previous!.day}|${keyOf(demand.dimension, demand.refId)}`);
  for (const demand of prepared.demands) keys.add(`${prepared.day}|${keyOf(demand.dimension, demand.refId)}`);
  for (const key of [...keys].sort()) {
    const [day, demandKey] = key.split("|");
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`${demandKey}@${day}`}, 0))`;
  }
  if (previous) await releaseCapacityTx(tx, previous);
  for (const demand of prepared.demands) {
    let limit = await limitFor(tx, demand, prepared.day);
    if (demand.dimension === "SCHEDULE") {
      // Read the current schedule after the shared advisory lock. A cart may
      // have prepared its request before an admin changed the capacity.
      const schedule = await tx.schedule.findUnique({ where: { id: demand.refId }, select: { date: true, capacity: true, active: true } });
      if (!schedule?.active || schedule.date.toISOString().slice(0, 10) !== prepared.day) throw new BookingError("SCHEDULE_UNAVAILABLE", 409);
      limit = Math.min(limit ?? schedule.capacity, schedule.capacity);
    }
    const usage = await tx.capacityUsage.findUnique({ where: { day_dimension_refId: { day: prepared.day, dimension: demand.dimension, refId: demand.refId } }, select: { reserved: true, sold: true } });
    const used = (usage?.reserved || 0) + (usage?.sold || 0);
    if (limit !== null && used + demand.quantity > limit) throw new BookingError("QUOTA_FULL", 409);
    await tx.capacityUsage.upsert({
      where: { day_dimension_refId: { day: prepared.day, dimension: demand.dimension, refId: demand.refId } },
      create: { day: prepared.day, dimension: demand.dimension, refId: demand.refId, reserved: demand.quantity },
      update: { reserved: { increment: demand.quantity } },
    });
  }
}

// Reserves every dimension atomically. Lock order is sorted so concurrent
// requests cannot deadlock; a single failure rolls the whole request back.
export async function reserveCapacity(db: PrismaClient, request: CapacityRequest, now = new Date()): Promise<CapacityReservation> {
  const prepared = await prepareCapacity(db, request, now);
  await db.$transaction(async tx => { await applyCapacityTx(tx, prepared); }, transactionOptions);
  return { day: prepared.day, demands: prepared.demands };
}

// Swaps one hold for another atomically, so changing a cart quantity never
// leaves the seat released long enough for a competing buyer to take it.
export async function adjustCapacity(db: PrismaClient, previous: CapacityReservation | null, request: CapacityRequest, now = new Date()): Promise<CapacityReservation> {
  const prepared = await prepareCapacity(db, request, now);
  await db.$transaction(async tx => { await applyCapacityTx(tx, prepared, previous); }, transactionOptions);
  return { day: prepared.day, demands: prepared.demands };
}

export async function releaseCapacity(db: PrismaClient, reservation: Pick<CapacityReservation, "day" | "demands">) {
  await db.$transaction(async tx => { await releaseCapacityTx(tx, reservation); }, transactionOptions);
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

// Transaction-scoped payment commit, used by applyPaymentStatus to keep the
// ticket issuance and capacity conversion in one atomic unit.
export async function commitCapacityTx(tx: Prisma.TransactionClient, reservation: PreviousReservation) {
  for (const demand of reservation.demands) {
    const changed = await tx.capacityUsage.updateMany({ where: { day: reservation.day, dimension: demand.dimension, refId: demand.refId, reserved: { gte: demand.quantity } }, data: { reserved: { decrement: demand.quantity }, sold: { increment: demand.quantity } } });
    if (changed.count !== 1) throw new BookingError("QUOTA_INCONSISTENT", 503);
  }
}
