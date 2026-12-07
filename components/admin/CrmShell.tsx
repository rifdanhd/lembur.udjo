"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import Image from "next/image";
import { WEBSITE_URL } from "@/lib/site-domains";
import {
  ArrowUpRight,
  CalendarCheck2,
  CalendarClock,
  ChevronRight,
  ClipboardList,
  Images,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  QrCode,
  Sprout,
  Ticket,
  Users,
  X,
} from "lucide-react";

export type CrmView =
  | "ringkasan"
  | "kontak"
  | "reservasi"
  | "tindak-lanjut"
  | "gambar-beranda"
  | "tiket"
  | "check-in"
  | "katalog";

export const CRM_VIEW_LABELS: Record<CrmView, string> = {
  ringkasan: "Ringkasan",
  kontak: "Kontak",
  reservasi: "Reservasi",
  "tindak-lanjut": "Tindak lanjut",
  "gambar-beranda": "Media beranda",
  tiket: "Pesanan Tiket",
  "check-in": "Scanner & Check-in",
  katalog: "Katalog & Jadwal",
};

export const CRM_SECTION_LABELS: Record<CrmView, string> = {
  ringkasan: "Ruang kerja CRM",
  kontak: "Ruang kerja CRM",
  reservasi: "Ruang kerja CRM",
  "tindak-lanjut": "Ruang kerja CRM",
  "gambar-beranda": "Ruang kerja CRM",
  tiket: "Penjualan & Kunjungan",
  "check-in": "Penjualan & Kunjungan",
  katalog: "Penjualan & Kunjungan",
};

const crmNavigation = [
  { id: "ringkasan" as const, label: "Ringkasan", icon: LayoutDashboard, href: "/admin?view=ringkasan" },
  { id: "kontak" as const, label: "Kontak", icon: Users, href: "/admin?view=kontak" },
  { id: "reservasi" as const, label: "Reservasi", icon: CalendarCheck2, href: "/admin?view=reservasi" },
  { id: "tindak-lanjut" as const, label: "Tindak lanjut", icon: ClipboardList, href: "/admin?view=tindak-lanjut" },
  { id: "gambar-beranda" as const, label: "Media beranda", icon: Images, href: "/admin?view=gambar-beranda" },
];

const ticketNavigation = [
  { id: "tiket" as const, label: "Pesanan Tiket", icon: Ticket, href: "/admin/tiket" },
  { id: "check-in" as const, label: "Scanner & Check-in", icon: QrCode, href: "/admin/tiket/check-in" },
  { id: "katalog" as const, label: "Katalog & Jadwal", icon: CalendarClock, href: "/admin/tiket/katalog" },
];

