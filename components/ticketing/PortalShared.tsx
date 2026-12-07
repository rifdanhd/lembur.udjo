import Link from "next/link";
import { sandboxConfig } from "@/lib/ticketing/config";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { RESERVATION_URL, WEBSITE_URL } from "@/lib/site-domains";

export function PortalFooter() {
  return (
    <footer className="mt-auto bg-[#1f4d36] text-white pt-16 pb-24 lg:pb-16 px-6">
      <div className="mx-auto max-w-[1160px] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-9">
        <div>
          <div className="font-serif-ticket text-2xl font-bold tracking-wider leading-tight">
            LEMBUR UDJO
            <small className="block text-[11px] tracking-[.4em] font-medium mt-1 text-white/80">
              PARAHYANGAN
            </small>
          </div>
          <p className="mt-4 text-[13px] leading-relaxed text-white/80 max-w-xs">
            Kawasan pelestarian budaya, seni pertunjukan, dan edukasi bambu di Bandung Barat. Rencanakan kunjungan dan simpan cerita yang ingin kamu bawa pulang.
          </p>
          <a
            href={WEBSITE_URL}
            className="mt-4 inline-flex items-center gap-1.5 text-xs text-white/90 underline underline-offset-4 hover:text-white"
          >
            Website Lembur Udjo <ArrowRight size={13} />
          </a>
        </div>

        <div>
          <h4 className="font-serif-ticket text-xl font-semibold mb-3 tracking-wide">
            Bantuan Pemesanan Tiket
          </h4>
          <ul className="space-y-1.5 text-sm leading-relaxed text-white/80">
            {[
              ["/order-tickets", "Pesan Tiket"],
              ["/bantuan", "Bantuan"],
              ["/faq", "FAQ"],
              ["/pesanan", "Status Pesanan"],
              ["/tiket-saya", "Tiket Saya"],
            ].map(([href, name]) => (
              <li key={href}>
                <Link href={href} className="hover:text-white hover:underline">
                  {name}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h4 className="font-serif-ticket text-xl font-semibold mb-3 tracking-wide">
            Mitra Pembayaran
          </h4>
          <p className="text-[13px] leading-relaxed text-white/80">
            {sandboxConfig()
              ? "Pembayaran melalui Midtrans Sandbox. Seluruh nominal adalah simulasi pengujian, bukan transaksi riil."
              : "Pembayaran belum diaktifkan. Hubungi tim untuk informasi pemesanan."}
          </p>
          <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-white/30 px-3.5 py-1.5 text-xs text-white/90">
            <ShieldCheck size={14} />
            {sandboxConfig() ? "Midtrans Sandbox" : "Pembayaran nonaktif"}
          </div>
        </div>

        <div>
          <h4 className="font-serif-ticket text-xl font-semibold mb-3 tracking-wide">
            Tetap Terhubung
          </h4>
          <p>
            <a
              href={RESERVATION_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-sm text-white/90 underline underline-offset-4 hover:text-white"
            >
              WhatsApp Reservasi &rarr;
            </a>
          </p>
          <p className="mt-3 text-xs text-white/65">
            Jam layanan: 09.00 &ndash; 17.00 WIB
          </p>
          <p className="mt-2 text-xs">
            <Link
              href="/bantuan#media-sosial"
              className="text-white/80 underline underline-offset-4 hover:text-white"
            >
              Media sosial resmi
            </Link>
          </p>
        </div>
      </div>

      <div className="mx-auto max-w-[1160px] mt-10 pt-6 border-t border-white/15 text-center text-xs text-white/60">
        &copy; {new Date().getFullYear()} Lembur Udjo Parahyangan. Seluruh hak cipta dilindungi.
      </div>
    </footer>
  );
}
export function PortalTitle({ eyebrow = "TIKET LEMBUR UDJO", title, description }: { eyebrow?: string; title: string; description: string }) {
  return <div className="mb-9"><p className="text-[10px] font-semibold uppercase tracking-[.24em] text-forest/55">{eyebrow}</p><h1 className="mt-3 font-playfair text-3xl leading-tight sm:text-4xl">{title}</h1><p className="mt-4 max-w-2xl text-sm leading-7 text-stone-600">{description}</p></div>;
}
export function PreviewNotice() {
  if (sandboxConfig()) return <div className="mb-8 rounded-xl border border-amber-900/10 bg-[#fff5df] px-4 py-3 text-xs leading-6 text-amber-950"><strong>Mode Sandbox.</strong> Pembayaran dan tiket dalam portal ini merupakan simulasi pengujian. Tiket Sandbox tidak berlaku untuk masuk kawasan.</div>;
  return <div className="mb-8 rounded-xl border border-amber-900/10 bg-[#fff5df] px-4 py-3 text-xs leading-6 text-amber-950"><strong>Pratinjau portal.</strong> Kategori bertanda contoh belum resmi. Harga dan jadwal belum diumumkan; pembayaran tetap nonaktif.</div>;
}
export function LoginPrompt({ next, title = "Masuk untuk Melanjutkan" }: { next: string; title?: string }) {
  return (
    <section className="rounded-3xl border border-[#d4e0d7] bg-white p-7 sm:p-10 shadow-xs">
      <div className="max-w-xl">
        <span className="text-[11px] font-bold uppercase tracking-widest text-[#1f4d36]/70">
          AUTENTIKASI PENGUNJUNG
        </span>
        <h2 className="mt-1 font-serif-ticket text-2xl sm:text-3xl font-bold text-[#1f4d36]">
          {title}
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-[#44544a]">
          Akun pengunjung diperlukan untuk menyimpan e-ticket, memeriksa riwayat pesanan, serta memastikan tiket terhubung aman dengan identitasmu.
        </p>
        <div className="mt-6 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <Link
            href={`/masuk?lanjut=${encodeURIComponent(next)}`}
            className="inline-flex min-h-12 items-center justify-center rounded-full bg-[#ea580c] px-8 py-3 font-serif-ticket text-base font-bold uppercase tracking-wider text-white shadow-sm transition-all hover:bg-[#c2410c]"
          >
            Masuk ke Akun
          </Link>
          <Link
            href={`/daftar?lanjut=${encodeURIComponent(next)}`}
            className="inline-flex min-h-12 items-center justify-center rounded-full border border-[#ea580c] bg-white px-8 py-3 font-serif-ticket text-base font-bold uppercase tracking-wider text-[#ea580c] shadow-2xs transition-all hover:bg-orange-50"
          >
            Daftar Akun Baru
          </Link>
        </div>
      </div>
    </section>
  );
}
