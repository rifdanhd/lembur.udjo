import type { Metadata } from "next";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { PILLAR_LABELS, SOCIAL_TARGET_HANDLE, SOCIAL_TARGET_URL } from "@/lib/social-media/constants";
import { publicStories, socialDb } from "@/lib/social-media/service";
import { formatJakarta } from "@/lib/social-media/timezone";
import { WEBSITE_URL } from "@/lib/site-domains";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "LUP Stories | Lembur Udjo Parahyangan",
  description: "Cerita pilihan dari perjalanan budaya Lembur Udjo Parahyangan — ritual, angklung, dan orang-orang yang merawatnya.",
  alternates: { canonical: "/lup-stories" },
  openGraph: { url: "/lup-stories" },
};

type Story = Awaited<ReturnType<typeof publicStories>>[number];

function heroImage(story: Story) {
  return story.assets.find((asset) => asset.kind === "IMAGE" && asset.url)?.url || null;
}

export default async function LupStoriesPage() {
  let stories: Story[] = [];
  let unavailable = false;
  try {
    stories = await publicStories(socialDb(), 24);
  } catch (error) {
    console.error("Gagal memuat LUP Stories", error);
    unavailable = true;
  }

  return (
    <main className="min-h-screen overflow-x-hidden bg-white text-stone-900">
      <Navbar hrefBase={WEBSITE_URL} />

      <section className="relative overflow-hidden bg-[#f2f5f2] px-4 pb-16 pt-28 sm:px-6 sm:pb-24 sm:pt-36 lg:px-8">
        <div className="mx-auto max-w-6xl">
          <p className="flex items-center gap-3 text-[11px] font-bold uppercase tracking-[0.28em] text-[#1f4d36]">
            <span className="h-px w-10 bg-[#1f4d36]" /> LUP Stories
          </p>
          <h1 className="mt-6 max-w-3xl font-tan text-[clamp(2.8rem,7vw,5.5rem)] leading-[0.98] text-[#1f4d36]">
            Cerita yang tumbuh dari Lembur Udjo.
          </h1>
          <p className="mt-6 max-w-2xl text-base leading-8 text-stone-600 sm:text-lg">
            Kumpulan cerita yang telah melalui proses editorial dan persetujuan internal. Setiap cerita adalah bagian dari perjalanan merawat angklung dan budaya Sunda.
          </p>
          <a
            href={SOCIAL_TARGET_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-8 inline-flex min-h-12 items-center rounded-full bg-[#1f4d36] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#173b29] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1f4d36] focus-visible:ring-offset-2"
          >
            Ikuti {SOCIAL_TARGET_HANDLE}
          </a>
        </div>
      </section>

      <section className="bg-white px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
        <div className="mx-auto max-w-6xl">
          {unavailable ? (
            <p className="rounded-2xl border border-stone-200 bg-stone-50 px-6 py-8 text-center text-sm text-stone-600">
              Cerita belum dapat dimuat saat ini. Silakan kembali lagi nanti.
            </p>
          ) : stories.length === 0 ? (
            <div className="rounded-2xl border border-[#d4e0d7] bg-[#f2f5f2] px-6 py-12 text-center">
              <h2 className="font-tan text-3xl text-[#1f4d36]">Cerita pertama segera hadir.</h2>
              <p className="mx-auto mt-3 max-w-lg text-sm leading-7 text-stone-600">
                Tim editorial sedang menyiapkan cerita dari balik Lembur Udjo. Sementara itu, saksikan keseharian kami di Instagram.
              </p>
              <a href={SOCIAL_TARGET_URL} target="_blank" rel="noopener noreferrer" className="mt-6 inline-flex min-h-11 items-center rounded-full border border-[#1f4d36] px-5 text-sm font-semibold text-[#1f4d36]">
                Buka {SOCIAL_TARGET_HANDLE}
              </a>
            </div>
          ) : (
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {stories.map((story) => {
                const image = heroImage(story);
                return (
                  <article key={story.id} className="group flex flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white">
                    {image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={image} alt={story.assets.find((asset) => asset.url === image)?.altText || story.title} className="aspect-[4/3] w-full object-cover" loading="lazy" />
                    ) : (
                      <div className="flex aspect-[4/3] w-full items-center justify-center bg-[#d4e0d7]" aria-hidden="true">
                        <span className="font-tan text-4xl text-[#1f4d36]/50">LUP</span>
                      </div>
                    )}
                    <div className="flex flex-1 flex-col p-5">
                      <div className="flex flex-wrap items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#1f4d36]">
                        <span>{PILLAR_LABELS[story.pillar]}</span>
                        {(story.publishedAt || story.plannedAt) && (
                          <>
                            <span aria-hidden="true">·</span>
                            <time dateTime={(story.publishedAt || story.plannedAt) ?? undefined}>
                              {formatJakarta(new Date((story.publishedAt || story.plannedAt) as string), { day: "numeric", month: "long", year: "numeric" })}
                            </time>
                          </>
                        )}
                      </div>
                      <h2 className="mt-3 font-tan text-2xl leading-tight text-[#2D120D]">{story.title}</h2>
                      {story.caption && <p className="mt-3 line-clamp-4 text-sm leading-7 text-stone-600">{story.caption}</p>}
                      <div className="mt-auto flex flex-wrap items-center gap-3 pt-5">
                        {story.publishedUrl && (
                          <a href={story.publishedUrl} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold text-[#1f4d36] underline underline-offset-4">
                            Lihat publikasi
                          </a>
                        )}
                        {story.tags.slice(0, 2).map((tag) => (
                          <span key={tag.slug} className="rounded-full bg-stone-100 px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.1em] text-stone-500">
                            {tag.name}
                          </span>
                        ))}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>

      <Footer />
    </main>
  );
}
