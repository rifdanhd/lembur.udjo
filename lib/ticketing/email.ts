import { BookingError } from './security';
import nodemailer from 'nodemailer';
import { localSmtpConfig } from './local-config';

export type EmailMessage = { to: string; subject: string; text: string };
export interface EmailTransport {
  send(message: EmailMessage, idempotencyKey: string): Promise<{ id: string }>;
}
export function localEmailTransport(): EmailTransport {
  const smtp = localSmtpConfig();
  const transport = nodemailer.createTransport({ ...smtp, secure: false, ignoreTLS: true,
    connectionTimeout: 5000, greetingTimeout: 5000, socketTimeout: 8000,
    disableFileAccess: true, disableUrlAccess: true, logger: false, debug: false });
  return {
    async send(message) {
      try {
        const result = await transport.sendMail({ from: 'Lembur Udjo Lokal <akun@lembur.test>', to: message.to, subject: message.subject, text: message.text });
        return { id: result.messageId };
      } catch { throw new BookingError('EMAIL_DELIVERY_FAILED', 503); }
    },
  };
}
export function configuredEmailTransport(): EmailTransport | null {
  if (process.env.NODE_ENV !== 'production' || process.env.TICKETING_AUTH_LOCAL === 'true') return localEmailTransport();
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!key || !from) return null;
  return {
    async send(message, idempotencyKey) {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10000),
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', 'Idempotency-Key': idempotencyKey },
        body: JSON.stringify({ from, to: [message.to], subject: message.subject, text: message.text }),
      });
      if (!response.ok) throw new BookingError('EMAIL_DELIVERY_FAILED', 502);
      const body = await response.json();
      if (typeof body.id !== 'string') throw new BookingError('EMAIL_DELIVERY_FAILED', 502);
      return { id: body.id };
    },
  };
}
