"use client";

import { useLayoutEffect, useRef } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import SectionHeading from "./SectionHeading";
import ExperienceCard from "./ExperienceCard";

if (typeof window !== "undefined") gsap.registerPlugin(ScrollTrigger);

const experiences = [
  {
    id: "karesmen",
    index: "01",
    title: "Karesmen Udjo",
    description:
      "Ruang budaya yang dirancang menampung hingga 500 orang dewasa, mempertemukan angklung, tari, cerita, dan pengalaman musikal SORA: Sounds & Orchestra of Angklung.",
    image: "/facilities/bale-karesmen.png",
    alt: "Pertunjukan angklung di Karesmen Udjo",
    accent: "#C95A4A",
    tag: "Pertunjukan",
    href: "/program#sora",
  },
  {
    id: "agrowalk",
    index: "02",
    title: "Agrowalk",
    description:
      "Nyaba Lembur mengajak pengunjung menyusuri sawah dan leuweung awi, mengenal akar kehidupan angklung, lalu menuju tepian danau dan jembatan rawayan.",
    image: "/facilities/agrowalk.png",
    alt: "Agrowalk di antara kebun bambu dan persawahan",
    accent: "#86C95A",
    tag: "Alam",
    href: "/program#nyaba-lembur",
  },
  {
    id: "workshop",
    index: "03",
    title: "Workshop Angklung",
    description:
      "Mengenal bambu, menentukan nada, merangkai, dan mencoba memainkan angklung; hasil karya pribadi dirancang dapat dibawa pulang.",
    image: "/facilities/workshop-angklung.png",
    alt: "Workshop pembuatan angklung bersama pengrajin",
    accent: "#ECCE68",
    tag: "Edukasi",
    href: "/program#workshop-angklung",
  },
];

export default function ExploreExperiencesSection() {
  const sectionRef = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const section = sectionRef.current;
    if (!section) return;

    const context = gsap.context(() => {
      const motion = gsap.matchMedia();
      motion.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.fromTo(
          "[data-experience-card]",
          { autoAlpha: 0, y: 40 },
          {
            autoAlpha: 1,
            y: 0,
            duration: 0.85,
            stagger: 0.14,
            ease: "power3.out",
            scrollTrigger: { trigger: section, start: "top 72%", once: true },
          },
        );
      });
    }, section);

    return () => context.revert();
  }, []);

  return (
    <section id="pengalaman" ref={sectionRef} className="bg-surface-alt py-20 sm:py-28 lg:py-32">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
          <SectionHeading
            eyebrow="Explore Experiences"
            title={
              <>
                Tiga pintu menuju
                <br />
                <em className="font-normal italic">perjalananmu.</em>
              </>
            }
            description="Kenali pertunjukan, perjalanan alam, dan workshop; seluruh program masih dalam tahap persiapan."
            accent="#E59A62"
          />
          <a
            href="/program"
            className="inline-flex min-h-[44px] shrink-0 items-center gap-2 self-start text-[11px] font-bold uppercase tracking-[0.2em] text-forest transition-colors hover:text-lup-red lg:self-auto"
          >
            Lihat seluruh program
            <span aria-hidden="true">↗</span>
          </a>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-3 sm:mt-16">
          {experiences.map((experience) => (
            <div key={experience.id} data-experience-card>
              <ExperienceCard {...experience} />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