export default function CrmShell({
  children,
  view = "ringkasan",
  counts = {},
  onNavigate,
  onAdd,
  onLogout,
  loggingOut = false,
  headerActions,
}: {
  children: ReactNode;
  view?: CrmView;
  counts?: Partial<Record<CrmView, number>>;
  onNavigate?: (view: CrmView) => void;
  onAdd?: () => void;
  onLogout?: () => void;
  loggingOut?: boolean;
  headerActions?: ReactNode;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [internalLoggingOut, setInternalLoggingOut] = useState(false);
  const mobileMenu = useRef<HTMLDialogElement>(null);

  const isLoggingOut = loggingOut || internalLoggingOut;

  useEffect(() => {
    if (!menuOpen) return;
    const dialog = mobileMenu.current;
    dialog?.showModal();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const desktop = window.matchMedia("(min-width: 1024px)");
    const closeOnDesktop = () => {
      if (desktop.matches) setMenuOpen(false);
    };
    desktop.addEventListener("change", closeOnDesktop);
    return () => {
      desktop.removeEventListener("change", closeOnDesktop);
      document.body.style.overflow = previousOverflow;
      dialog?.close();
    };
  }, [menuOpen]);

  async function handleLogout() {
    setMenuOpen(false);
    if (onLogout) {
      onLogout();
      return;
    }
    setInternalLoggingOut(true);
    try {
      await Promise.all([
        fetch("/api/auth/logout", { method: "POST" }),
        fetch("/api/staff/session", { method: "DELETE" }),
      ]);
      window.location.href = "/admin/login";
    } finally {
      setInternalLoggingOut(false);
    }
  }

  function handleNavigate(next: CrmView) {
    setMenuOpen(false);
    if (onNavigate) {
      onNavigate(next);
    }
  }

  function sidebar(mobile: boolean) {
    return (
      <div className="flex h-full min-h-0 flex-col text-white">
        {/* Brand Header */}
        <div className="flex items-center gap-3 px-5 pt-7 pb-6">
          <Link href="/admin" className="flex items-center gap-3 text-left group">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-[#F7F5F0] p-1.5 shadow-sm transition-transform group-hover:scale-105">
              <Image
                src="/LOGO_Lembur.udjo.png"
                alt="Logo Lembur Udjo Parahyangan"
                width={80}
                height={88}
                className="size-8 object-contain"
                priority
              />
            </span>
            <div className="min-w-0">
              <p className="text-base font-semibold tracking-tight text-white leading-tight">
                Lembur Udjo
              </p>
              <p className="mt-0.5 text-[10px] tracking-[0.18em] text-white/70">
                PARAHYANGAN
              </p>
            </div>
          </Link>
          {mobile && (
            <button
              type="button"
              onClick={() => setMenuOpen(false)}
              aria-label="Tutup navigasi"
              className="ml-auto flex size-11 shrink-0 items-center justify-center rounded-xl text-white/80 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200"
            >
              <X size={20} aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="mx-5 border-t border-white/10" />

        {/* Navigation Sections */}
        <nav
          aria-label={mobile ? "Navigasi Admin seluler" : "Navigasi utama Admin"}
          className="flex-1 overflow-y-auto px-3 py-5 space-y-6"
        >
          {/* Section 1: CRM & Pelanggan */}
          <div>
            <p className="mb-2 px-3 text-[10px] font-semibold tracking-[0.18em] text-white/60 uppercase">
              RUANG KERJA (CRM)
            </p>
            <ul className="space-y-1">
              {crmNavigation.map(({ id, label, icon: Icon, href }) => {
                const active = view === id;
                return (
                  <li key={id}>
                    {onNavigate ? (
                      <button
                        type="button"
                        onClick={() => handleNavigate(id)}
                        aria-current={active ? "page" : undefined}
                        className={`flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200 ${
                          active
                            ? "bg-[#e6d3a3] text-forest shadow-sm font-semibold"
                            : "text-white/80 hover:bg-white/10 hover:text-white"
                        }`}
                      >
                        <Icon size={18} className="shrink-0" aria-hidden="true" />
                        <span className="flex-1 truncate">{label}</span>
                        {counts[id] !== undefined && (
                          <span
                            className={`rounded-md px-1.5 py-0.5 text-xs tabular-nums ${
                              active ? "bg-forest/10 text-forest" : "bg-white/10 text-white/80"
                            }`}
                          >
                            {counts[id]!.toLocaleString("id-ID")}
                          </span>
                        )}
                      </button>
                    ) : (
                      <Link
                        href={href}
                        onClick={() => setMenuOpen(false)}
                        aria-current={active ? "page" : undefined}
                        className={`flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200 ${
                          active
                            ? "bg-[#e6d3a3] text-forest shadow-sm font-semibold"
                            : "text-white/80 hover:bg-white/10 hover:text-white"
                        }`}
                      >
                        <Icon size={18} className="shrink-0" aria-hidden="true" />
                        <span className="flex-1 truncate">{label}</span>
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Section 2: Penjualan Tiket & Kunjungan */}
          <div>
            <p className="mb-2 px-3 text-[10px] font-semibold tracking-[0.18em] text-white/60 uppercase">
              TIKET &amp; KUNJUNGAN
            </p>
            <ul className="space-y-1">
              {ticketNavigation.map(({ id, label, icon: Icon, href }) => {
                const active = view === id;
                return (
                  <li key={id}>
                    <Link
                      href={href}
                      onClick={() => setMenuOpen(false)}
                      aria-current={active ? "page" : undefined}
                      className={`flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200 ${
                        active
                          ? "bg-[#e6d3a3] text-forest shadow-sm font-semibold"
                          : "text-white/80 hover:bg-white/10 hover:text-white"
                      }`}
                    >
                      <Icon size={18} className="shrink-0" aria-hidden="true" />
                      <span className="flex-1 truncate">{label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Section 3: Tautan Eksternal */}
          <div className="pt-2 border-t border-white/10">
            <Link
              href={WEBSITE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-10 items-center justify-between gap-2 rounded-xl px-3 text-xs text-white/70 hover:bg-white/10 hover:text-white transition-colors"
            >
              Lihat situs Lembur Udjo
              <ArrowUpRight size={14} aria-hidden="true" />
            </Link>
          </div>
        </nav>

        {/* Footer Admin User */}
        <div className="border-t border-white/10 p-4">
          <div className="mb-3 flex items-center gap-3 rounded-xl bg-white/5 px-3 py-2.5">
            <span
              className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white/10 text-xs font-semibold text-[#e6d3a3]"
              aria-hidden="true"
            >
              LU
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-white truncate">
                Tim Lembur Udjo
              </p>
              <p className="text-[11px] text-white/65 truncate">Administrator</p>
            </div>
          </div>
          <button
            type="button"
            disabled={isLoggingOut}
            onClick={handleLogout}
            className="flex min-h-10 w-full items-center gap-2.5 rounded-xl px-3 text-xs font-medium text-white/75 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200 disabled:opacity-50"
          >
            <LogOut size={16} aria-hidden="true" />
            {isLoggingOut ? "Sedang keluar…" : "Keluar dari Admin"}
          </button>
        </div>
      </div>
    );
  }

  const sectionName = CRM_SECTION_LABELS[view] || "Ruang kerja";
  const viewName = CRM_VIEW_LABELS[view] || "Dashboard";

  return (
    <div className="min-h-svh bg-cream text-stone-900">
      <a
        href="#admin-workspace"
        className="sr-only z-50 rounded-xl bg-white px-4 py-3 text-forest focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Langsung ke ruang kerja
      </a>

      {/* Desktop Persistent Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-forest-light bg-forest lg:block">
        {sidebar(false)}
      </aside>

      {/* Mobile Sidebar Dialog */}
      <dialog
        ref={mobileMenu}
        id="admin-mobile-navigation"
        aria-label="Menu Admin"
        onCancel={(event) => {
          event.preventDefault();
          setMenuOpen(false);
        }}
        onClick={(event) => {
          const rect = event.currentTarget.getBoundingClientRect();
          if (
            event.clientX < rect.left ||
            event.clientX > rect.right ||
            event.clientY < rect.top ||
            event.clientY > rect.bottom
          )
            setMenuOpen(false);
        }}
        className="fixed inset-y-0 right-auto left-0 m-0 h-dvh max-h-none w-72 max-w-[calc(100vw-2rem)] border-0 bg-forest p-0 text-white shadow-2xl backdrop:bg-forest/50 lg:hidden"
      >
        {sidebar(true)}
      </dialog>

      {/* Main Workspace Content */}
      <div className="min-w-0 lg:pl-64">
        <header className="sticky top-0 z-20 border-b border-stone-200 bg-white/95 backdrop-blur">
          <div className="mx-auto flex min-h-20 max-w-[1400px] items-center gap-3 px-4 sm:px-6 lg:px-8">
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              aria-label="Buka navigasi Admin"
              aria-haspopup="dialog"
              aria-expanded={menuOpen}
              aria-controls="admin-mobile-navigation"
              className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-stone-200 text-forest hover:bg-cream focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest lg:hidden"
            >
              <Menu size={21} aria-hidden="true" />
            </button>

            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-xs text-stone-500">
                <span className="hidden sm:inline">{sectionName}</span>
                <ChevronRight
                  size={12}
                  className="hidden sm:block"
                  aria-hidden="true"
                />
                <span className="truncate">{viewName}</span>
              </p>
              <p className="mt-0.5 truncate text-sm font-semibold text-forest">
                Admin Panel Lembur Udjo
              </p>
            </div>

            {headerActions ? (
              headerActions
            ) : onAdd && view !== "gambar-beranda" ? (
              <button
                type="button"
                onClick={onAdd}
                className="ml-auto inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl bg-forest px-3 text-sm font-semibold text-white transition-colors hover:bg-forest-light focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest focus-visible:ring-offset-2 sm:px-4"
              >
                <Plus size={18} aria-hidden="true" />
                <span className="sm:hidden">Tambah</span>
                <span className="hidden sm:inline">Tambah kontak</span>
              </button>
            ) : null}
          </div>
        </header>

        <main id="admin-workspace" tabIndex={-1} className="outline-none">
          {children}
        </main>
      </div>
    </div>
  );
}
