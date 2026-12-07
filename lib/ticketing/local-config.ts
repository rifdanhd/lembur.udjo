import { BookingError } from "./security";

export function assertLocalAuthDatabase(env: Record<string, string | undefined> = process.env) {
  for (const name of ["DATABASE_URL", "POSTGRES_URL", "DATABASE_URL_UNPOOLED"]) {
    try {
      const url = new URL(env[name] || "");
      if (url.protocol !== "postgresql:" || url.hostname !== "127.0.0.1" || url.port !== "55432" || url.pathname !== "/ticketing_auth_local"
        || [...url.searchParams.keys()].length !== 1 || url.searchParams.get("schema") !== "ticketing") throw new Error();
    } catch { throw new BookingError("LOCAL_DATABASE_REQUIRED", 503); }
  }
}

export function localSmtpConfig(env: Record<string, string | undefined> = process.env) {
  const host = env.TICKETING_SMTP_HOST || "127.0.0.1";
  // Literal IPs only: do not resolve arbitrary hosts (DNS rebinding) or accept URLs.
  if (!["127.0.0.1", "::1", "localhost"].includes(host) || env.TICKETING_SMTP_PORT !== "11025")
    throw new BookingError("LOCAL_EMAIL_REQUIRED", 503);
  // Pin localhost to a literal loopback address before passing it to SMTP.
  return { host: host === "localhost" ? "127.0.0.1" : host, port: 11025 };
}
