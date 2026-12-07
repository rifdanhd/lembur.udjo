import { isIP } from "node:net";
import type { PrismaClient } from "@prisma/client";
import { BookingError, digest } from "./security";

export function authClientIp(request: Request) {
  if (process.env.TICKETING_TRUST_PROXY === "true") {
    const value = request.headers.get("x-real-ip") || "";
    return isIP(value) ? value : "unavailable";
  }
  // Next's Request has no trustworthy socket IP. Local direct traffic shares
  // one conservative bucket; forwarded headers cannot bypass it.
  return "direct-connection";
}

export async function authRateLimit(db: PrismaClient, scope: string, identity: string, limit: number, windowMs: number, now = new Date()) {
  const window = Math.floor(now.getTime() / windowMs);
  const key = digest(`auth:${scope}:${identity}:${window}`);
  const row = await db.rateLimit.upsert({ where: { key }, create: { key, count: 1, expiresAt: new Date((window + 1) * windowMs) }, update: { count: { increment: 1 } } });
  if (row.count > limit) throw new BookingError("RATE_LIMITED", 429);
}
