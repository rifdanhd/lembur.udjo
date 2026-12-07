import type { Metadata } from "next";
import Link from "next/link";
import { googleEnabled } from "@/lib/ticketing/google-auth";
import { VisitorAuthForm } from "@/components/ticketing/VisitorAuthForm";
import { safeContinue } from "@/lib/ticketing/portal-data";
import { currentVisitor } from "@/lib/ticketing/visitor-server";
import { bookingOrigin } from "@/lib/ticketing/booking-origin";

export const metadata: Metadata = {
  title: "Daftar Akun Pengunjung — Lembur Udjo Parahyangan",
  description: "Buat akun untuk memesan tiket, mengelola riwayat reservasi, dan mengakses e-ticket resmi.",
  alternates: { canonical: `${bookingOrigin()}/daftar` },
};

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ lanjut?: string }> }) {
  const next = safeContinue((await searchParams).lanjut);
  const visitor = await currentVisitor();

  return (
    <div className="pt-28 sm:pt-32 pb-24 px-4 sm:px-6 max-w-xl mx-auto min-h-[75vh]">
      {/* Header Halaman */}
      <div className="text-center mb-8">
        <span className="text-[11px] font-bold uppercase tracking-widest text-[#1f4d36]/70">
          AKUN PENGUNJUNG
        </span>
        <h1 className="mt-1 font-serif-ticket text-3xl sm:text-5xl font-bold tracking-tight text-[#1f4d36]">
          Daftar Akun Baru
        </h1>
        <p className="mt-2 text-sm text-[#44544a] leading-relaxed">
          Satu akun untuk mengelola rencana kunjungan, mengakses pesanan, dan menyimpan e-ticket kamu.
        </p>
      </div>

      {visitor ? (
        <div className="rounded-3xl border border-[#d4e0d7] bg-white p-7 sm:p-9 text-center shadow-xs">
          <p className="text-sm text-[#44544a]">
            Kamu saat ini sudah masuk dengan nama <strong>{visitor.name}</strong> ({visitor.email}).
          </p>
          <div className="mt-6">
            <Link
              href={next}
              className="inline-flex min-h-12 items-center justify-center rounded-full bg-[#ea580c] px-8 py-3 font-serif-ticket text-base font-bold uppercase tracking-wider text-white hover:bg-[#c2410c] transition-colors"
            >
              Lanjutkan ke Halaman Selanjutnya
            </Link>
          </div>
        </div>
      ) : (
        <VisitorAuthForm google={googleEnabled()} register next={next} />
      )}
    </div>
  );
}
