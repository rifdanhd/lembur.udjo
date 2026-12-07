import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { SelectTicket } from "@/components/ticketing/PortalFlow";
import { catalogCategories } from "@/lib/ticketing/portal-data";
import { portalCatalog } from "@/lib/ticketing/portal-catalog";
import { bookingOrigin } from "@/lib/ticketing/booking-origin";

export const metadata: Metadata = {
  title: "Pilih Waktu & Pengunjung — Lembur Udjo Parahyangan",
  description: "Susun tanggal rencana kunjungan, preferensi sesi, dan jumlah tiket sebelum menambahkan ke keranjang.",
  alternates: { canonical: `${bookingOrigin()}/pilih-tiket` },
};

export default async function SelectPage({
  searchParams,
}: {
  searchParams: Promise<{ kategori?: string; produk?: string }>;
}) {
  const query = await searchParams;
  const catalog = await portalCatalog();
  const category =
    catalogCategories(catalog).find(
      (item) => item.slug === (query.kategori || "kunjungan")
    ) || catalogCategories(catalog)[0];

  if (!category) {
    return (
      <div className="pt-28 sm:pt-32 pb-24 px-4 sm:px-6 max-w-4xl mx-auto min-h-[75vh] text-center">
        <h1 className="font-serif-ticket text-3xl sm:text-4xl font-bold text-[#1f4d36]">
          Kategori Belum Ditemukan
        </h1>
        <p className="mt-3 text-sm text-[#44544a]">
          Silakan pilih kategori tiket yang tersedia untuk melanjutkan perencanaan kunjungan.
        </p>
        <Link
          href="/order-tickets"
          className="mt-6 inline-flex min-h-12 items-center justify-center rounded-full bg-[#ea580c] px-8 py-3 font-serif-ticket text-base font-bold uppercase tracking-wider text-white hover:bg-[#c2410c] transition-colors"
        >
          Lihat Pilihan Tiket
        </Link>
      </div>
    );
  }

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
        <span className="text-[#1f4d36] font-bold">Pilih Jadwal</span>
      </div>

      {/* Header Halaman */}
      <div className="mt-4 mb-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-widest text-[#1f4d36]/70">
              KATEGORI: {category.name}
            </span>
            <h1 className="mt-1 font-serif-ticket text-3xl sm:text-5xl font-bold tracking-tight text-[#1f4d36]">
              Pilih Waktu & Jumlah Pengunjung
            </h1>
            <p className="mt-2 text-sm sm:text-base text-[#44544a] leading-relaxed max-w-2xl">
              Tentukan tanggal rencana, pilih preferensi sesi jam kunjungan, lalu masukkan jumlah tiket ke dalam keranjang.
            </p>
          </div>

          <Link
            href={`/order-tickets?tab=${category.slug}`}
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#1f4d36] hover:underline"
          >
            <ArrowLeft size={16} /> Kembali ke {category.name}
          </Link>
        </div>
      </div>

      {/* Notice Banner */}
      <div className="mb-8 rounded-xl border border-amber-900/10 bg-[#fff5df] px-4 py-3 text-xs sm:text-sm text-amber-950 font-medium">
        Mode Sandbox. Pembayaran dan tiket dalam portal ini merupakan simulasi pengujian. Tiket Sandbox tidak berlaku untuk masuk kawasan.
      </div>

      {/* Flow Pemilihan Tiket */}
      <SelectTicket
        category={category.slug}
        catalog={catalog}
        initialProductId={query.produk}
      />
    </div>
  );
}
