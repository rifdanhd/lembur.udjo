"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, LockKeyhole } from "lucide-react";
import { buttonPrimary, inputClass, labelClass } from "./shared";

export default function StaffLogin() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/staff/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Email atau kata sandi tidak sesuai.");
      router.push("/admin/social-media");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal masuk.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f2f5f2] px-4 py-10">
      <section className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-6 shadow-sm sm:p-8">
        <span className="flex size-12 items-center justify-center rounded-2xl bg-[#d4e0d7] text-[#1f4d36]">
          <LockKeyhole className="size-5" aria-hidden="true" />
        </span>
        <h1 className="mt-4 text-2xl font-semibold text-[#1f4d36]">Masuk Content Center</h1>
        <p className="mt-2 text-sm leading-6 text-stone-600">
          Gunakan akun staf Lembur Udjo. Peran akun menentukan akses editor, reviewer, atau viewer.
        </p>
        <form onSubmit={submit} className="mt-6 space-y-4">
          <div>
            <label className={labelClass} htmlFor="login-email">Email</label>
            <input id="login-email" type="email" autoComplete="email" required className={inputClass} value={email} onChange={(event) => setEmail(event.target.value)} />
          </div>
          <div>
            <label className={labelClass} htmlFor="login-password">Kata sandi</label>
            <input id="login-password" type="password" autoComplete="current-password" required className={inputClass} value={password} onChange={(event) => setPassword(event.target.value)} />
          </div>
          {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
          <button type="submit" className={`${buttonPrimary} w-full`} disabled={busy}>
            {busy && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
            Masuk
          </button>
        </form>
        <p className="mt-5 text-xs leading-5 text-stone-500">
          Akun dikelola oleh administrator melalui modul petugas. Modul tiket, booking, dan pembayaran tidak berubah.
        </p>
      </section>
    </main>
  );
}
