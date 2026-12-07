import type { Metadata } from "next";
import Link from "next/link";
import { CartContents } from "@/components/ticketing/PortalFlow";
import { portalCatalog } from "@/lib/ticketing/portal-catalog";
import { bookingOrigin } from "@/lib/ticketing/booking-origin";

export const metadata: Metadata = {
  title: "Keranjang Kunjungan — Lembur Udjo Parahyangan",
  description: "Periksa kembali pilihan tiket dan jumlah pengunjung sebelum melanjutkan ke pemesanan.",
  alternates: { canonical: `${bookingOrigin()}/keranjang` },
};

export default async function CartPage() {
  const catalog = await portalCatalog();
  return (
    <div className="pt-28 sm:pt-32 pb-24 px-4 sm:px-6 max-w-4xl mx-auto min-h-[75vh]">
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
        <span className="text-[#1f4d36] font-bold">Keranjang</span>
      </div>

      {/* Header Halaman */}
      <div className="mt-4 mb-6">
        <span className="text-[11px] font-bold uppercase tracking-widest text-[#1f4d36]/70">
          PEMESANAN TIKET
        </span>
        <h1 className="mt-1 font-serif-ticket text-3xl sm:text-5xl font-bold tracking-tight text-[#1f4d36]">
          Keranjang Pesanan
        </h1>
        <p className="mt-2 text-sm sm:text-base text-[#44544a] leading-relaxed">
          Periksa pilihan tiket, tanggal rencana, dan jumlah rombongan sebelum melanjutkan ke checkout.
        </p>
      </div>

      {/* Notice Banner */}
      <div className="mb-8 rounded-xl border border-amber-900/10 bg-[#fff5df] px-4 py-3 text-xs sm:text-sm text-amber-950 font-medium">
        Contoh tampilan. Harga dan jadwal belum resmi; pembayaran tiket dalam portal ini masih dalam mode simulasi pengujian.
      </div>

      {/* Konten Keranjang */}
      <CartContents catalog={catalog} />
    </div>
  );
}
