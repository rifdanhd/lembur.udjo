import { NextRequest } from "next/server";
import { ticketingDb } from "@/lib/ticketing/db";
import { BookingError, allowTicketHost, boundedJson, digest, requireSameOrigin } from "@/lib/ticketing/security";
import { json, failure } from "@/lib/ticketing/http";
import { authClientIp, authRateLimit } from "@/lib/ticketing/auth-rate-limit";
import { sendEmailOtp, verifyEmailOtp, otpEmailSchema, otpVerifySchema } from "@/lib/ticketing/email-otp";
import { VISITOR_COOKIE, SESSION_SECONDS, createVisitorSession, visitorSession, registerVisitor, loginVisitor, loginSchema, registrationSchema } from "@/lib/ticketing/visitor-auth";

export const runtime = "nodejs";
type Context = { params: Promise<{ action: string }> };
export async function GET(request: NextRequest, context: Context) {
  try {
    allowTicketHost(request);
    if ((await context.params).action !== "session") throw new BookingError("NOT_FOUND", 404);
    const session = await visitorSession(ticketingDb(), request.cookies.get(VISITOR_COOKIE)?.value);
    return json({ visitor: session?.visitor || null });
  } catch (error) { return failure(error); }
}
export async function POST(request: NextRequest, context: Context) {
  try {
    allowTicketHost(request); requireSameOrigin(request);
    const { action } = await context.params;
    if (!["register", "login", "logout", "send-otp", "verify-otp"].includes(action)) throw new BookingError("NOT_FOUND", 404);
    const db = ticketingDb();
    const ip = authClientIp(request);
    await authRateLimit(db, `visitor-${action}-ip`, ip, action === "register" ? 5 : 30, 15 * 60_000);
    const oldToken = request.cookies.get(VISITOR_COOKIE)?.value;
    const secure = !/^(localhost|127\.0\.0\.1|(?:ticket|booking)\.localhost)(:\d+)?$/.test(request.headers.get("host") || "");
    if (action === "logout") {
      if (oldToken) await db.visitorSession.deleteMany({ where: { tokenHash: digest(oldToken) } });
      const response = json({ ok: true });
      response.cookies.set(VISITOR_COOKIE, "", { httpOnly: true, secure, sameSite: "lax", path: "/", maxAge: 0 });
      return response;
    }
    const body = await boundedJson(request, 4096);
    if (action === "send-otp") {
      const parsed = otpEmailSchema.safeParse(body);
      if (!parsed.success) throw new BookingError("AUTH_INPUT_INVALID");
      await sendEmailOtp(db, parsed.data.email, ip);
      return json({ ok: true, message: "Jika akun memerlukan verifikasi, kode telah dikirim ke email.", resendAfterSeconds: 60 });
    }
    if (action === "verify-otp") {
      const parsed = otpVerifySchema.safeParse(body);
      if (!parsed.success) throw new BookingError("OTP_INVALID");
      await verifyEmailOtp(db, parsed.data.email, parsed.data.code, ip);
      // Verification alone never creates a login session.
      return json({ ok: true, verified: true });
    }
    const parsed = (action === "register" ? registrationSchema : loginSchema).safeParse(body);
    if (!parsed.success) throw new BookingError("AUTH_INPUT_INVALID");
    await authRateLimit(db, `visitor-${action}-email`, parsed.data.email, action === "register" ? 3 : 10, 15 * 60_000);
    if (action === "register") {
      await registerVisitor(db, registrationSchema.parse(body));
      // Account remains available for resend if SMTP fails. No session issued.
      await sendEmailOtp(db, parsed.data.email, ip);
      return json({ verificationRequired: true, resendAfterSeconds: 60 }, 201);
    }
    const visitor = await loginVisitor(db, loginSchema.parse(body));
    const session = await createVisitorSession(db, visitor.id);
    if (oldToken) await db.visitorSession.deleteMany({ where: { tokenHash: digest(oldToken) } });
    const response = json({ visitor });
    response.cookies.set(VISITOR_COOKIE, session.token, { httpOnly: true, secure, sameSite: "lax", path: "/", maxAge: SESSION_SECONDS });
    return response;
  } catch (error) { return failure(error); }
}
