import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { LUP_PLACES, LUP_PROFILE } from "@/lib/website/lup-editorial";

export const metadata: Metadata = {
  title: "Tentang Lembur Udjo Parahyangan | Dari Awi hingga Bunyi",
  description: "Mengenal Lembur Udjo Parahyangan, ruang hidup angklung di Kota Baru Parahyangan, visi, misi, Angklung Journey, dan ruang-ruang budaya yang dirancang.",
};

export default function TentangLupPage() {
  return (
    <div className="min-h-screen bg-[#f2f5f2] text-[#1f4d36]">
      <Navbar />
      <main>
        <section className="relative isolate overflow-hidden bg-[#102d20] px-5 pb-20 pt-36 text-white sm:px-8 sm:pb-28 sm:pt-44">
          <Image src="/LUP.png" alt="Visualisasi konsep kawasan Lembur Udjo Parahyangan" fill priority sizes="100vw" className="-z-20 object-cover object-center" />
          <div className="absolute inset-0 -z-10 bg-gradient-to-r from-[#102d20]/95 via-[#102d20]/85 to-[#102d20]/65" />
          <div className="mx-auto max-w-6xl">
            <p className="text-xs font-semibold uppercase tracking-[.24em] text-white/75">{LUP_PROFILE.eyebrow}</p>
            <h1 className="mt-6 max-w-3xl font-playfair text-4xl leading-tight sm:text-6xl">{LUP_PROFILE.heading}</h1>
            <p className="mt-7 max-w-2xl text-base leading-8 text-white/90 sm:text-lg">{LUP_PROFILE.introduction}</p>
            <div className="mt-9 flex flex-wrap gap-3">
              <Link href="/program" className="inline-flex min-h-12 items-center rounded-xl bg-[#f1bc76] px-6 py-3 font-semibold text-[#163b29] hover:bg-[#f7cb90]">Jelajahi Program</Link>
              <Link href="/#siteplan" className="inline-flex min-h-12 items-center rounded-xl border border-white/45 px-6 py-3 font-semibold text-white hover:bg-white/10">Lihat Siteplan</Link>
            </div>
            <p className="mt-8 text-xs text-white/65">Gambar merupakan visualisasi perencanaan kawasan, bukan foto fasilitas yang sudah beroperasi.</p>
          </div>
        </section>

        <section className="px-5 py-20 sm:px-8 sm:py-28">
          <div className="mx-auto grid max-w-6xl gap-10 lg:grid-cols-[.75fr_1.25fr] lg:gap-20">
            <div>
              <p className="text-xs font-bold uppercase tracking-[.22em] text-[#547460]">The Living Journey of Angklung</p>
              <h2 className="mt-5 font-playfair text-3xl leading-tight sm:text-5xl">Sebuah angklung,<br />sebuah perjalanan.</h2>
            </div>
            <div>
              <p className="text-lg leading-9 text-[#3d5145]">{LUP_PROFILE.story}</p>
              <p className="mt-6 border-l-4 border-[#c5ad76] pl-5 font-playfair text-2xl italic leading-relaxed">Tempat bambu menemukan bunyinya, angklung menemukan ceritanya, dan warisan menemukan generasi penerusnya.</p>
            </div>
          </div>
        </section>

        <section className="bg-white px-5 py-20 sm:px-8">
          <div className="mx-auto grid max-w-6xl gap-8 lg:grid-cols-2">
            <article className="rounded-3xl bg-[#1f4d36] p-8 text-white sm:p-12">
              <p className="text-xs uppercase tracking-[.2em] text-white/70">Visi</p>
              <h2 className="mt-5 font-playfair text-3xl">Merawat akar, menumbuhkan masa depan.</h2>
              <p className="mt-6 text-base leading-8 text-white/90">{LUP_PROFILE.vision}</p>
            </article>
            <article className="rounded-3xl border border-[#d4e0d7] bg-[#f2f5f2] p-8 sm:p-12">
              <p className="text-xs uppercase tracking-[.2em] text-[#557562]">Misi</p>
              <h2 className="mt-5 font-playfair text-3xl">Tiga komitmen untuk angklung.</h2>
              <ol className="mt-7 space-y-5">
                {LUP_PROFILE.missions.map((item, index) => (
                  <li key={item} className="flex items-start gap-4">
                    <span className="shrink-0 font-playfair text-2xl text-[#a87836]">{String(index + 1).padStart(2, "0")}</span>
                    <span className="pt-1 text-base leading-7 text-[#3d5145]">{item}</span>
                  </li>
                ))}
              </ol>
            </article>
          </div>
        </section>

        <section id="fasilitas" className="scroll-mt-24 px-5 py-20 sm:px-8 sm:py-28">
          <div className="mx-auto max-w-6xl">
            <p className="text-xs font-bold uppercase tracking-[.22em] text-[#547460]">Kawasan dan ruang budaya</p>
            <h2 className="mt-4 max-w-3xl font-playfair text-3xl leading-tight sm:text-5xl">Satu lembur, banyak ruang untuk bertemu.</h2>
            <p className="mt-5 max-w-3xl text-base leading-8 text-[#53695a]">Fasilitas berikut merupakan bagian dari konsep kawasan dan dapat berkembang mengikuti proses pembangunan.</p>
            <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {LUP_PLACES.map((place, index) => (
                <article key={place.name} className="rounded-2xl border border-[#d4e0d7] bg-white p-7">
                  <span className="font-playfair text-3xl text-[#a87836]">{String(index + 1).padStart(2, "0")}</span>
                  <p className="mt-5 text-xs font-semibold uppercase tracking-[.16em] text-[#547460]">{place.category}</p>
                  <h3 className="mt-2 font-playfair text-2xl">{place.name}</h3>
                  <p className="mt-4 text-sm leading-7 text-[#53695a]">{place.description}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="bg-[#1f4d36] px-5 py-16 text-white sm:px-8 sm:py-20">
          <div className="mx-auto flex max-w-6xl flex-col gap-8 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-[.2em] text-[#e6c790]">Rumpun baru dari akar yang sama</p>
              <h2 className="mt-4 font-playfair text-3xl">Melengkapi, bukan menggantikan.</h2>
              <p className="mt-4 leading-8 text-white/80">{LUP_PROFILE.positioning}</p>
              <p className="mt-4 text-sm text-white/65">{LUP_PROFILE.state}</p>
            </div>
            <Link href="/program" className="inline-flex min-h-12 shrink-0 items-center justify-center rounded-xl bg-[#f1bc76] px-7 py-3 font-semibold text-[#163b29] hover:bg-[#f7cb90]">Kenali program kami</Link>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
