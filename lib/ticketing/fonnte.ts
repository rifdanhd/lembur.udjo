// Minimal Fonnte WhatsApp sender. Uses env FONNTE_TOKEN.
// Docs: https://docs.fonnte.com/api-send-message/

export function fonnteToken() {
  return process.env.FONNTE_TOKEN || process.env.FONNTE_API_TOKEN || "";
}

export async function sendWhatsApp(phone: string, message: string): Promise<{ ok: boolean; detail?: string }> {
  const token = fonnteToken();
  if (!token) return { ok: false, detail: "FONNTE_TOKEN belum dikonfigurasi." };
  const normalized = phone.replace(/\D/g, "").replace(/^0/, "62");
  try {
    const response = await fetch("https://api.fonnte.com/send", {
      method: "POST",
      headers: { Authorization: token, "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ target: normalized, message }).toString(),
      signal: AbortSignal.timeout(10_000),
      cache: "no-store",
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) return { ok: false, detail: `HTTP ${response.status}` };
    if (data?.status === false) return { ok: false, detail: String(data?.reason || data?.detail || "gagal") };
    return { ok: true };
  } catch (error) {
    return { ok: false, detail: error instanceof Error ? error.message : "network error" };
  }
}