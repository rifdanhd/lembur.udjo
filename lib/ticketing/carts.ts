import { Prisma, type PrismaClient } from "@prisma/client";
import { BookingError, digest } from "./security";
import { prepareCapacity, applyCapacityTx, releaseCapacityTx, type CapacityDemand } from "./capacity";

export const CART_TTL_MS = 15 * 60_000;
export const CART_MAX_LINES = 10;
export const CART_MAX_VISITORS = 20;

export type CartInput = {
  category: string;
  categoryName?: string;
  productId?: string;
  scheduleId?: string;
  date?: string;
  session?: string;
  quantity: number;
  example?: boolean;
  mode?: "set" | "add";
};
export type CartLineView = {
  id: string; category: string; categoryName?: string;
  productId?: string; scheduleId?: string;
  date: string; session: string; quantity: number; example: boolean;
};
export type CartView = { expiresAt: string; lines: CartLineView[]; count: number };
type StoredItem = { lineKey: string; example: boolean; category: string; categoryName: string | null; productId: string | null; scheduleId: string | null; day: string | null; date: string; session: string; quantity: number; demands: Prisma.JsonValue | null };
const txOptions = { maxWait: 10_000, timeout: 20_000 };

const tokenHash = (token: string) => digest(`cart:${token}`);
const toView = (item: StoredItem): CartLineView => ({ id: item.lineKey, category: item.category, ...(item.categoryName ? { categoryName: item.categoryName } : {}), ...(item.productId ? { productId: item.productId } : {}), ...(item.scheduleId ? { scheduleId: item.scheduleId } : {}), date: item.date, session: item.session, quantity: item.quantity, example: item.example });
const demandsOf = (item: StoredItem) => ({ day: item.day || item.date, demands: (item.demands || []) as CapacityDemand[] });
const lineTotal = (items: StoredItem[], replacing?: string) => items.reduce((sum, item) => sum + (item.lineKey === replacing ? 0 : item.quantity), 0);

async function lockCart(tx: Prisma.TransactionClient, id: string) {
  await tx.$queryRaw`SELECT id FROM "ticketing"."Cart" WHERE id = ${id} FOR UPDATE`;
}
async function releaseItems(tx: Prisma.TransactionClient, items: StoredItem[]) {
  for (const item of items) {
    if (item.example || !item.demands) continue;
    await releaseCapacityTx(tx, demandsOf(item));
  }
}

// Returns the cart (binding it to the visitor when logged in) without extending
// its fixed 15-minute window. An expired cart is released and treated as empty.
export async function getCart(db: PrismaClient, token: string, visitorId?: string, now = new Date()): Promise<CartView> {
  const hash = tokenHash(token);
  const existing = await db.cart.findUnique({ where: { tokenHash: hash }, include: { items: { orderBy: { createdAt: "asc" } } } });
  if (!existing) return { expiresAt: new Date(now.getTime() + CART_TTL_MS).toISOString(), lines: [], count: 0 };
  if (visitorId && existing.visitorId && existing.visitorId !== visitorId) throw new BookingError("CART_FORBIDDEN", 403);
  if (existing.expiresAt <= now) {
    await expireCart(db, existing.id, now);
    return { expiresAt: new Date(now.getTime() + CART_TTL_MS).toISOString(), lines: [], count: 0 };
  }
  if (visitorId && !existing.visitorId) await db.cart.updateMany({ where: { id: existing.id, visitorId: null }, data: { visitorId } });
  const lines = existing.items.map(item => toView(item as StoredItem));
  return { expiresAt: existing.expiresAt.toISOString(), lines, count: lines.reduce((sum, line) => sum + line.quantity, 0) };
}

