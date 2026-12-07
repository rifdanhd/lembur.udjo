import { randomBytes } from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import { z } from "zod";
import { BookingError, digest } from "./security";
import { sendWhatsApp } from "./fonnte";

export const phoneSchema = z.string().trim().regex(/^(?:\+62|62|0)8\d{7,12}$/, "Gunakan nomor WhatsApp Indonesia yang valid.").transform((v) => v.replace(/\D/g, "").replace(/^0/, "62").replace(/^62/, "+62"));

const OTP_TTL_MS = 5 * 60_000;
const MAX_ATTEMPTS = 5;
const RESEND_COOLDOWN_MS = 60_000;

function generateCode(): string {
  // 6 digit, leading zeros allowed
  return String(Math.floor(Math.random() * 1_000_000)).padStart(6, "0");
}

export async function requestPhoneOtp(db: PrismaClient, phoneRaw: string) {
  const phone = phoneSchema.parse(phoneRaw);
  // cooldown check
  const recent = await db.phoneOtp.findFirst({
    where: { phone, createdAt: { gt: new Date(Date.now() - RESEND_COOLDOWN_MS) } },
    orderBy: { createdAt: "desc" },
  });
  if (recent) throw new BookingError("RATE_LIMITED", 429);

  const code = generateCode();
  const codeHash = digest(code);
  const expiresAt = new Date(Date.now() + OTP_TTL_MS);
  await db.phoneOtp.create({ data: { phone, codeHash, expiresAt } });

  const sent = await sendWhatsApp(phone, `Kode verifikasi Lembur Udjo Anda: ${code}. Berlaku 5 menit. Jangan bagikan ke siapapun.`);
  if (!sent.ok) {
    // keep record for debugging but throw
    throw new BookingError("GATEWAY_UNAVAILABLE", 502);
  }
  return { ok: true, expiresIn: OTP_TTL_MS };
}

export async function verifyPhoneOtp(db: PrismaClient, phoneRaw: string, codeRaw: string, visitorId?: string) {
  const phone = phoneSchema.parse(phoneRaw);
  const code = z.string().trim().regex(/^\d{6}$/).parse(codeRaw);
  const record = await db.phoneOtp.findFirst({
    where: { phone, consumedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: "desc" },
  });
  if (!record) throw new BookingError("OTP_INVALID_OR_EXPIRED", 400);
  if (record.attempts >= MAX_ATTEMPTS) throw new BookingError("OTP_TOO_MANY_ATTEMPTS", 429);

  // increment attempts
  await db.phoneOtp.update({ where: { id: record.id }, data: { attempts: { increment: 1 } } });

  if (digest(code) !== record.codeHash) throw new BookingError("OTP_INVALID_OR_EXPIRED", 400);

  // consume
  await db.phoneOtp.update({ where: { id: record.id }, data: { consumedAt: new Date() } });

  // mark visitor phone verified if visitorId provided and phone matches/unset
  if (visitorId) {
    await db.visitorAccount.updateMany({
      where: { id: visitorId },
      data: { phone, phoneVerifiedAt: new Date() },
    });
  }
  return { ok: true, phone };
}