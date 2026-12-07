import { NextRequest } from "next/server";
import { ticketingDb } from "@/lib/ticketing/db";
import { BookingError, allowTicketHost, boundedJson, requireSameOrigin } from "@/lib/ticketing/security";
import { json, failure, limited } from "@/lib/ticketing/http";
import { rateLimit } from "@/lib/ticketing/orders";
import { VISITOR_COOKIE, visitorSession } from "@/lib/ticketing/visitor-auth";
import { requestPhoneOtp, verifyPhoneOtp, phoneSchema } from "@/lib/ticketing/phone-otp";
import { z } from "zod";

export const runtime = "nodejs";
type Context = { params: Promise<{ action: string }> };

export async function POST(request: NextRequest, context: Context) {
  try {
    allowTicketHost(request); requireSameOrigin(request);
    const { action } = await context.params;
    if (!["request", "verify"].includes(action)) throw new BookingError("NOT_FOUND", 404);
    await limited(request, `phone-otp-${action}`, action === "request" ? 10 : 20);
    const db = ticketingDb();
    const body = await boundedJson(request, 4096);
    if (action === "request") {
      const parsed = z.object({ phone: phoneSchema }).strict().safeParse(body);
      if (!parsed.success) throw new BookingError("INVALID_INPUT");
      await rateLimit(db, "phone-otp-request", parsed.data.phone, 5, 10 * 60_000);
      const result = await requestPhoneOtp(db, parsed.data.phone);
      return json(result, 200);
    }
    const parsed = z.object({ phone: phoneSchema, code: z.string() }).strict().safeParse(body);
    if (!parsed.success) throw new BookingError("INVALID_INPUT");
    const session = await visitorSession(db, request.cookies.get(VISITOR_COOKIE)?.value);
    const result = await verifyPhoneOtp(db, parsed.data.phone, parsed.data.code, session?.visitor.id);
    return json(result, 200);
  } catch (error) { return failure(error); }
}