export async function setCartLine(db: PrismaClient, token: string, input: CartInput, visitorId?: string, now = new Date()): Promise<CartView> {
  const hash = tokenHash(token);
  let lineKey: string;
  let productId: string | undefined;
  let scheduleId: string | undefined;
  let day: string | null = null;
  let date = input.date || "";
  let session = input.session || "";
  if (input.example) {
    if (!input.date || !input.session) throw new BookingError("INVALID_INPUT");
    lineKey = `${input.category}:contoh:${input.date}:${input.session}`;
  } else {
    if (!input.productId || !input.scheduleId) throw new BookingError("INVALID_INPUT");
    productId = input.productId;
    scheduleId = input.scheduleId;
    const schedule = await db.schedule.findUnique({ where: { id: input.scheduleId }, select: { date: true, session: true } });
    if (!schedule) throw new BookingError("SCHEDULE_UNAVAILABLE", 409);
    day = schedule.date.toISOString().slice(0, 10);
    date = day;
    session = schedule.session;
    lineKey = `${input.category}:${input.productId}:${day}:${input.scheduleId}`;
  }
  if (!Number.isSafeInteger(input.quantity) || input.quantity < 0 || input.quantity > CART_MAX_VISITORS) throw new BookingError("INVALID_INPUT");
  await db.$transaction(async tx => {
    let cart = await tx.cart.findUnique({ where: { tokenHash: hash }, include: { items: true } });
    if (cart && cart.expiresAt <= now) {
      await releaseItems(tx, cart.items as StoredItem[]);
      await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
      cart = await tx.cart.update({ where: { id: cart.id }, data: { expiresAt: new Date(now.getTime() + CART_TTL_MS) }, include: { items: true } });
    }
    if (!cart) cart = await tx.cart.create({ data: { tokenHash: hash, visitorId, expiresAt: new Date(now.getTime() + CART_TTL_MS) }, include: { items: true } });
    if (visitorId && cart.visitorId && cart.visitorId !== visitorId) throw new BookingError("CART_FORBIDDEN", 403);
    if (visitorId && !cart.visitorId) await tx.cart.update({ where: { id: cart.id }, data: { visitorId } });
    await lockCart(tx, cart.id);
    const fresh = await tx.cart.findUniqueOrThrow({ where: { id: cart.id }, include: { items: true } });
    const items = fresh.items as StoredItem[];
    const existing = items.find(item => item.lineKey === lineKey);
    const desired = input.mode === "add" ? (existing?.quantity || 0) + input.quantity : input.quantity;
    if (desired === 0) {
      if (existing) {
        if (!existing.example && existing.demands) await releaseCapacityTx(tx, demandsOf(existing));
        await tx.cartItem.delete({ where: { id: itemId(fresh.items, lineKey) } });
      }
      return;
    }
    if (!existing && items.length >= CART_MAX_LINES) throw new BookingError("CART_LIMIT");
    if (lineTotal(items, lineKey) + desired > CART_MAX_VISITORS) throw new BookingError("CART_LIMIT");
    const previous = existing && !existing.example && existing.demands ? demandsOf(existing) : null;
    let prepared = null as Awaited<ReturnType<typeof prepareCapacity>> | null;
    if (!input.example && productId && scheduleId && day) prepared = await prepareCapacity(tx, { day, scheduleId, items: [{ productId, quantity: desired }] }, now);
    if (prepared) await applyCapacityTx(tx, prepared, previous);
    const data = { example: Boolean(input.example), category: input.category, categoryName: input.categoryName || null, productId: productId || null, scheduleId: scheduleId || null, day, date, session, quantity: desired, demands: prepared ? (prepared.demands as unknown as Prisma.InputJsonValue) : Prisma.JsonNull };
    if (existing) await tx.cartItem.update({ where: { id: itemId(fresh.items, lineKey) }, data });
    else await tx.cartItem.create({ data: { cartId: cart.id, lineKey, ...data } });
  }, txOptions);
  return getCart(db, token, visitorId, now);
}

function itemId(items: { id: string; lineKey: string }[], lineKey: string) {
  const item = items.find(entry => entry.lineKey === lineKey);
  if (!item) throw new BookingError("INVALID_INPUT");
  return item.id;
}

