import { googleEnabled } from "@/lib/ticketing/google-auth";
import localFont from "next/font/local";
import styles from "./PortalTheme.module.css";
import { PortalHeader } from "./PortalChrome";
import { PortalFooter } from "./PortalShared";
import { MobileTabBar } from "./MobileTabBar";
import { currentVisitor } from "@/lib/ticketing/visitor-server";

const condensed = localFont({
  src: [
    { path: "./fonts/BarlowCondensed-Regular.ttf", weight: "400", style: "normal" },
    { path: "./fonts/BarlowCondensed-SemiBold.ttf", weight: "600", style: "normal" },
  ],
  variable: "--font-ticket-condensed",
  display: "swap",
});

const barlow = localFont({
  src: "./fonts/Barlow-Regular.ttf",
  weight: "400",
  variable: "--font-ticket-sans",
  display: "swap",
});

const caslon = localFont({
  src: "./fonts/LibreCaslonCondensed.ttf",
  variable: "--font-ticket-serif",
  display: "swap",
});

export async function PortalFrame({ children }: { children: React.ReactNode }) {
  let visitor = null;
  try {
    visitor = await currentVisitor();
  } catch (error) {
    console.warn("PortalFrame: gagal memuat visitor:", error);
  }
  const google = googleEnabled();

  return (
    <div
      className={`${styles.portal} ${condensed.variable} ${barlow.variable} ${caslon.variable} flex min-h-svh flex-col`}
    >
      <a
        href="#portal-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:p-3"
      >
        Lewati ke isi halaman
      </a>

      <PortalHeader visitor={visitor} google={google} />

      <main id="portal-content" className="flex-1 w-full">
        {children}
      </main>

      <PortalFooter />

      <MobileTabBar visitor={visitor} google={google} />
    </div>
  );
}
