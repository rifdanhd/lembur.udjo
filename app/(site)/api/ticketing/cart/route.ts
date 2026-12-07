import { NextRequest } from "next/server";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { ticketingDb } from "@/lib/ticketing/db";
import { requireSandbox } from "@/lib/ticketing/config";
import { BookingError, boundedJson, requireSameOrigin } from "@/lib/ticketing/security";
import { getCart, setCartLine, removeCartLine } from "@/lib/ticketing/carts";
import { failure, json, limited } from "@/lib/ticketing/http";
import { VISITOR_COOKIE, visitorSession } from "@/lib/ticketing/visitor-auth";

export const runtime = "nodejs";
const CART_COOKIE = "lup_cart";
const TOKEN = /^[a-f0-9]{64}$/;

const lineSchema = z.object({
  category: z.string().regex(/^[a-z0-9-]{1,100}$/),
  categoryName: z.string().max(100).optional(),
  productId: z.string().min(1).max(100).optional(),
  scheduleId: z.string().min(1).max(100).optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  session: z.string().min(1).max(80).optional(),
  quantity: z.number().int().min(0).max(20),
  example: z.boolean().optional(),
  mode: z.enum(["set", "add"]).optional(),
}).strict();

function tokenFor(request: NextRequest) {
  const existing = request.cookies.get(CART_COOKIE)?.value;
  return existing && TOKEN.test(existing) ? existing : randomBytes(32).toString("hex");
}
function withCookie(response: Response, token: string) {
  response.headers.append("Set-Cookie", `${CART_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${60 * 60 * 24 * 30}${process.env.NODE_ENV === "production" ? "; Secure" : ""}`);
  return response;
}

export async function GET(request: NextRequest) {
  try {
    requireSandbox();
    const token = tokenFor(request);
    const db = ticketingDb();
    const session = await visitorSession(db, request.cookies.get(VISITOR_COOKIE)?.value);
    const cart = await getCart(db, token, session?.visitor.id);
    return withCookie(json(cart), token);
  } catch (error) { return failure(error); }
}

export async function POST(request: NextRequest) {
  try {
    requireSameOrigin(request);
    requireSandbox();
    await limited(request, "cart", 60);
    const parsed = lineSchema.safeParse(await boundedJson(request));
    if (!parsed.success) throw new BookingError("INVALID_INPUT");
    const token = tokenFor(request);
    const db = ticketingDb();
    const session = await visitorSession(db, request.cookies.get(VISITOR_COOKIE)?.value);
    const cart = await setCartLine(db, token, parsed.data, session?.visitor.id);
    return withCookie(json(cart), token);
  } catch (error) { return failure(error); }
}

export async function DELETE(request: NextRequest) {
  try {
    requireSameOrigin(request);
    requireSandbox();
    await limited(request, "cart-change", 60);
    const parsed = z.object({ lineKey: z.string().min(1).max(200) }).strict().safeParse(await boundedJson(request));
    if (!parsed.success) throw new BookingError("INVALID_INPUT");
    const token = tokenFor(request);
    const db = ticketingDb();
    const session = await visitorSession(db, request.cookies.get(VISITOR_COOKIE)?.value);
    const cart = await removeCartLine(db, token, parsed.data.lineKey, session?.visitor.id);
    return withCookie(json(cart), token);
  } catch (error) { return failure(error); }
}
