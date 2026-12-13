"use client";

import { useState } from "react";
import MaskText from "./anim/MaskText";

const faqs = [
  {
    q: "Di mana lokasi Lembur Udjo Parahyangan?",
    a: "Kami berada di Kawasan Bale Pare, Kota Baru Parahyangan, Padalarang, Kabupaten Bandung Barat. Peta lengkapnya bisa dilihat pada bagian Lokasi di halaman ini.",
  },
  {
    q: "Kapan pertunjukan angklung berlangsung?",
    a: "Pertunjukan SORA dan program Karesmen Udjo masih dalam tahap persiapan. Jadwal resmi akan ditampilkan di portal tiket setelah disetujui.",
  },
  {
    q: "Apa saja pengalaman yang bisa dicoba pengunjung?",
    a: "Konsep pengalamannya mencakup SORA, Nyaba Lembur (Agrowalk), Workshop Angklung, Botram, workshop gastronomi, Art & Craft, Ingon-Ingon, Kaulinan Barudak Lembur, dan kegiatan kolaborasi budaya. Ketersediaan tiap program menunggu pengumuman resmi.",
  },
  {
    q: "Bagaimana jadwal Agrowalk dan Helaran?",
    a: "Jadwal Nyaba Lembur (Agrowalk), pertunjukan, dan kegiatan budaya belum diumumkan sebagai jadwal operasional resmi. Pantau informasi terbaru melalui portal tiket atau tim reservasi.",
  },
  {
    q: "Apakah melayani kunjungan rombongan sekolah atau komunitas?",
    a: "Ya. Kunjungan rombongan sekolah, komunitas, maupun acara khitanan (helaran) dapat diatur terlebih dahulu agar jadwal pertunjukan dan pemandu disiapkan.",
  },
  {
    q: "Bagaimana cara melakukan reservasi atau bertanya?",
    a: "Hubungi tim melalui tombol WhatsApp resmi pada website. Harga, jadwal, dan kapasitas akan mengikuti informasi yang telah disetujui dan dibuka pada sistem reservasi.",
  },
];

export default function FaqSection() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section id="faq" className="py-12 sm:py-16 md:py-20 bg-surface-alt border-y border-border">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
          <div className="lg:col-span-4">
            <span className="text-[10px] sm:text-[11px] font-extrabold tracking-[0.2em] sm:tracking-[0.25em] text-forest uppercase block">
              Pertanyaan Umum
            </span>
            <h2 className="font-tan text-2xl sm:text-3xl md:text-4xl tracking-tight text-forest leading-[1.12] sm:leading-[1.05] mt-2">
              <MaskText text="FAQ Kunjungan Anda" scrub />
            </h2>
            <p className="text-muted text-sm md:text-base mt-2.5 sm:mt-3 leading-relaxed">
              Informasi lokasi, jadwal pertunjukan, dan cara reservasi sebelum berkunjung ke Lembur Udjo Parahyangan.
            </p>
            <div className="pt-4 sm:pt-5">
              <a
                href="https://wa.me/6281219279765?text=Halo%20Lembur%20Udjo,%20saya%20ingin%20tanya%20informasi"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-forest text-xs font-extrabold uppercase tracking-wider border-b-2 border-forest pb-1 hover:text-forest hover:border-forest transition-colors"
              >
                Masih Ada Pertanyaan? &rarr;
              </a>
            </div>
          </div>

          <div className="lg:col-span-8">
            <div className="divide-y divide-border border-t border-b border-border bg-surface rounded-xl sm:rounded-2xl overflow-hidden">
              {faqs.map((faq, i) => {
                const isOpen = openIndex === i;
                return (
                  <div key={faq.q}>
                    <button
                      type="button"
                      onClick={() => setOpenIndex(isOpen ? null : i)}
                      aria-expanded={isOpen}
                      aria-controls={`faq-panel-${i}`}
                      className="w-full flex items-start justify-between gap-4 text-left px-4 sm:px-6 py-4 sm:py-5 hover:bg-surface-alt transition-colors cursor-pointer"
                    >
                      <span className="text-sm sm:text-base font-extrabold tracking-tight text-forest leading-snug">
                        {faq.q}
                      </span>
                      <span
                        className={`shrink-0 mt-0.5 flex h-6 w-6 items-center justify-center rounded-full border border-border text-muted transition-transform duration-300 ${
                          isOpen ? "rotate-45 bg-forest border-forest text-white" : ""
                        }`}
                        aria-hidden="true"
                      >
                        <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round">
                          <path d="M12 5v14M5 12h14" />
                        </svg>
                      </span>
                    </button>
                    <div
                      id={`faq-panel-${i}`}
                      hidden={!isOpen}
                      className="px-4 sm:px-6 pb-4 sm:pb-5 -mt-1"
                    >
                      <p className="text-sm text-muted leading-relaxed max-w-2xl">{faq.a}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
