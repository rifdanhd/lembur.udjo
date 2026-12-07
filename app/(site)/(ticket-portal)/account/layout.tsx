import Link from "next/link";
import { currentVisitor } from "@/lib/ticketing/visitor-server";
import { LoginPrompt } from "@/components/ticketing/PortalShared";
import { AccountSidebar } from "@/components/ticketing/AccountSidebar";
import { Ticket } from "lucide-react";

export const metadata = {
  title: "Akun Pengunjung — Lembur Udjo Parahyangan",
  description: "Kelola profil, riwayat transaksi, dan tiket kunjungan Lembur Udjo Parahyangan.",
};

export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const visitor = await currentVisitor();

  if (!visitor) {
    return (
      <div className="pt-28 sm:pt-32 pb-24 px-4 sm:px-6 max-w-xl mx-auto min-h-[75vh]">
        <div className="mb-6">
          <p className="text-[11px] font-bold uppercase tracking-widest text-[#1f4d36]/70">
            AUTENTIKASI PENGUNJUNG
          </p>
          <h1 className="mt-1 font-serif-ticket text-3xl font-bold text-[#1f4d36]">
            Akun Pengunjung
          </h1>
          <p className="mt-2 text-sm text-[#44544a]">
            Masuk ke akunmu untuk mengelola profil, tiket kunjungan, dan riwayat pesanan.
          </p>
        </div>
        <LoginPrompt next="/account" />
      </div>
    );
  }

  // Initial avatar
  const initials = visitor.name
    ? visitor.name
        .trim()
        .split(" ")
        .filter(Boolean)
        .slice(0, 2)
        .map((n) => n[0])
        .join("")
        .toUpperCase()
    : "U";

  return (
    <div className="pt-28 sm:pt-32 pb-24 px-4 sm:px-6 lg:px-8 max-w-6xl mx-auto min-h-[75vh]">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="mb-6 text-xs text-stone-500">
        <ol className="flex items-center gap-2">
          <li>
            <Link href="/" className="hover:text-forest">
              Beranda
            </Link>
          </li>
          <li>/</li>
          <li className="font-semibold text-stone-800">Akun Pengunjung</li>
        </ol>
      </nav>

      {/* Hero Profile Card */}
      <div className="mb-8 rounded-3xl border border-[#d4e0d7] bg-white p-6 sm:p-8 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-6">
          <div className="flex items-center gap-4 sm:gap-5">
            <div className="flex size-16 sm:size-20 shrink-0 items-center justify-center rounded-2xl bg-[#1f4d36] text-white font-serif-ticket text-2xl sm:text-3xl font-bold shadow-xs">
              {initials}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="font-serif-ticket text-2xl sm:text-3xl font-bold text-[#1f4d36]">
                  {visitor.name}
                </h1>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                  <span className="size-1.5 rounded-full bg-emerald-500" />
                  Pengunjung Terdaftar
                </span>
              </div>
              <p className="mt-1 text-sm text-stone-500 font-sans-ticket">{visitor.email}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/tiket-saya"
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-stone-300 bg-white px-5 py-2.5 text-xs sm:text-sm font-bold text-stone-700 shadow-2xs transition-all hover:bg-stone-50"
            >
              <Ticket size={16} /> Tiket Saya
            </Link>
            <Link
              href="/order-tickets"
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-[#ea580c] px-6 py-2.5 text-xs sm:text-sm font-bold uppercase tracking-wider text-white shadow-xs transition-all hover:bg-[#c2410c]"
            >
              Pesan Tiket Baru
            </Link>
          </div>
        </div>
      </div>

      {/* Dashboard Grid: Sidebar & Tab Content */}
      <div className="grid gap-6 lg:grid-cols-[280px_1fr] items-start">
        <AccountSidebar />
        <div className="min-w-0">{children}</div>
      </div>
    </div>
  );
}
