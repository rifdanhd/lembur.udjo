"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
export function VisitorAuthForm({ register, next, google = false, onAuthenticated }: { register: boolean; next: string; google?: boolean; onAuthenticated?: () => void }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = new FormData(event.currentTarget); setBusy(true); setError("");
    try {
      const response = await fetch(`/api/ticketing/auth/${register ? "register" : "login"}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: form.get("email"), password: form.get("password"), ...(register ? { name: form.get("name"), consent: form.get("consent") === "on" } : {}) }) });
      const data = await response.json(); if (!response.ok) throw new Error(data.error || "Akun belum dapat diproses.");
      onAuthenticated?.(); router.replace(next); router.refresh();
    } catch (err) { setError(err instanceof Error ? err.message : "Layanan akun belum dapat dihubungi."); } finally { setBusy(false); }
  }
  const field =
    "mt-2 min-h-12 w-full rounded-xl border border-[#d4e0d7] bg-white px-4 py-3 text-sm focus:border-[#1f4d36] focus:ring-2 focus:ring-[#1f4d36]/10 outline-none transition-all";
  return (
    <form
      method="post"
      action={`/api/ticketing/auth/${register ? "register" : "login"}`}
      onSubmit={submit}
      className="mx-auto max-w-lg space-y-6 rounded-2xl border border-[#d4e0d7] bg-white p-6 sm:p-9 shadow-sm"
    >
      {google && (
        <>
          <a
            href={`/api/ticketing/auth/google?lanjut=${encodeURIComponent(next)}`}
            className="flex min-h-12 w-full items-center justify-center gap-3 rounded-xl border border-[#7d8c83] bg-white px-5 text-sm font-semibold text-[#1a2e22] hover:bg-stone-50 transition-colors shadow-2xs"
          >
            <svg viewBox="0 0 48 48" className="size-5 shrink-0">
              <path
                fill="#EA4335"
                d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z"
              />
              <path
                fill="#4285F4"
                d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z"
              />
              <path
                fill="#FBBC05"
                d="M10.5 28.7c-.5-1.4-.8-3-.8-4.7s.3-3.2.8-4.7l-7.9-6.1C.9 16.4 0 20.1 0 24s.9 7.6 2.6 10.8l7.9-6.1z"
              />
              <path
                fill="#34A853"
                d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.9 2.3-8.4 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z"
              />
            </svg>
            <span>{register ? "Daftar dengan Google" : "Masuk dengan Google"}</span>
          </a>
          <p className="text-center text-xs text-stone-500">atau gunakan email</p>
        </>
      )}
      <noscript>
        <p className="text-sm text-red-800">
          Aktifkan JavaScript untuk menggunakan formulir akun ini.
        </p>
      </noscript>
      <fieldset disabled={busy} className="space-y-6">
        {register && (
          <label className="block text-sm font-medium text-[#1f4d36]">
            Nama lengkap
            <input
              name="name"
              autoComplete="name"
              minLength={2}
              maxLength={100}
              required
              className={field}
            />
          </label>
        )}
        <label className="block text-sm font-medium text-[#1f4d36]">
          Email
          <input
            name="email"
            type="email"
            autoComplete="email"
            maxLength={254}
            required
            className={field}
          />
        </label>
        <label className="block text-sm font-medium text-[#1f4d36]">
          Kata sandi
          <input
            name="password"
            type="password"
            autoComplete={register ? "new-password" : "current-password"}
            minLength={register ? 8 : 1}
            maxLength={128}
            required
            className={field}
          />
        </label>
        {register && (
          <>
            <p className="text-xs leading-6 text-stone-500">
              Gunakan minimal 8 karakter. Pilih kata sandi yang unik untuk akun ini.
            </p>
            <label className="flex items-start gap-3 text-xs leading-6 text-stone-600">
              <input
                name="consent"
                type="checkbox"
                required
                className="mt-1 size-4 shrink-0 accent-[#1f4d36]"
              />
              Saya menyetujui penggunaan nama dan email untuk mengelola akun, pesanan, dan tiket saya.
            </label>
          </>
        )}
        <button
          type="submit"
          className="min-h-12 w-full rounded-full bg-[#ea580c] px-6 py-3 text-sm font-semibold text-white disabled:opacity-50 hover:bg-[#c2410c] transition-colors shadow-sm"
        >
          {busy ? "Memproses…" : register ? "Buat akun" : "Masuk"}
        </button>
      </fieldset>
      {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
      <p className="text-center text-sm text-stone-500">
        {!register ? (
          <>
            <Link
              href="/lupa-sandi"
              className="text-[#1f4d36] font-semibold underline underline-offset-4 hover:text-[#2f6b47]"
            >
              Lupa kata sandi?
            </Link>
          </>
        ) : (
          <>
            <Link
              href="/masuk"
              className="text-[#1f4d36] font-semibold underline underline-offset-4 hover:text-[#2f6b47]"
            >
              Sudah punya akun? Masuk
            </Link>
          </>
        )}
      </p>
    </form>
  );
}
