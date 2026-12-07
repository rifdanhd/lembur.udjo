"use client";

import Image from "next/image";
import Link from "next/link";
import { useId, useRef, useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { useRouter } from "next/navigation";

export function LoginModal({
  google = false,
  next = "/account",
  onOpen,
  trigger,
  triggerClassName,
}: {
  google?: boolean;
  next?: string;
  onOpen?: () => void;
  trigger?: React.ReactNode;
  triggerClassName?: string;
}) {
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const router = useRouter();

  const [mode, setMode] = useState<"login" | "register">("login");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");

  const openModal = () => {
    onOpen?.();
    setError("");
    setMsg("");
    dialog.current?.showModal();
  };

  const closeModal = () => {
    dialog.current?.close();
  };

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMsg("");

    const form = new FormData(event.currentTarget);
    const email = form.get("email") as string;
    const password = form.get("password") as string;
    const name = form.get("name") as string | null;

    try {
      const endpoint =
        mode === "register"
          ? "/api/ticketing/auth/register"
          : "/api/ticketing/auth/login";

      const body =
        mode === "register"
          ? { email, password, name: name || email.split("@")[0], consent: true }
          : { email, password };

      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Gagal memproses akun. Coba lagi.");
      }

      closeModal();
      router.replace(next);
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Layanan akun belum dapat dihubungi."
      );
    } finally {
      setBusy(false);
    }
  }

  const isLogin = mode === "login";

  return (
    <>
      {trigger ? (
        <span onClick={openModal} className="cursor-pointer">
          {trigger}
        </span>
      ) : (
        <button
          type="button"
          onClick={openModal}
          className={
            triggerClassName ||
            "font-serif-ticket text-[19px] font-semibold uppercase tracking-wide transition-opacity hover:opacity-80"
          }
        >
          Masuk / Daftar
        </button>
      )}

      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        className="z-50 m-auto max-h-[90svh] w-full max-w-[900px] overflow-hidden rounded-none border-0 bg-transparent p-0 shadow-2xl backdrop:bg-black/60 backdrop:backdrop-blur-sm sm:rounded-2xl"
        onClick={(event) => {
          if (event.target === event.currentTarget) {
            const bounds = event.currentTarget.getBoundingClientRect();
            if (
              event.clientX < bounds.left ||
              event.clientX > bounds.right ||
              event.clientY < bounds.top ||
              event.clientY > bounds.bottom
            ) {
              closeModal();
            }
          }
        }}
      >
        <div className="flex h-[90svh] w-full flex-col overflow-hidden bg-white sm:h-[520px] sm:flex-row">
          {/* Tombol Tutup */}
          <button
            type="button"
            aria-label="Tutup formulir"
            onClick={closeModal}
            className="absolute right-3 top-3 z-20 flex size-9 items-center justify-center rounded-full bg-white text-[#1f4d36] shadow-md transition-transform hover:scale-105"
          >
            <X size={18} strokeWidth={2.4} />
          </button>

          {/* KIRI: gambar + CTA daftar/masuk */}
          <div className="relative hidden h-full w-1/2 overflow-hidden sm:block">
            <Image
              src="/hero-lembur-udjo.webp"
              alt="Lembur Udjo Parahyangan"
              fill
              sizes="450px"
              className="object-cover object-center"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-black/30" />
            <div className="absolute bottom-8 left-8 right-8 text-white">
              <p className="text-sm font-semibold uppercase tracking-wider opacity-90">
                {isLogin ? "Belum punya akun?" : "Sudah punya akun?"}
              </p>
              <p className="mt-1 font-serif-ticket text-2xl font-bold uppercase tracking-wide">
                {isLogin ? "Daftar Sekarang!" : "Masuk Sekarang!"}
              </p>
              <button
                type="button"
                onClick={() => {
                  setMode(isLogin ? "register" : "login");
                  setError("");
                }}
                className="mt-5 inline-flex h-11 items-center justify-center rounded-[6px] bg-white px-8 font-serif-ticket text-base font-bold uppercase tracking-wider text-[#1f4d36] shadow-sm transition-colors hover:bg-stone-100"
              >
                {isLogin ? "Daftar" : "Masuk"}
              </button>
            </div>
          </div>

          {/* KANAN: form */}
          <div className="flex h-full w-full flex-col justify-center overflow-y-auto p-7 sm:w-1/2 sm:p-10">
            <form onSubmit={handleSubmit} className="space-y-4">
              <h1
                id={titleId}
                className="font-serif-ticket text-3xl font-bold uppercase tracking-wide text-[#1f4d36]"
              >
                {isLogin ? "Masuk" : "Daftar"}
              </h1>

              {mode === "register" && (
                <div>
                  <label className="block text-xs font-semibold text-[#1f4d36] mb-1.5">
                    Nama lengkap
                  </label>
                  <input
                    name="name"
                    type="text"
                    required
                    placeholder="Nama sesuai identitas"
                    className="h-12 w-full rounded-lg border border-[#d4e0d7] px-4 text-sm text-[#1a2e22] outline-none transition-all focus:border-[#2f6b47] focus:ring-2 focus:ring-[#2f6b47]/15"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#1f4d36] mb-1.5">
                  Email atau Nomor Handphone
                </label>
                <input
                  name="email"
                  type="email"
                  required
                  placeholder="Masukkan email / nomor handphone kamu"
                  className="h-12 w-full rounded-lg border border-[#d4e0d7] px-4 text-sm text-[#1a2e22] outline-none transition-all focus:border-[#2f6b47] focus:ring-2 focus:ring-[#2f6b47]/15"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-semibold text-[#1f4d36]">
                    Kata sandi
                  </label>
                  {isLogin && (
                    <Link
                      href="/lupa-sandi"
                      onClick={closeModal}
                      className="text-[11px] text-[#2f6b47] underline hover:text-[#1f4d36]"
                    >
                      Lupa sandi?
                    </Link>
                  )}
                </div>
                <input
                  name="password"
                  type="password"
                  required
                  minLength={mode === "register" ? 8 : 1}
                  placeholder="Masukkan kata sandi"
                  className="h-12 w-full rounded-lg border border-[#d4e0d7] px-4 text-sm text-[#1a2e22] outline-none transition-all focus:border-[#2f6b47] focus:ring-2 focus:ring-[#2f6b47]/15"
                />
              </div>

              {error && (
                <p role="alert" className="text-xs text-red-700 font-medium">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={busy}
                className="mt-2 h-12 w-full rounded-[6px] bg-[#ff4500] font-serif-ticket text-xl font-bold uppercase tracking-wider text-white shadow-sm transition-all hover:bg-[#e03e00] disabled:opacity-50"
              >
                {busy
                  ? "Memproses..."
                  : isLogin
                  ? "Masuk"
                  : "Daftar"}
              </button>

              {google && (
                <>
                  <p className="pt-2 text-center text-xs text-[#4a6356]">
                    Masuk lebih mudah dengan
                  </p>
                  <a
                    href={`/api/ticketing/auth/google?lanjut=${encodeURIComponent(next)}`}
                    className="flex h-12 w-full items-center justify-center gap-3 rounded-lg border border-[#7d8c83] bg-white text-sm font-semibold text-[#1a2e22] shadow-2xs transition-colors hover:bg-stone-50"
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
                    <span>Lanjutkan dengan Google</span>
                  </a>
                </>
              )}
            </form>
          </div>
        </div>
      </dialog>
    </>
  );
}