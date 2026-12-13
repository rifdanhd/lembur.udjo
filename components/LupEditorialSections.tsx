import Image from "next/image";
import Link from "next/link";
import { LUP_PROFILE, LUP_PROGRAMS } from "@/lib/website/lup-editorial";

/**
 * Editorial introduction to complement (not replace) the site's Angklung
 * Journey chapter sequence. The sources describe a concept under development,
 * so no availability, tariff, or opening-day promise is made here.
 */
export function LemburIntroductionSection() {
  return (
    <section aria-labelledby="lembur-intro-heading" className="relative overflow-hidden bg-[#f2f5f2] py-20 sm:py-28 lg:py-32">
      <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-20 size-80 rounded-full bg-[#d4e0d7]/45 blur-3xl" />
      <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-12 lg:gap-16 lg:px-8">
        <div className="lg:col-span-7">
          <p className="text-xs font-bold uppercase tracking-[.25em] text-[#5c7463]">{LUP_PROFILE.eyebrow}</p>
          <h2 id="lembur-intro-heading" className="mt-5 max-w-2xl font-playfair text-4xl leading-[1.1] tracking-tight text-[#1f4d36] sm:text-5xl">
            Bukan sekadar tempat berkunjung.
            <span className="mt-2 block italic text-[#668270]">Sebuah lembur untuk dialami.</span>
          </h2>
          <p className="mt-7 max-w-2xl text-base leading-8 text-[#466251]">{LUP_PROFILE.introduction}</p>
          <p className="mt-5 max-w-2xl text-base leading-8 text-[#466251]">{LUP_PROFILE.story}</p>
          <div className="mt-9 flex flex-wrap gap-3">
            <Link href="/tentang" className="inline-flex min-h-12 items-center justify-center rounded-xl bg-[#1f4d36] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#173f2c] focus-visible:outline-2 focus-visible:outline-offset-2">
              Kenali Lembur Udjo <span aria-hidden="true" className="ml-3">↗</span>
            </Link>
            <Link href="/program" className="inline-flex min-h-12 items-center justify-center rounded-xl border border-[#aebfaf] px-6 py-3 text-sm font-semibold text-[#1f4d36] transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2">
              Jelajahi program
            </Link>
          </div>
        </div>
        <figure className="lg:col-span-5">
          <div className="relative aspect-[4/5] overflow-hidden rounded-[1.5rem] bg-[#d4e0d7] shadow-[0_25px_60px_rgba(31,77,54,.12)] sm:aspect-[5/4] lg:aspect-[4/5]">
            <Image
              src="/LUP.png"
              alt="Visualisasi konsep kawasan Lembur Udjo Parahyangan dengan ruang budaya, lanskap, dan alam"
              fill
              sizes="(max-width: 1024px) 90vw, 40vw"
              className="object-cover"
            />
            <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-36 bg-gradient-to-t from-[#102d20]/85 to-transparent" />
            <span className="absolute bottom-5 left-5 right-5 text-xs font-semibold uppercase tracking-[.16em] text-white">
              The Living Journey of Angklung
            </span>
          </div>
          <figcaption className="mt-3 text-xs leading-5 text-[#647c6a]">
            Visualisasi rencana kawasan; fasilitas belum dinyatakan telah beroperasi.
          </figcaption>
        </figure>
      </div>
    </section>
  );
}

const MORE_PROGRAM_SLUGS = [
  "workshop-gastronomi",
  "botram",
  "art-craft",
  "ingon-ingon",
  "kaulinan",
  "cultural-hub",
] as const;

export function RagamKegiatanSection() {
  const programs = MORE_PROGRAM_SLUGS
    .map((slug) => LUP_PROGRAMS.find((program) => program.slug === slug))
    .filter((program): program is (typeof LUP_PROGRAMS)[number] => Boolean(program));

  return (
    <section aria-labelledby="ragam-kegiatan-heading" className="bg-[#1f4d36] px-4 py-20 text-white sm:px-6 sm:py-28 lg:px-8">
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-3xl">
            <p className="text-xs font-semibold uppercase tracking-[.24em] text-[#d1dfd3]">Ragam Kegiatan</p>
            <h2 id="ragam-kegiatan-heading" className="mt-4 font-playfair text-3xl leading-tight sm:text-5xl">
              Sebuah perjalanan dengan <em className="font-normal text-[#efcc94]">banyak cerita.</em>
            </h2>
            <p className="mt-5 max-w-2xl text-base leading-8 text-white/80">
              Selain pertunjukan, Agrowalk, dan workshop angklung, LUP merancang pengalaman kuliner, permainan, kriya, dan ruang kolaborasi budaya.
            </p>
          </div>
          <Link href="/program" className="inline-flex min-h-12 shrink-0 items-center justify-center self-start rounded-xl border border-white/40 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-white/10 lg:self-auto">
            Lihat semua program <span aria-hidden="true" className="ml-3">↗</span>
          </Link>
        </div>
        <div className="mt-11 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {programs.map((program, index) => (
            <Link
              key={program.slug}
              href={`/program#${program.slug}`}
              className="group flex min-h-48 flex-col rounded-2xl border border-white/20 bg-white/[.07] p-6 transition-colors hover:bg-white/[.13] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:p-7"
            >
              <span className="text-xs font-semibold uppercase tracking-[.18em] text-[#c4dbc8]">
                {String(index + 4).padStart(2, "0")} · {program.category}
              </span>
              <h3 className="mt-5 font-playfair text-xl leading-snug text-white sm:text-2xl">{program.name}</h3>
              <p className="mt-3 text-sm leading-6 text-white/75">{program.summary}</p>
              <span className="mt-auto pt-5 text-xs font-bold uppercase tracking-[.18em] text-[#efcc94] group-hover:underline">
                Baca pengalaman <span aria-hidden="true">↗</span>
              </span>
            </Link>
          ))}
        </div>
        <p className="mt-7 text-xs leading-6 text-white/65">
          Seluruh program di atas merupakan konsep pengembangan. Jadwal, paket, dan ketersediaan mengikuti pengumuman resmi LUP.
        </p>
      </div>
    </section>
  );
}
