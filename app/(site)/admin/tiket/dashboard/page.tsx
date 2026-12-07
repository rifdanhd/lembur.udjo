import Link from "next/link";
import { redirect } from "next/navigation";
import { isTicketAdmin } from "@/lib/ticketing/admin-access";
import { ticketingDb } from "@/lib/ticketing/db";
import { dashboardData } from "@/lib/ticketing/dashboard";
import { rupiah } from "@/lib/ticketing/types";

export const dynamic = "force-dynamic";
export const metadata = { title: "Dashboard tiket", robots: { index: false, follow: false } };

const formatDay = (day: string) => new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeZone: "Asia/Jakarta" }).format(new Date(`${day}T00:00:00+07:00`));

export default async function DashboardPage() {
  if (!(await isTicketAdmin())) redirect("/admin/check-in");
  const data = await dashboardData(ticketingDb());
  const cards = [
    { label: `Pesanan ${formatDay(data.day)}`, value: String(data.ordersToday), note: "Dibuat hari ini (WIB)" },
    { label: "Pendapatan hari ini", value: rupiah(data.revenueToday), note: "Pesanan lunas hari ini" },
    { label: "Check-in hari ini", value: String(data.checkIns.today), note: `${data.checkIns.offlineToday} lewat sinkron offline` },
    { label: "Tiket aktif", value: String(data.tickets.issuedOverall), note: `${data.tickets.usedToday} dipakai hari ini` },
    { label: "Perlu review", value: String(data.totals.counts.PAYMENT_REVIEW || 0), note: rupiah(data.totals.reviewTotal) },
    { label: "Total lunas", value: String(data.totals.counts.PAID || 0), note: rupiah(data.totals.paidTotal) },
  ];
  return <main className="mx-auto max-w-6xl px-5 py-12">
    <nav className="flex flex-wrap gap-4 text-sm"><Link href="/admin/tiket" className="min-h-11 underline">Panel pesanan</Link><Link href="/admin/tiket/laporan" className="min-h-11 underline">Laporan CSV</Link><Link href="/admin/tiket/log" className="min-h-11 underline">Log</Link><Link href="/admin/tiket/offline" className="min-h-11 underline">Check-in offline</Link></nav>
    <h1 className="mt-6 text-3xl font-semibold">Dashboard tiket</h1>
    <p className="mt-2 text-sm text-stone-500">Angka harian memakai batas WIB. Kuota dibaca dari ledger kapasitas, bukan mirror sesi.</p>
    <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {cards.map(card => <section key={card.label} className="rounded-2xl border border-forest/15 bg-white p-6">
        <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">{card.label}</p>
        <p className="mt-3 text-2xl font-semibold text-forest">{card.value}</p>
        <p className="mt-1 text-xs text-stone-500">{card.note}</p>
      </section>)}
    </div>
    <section className="mt-8 rounded-2xl border border-forest/15 bg-white p-6">
      <h2 className="text-lg font-semibold">Sesi 7 hari ke depan</h2>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead><tr>{["Tanggal", "Sesi", "Terisi", "Kuota", "Tersedia"].map(label => <th key={label} className="border-b border-forest/15 p-3">{label}</th>)}</tr></thead>
          <tbody>{data.upcoming.map(session => <tr key={session.id}>
            <td className="whitespace-nowrap border-b border-forest/10 p-3">{formatDay(session.date)}</td>
            <td className="border-b border-forest/10 p-3">{session.session} WIB</td>
            <td className="border-b border-forest/10 p-3">{session.booked}</td>
            <td className="border-b border-forest/10 p-3">{session.capacity}</td>
            <td className="border-b border-forest/10 p-3 font-semibold">{session.available}</td>
          </tr>)}</tbody>
        </table>
      </div>
      {!data.upcoming.length && <p className="py-8 text-sm">Belum ada sesi aktif dalam tujuh hari ke depan.</p>}
    </section>
  </main>;
}
