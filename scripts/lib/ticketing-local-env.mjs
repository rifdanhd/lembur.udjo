import { mkdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { randomBytes } from 'node:crypto';

export const localRoot = resolve('.local/ticketing-auth');
export const pgBin = process.env.TICKETING_LOCAL_PG_BIN || '/usr/local/opt/postgresql@18/bin';
export function localEnv() {
  mkdirSync(localRoot, { recursive: true, mode: 0o700 });
  const file = resolve(localRoot, 'secrets.json');
  if (!existsSync(file)) writeFileSync(file, JSON.stringify({ password: randomBytes(24).toString('hex'), otpSecret: randomBytes(32).toString('hex'), payloadSecret: randomBytes(32).toString('hex') }), { mode: 0o600, flag: 'wx' });
  const secrets = JSON.parse(readFileSync(file, 'utf8'));
  const database = `postgresql://ticketing_local:${secrets.password}@127.0.0.1:55432/ticketing_auth_local?schema=ticketing`;
  return { ...process.env, DATABASE_URL: database, POSTGRES_URL: database, DATABASE_URL_UNPOOLED: database, PGPASSWORD: secrets.password,
    TICKETING_AUTH_LOCAL: 'true', TICKETING_OTP_SECRET: secrets.otpSecret, TICKETING_SMTP_HOST: '127.0.0.1', TICKETING_SMTP_PORT: '11025',
    CRM_SECRET: secrets.payloadSecret, CRM_PASSWORD: '', TICKETING_TRUST_PROXY: 'false', PAYLOAD_SECRET: secrets.payloadSecret, RESEND_API_KEY: '', EMAIL_FROM: 'Lembur Udjo Lokal <akun@lembur.test>',
    GOOGLE_CLIENT_ID: '', GOOGLE_CLIENT_SECRET: '', MIDTRANS_SERVER_KEY: '', TICKETING_SANDBOX_ENABLED: 'false', TICKETING_SALES_APPROVED: 'false',
    NEXT_PUBLIC_SHOW_COMING_SOON: 'false', BOOKING_PUBLIC_URL: 'http://localhost:3001' };
}
