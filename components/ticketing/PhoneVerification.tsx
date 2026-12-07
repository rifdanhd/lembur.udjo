"use client";
import { useState } from "react";
import { Phone, ShieldCheck } from "lucide-react";

export function PhoneVerification({
  initialPhone,
  initialVerified,
}: {
  initialPhone?: string | null;
  initialVerified?: boolean;
}) {
  const [phone, setPhone] = useState(initialPhone || "");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"idle" | "sent">("idle");
  const [verified, setVerified] = useState(Boolean(initialVerified));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function requestOtp() {
    setBusy(true); setError(null); setMessage(null);
    try {
      const res = await fetch("/api/ticketing/phone-otp/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "Gagal mengirim OTP.");
      setStep("sent");
      setMessage("Kode OTP dikirim via WhatsApp. Berlaku 5 menit.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal mengirim OTP.");
    } finally { setBusy(false); }
  }

  async function verifyOtp() {
    setBusy(true); setError(null); setMessage(null);
    try {
      const res = await fetch("/api/ticketing/phone-otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, code }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "Verifikasi gagal.");
      setVerified(true);
      setStep("idle");
      setMessage("Nomor WhatsApp berhasil diverifikasi.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Verifikasi gagal.");
    } finally { setBusy(false); }
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Phone size={15} className="text-[#1f4d36]" />
        <span className="text-sm font-semibold text-stone-800">Verifikasi Nomor WhatsApp</span>
        {verified && (
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
            <ShieldCheck size={13} /> Terverifikasi
          </span>
        )}
      </div>
      <div className="flex flex-col sm:flex-row gap-2">
        <input
          type="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="08xxxxxxxxxx"
          disabled={verified || busy}
          className="flex-1 rounded-xl border border-stone-300 px-3 py-2 text-sm"
        />
        {!verified && step === "idle" && (
          <button
            type="button"
            onClick={requestOtp}
            disabled={busy || !phone}
            className="rounded-xl bg-[#1f4d36] px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
          >
            {busy ? "Mengirim..." : "Kirim OTP"}
          </button>
        )}
      </div>
      {!verified && step === "sent" && (
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            inputMode="numeric"
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            placeholder="Kode 6 digit"
            className="flex-1 rounded-xl border border-stone-300 px-3 py-2 text-sm tracking-widest"
          />
          <button
            type="button"
            onClick={verifyOtp}
            disabled={busy || code.length !== 6}
            className="rounded-xl bg-[#1f4d36] px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
          >
            {busy ? "Memverifikasi..." : "Verifikasi"}
          </button>
          <button
            type="button"
            onClick={() => { setStep("idle"); setCode(""); }}
            className="text-xs text-stone-500 underline"
          >
            Ubah nomor
          </button>
        </div>
      )}
      {message && <p className="text-xs text-emerald-700">{message}</p>}
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
}