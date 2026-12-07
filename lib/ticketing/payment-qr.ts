export type PaymentQr = {
  qrString: string | null;
  qrCodeUrl: string | null;
};

function text(value: unknown, max: number) {
  return typeof value === "string" && value.length > 0 && value.length <= max ? value : null;
}

// Core API keeps the QR image URL inside an actions array. Only the sandbox
// API host and known QR-code paths are accepted before the server fetches it.
export function validQrCodeUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:"
      && url.hostname === "api.sandbox.midtrans.com"
      && (!url.port || url.port === "443")
      && !url.username && !url.password && !url.search && !url.hash
      && /^\/v(?:2|4)\/(?:qris|gopay)\/(?:[A-Za-z0-9-]+\/)?[A-Za-z0-9-]+\/qr-code$/.test(url.pathname);
  } catch { return false; }
}

export function paymentQr(rawResponse: unknown): PaymentQr {
  if (!rawResponse || typeof rawResponse !== "object") return { qrString: null, qrCodeUrl: null };
  const data = rawResponse as { qr_string?: unknown; actions?: unknown };
  let qrCodeUrl: string | null = null;
  if (Array.isArray(data.actions)) {
    for (const action of data.actions) {
      if (!action || typeof action !== "object") continue;
      const item = action as { name?: unknown; url?: unknown };
      if (item.name === "generate-qr-code") {
        const candidate = text(item.url, 2048);
        if (candidate && validQrCodeUrl(candidate)) { qrCodeUrl = candidate; break; }
      }
    }
  }
  return { qrString: text(data.qr_string, 4096), qrCodeUrl };
}
