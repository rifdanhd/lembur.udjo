"use client";
import { useEffect, useState, useSyncExternalStore, type FormEvent } from "react";
import { useRouter } from "next/navigation";
const subscribeHydration = () => () => {};
export function EmailOtpForm({ email: initialEmail, next, initialCooldown }: { email: string; next: string; initialCooldown: number }) {
  const ready = useSyncExternalStore(subscribeHydration, () => true, () => false);
  const [email, setEmail] = useState(initialEmail);
  const [cooldown, setCooldown] = useState(initialCooldown);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const router = useRouter();
  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown(value => Math.max(0, value - 1)), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);
  async function send(action: string, code?: string) {
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch(`/api/ticketing/auth/${action}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, ...(code ? { code } : {}) }) });
      const data = await response.json();
      if (!response.ok) { if (data.code === "OTP_RESEND_WAIT") setCooldown(60); throw new Error(data.error || "Verifikasi belum berhasil."); }
      if (action === "verify-otp") { router.replace(`/masuk?terverifikasi=1&lanjut=${encodeURIComponent(next)}`); router.refresh(); }
      else { setCooldown(60); setMessage("Jika akun memerlukan verifikasi, kode telah dikirim. Periksa email di Mailpit lokal."); }
    } catch (err) { setError(err instanceof Error ? err.message : "Layanan belum dapat dihubungi."); }
    finally { setBusy(false); }
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = new FormData(event.currentTarget); void send("verify-otp", String(form.get("code")));
  }
  const field = "mt-2 min-h-12 w-full rounded-xl border border-forest/20 px-4 text-base";
  return <form onSubmit={submit} className="mx-auto max-w-lg space-y-5 rounded-2xl border border-forest/15 bg-white p-6 sm:p-8">
    <label className="block text-sm font-medium">Email akun<input name="email" type="email" value={email} onChange={event => setEmail(event.target.value)} autoComplete="email" required maxLength={254} className={field} /></label>
    <label className="block text-sm font-medium">Kode verifikasi<input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" minLength={6} maxLength={6} required className={`${field} tracking-[.3em]`} /></label>
    <p className="text-sm leading-6 text-stone-600">Maksimal lima percobaan per kode. Setelah email diverifikasi, Anda perlu masuk dengan kata sandi.</p>
    <button disabled={busy || !ready} className="min-h-12 w-full rounded-full bg-forest px-5 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Memproses…" : "Verifikasi email"}</button>
    <button type="button" disabled={busy || !ready || cooldown > 0 || !email} onClick={() => void send("send-otp")} className="min-h-12 w-full rounded-full border border-forest/20 px-5 text-sm disabled:opacity-50">{cooldown > 0 ? `Kirim ulang dalam ${cooldown} detik` : "Kirim ulang kode"}</button>
    {error && <p role="alert" className="text-sm text-red-800">{error}</p>}{message && <p role="status" className="text-sm text-emerald-900">{message}</p>}
  </form>;
}
