import type { Metadata } from "next";
import Link from "next/link";
import { MessageCircle, ArrowRight, HelpCircle, User, Globe } from "lucide-react";
import { RESERVATION_URL } from "@/lib/site-domains";
import { bookingOrigin } from "@/lib/ticketing/booking-origin";

export const metadata: Metadata = {
  title: "Pusat Bantuan & Layanan Reservasi — Lembur Udjo Parahyangan",
  description: "Temukan panduan rencana kunjungan, bantuan tiket rombongan, serta hubungi tim reservasi resmi Lembur Udjo.",
  alternates: { canonical: `${bookingOrigin()}/bantuan` },
};

export default function HelpPage() {
  return (
    <div className="pt-28 sm:pt-32 pb-24 px-4 sm:px-6 max-w-5xl mx-auto min-h-[75vh]">
      {/* Breadcrumbs */}
      <div className="flex items-center gap-2 text-xs sm:text-sm text-[#4a6356] font-medium">
        <Link href="/beranda-tiket" className="hover:text-[#1f4d36] hover:underline">
          Beranda
        </Link>
        <span>/</span>
        <span className="text-[#1f4d36] font-bold">Pusat Bantuan</span>
      </div>

      {/* Header Halaman */}
      <div className="mt-4 mb-8">
        <span className="text-[11px] font-bold uppercase tracking-widest text-[#1f4d36]/70">
          LAYANAN & INFORMASI
        </span>
        <h1 className="mt-1 font-serif-ticket text-3xl sm:text-5xl font-bold tracking-tight text-[#1f4d36]">
          Kami Siap Membantu
        </h1>
        <p className="mt-2 text-sm sm:text-base text-[#44544a] leading-relaxed max-w-2xl">
          Temukan panduan alur reservasi, informasi kunjungan rombongan, pengelolaan akun, atau hubungi tim customer service kami.
        </p>
      </div>

      {/* Grid Kartu Bantuan */}
      <div className="grid gap-6 md:grid-cols-2">
        {/* Kartu 1: Kontak WhatsApp Reservasi */}
        <section className="rounded-3xl border border-[#d4e0d7] bg-white p-7 sm:p-8 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex size-12 items-center justify-center rounded-2xl bg-[#e8f1ea] text-[#1f4d36]">
              <MessageCircle size={26} />
            </div>
            <h2 className="mt-5 font-serif-ticket text-2xl font-bold text-[#1f4d36]">
              Bantuan Pemesanan & Rombongan
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-[#44544a]">
              Konsultasikan jadwal kunjungan keluarga besar, sekolah, komunitas, atau instansi melalui WhatsApp resmi Lembur Udjo Parahyangan.
            </p>
          </div>
          <div className="mt-6 pt-4 border-t border-[#d4e0d7]/70">
            <a
              href={RESERVATION_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-[#ea580c] px-6 py-3 font-serif-ticket text-base font-bold uppercase tracking-wider text-white shadow-sm transition-all hover:bg-[#c2410c]"
            >
              Hubungi Tim Reservasi <ArrowRight size={16} />
            </a>
            <p className="mt-2 text-[11px] text-[#55655b]">Jam operasional layanan: 09.00 – 17.00 WIB</p>
          </div>
        </section>

        {/* Kartu 2: Panduan Alur Pemesanan */}
        <section className="rounded-3xl border border-[#d4e0d7] bg-white p-7 sm:p-8 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex size-12 items-center justify-center rounded-2xl bg-[#e8f1ea] text-[#1f4d36]">
              <HelpCircle size={26} />
            </div>
            <h2 className="mt-5 font-serif-ticket text-2xl font-bold text-[#1f4d36]">
              Alur Pemesanan Tiket
            </h2>
            <ol className="mt-3 list-decimal list-inside space-y-2 text-xs sm:text-sm leading-relaxed text-[#44544a]">
              <li>Pilih kategori pengalaman atau tiket yang kamu inginkan.</li>
              <li>Tentukan tanggal rencana, sesi jam, dan jumlah rombongan.</li>
              <li>Periksa ringkasan di keranjang dan masuk ke akun pengunjung.</li>
              <li>Isi data pemesan dengan lengkap untuk penerbitan e-ticket.</li>
              <li>Simpan QR code tiket yang muncul di menu <em>Tiket Saya</em>.</li>
            </ol>
          </div>
          <div className="mt-6 pt-4 border-t border-[#d4e0d7]/70">
            <Link
              href="/order-tickets"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1f4d36] hover:underline"
            >
              Mulai Pilih Tiket Kunjungan <ArrowRight size={15} />
            </Link>
          </div>
        </section>

        {/* Kartu 3: Bantuan Akun Pengunjung */}
        <section id="akun" className="scroll-mt-32 rounded-3xl border border-[#d4e0d7] bg-white p-7 sm:p-8 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex size-12 items-center justify-center rounded-2xl bg-[#e8f1ea] text-[#1f4d36]">
              <User size={26} />
            </div>
            <h2 className="mt-5 font-serif-ticket text-2xl font-bold text-[#1f4d36]">
              Bantuan Akun Pengunjung
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-[#44544a]">
              Gunakan email yang sama saat mendaftar untuk melihat kembali riwayat transaksi dan e-ticket aktif. Untuk kendala lupa kata sandi atau perubahan email, silakan hubungi tim kami.
            </p>
          </div>
          <div className="mt-6 pt-4 border-t border-[#d4e0d7]/70 flex items-center gap-4">
            <Link
              href="/masuk"
              className="inline-flex min-h-11 items-center justify-center rounded-full bg-[#1f4d36] px-5 py-2.5 font-serif-ticket text-sm font-bold uppercase tracking-wider text-white hover:bg-[#2f6b47] transition-colors"
            >
              Halaman Masuk
            </Link>
            <Link
              href="/daftar"
              className="inline-flex min-h-11 items-center justify-center rounded-full border border-[#ea580c] bg-white px-5 py-2.5 font-serif-ticket text-sm font-bold uppercase tracking-wider text-[#ea580c] hover:bg-orange-50 transition-colors"
            >
              Daftar Baru
            </Link>
          </div>
        </section>

        {/* Kartu 4: Media Sosial & Saluran Resmi */}
        <section id="media-sosial" className="scroll-mt-32 rounded-3xl border border-[#d4e0d7] bg-white p-7 sm:p-8 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex size-12 items-center justify-center rounded-2xl bg-[#e8f1ea] text-[#1f4d36]">
              <Globe size={26} />
            </div>
            <h2 className="mt-5 font-serif-ticket text-2xl font-bold text-[#1f4d36]">
              Media Sosial Resmi
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-[#44544a]">
              Dapatkan pembaruan terkini seputar pertunjukan budaya, aktivitas alam, dokumentasi pengunjung, dan info cuaca melalui saluran Instagram resmi kami.
            </p>
          </div>
          <div className="mt-6 pt-4 border-t border-[#d4e0d7]/70 flex flex-wrap items-center justify-between gap-3">
            <a
              href="https://www.instagram.com/lembur.udjo/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1f4d36] hover:underline"
            >
              Instagram @lembur.udjo <ArrowRight size={15} />
            </a>
            <Link
              href="/faq"
              className="text-xs text-[#55655b] underline underline-offset-4 hover:text-[#1f4d36]"
            >
              Pertanyaan Umum (FAQ) &rarr;
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
