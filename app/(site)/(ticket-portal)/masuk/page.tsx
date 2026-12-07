import type { Metadata } from "next";
import Link from "next/link";
import { googleEnabled } from "@/lib/ticketing/google-auth";
import { VisitorAuthForm } from "@/components/ticketing/VisitorAuthForm";
import { safeContinue } from "@/lib/ticketing/portal-data";
import { currentVisitor } from "@/lib/ticketing/visitor-server";
import { bookingOrigin } from "@/lib/ticketing/booking-origin";

export const metadata: Metadata = {
  title: "Masuk ke Akun — Lembur Udjo Parahyangan",
  description: "Masuk untuk melihat pesanan tiket, jadwal kunjungan, dan e-ticket aktif kamu.",
  alternates: { canonical: `${bookingOrigin()}/masuk` },
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ lanjut?: string; oauth?: string }>;
}) {
  const query = await searchParams;
  const next = safeContinue(query.lanjut);
  const visitor = await currentVisitor();

  return (
    <div className="pt-28 sm:pt-32 pb-24 px-4 sm:px-6 max-w-xl mx-auto min-h-[75vh]">
      {query.oauth === "gagal" && (
        <div role="alert" className="mb-6 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs sm:text-sm text-amber-900 leading-relaxed">
          Google belum dapat digunakan saat ini. Silakan masuk menggunakan email dan kata sandi akun kamu.
        </div>
      )}

      {/* Header Halaman */}
      <div className="text-center mb-8">
        <span className="text-[11px] font-bold uppercase tracking-widest text-[#1f4d36]/70">
          AKUN PENGUNJUNG
        </span>
        <h1 className="mt-1 font-serif-ticket text-3xl sm:text-5xl font-bold tracking-tight text-[#1f4d36]">
          Selamat Datang Kembali
        </h1>
        <p className="mt-2 text-sm text-[#44544a] leading-relaxed">
          Masuk untuk melihat e-ticket, memeriksa jadwal kunjungan, atau menyelesaikan pesanan.
        </p>
      </div>

      {visitor ? (
        <div className="rounded-3xl border border-[#d4e0d7] bg-white p-7 sm:p-9 text-center shadow-xs">
          <p className="text-sm text-[#44544a]">
            Kamu saat ini sudah masuk sebagai <strong>{visitor.name}</strong> ({visitor.email}).
          </p>
          <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link
              href={next}
              className="inline-flex min-h-12 items-center justify-center rounded-full bg-[#ea580c] px-8 py-3 font-serif-ticket text-base font-bold uppercase tracking-wider text-white hover:bg-[#c2410c] transition-colors"
            >
              Lanjutkan
            </Link>
            <Link
              href="/tiket-saya"
              className="inline-flex min-h-12 items-center justify-center rounded-full border border-[#d4e0d7] bg-white px-7 py-3 font-serif-ticket text-base font-bold uppercase tracking-wider text-[#1f4d36] hover:bg-[#f2f5f2] transition-colors"
            >
              Buka Tiket Saya
            </Link>
          </div>
        </div>
      ) : (
        <VisitorAuthForm google={googleEnabled()} register={false} next={next} />
      )}
    </div>
  );
}
