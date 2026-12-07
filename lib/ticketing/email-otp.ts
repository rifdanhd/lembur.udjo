import { createHmac, randomInt } from "node:crypto";
import type { Prisma, PrismaClient } from "@prisma/client";
import { z } from "zod";
import { BookingError, equalSecret } from "./security";
import { authRateLimit } from "./auth-rate-limit";
import { localEmailTransport, type EmailTransport } from "./email";

export const otpEmailSchema = z.object({ email: z.email().trim().max(254).transform(v => v.toLowerCase()) }).strict();
export const otpVerifySchema = otpEmailSchema.extend({ code: z.string().regex(/^\d{6}$/) });
export const OTP_TTL_MS = 5 * 60_000;
export const OTP_RESEND_MS = 60_000;

function otpHash(visitorId: string, code: string) {
  const secret = process.env.TICKETING_OTP_SECRET || "";
  if (secret.length < 32 || /replace|placeholder/i.test(secret)) throw new BookingError("OTP_CONFIGURATION", 503);
  return createHmac("sha256", secret).update(`verify-email:${visitorId}:${code}`).digest("hex");
}
async function lockVisitor(tx: Prisma.TransactionClient, email: string) {
  await tx.$queryRaw`SELECT id FROM "ticketing"."VisitorAccount" WHERE email = ${email} FOR UPDATE`;
  return tx.visitorAccount.findUnique({ where: { email } });
}
export async function cleanExpiredOtps(db: PrismaClient, now = new Date()) {
  // Used OTPs are deleted atomically at verification, expired ones in this bounded job.
  return db.$executeRaw`DELETE FROM "ticketing"."EmailVerificationOtp" WHERE "visitorId" IN
    (SELECT "visitorId" FROM "ticketing"."EmailVerificationOtp" WHERE "expiresAt" <= (${now}::timestamptz AT TIME ZONE 'UTC') ORDER BY "expiresAt" LIMIT 500)`;
}
export async function sendEmailOtp(db: PrismaClient, email: string, ip: string, now = new Date(), transport?: EmailTransport) {
  email = otpEmailSchema.parse({ email }).email;
  await authRateLimit(db, "otp-send-ip", ip, 20, 15 * 60_000, now);
  await authRateLimit(db, "otp-send-email", email, 5, 15 * 60_000, now);
  await cleanExpiredOtps(db, now);
  const mail = transport || localEmailTransport();
  await db.$transaction(async tx => {
    const visitor = await lockVisitor(tx, email);
    // Same public response for unknown and already verified addresses.
    if (!visitor || visitor.emailVerifiedAt) return;
    const previous = await tx.emailVerificationOtp.findUnique({ where: { visitorId: visitor.id } });
    if (previous && previous.resendAfter > now) throw new BookingError("OTP_RESEND_WAIT", 429);
    let code: string;
    do { code = randomInt(0, 1_000_000).toString().padStart(6, "0"); } while (previous && equalSecret(previous.codeHash, otpHash(visitor.id, code)));
    const data = { codeHash: otpHash(visitor.id, code), expiresAt: new Date(now.getTime() + OTP_TTL_MS), resendAfter: new Date(now.getTime() + OTP_RESEND_MS), attempts: 0, createdAt: now };
    await tx.emailVerificationOtp.upsert({ where: { visitorId: visitor.id }, create: { visitorId: visitor.id, ...data }, update: data });
    await mail.send({ to: email, subject: "Kode verifikasi akun Lembur Udjo", text: `Kode verifikasi Anda: ${code}\nBerlaku 5 menit. Jangan bagikan kode ini.\nEmail pengujian lokal Lembur Udjo Parahyangan.` }, `otp-${visitor.id}-${now.getTime()}`);
  }, { maxWait: 10_000, timeout: 20_000 });
}
export async function verifyEmailOtp(db: PrismaClient, email: string, code: string, ip: string, now = new Date()) {
  ({ email, code } = otpVerifySchema.parse({ email, code }));
  // Validate the secret before consuming an attempt.
  otpHash("configuration-check", "000000");
  await authRateLimit(db, "otp-verify-ip", ip, 30, 15 * 60_000, now);
  await authRateLimit(db, "otp-verify-email", email, 10, 15 * 60_000, now);
  await cleanExpiredOtps(db, now);
  const error = await db.$transaction(async tx => {
    const visitor = await lockVisitor(tx, email);
    if (!visitor || visitor.emailVerifiedAt) return "OTP_INVALID";
    const otp = await tx.emailVerificationOtp.findUnique({ where: { visitorId: visitor.id } });
    if (!otp || otp.expiresAt <= now) return "OTP_INVALID";
    if (otp.attempts >= 5) return "OTP_ATTEMPTS";
    const correct = equalSecret(otp.codeHash, otpHash(visitor.id, code));
    await tx.emailVerificationOtp.update({ where: { visitorId: visitor.id }, data: { attempts: { increment: 1 } } });
    if (!correct) return "OTP_INVALID";
    await tx.visitorAccount.update({ where: { id: visitor.id }, data: { emailVerifiedAt: now } });
    await tx.emailVerificationOtp.delete({ where: { visitorId: visitor.id } });
    return null;
  });
  // Throw outside the transaction so incorrect attempts remain committed.
  if (error) throw new BookingError(error, error === "OTP_ATTEMPTS" ? 429 : 400);
}
