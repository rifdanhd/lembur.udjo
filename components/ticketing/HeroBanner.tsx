import Link from "next/link";
import Image from "next/image";
import { ArrowRight, CalendarDays, MessageCircle, Ticket } from "lucide-react";
import { RESERVATION_URL } from "@/lib/site-domains";
import type { Catalog } from "@/lib/ticketing/types";

export function HeroBanner({ catalog }: { catalog: Catalog }) {
  const available = catalog.checkoutEnabled && catalog.products.length > 0 && catalog.schedules.some(session => session.available > 0);
  return (
    <section className="relative isolate overflow-hidden bg-[#102d20] px-5 pb-16 pt-28 sm:px-8 sm:pb-20 sm:pt-36">
      <Image src="/hero-lembur-udjo.webp" alt="Kawasan Lembur Udjo Parahyangan" fill priority sizes="100vw" className="-z-20 object-cover" />
      <div className="absolute inset-0 -z-10 bg-gradient-to-r from-[#102d20]/95 via-[#102d20]/85 to-[#102d20]/55" />
      <div className="mx-auto grid max-w-6xl items-center gap-9 lg:grid-cols-[1.2fr_1fr] lg:gap-16">
        <div className="text-white">
          <p className="text-xs font-semibold uppercase tracking-[.18em] text-white/75">Tiket Lembur Udjo Parahyangan</p>
          <h1 className="mt-4 max-w-xl font-serif-ticket text-4xl font-bold leading-tight sm:text-6xl">Satu tempat untuk rencanakan kunjunganmu.</h1>
          <p className="mt-5 max-w-lg text-base leading-7 text-white/85">Lihat jadwal, pilih jumlah pengunjung, lalu simpan tiket kunjunganmu di akun.</p>
          <div className="mt-7 flex flex-col gap-3 sm:flex-row">
            {available ? <Link href="/order-tickets?tab=kunjungan" className="inline-flex min-h-12 items-center justify-center gap-3 rounded-xl bg-[#f1bc76] px-6 py-3 font-semibold text-[#163b29] hover:bg-[#f7cb90]">Pilih tiket & tanggal <ArrowRight size={18} /></Link>
              : <a href={RESERVATION_URL} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-12 items-center justify-center gap-3 rounded-xl bg-[#f1bc76] px-6 py-3 font-semibold text-[#163b29] hover:bg-[#f7cb90]"><MessageCircle size={18} /> Hubungi tim reservasi</a>}
            <Link href={available ? "/tiket-saya" : "/order-tickets?tab=kunjungan"} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-white/35 px-5 py-3 font-semibold text-white hover:bg-white/10">{available ? "Lihat tiket saya" : "Lihat informasi tiket"}</Link>
          </div>
        </div>
        <div className="rounded-2xl border border-white/20 bg-[#f8f7f1] p-6 shadow-xl sm:p-8">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#536157]"><CalendarDays size={17} /> Informasi pemesanan</div>
          <h2 className="mt-4 font-serif-ticket text-3xl font-bold text-[#1f4d36]">{available ? "Jadwal kunjungan tersedia" : catalog.state === "unavailable" ? "Jadwal belum dapat dimuat" : "Pemesanan online belum dibuka"}</h2>
          <p className="mt-3 text-sm leading-6 text-[#526055]">{available ? "Pilih tanggal dan sesi yang tersedia. Harga serta sisa kuota terlihat sebelum kamu melanjutkan." : "Tanggal dan harga yang bisa dipesan akan muncul saat jadwal dibuka. Untuk merencanakan kunjungan sekarang, hubungi tim reservasi."}</p>
          {available && catalog.sandbox && <p className="mt-4 rounded-lg bg-amber-100 p-3 text-sm leading-6 text-amber-950"><strong>Mode uji coba.</strong> Pembayaran berupa simulasi. Tiket yang diterbitkan belum berlaku untuk masuk kawasan.</p>}
          <div className="mt-6 border-t border-[#dce2d8] pt-5">
            <p className="flex items-center gap-2 font-semibold text-[#1f4d36]"><Ticket size={18} /> Sudah memiliki tiket?</p>
            <p className="mt-2 text-sm leading-6 text-[#526055]">Masuk dengan akun yang digunakan saat memesan untuk melihat status pembayaran dan e-ticket.</p>
            <Link href="/tiket-saya" className="mt-3 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[#1f4d36] underline underline-offset-4">Buka tiket saya <ArrowRight size={16} /></Link>
          </div>
        </div>
      </div>
    </section>
  );
}
