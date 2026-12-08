import { randomBytes } from "node:crypto";
import { BookingError, digest, isAllowedRecipient, parseAllowlist } from "./security";

export type WhatsAppMessage = { to: string; text: string };

export interface WhatsAppTransport {
  send(message: WhatsAppMessage, idempotencyKey: string): Promise<{ id: string }>;
}

export function fonnteTransport(): WhatsAppTransport {
  const token = process.env.FONNTE_TOKEN || "";
  if (!token) throw new BookingError("WA_UNAVAILABLE", 503);
  return {
    async send(message) {
      const response = await fetch("https://api.fonnte.com/send", {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(10000),
        headers: { Authorization: token, "Content-Type": "application/json" },
        body: JSON.stringify({ target: message.to.replace(/\D/g, ""), message: message.text }),
      });
      if (!response.ok) throw new BookingError("WA_DELIVERY_FAILED", 502);
      const body = await response.json().catch(() => ({}));
      if (body.status !== true && !body.data) throw new BookingError("WA_DELIVERY_FAILED", 502);
      return { id: String(body.data?.message_id || randomBytes(8).toString("hex")) };
    },
  };
}

export function sandboxWaAllowed(to: string): boolean {
  const allowlist = parseAllowlist(process.env.TICKETING_SANDBOX_WA_ALLOWLIST);
  return isAllowedRecipient(to, allowlist);
}

// Kirim WhatsApp hanya saat penerima di dalam allowlist sandbox. Di luar
// allowlist atau allowlist kosong: dry-run, tidak ada panggilan HTTP ke Fonnte.
export async function sendSandboxWhatsApp(to: string, text: string): Promise<{ sent: boolean; dryRun: boolean; id?: string }> {
  if (!sandboxWaAllowed(to)) {
    return { sent: false, dryRun: true };
  }
  const transport = fonnteTransport();
  const result = await transport.send({ to, text }, digest(`${to}:${text}`));
  return { sent: true, dryRun: false, id: result.id };
}
