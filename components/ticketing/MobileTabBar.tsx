"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Ticket, User, ShoppingBag } from "lucide-react";
import { useEffect, useState } from "react";
import { CART_EVENT, CART_KEY } from "./PortalChrome";
import { cartSchema } from "@/lib/ticketing/portal-data";
import { LoginModal } from "./LoginModal";

export function MobileTabBar({
  visitor,
  google = false,
}: {
  visitor: { name: string } | null;
  google?: boolean;
}) {
  const pathname = usePathname();
  const [count, setCount] = useState(0);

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

  const isHome = pathname === "/beranda-tiket" || pathname === "/";
  const isOrder = pathname === "/order-tickets";
  const isAccount = pathname.startsWith("/account") || pathname === "/pesanan" || pathname === "/tiket-saya";

  return (
    <nav
      aria-label="Navigasi bawah seluler"
      className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-white/10 bg-[#0e2318] pb-[calc(8px+env(safe-area-inset-bottom,0px))] pt-2 text-[11px] text-white/70 shadow-lg lg:hidden"
    >
      <Link
        href="/beranda-tiket"
        className={`flex flex-col items-center gap-1 py-1 transition-colors ${
          isHome ? "font-medium text-white" : "hover:text-white"
        }`}
      >
        <Home size={20} className={isHome ? "text-white" : "opacity-75"} />
        <span>Beranda</span>
      </Link>

      <Link
        href="/order-tickets"
        className={`flex flex-col items-center gap-1 py-1 transition-colors ${
          isOrder ? "font-medium text-white" : "hover:text-white"
        }`}
      >
        <Ticket size={20} className={isOrder ? "text-white" : "opacity-75"} />
        <span>Pesan Tiket</span>
      </Link>

      <Link
        href="/keranjang"
        className={`relative flex flex-col items-center gap-1 py-1 transition-colors ${
          pathname === "/keranjang" ? "font-medium text-white" : "hover:text-white"
        }`}
      >
        <div className="relative">
          <ShoppingBag size={20} className={pathname === "/keranjang" ? "text-white" : "opacity-75"} />
          {count > 0 && (
            <span className="absolute -right-2 -top-1.5 flex min-w-4 items-center justify-center rounded-full bg-emerald-500 px-1 text-[9px] font-bold leading-4 text-white">
              {count}
            </span>
          )}
        </div>
        <span>Keranjang</span>
      </Link>

      {visitor ? (
        <Link
          href="/account"
          className={`flex flex-col items-center gap-1 py-1 transition-colors ${
            isAccount ? "font-medium text-white" : "hover:text-white"
          }`}
        >
          <User size={20} className={isAccount ? "text-white" : "opacity-75"} />
          <span className="max-w-[70px] truncate">{visitor.name.split(" ")[0] || "Akun"}</span>
        </Link>
      ) : (
        <div className="flex flex-col items-center justify-center py-1">
          <LoginModal
            google={google}
            next={pathname === "/checkout" ? "/checkout" : "/akun"}
            trigger={
              <button
                type="button"
                className="flex flex-col items-center gap-1 text-[11px] text-white/70 hover:text-white"
              >
                <User size={20} className="opacity-75" />
                <span>Masuk</span>
              </button>
            }
          />
        </div>
      )}
    </nav>
  );
}

