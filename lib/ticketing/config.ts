import { BookingError } from "./security";

// Sandbox keys always carry the "SB-Mid-server-" prefix and only authenticate
// against the sandbox API. A production key ("Mid-server-" without the SB- prefix,
// or MIDTRANS_IS_PRODUCTION=true) must never activate the sandbox checkout.
function isSandboxServerKey(key: string) {
  return key.startsWith("SB-Mid-server-") && key.length >= 24 && !key.includes("...");
}

function isProductionServerKey(key: string) {
  return !key.startsWith("SB-") && /^Mid-server-[A-Za-z0-9]{20,}$/.test(key) && /[A-Z]/.test(key) && /\d/.test(key);
}

export function sandboxConfig() {
  const key = process.env.MIDTRANS_SERVER_KEY || "";
  const secret = process.env.TICKETING_SECRET || "";
  const sandboxEnabled = process.env.TICKETING_SANDBOX_ENABLED === "true";
  const salesApproved = process.env.TICKETING_SALES_APPROVED === "true";
  const notProduction = process.env.MIDTRANS_IS_PRODUCTION !== "true";
  if (!sandboxEnabled || !salesApproved || !notProduction || !isSandboxServerKey(key) || secret.length < 32) {
    return null;
  }
  return { key, secret };
}

export function requireSandbox() {
  const config = sandboxConfig();
  if (!config) throw new BookingError("CHECKOUT_CLOSED", 503);
  return config;
}

// Jalur pembayaran nyata hanya terbuka saat persetujuan penjualan ON, mode
// produksi nyala, kunci production valid, dan sandbox tidak aktif. Sandbox dan
// production saling eksklusif: tidak ada kombinasi env yang membuka keduanya
// sekaligus.
export function productionConfig() {
  const key = process.env.MIDTRANS_SERVER_KEY || "";
  if (process.env.TICKETING_SANDBOX_ENABLED === "true" || process.env.TICKETING_SALES_APPROVED !== "true" || process.env.MIDTRANS_IS_PRODUCTION !== "true" || !isProductionServerKey(key)) {
    return null;
  }
  return { key };
}

export function requireProduction() {
  const config = productionConfig();
  if (!config) throw new BookingError("REAL_PAYMENT_CLOSED", 503);
  return config;
}

// Demo lokal eksplisit: melewati seluruh panggilan gateway hanya pada database
// `lembur_ticket_demo` di localhost. Tidak pernah aktif di production.
export function localDemoPaymentEnabled() {
  if (process.env.NODE_ENV === "production" || process.env.TICKETING_DEMO_PAYMENT !== "true") return false;
  const urls = [process.env.POSTGRES_URL, process.env.DATABASE_URL, process.env.DATABASE_URL_UNPOOLED];
  if (urls.some(value => !value)) return false;
  return urls.every(value => {
    try {
      const url = new URL(value!);
      return ["127.0.0.1", "localhost"].includes(url.hostname) && url.pathname === "/lembur_ticket_demo";
    } catch { return false; }
  });
}

// Alasan singkat (tanpa rahasia) kenapa sandbox tidak tersedia.
export function sandboxBlockedReasons() {
  const reasons: string[] = [];
  if (process.env.TICKETING_SANDBOX_ENABLED !== "true") reasons.push("TICKETING_SANDBOX_ENABLED");
  if (process.env.TICKETING_SALES_APPROVED !== "true") reasons.push("TICKETING_SALES_APPROVED");
  if (process.env.MIDTRANS_IS_PRODUCTION === "true") reasons.push("MIDTRANS_IS_PRODUCTION");
  const key = process.env.MIDTRANS_SERVER_KEY || "";
  if (!isSandboxServerKey(key)) reasons.push("MIDTRANS_SERVER_KEY");
  if ((process.env.TICKETING_SECRET || "").length < 32) reasons.push("TICKETING_SECRET");
  return reasons;
}
