import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { LUP_PROGRAMS, LUP_PROFILE } from "@/lib/website/lup-editorial";

export const metadata: Metadata = {
  title: "Program dan Pengalaman | Lembur Udjo Parahyangan",
  description: "Kenali Angklung Journey, SORA, Nyaba Lembur, Workshop Angklung, Botram, gastronomi Sunda, permainan anak dan cultural hub di Lembur Udjo Parahyangan.",
};

export default function ProgramPage() {
  return (
    <div className="min-h-screen bg-[#f2f5f2] text-[#1f4d36]">
      <Navbar />
      <main>
        <section className="relative isolate overflow-hidden bg-[#102d20] px-5 pb-20 pt-36 text-white sm:px-8 sm:pb-28 sm:pt-44">
          <Image src="/facilities/bale-karesmen.png" alt="Visualisasi ruang budaya Lembur Udjo Parahyangan" fill priority sizes="100vw" className="-z-20 object-cover object-center" />
          <div className="absolute inset-0 -z-10 bg-gradient-to-r from-[#102d20]/95 via-[#102d20]/85 to-[#102d20]/55" />
          <div className="mx-auto max-w-6xl">
            <p className="text-xs font-semibold uppercase tracking-[.24em] text-white/70">Program Lembur Udjo Parahyangan</p>
            <h1 className="mt-6 max-w-3xl font-playfair text-4xl leading-tight sm:text-6xl">Menanam budaya.<br /><em>Memanen masa depan.</em></h1>
            <p className="mt-7 max-w-2xl text-base leading-8 text-white/90 sm:text-lg">Dari sawah dan bambu hingga kriya, kuliner, dan panggung. Jelajahi rancangan pengalaman yang mempertemukan tradisi dengan kehidupan hari ini.</p>
            <p className="mt-7 inline-flex rounded-xl border border-white/30 bg-white/10 px-4 py-3 text-sm text-white/85">Informasi program merupakan konsep pengembangan. Jadwal, paket, harga, dan ketersediaan akan diumumkan setelah dikonfirmasi.</p>
          </div>
        </section>

        <section className="px-5 py-20 sm:px-8 sm:py-24">
          <div className="mx-auto max-w-6xl">
            <p className="text-xs font-semibold uppercase tracking-[.2em] text-[#587260]">The Living Journey of Angklung</p>
            <h2 className="mt-4 max-w-3xl font-playfair text-3xl leading-tight sm:text-5xl">Pengalaman yang tumbuh dari kehidupan lembur.</h2>
            <p className="mt-5 max-w-3xl text-base leading-8 text-[#53695a]">{LUP_PROFILE.story}</p>
            <div className="mt-12 grid gap-7 md:grid-cols-2 lg:grid-cols-3">
              {LUP_PROGRAMS.map((program) => (
                <article id={program.slug} key={program.slug} className="scroll-mt-28 overflow-hidden rounded-2xl border border-[#d4e0d7] bg-white shadow-sm">
                  <div className="relative aspect-[4/3] overflow-hidden bg-[#d4e0d7]">
                    <Image src={program.image} alt={program.imageAlt} fill sizes="(max-width:768px) 100vw, (max-width:1024px) 50vw, 33vw" className="object-cover transition-transform duration-500 hover:scale-105" />
                  </div>
                  <div className="p-7">
                    <p className="text-xs font-semibold uppercase tracking-[.16em] text-[#62836c]">{program.category}</p>
                    <h3 className="mt-3 font-playfair text-2xl leading-snug">{program.name}</h3>
                    <p className="mt-4 font-semibold leading-7 text-[#3d5145]">{program.summary}</p>
                    <p className="mt-3 text-sm leading-7 text-[#53695a]">{program.details}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="bg-white px-5 py-20 sm:px-8">
          <div className="mx-auto grid max-w-6xl items-center gap-10 lg:grid-cols-[1.2fr_.8fr]">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[.2em] text-[#587260]">Sebelum merencanakan kunjungan</p>
              <h2 className="mt-4 font-playfair text-3xl leading-tight sm:text-4xl">Satu kawasan, banyak cara mengalami budaya.</h2>
              <p className="mt-5 leading-8 text-[#53695a]">Program yang ditampilkan merupakan rencana pengalaman, bukan daftar produk tiket yang sedang dijual. Katalog tiket, harga, tanggal, dan sesi resmi hanya akan terlihat pada portal reservasi ketika penjualan telah dibuka.</p>
            </div>
            <div className="flex flex-col gap-3">
              <Link href="/#kunjungan" className="inline-flex min-h-12 items-center justify-center rounded-xl bg-[#1f4d36] px-6 py-3 font-semibold text-white hover:bg-[#163b29]">Rencanakan Kunjungan</Link>
              <Link href="/tentang" className="inline-flex min-h-12 items-center justify-center rounded-xl border border-[#b6c9ba] px-6 py-3 font-semibold text-[#1f4d36] hover:bg-[#f2f5f2]">Mengenal LUP</Link>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
