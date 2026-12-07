"use client";
import Link from "next/link";
import { LoginModal } from "./LoginModal";
import { ShoppingBag, Menu, X, LogOut, Bell, User, ChevronDown, Receipt, Clock, KeyRound, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { cartSchema } from "@/lib/ticketing/portal-data";

export const CART_KEY = "lup-ticket-cart-v1";
export const CART_EVENT = "lup-cart-changed";

export function PortalHeader({
  visitor,
  google = false,
}: {
  visitor: { name: string } | null;
  google?: boolean;
}) {
  const [count, setCount] = useState(0);
  const [open, setOpen] = useState(false);
  const [accountMenu, setAccountMenu] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [error, setError] = useState("");
  const path = usePathname();
  const router = useRouter();

  const isHeroPage =
    path === "/beranda-tiket" ||
    path === "/order-tickets" ||
    path === "/";

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 40);
    };
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    const update = () => {
      try {
        const parsed = cartSchema.safeParse(
          JSON.parse(localStorage.getItem(CART_KEY) || "[]")
        );
        setCount(
          parsed.success
            ? parsed.data.reduce((sum, item) => sum + item.quantity, 0)
            : 0
        );
      } catch {
        setCount(0);
      }
    };
    update();
    window.addEventListener(CART_EVENT, update);
    window.addEventListener("storage", update);
    return () => {
      window.removeEventListener(CART_EVENT, update);
      window.removeEventListener("storage", update);
    };
  }, []);

  async function logout() {
    setError("");
    try {
      const response = await fetch("/api/ticketing/auth/logout", {
        method: "POST",
      });
      if (!response.ok) throw new Error();
      router.replace("/order-tickets");
      router.refresh();
    } catch {
      setError("Belum dapat keluar. Coba lagi.");
    }
  }

  // Jika di halaman hero: transparan saat di atas, putih saat scroll.
  // Jika di halaman tanpa hero: selalu berlatar putih solid agar teks terbaca.
  const isSolid = !isHeroPage || scrolled;

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 transition-all duration-200 ${
        isSolid
          ? "bg-white/95 text-[#1f4d36] shadow-[0_6px_20px_rgba(0,0,0,0.08)] backdrop-blur py-3"
          : "bg-transparent text-white py-5"
      }`}
    >
      {/* Grid 3-kolom: logo | nav center | aksi kanan */}
      <div className="grid w-full items-center px-6 sm:px-10 lg:px-12"
           style={{ gridTemplateColumns: "1fr auto 1fr" }}>
        {/* LOGO — kolom kiri */}
        <Link
          href="/beranda-tiket"
          aria-label="Beranda tiket Lembur Udjo"
          className="shrink-0 transition-opacity hover:opacity-90"
        >
          <div className="font-serif-ticket text-2xl font-bold tracking-[.06em] leading-none">
            LEMBUR UDJO
            <small className="block text-[10px] tracking-[.4em] font-medium mt-1">
              PARAHYANGAN
            </small>
          </div>
        </Link>

        {/* NAVIGASI TENGAH — kolom tengah, presisi center */}
        <nav
          aria-label="Navigasi tiket"
          className="hidden lg:flex items-center gap-8 font-serif-ticket text-[18px] font-semibold uppercase tracking-wider"
        >
          <Link
            href="/order-tickets"
            aria-current={path === "/order-tickets" ? "page" : undefined}
            className={`border-b-2 px-1 py-1 transition-all ${
              path === "/order-tickets"
                ? "border-current opacity-100"
                : "border-transparent opacity-85 hover:opacity-100 hover:border-current"
            }`}
          >
            Pesan Tiket
          </Link>

          {/* Hanya muncul setelah login */}
          {visitor && (
            <>
              <Link
                href="/account"
                aria-current={path.startsWith("/account") ? "page" : undefined}
                className={`border-b-2 px-1 py-1 transition-all ${
                  path.startsWith("/account")
                    ? "border-current opacity-100"
                    : "border-transparent opacity-85 hover:opacity-100 hover:border-current"
                }`}
              >
                Anggota Eksklusif
              </Link>
              <Link
                href="/bantuan"
                aria-current={path === "/bantuan" ? "page" : undefined}
                className={`border-b-2 px-1 py-1 transition-all ${
                  path === "/bantuan"
                    ? "border-current opacity-100"
                    : "border-transparent opacity-85 hover:opacity-100 hover:border-current"
                }`}
              >
                Bantuan
              </Link>
            </>
          )}
        </nav>

        {/* AKSI KANAN — kolom kanan, rata kanan */}
        <div className="flex shrink-0 items-center justify-end gap-4 sm:gap-5">
          {/* Notifikasi */}
          {visitor && (
            <Link
              href="/account/activity"
              aria-label="Notifikasi"
              className={`relative flex size-10 items-center justify-center rounded-full border transition-colors ${
                isSolid
                  ? "border-[#1f4d36]/20 text-[#1f4d36] hover:bg-[#1f4d36]/5"
                  : "border-white/30 text-white hover:bg-white/10"
              }`}
            >
              <Bell size={18} aria-hidden="true" />
            </Link>
          )}

          {/* Keranjang Belanja */}
          <Link
            href="/keranjang"
            aria-label={`Keranjang, ${count} tiket`}
            className={`relative flex size-10 items-center justify-center rounded-full border transition-colors ${
              isSolid
                ? "border-[#1f4d36]/20 text-[#1f4d36] hover:bg-[#1f4d36]/5"
                : "border-white/30 text-white hover:bg-white/10"
            }`}
          >
            <ShoppingBag size={18} aria-hidden="true" />
            {count > 0 && (
              <span className="absolute -right-1.5 -top-1.5 flex min-w-5 h-5 items-center justify-center rounded-full bg-[#ea580c] px-1 text-[10px] font-bold text-white shadow">
                {count}
              </span>
            )}
          </Link>

          {/* Autentikasi Pengunjung Desktop */}
          <div className="hidden items-center gap-4 font-serif-ticket text-[19px] font-semibold uppercase tracking-wide lg:flex">
            {visitor ? (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setAccountMenu((v) => !v)}
                  className="flex items-center gap-3 transition-opacity hover:opacity-90"
                  aria-expanded={accountMenu}
                  aria-haspopup="menu"
                >
                  <div className="text-right leading-tight">
                    <div className="text-[15px] font-semibold normal-case tracking-normal">
                      {visitor.name}
                    </div>
                    <div className="text-[12px] font-normal normal-case tracking-normal opacity-70">
                      Anggota
                    </div>
                  </div>
                  <div
                    className={`flex size-10 items-center justify-center rounded-full border ${
                      isSolid
                        ? "border-[#1f4d36]/20 bg-[#1f4d36]/5 text-[#1f4d36]"
                        : "border-white/30 bg-white/10 text-white"
                    }`}
                  >
                    <User size={18} aria-hidden="true" />
                  </div>
                  <ChevronDown size={14} aria-hidden="true" />
                </button>
                {accountMenu && (
                  <div
                    role="menu"
                    className="absolute right-0 mt-3 w-64 rounded-2xl border border-forest/10 bg-white p-2 text-forest shadow-xl"
                  >
                    {[
                      { href: "/account/profile", label: "Kelola Profil", icon: User },
                      { href: "/account/bookings", label: "Riwayat Transaksi", icon: Receipt },
                      { href: "/account/activity", label: "Log Aktivitas", icon: Clock },
                      { href: "/account/password", label: "Ganti Kata Sandi", icon: KeyRound },
                      { href: "/account/delete", label: "Hapus Akun", icon: Trash2 },
                    ].map(({ href, label, icon: Icon }) => (
                      <Link
                        key={href}
                        href={href}
                        role="menuitem"
                        onClick={() => setAccountMenu(false)}
                        className="flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold text-stone-700 hover:bg-forest/5"
                      >
                        <Icon size={17} aria-hidden="true" />
                        {label}
                      </Link>
                    ))}
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setAccountMenu(false);
                        logout();
                      }}
                      className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold text-stone-700 hover:bg-forest/5"
                    >
                      <LogOut size={17} aria-hidden="true" /> Keluar
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <>
                <LoginModal
                  google={google}
                  next={path === "/checkout" ? "/checkout" : "/account"}
                  trigger={
                    <button
                      type="button"
                      className="font-serif-ticket text-[17px] font-bold uppercase tracking-wider transition-opacity hover:opacity-80"
                    >
                      Masuk
                    </button>
                  }
                />
                <Link
                  href="/daftar"
                  className="rounded-lg bg-[#ea580c] px-6 py-2.5 font-serif-ticket text-[16px] font-bold uppercase tracking-wider text-white shadow-sm transition-all hover:bg-[#c2410c]"
                >
                  Daftar
                </Link>
              </>
            )}
          </div>

          {/* Mobile Menu Button */}
          <button
            type="button"
            aria-label={open ? "Tutup menu" : "Buka menu"}
            aria-expanded={open}
            onClick={() => setOpen(!open)}
            className={`flex size-10 items-center justify-center rounded-full border transition-colors lg:hidden ${
              isSolid
                ? "border-[#1f4d36]/20 text-[#1f4d36]"
                : "border-white/30 text-white"
            }`}
          >
            {open ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>

      {/* DROPDOWN MENU SELULER */}
      {open && (
        <nav
          id="portal-menu"
          aria-label="Menu seluler"
          className="border-t border-forest/10 bg-white px-6 py-4 text-forest shadow-xl lg:hidden"
        >
          <div className="grid grid-cols-2 gap-3 font-serif-ticket text-lg uppercase font-semibold">
            <Link
              href="/beranda-tiket"
              onClick={() => setOpen(false)}
              className="rounded-lg p-2 hover:bg-forest/5"
            >
              Beranda
            </Link>
            <Link
              href="/order-tickets"
              onClick={() => setOpen(false)}
              className="rounded-lg p-2 hover:bg-forest/5"
            >
              Pesan Tiket
            </Link>
            {visitor && (
              <>
                <Link
                  href="/pesanan"
                  onClick={() => setOpen(false)}
                  className="rounded-lg p-2 hover:bg-forest/5"
                >
                  Pesanan
                </Link>
                <Link
                  href="/tiket-saya"
                  onClick={() => setOpen(false)}
                  className="rounded-lg p-2 hover:bg-forest/5"
                >
                  Tiket Saya
                </Link>
                <Link
                  href="/bantuan"
                  onClick={() => setOpen(false)}
                  className="rounded-lg p-2 hover:bg-forest/5"
                >
                  Bantuan
                </Link>
                <Link
                  href="/account"
                  onClick={() => setOpen(false)}
                  className="rounded-lg p-2 hover:bg-forest/5"
                >
                  Akun Saya
                </Link>
              </>
            )}
            {!visitor && (
              <Link
                href="/daftar"
                onClick={() => setOpen(false)}
                className="col-span-2 rounded-lg bg-[#ea580c] p-2.5 text-center text-white hover:bg-[#c2410c]"
              >
                Daftar Akun Baru
              </Link>
            )}
          </div>

          <div className="mt-4 pt-3 border-t border-stone-200 flex justify-between items-center text-sm font-sans">
            {visitor ? (
              <button
                type="button"
                onClick={logout}
                className="flex items-center gap-1.5 text-stone-700"
              >
                <LogOut size={16} /> Keluar dari Akun
              </button>
            ) : (
              <LoginModal
                google={google}
                next={path === "/checkout" ? "/checkout" : "/account"}
                trigger={
                  <button type="button" className="text-forest font-semibold">
                    Sudah punya akun? Masuk &rarr;
                  </button>
                }
              />
            )}
          </div>
        </nav>
      )}

      {error && (
        <div className="bg-red-50 px-5 py-2 text-center text-xs text-red-800">
          {error}
        </div>
      )}
    </header>
  );
}
