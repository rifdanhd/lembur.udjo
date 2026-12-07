"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore, type FormEvent } from "react";
const subscribeHydration = () => () => {};
export function VisitorAuthForm({ register, next, google = false, onAuthenticated }: { register: boolean; next: string; google?: boolean; onAuthenticated?: () => void }) {
  const router = useRouter();
  const ready = useSyncExternalStore(subscribeHydration, () => true, () => false);
  const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = new FormData(event.currentTarget); setBusy(true); setError("");
    try {
      const response = await fetch(`/api/ticketing/auth/${register ? "register" : "login"}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: form.get("email"), password: form.get("password"), ...(register ? { name: form.get("name"), whatsapp: form.get("whatsapp"), consent: form.get("consent") === "on" } : {}) }) });
      const data = await response.json();
      if (data.verificationRequired || data.code === "EMAIL_NOT_VERIFIED") {
        router.push(`/masuk/verifikasi?email=${encodeURIComponent(String(form.get("email")))}&lanjut=${encodeURIComponent(next)}${data.verificationRequired ? "&dikirim=1" : ""}`);
        onAuthenticated?.(); return;
      }
      if (!response.ok) throw new Error(data.error || "Akun belum dapat diproses.");
      onAuthenticated?.(); router.replace(next); router.refresh();
    } catch (err) { setError(err instanceof Error ? err.message : "Layanan akun belum dapat dihubungi."); } finally { setBusy(false); }
  }
  const field = "mt-2 min-h-12 w-full rounded-xl border border-bamboo/20 bg-white px-4 py-3 text-sm focus:border-bamboo focus:ring-2 focus:ring-bamboo/10";
  return <form method="post" action={`/api/ticketing/auth/${register ? "register" : "login"}`} onSubmit={submit} className="mx-auto max-w-lg space-y-6 rounded-2xl border border-bamboo/10 bg-white p-6 sm:p-9">{google && <><a href={`/api/ticketing/auth/google?lanjut=${encodeURIComponent(next)}`} className="flex min-h-12 w-full items-center justify-center gap-3 rounded-xl border border-bamboo/20 bg-white px-5 text-sm font-semibold text-forest">Masuk dengan Google</a><p className="text-center text-xs text-stone-500">atau gunakan email</p></>}<noscript><p className="text-sm text-red-800">Aktifkan JavaScript untuk menggunakan formulir akun ini.</p></noscript><fieldset disabled={busy || !ready} className="space-y-6">{register && <label className="block text-sm font-medium text-forest">Nama lengkap<input name="name" autoComplete="name" minLength={2} maxLength={100} required className={field} /></label>}{register && <label className="block text-sm font-medium text-forest">Nomor WhatsApp<input name="whatsapp" type="tel" autoComplete="tel" inputMode="tel" minLength={9} maxLength={16} placeholder="081234567890" required className={field} /></label>}<label className="block text-sm font-medium text-forest">Email<input name="email" type="email" autoComplete="email" maxLength={254} required className={field} /></label><label className="block text-sm font-medium text-forest">Kata sandi<input name="password" type="password" autoComplete={register ? "new-password" : "current-password"} minLength={register ? 12 : 1} maxLength={128} required className={field} /></label>{register && <><p className="text-xs leading-6 text-stone-500">Gunakan minimal 12 karakter. Pilih kata sandi yang unik untuk akun ini.</p><label className="flex items-start gap-3 text-xs leading-6 text-stone-600"><input name="consent" type="checkbox" required className="mt-1 size-4 shrink-0 accent-bamboo" />Saya menyetujui penggunaan nama, email, dan nomor WhatsApp untuk mengelola akun, pesanan, dan tiket saya.</label></>}<button type="submit" className="min-h-12 w-full rounded-full bg-forest px-6 py-3 text-sm font-semibold text-white disabled:opacity-50 hover:bg-forest-light transition-colors">{busy ? "Memproses…" : register ? "Buat akun" : "Masuk"}</button></fieldset>{error && <p role="alert" className="text-sm text-red-800">{error}</p>}<p className="text-center text-sm text-stone-500">{!register ? <><Link href="/lupa-sandi" className="text-bamboo font-semibold underline underline-offset-4">Lupa kata sandi?</Link></> : <><Link href="/masuk" className="text-bamboo font-semibold underline underline-offset-4">Sudah punya akun? Masuk</Link></>}</p></form>;
}
