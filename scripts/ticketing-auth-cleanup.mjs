import { PrismaClient } from '@prisma/client';
import { assertLocalAuthDatabase } from '../lib/ticketing/local-config.ts';
import { cleanExpiredOtps } from '../lib/ticketing/email-otp.ts';
assertLocalAuthDatabase();
const db = new PrismaClient();
try { console.log('OTP kedaluwarsa dibersihkan:', await cleanExpiredOtps(db)); }
finally { await db.$disconnect(); }
