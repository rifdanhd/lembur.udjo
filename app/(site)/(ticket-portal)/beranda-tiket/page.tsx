import type { Metadata } from "next";
import { bookingOrigin } from "@/lib/ticketing/booking-origin";
import { portalCatalog } from "@/lib/ticketing/portal-catalog";
import { HeroBanner } from "@/components/ticketing/HeroBanner";

export const metadata: Metadata = {
  title: "Pesan Tiket — Lembur Udjo Parahyangan",
  description: "Rencanakan kunjunganmu ke Lembur Udjo Parahyangan. Pilih pengalaman, tanggal, dan sesi yang tersedia.",
  alternates: { canonical: `${bookingOrigin()}/` },
};

export default async function BookingHomePage() {
  const catalog = await portalCatalog();
  return (
    <div className="bg-[#1f4d36]">
      {/* HERO BANNER BERANDA SESUAI MOCKUP lembur-udjo-ticket.html */}
      <HeroBanner catalog={catalog} />
    </div>
  );
}