export async function removeCartLine(db: PrismaClient, token: string, lineKey: string, visitorId?: string, now = new Date()): Promise<CartView> {
  const hash = tokenHash(token);
  await db.$transaction(async tx => {
    const cart = await tx.cart.findUnique({ where: { tokenHash: hash }, include: { items: true } });
    if (!cart) return;
    if (visitorId && cart.visitorId && cart.visitorId !== visitorId) throw new BookingError("CART_FORBIDDEN", 403);
    await lockCart(tx, cart.id);
    const fresh = await tx.cart.findUniqueOrThrow({ where: { id: cart.id }, include: { items: true } });
    const item = fresh.items.find(entry => entry.lineKey === lineKey);
    if (!item) return;
    const stored = item as StoredItem;
    if (!stored.example && stored.demands) await releaseCapacityTx(tx, demandsOf(stored));
    await tx.cartItem.delete({ where: { id: item.id } });
  }, txOptions);
  return getCart(db, token, visitorId, now);
}

export async function expireCart(db: PrismaClient, cartId: string, now = new Date()) {
  return db.$transaction(async tx => {
    await lockCart(tx, cartId);
    const cart = await tx.cart.findUnique({ where: { id: cartId }, include: { items: true } });
    if (!cart || cart.expiresAt > now) return false;
    await releaseItems(tx, cart.items as StoredItem[]);
    await tx.cart.delete({ where: { id: cart.id } });
    return true;
  }, txOptions);
}

export async function expireCarts(db: PrismaClient, now = new Date()) {
  const due = await db.cart.findMany({ where: { expiresAt: { lte: now } }, select: { id: true }, take: 20, orderBy: { expiresAt: "asc" } });
  for (const cart of due) await expireCart(db, cart.id, now);
}

// Used by order creation: reads the caller's cart inside the order transaction
// and removes its lines so holds are transferred to the order rather than
// released to other buyers.
export async function claimCartTx(tx: Prisma.TransactionClient, token: string, scheduleId: string, visitorId: string | undefined, now = new Date()) {
  const hash = tokenHash(token);
  const cart = await tx.cart.findUnique({ where: { tokenHash: hash }, include: { items: true } });
  if (!cart) return null;
  if (visitorId && cart.visitorId && cart.visitorId !== visitorId) throw new BookingError("CART_FORBIDDEN", 403);
  await lockCart(tx, cart.id);
  const fresh = await tx.cart.findUnique({ where: { id: cart.id }, include: { items: true } });
  if (!fresh) return null;
  if (fresh.expiresAt <= now) throw new BookingError("CART_EXPIRED", 409);
  const items = fresh.items as StoredItem[];
  if (items.some(item => item.example)) throw new BookingError("CART_EXAMPLE", 409);
  if (items.some(item => item.scheduleId !== scheduleId)) throw new BookingError("CART_MULTI_SESSION", 409);
  await tx.cartItem.deleteMany({ where: { cartId: fresh.id } });
  await tx.cart.delete({ where: { id: fresh.id } });
  const quantities = new Map<string, number>();
  const demands = new Map<string, CapacityDemand>();
  for (const item of items) {
    if (item.productId) quantities.set(item.productId, (quantities.get(item.productId) || 0) + item.quantity);
    if (!item.example && item.demands) {
      for (const demand of item.demands as CapacityDemand[]) {
        const key = `${demand.dimension}:${demand.refId}`;
        const current = demands.get(key);
        if (current) current.quantity += demand.quantity;
        else demands.set(key, { ...demand });
      }
    }
  }
  const day = items[0]?.day || items[0]?.date || "";
  return {
    itemsByProduct: [...quantities].map(([productId, quantity]) => ({ productId, quantity })),
    previous: day ? { day, demands: [...demands.values()] } : null,
  };
}
