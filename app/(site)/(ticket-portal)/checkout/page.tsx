import type { Metadata } from "next";
import Link from "next/link";
import { PortalCheckout } from "@/components/ticketing/PortalFlow";
import { LoginPrompt } from "@/components/ticketing/PortalShared";
import { currentVisitor } from "@/lib/ticketing/visitor-server";
import { portalCatalog } from "@/lib/ticketing/portal-catalog";
import { bookingOrigin } from "@/lib/ticketing/booking-origin";

export const metadata: Metadata = {
  title: "Checkout & Konfirmasi Pemesanan — Lembur Udjo Parahyangan",
  description: "Lengkapi data pemesan dan periksa ringkasan sebelum menyelesaikan pemesanan tiket.",
  alternates: { canonical: `${bookingOrigin()}/checkout` },
};

export default async function CheckoutPage() {
  const visitor = await currentVisitor();
  const catalog = await portalCatalog();

  return (
    <div className="pt-28 sm:pt-32 pb-24 px-4 sm:px-6 max-w-5xl mx-auto min-h-[75vh]">
      {/* Breadcrumbs */}
      <div className="flex items-center gap-2 text-xs sm:text-sm text-[#4a6356] font-medium">
        <Link href="/beranda-tiket" className="hover:text-[#1f4d36] hover:underline">
          Beranda
        </Link>
        <span>/</span>
        <Link href="/order-tickets" className="hover:text-[#1f4d36] hover:underline">
          Pesan Tiket
        </Link>
        <span>/</span>
        <Link href="/keranjang" className="hover:text-[#1f4d36] hover:underline">
          Keranjang
        </Link>
        <span>/</span>
        <span className="text-[#1f4d36] font-bold">Checkout</span>
      </div>

      {/* Header Halaman */}
      <div className="mt-4 mb-6">
        <span className="text-[11px] font-bold uppercase tracking-widest text-[#1f4d36]/70">
          LANGKAH TERAKHIR &bull; KONFIRMASI PEMESANAN
        </span>
        <h1 className="mt-1 font-serif-ticket text-3xl sm:text-5xl font-bold tracking-tight text-[#1f4d36]">
          Data Pemesan & Ringkasan
        </h1>
        <p className="mt-2 text-sm sm:text-base text-[#44544a] leading-relaxed max-w-2xl">
          Lengkapi identitas pemesan untuk penerbitan e-ticket resmi. Pesanan yang dibuat akan otomatis terhubung ke akun pengunjung kamu.
        </p>
      </div>

      {/* Notice Banner */}
      <div className="mb-8 rounded-xl border border-amber-900/10 bg-[#fff5df] px-4 py-3 text-xs sm:text-sm text-amber-950 font-medium">
        Mode Sandbox. Pembayaran dan tiket dalam portal ini merupakan simulasi pengujian. Tiket Sandbox tidak berlaku untuk masuk kawasan.
      </div>

      {/* Form Checkout atau Login Prompt */}
      {visitor ? (
        <PortalCheckout visitor={visitor} catalog={catalog} />
      ) : (
        <LoginPrompt
          next="/checkout"
          title="Masuk untuk Melanjutkan Pemesanan"
        />
      )}
    </div>
  );
}
