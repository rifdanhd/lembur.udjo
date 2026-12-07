"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { User, Receipt, Clock, KeyRound, Trash2, Ticket } from "lucide-react";

const items = [
  { href: "/account/profile", label: "Kelola Profil", icon: User },
  { href: "/account/bookings", label: "Riwayat Transaksi", icon: Receipt },
  { href: "/tiket-saya", label: "Tiket Saya", icon: Ticket },
  { href: "/account/activity", label: "Log Aktivitas", icon: Clock },
  { href: "/account/password", label: "Ganti Kata Sandi", icon: KeyRound },
  { href: "/account/delete", label: "Hapus Akun", icon: Trash2 },
];

export function AccountSidebar() {
  const path = usePathname();

  return (
    <aside className="rounded-3xl border border-[#d4e0d7] bg-white p-3 sm:p-4 shadow-xs self-start">
      <div className="px-3 py-2 mb-2">
        <p className="text-[11px] font-bold uppercase tracking-wider text-[#1f4d36]/70">
          MENU PENGUNJUNG
        </p>
      </div>
      <nav aria-label="Menu akun" className="flex flex-col gap-1.5">
        {items.map(({ href, label, icon: Icon }) => {
          const active =
            path === href ||
            (href === "/account/profile" && path === "/account") ||
            (href === "/account/bookings" && (path.startsWith("/account/bookings") || path === "/pesanan"));

          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`flex items-center gap-3 rounded-2xl px-4 py-3 text-sm font-bold transition-all ${
                active
                  ? "bg-[#1f4d36] text-white shadow-xs"
                  : "text-stone-700 hover:bg-[#e8f1ea]/60 hover:text-[#1f4d36]"
              }`}
            >
              <Icon
                size={18}
                aria-hidden="true"
                className={active ? "text-amber-300" : "text-stone-500"}
              />
              {label}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
