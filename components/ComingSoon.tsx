"use client";

import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";
import { siteForHost } from "@/lib/site-domains";

const subscribe = () => () => {};
const currentSite = () => siteForHost(window.location.host);

// NEXT_PUBLIC_SHOW_COMING_SOON:
// - "1"/"true"  : paksa tampil di semua host (mis. preview deployment).
// - "0"/"false" : paksa mati (dipakai saat peluncuran situs).
// - kosong      : tampil secara default hanya di lemburudjoparahyangan.com/www,
//                 sehingga localhost dan subdomain tetap bisa dipakai kerja.
const ENV_FLAG = process.env.NEXT_PUBLIC_SHOW_COMING_SOON;
const FORCE_ON = ENV_FLAG === "1" || ENV_FLAG === "true";
const FORCE_OFF = ENV_FLAG === "0" || ENV_FLAG === "false";

// Rute back-office dan halaman info tetap terbuka agar tim dan pengunjung
// masih bisa menghubungi kami selama situs ditutup.
const OPEN_ROUTES = ["/admin", "/api", "/info"];

// Turunan 2560x1440 dari public/Gemini_Generated_Image_j7jqibj7jqibj7jq.jpeg
// (sudah dipadatkan ke WebP agar tidak mengirim 3,5 MB di halaman Coming Soon).
const BACKGROUND_IMAGE = "/coming-soon.webp";

export default function ComingSoon() {
  const pathname = usePathname();
  const site = useSyncExternalStore(subscribe, currentSite, () => "preview" as const);

  const enabled = FORCE_ON || (!FORCE_OFF && site === "website");
  if (!enabled) return null;

  if (OPEN_ROUTES.some((route) => pathname === route || pathname.startsWith(`${route}/`))) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-cream px-6 select-none animate-[fadeInUp_0.4s_ease-out] motion-reduce:animate-none"
      role="status"
    >
      <div
        className="absolute inset-0 w-full h-full bg-cover bg-center bg-no-repeat"
        style={{ backgroundImage: `url(${BACKGROUND_IMAGE})` }}
        aria-hidden="true"
      />
      <div className="absolute inset-0 bg-black/60" />
      <p className="relative z-10 font-tan text-white text-center uppercase tracking-[0.18em] sm:tracking-[0.28em] leading-[1.36] text-[clamp(2rem,9vw,5.5rem)]">
        COMING SOON
      </p>
    </div>
  );
}
