import Link from "next/link";
import { redirect } from "next/navigation";
import { isTicketAdmin } from "@/lib/ticketing/admin-access";
import { ticketingDb } from "@/lib/ticketing/db";
import { auditActions, auditTrail } from "@/lib/ticketing/audit";

export const dynamic = "force-dynamic";
export const metadata = { title: "Log tiket", robots: { index: false, follow: false } };

const formatTime = (iso: string) => new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(new Date(iso));
const preview = (metadata: unknown) => metadata === null || metadata === undefined ? "—" : JSON.stringify(metadata).slice(0, 160);

export default async function LogPage({ searchParams }: { searchParams: Promise<{ action?: string }> }) {
  if (!(await isTicketAdmin())) redirect("/admin/check-in");
  const { action = "" } = await searchParams;
  const db = ticketingDb();
  const [rows, actions] = await Promise.all([auditTrail(db, action || null), auditActions(db)]);
  return <main className="mx-auto max-w-6xl px-5 py-12">
    <nav className="flex flex-wrap gap-4 text-sm"><Link href="/admin/tiket" className="min-h-11 underline">Panel pesanan</Link><Link href="/admin/tiket/dashboard" className="min-h-11 underline">Dashboard</Link><Link href="/admin/tiket/laporan" className="min-h-11 underline">Laporan CSV</Link></nav>
    <h1 className="mt-6 text-3xl font-semibold">Log aktivitas</h1>
    <p className="mt-2 text-sm text-stone-600">Maksimal 200 peristiwa terbaru. Metadata tidak memuat kredensial atau token QR.</p>
    <form method="get" className="mt-6 flex flex-wrap items-end gap-4">
      <label className="text-sm">Aksi<select name="action" defaultValue={action} className="mt-2 min-h-12 rounded-xl border border-forest/20 px-4">
        <option value="">Semua aksi</option>
        {actions.map(item => <option key={item.action} value={item.action}>{item.action} ({item.count})</option>)}
      </select></label>
      <button className="min-h-12 rounded-full border border-forest/20 px-6">Saring</button>
    </form>
    <div className="mt-6 overflow-x-auto rounded-2xl border border-forest/15 bg-white p-4">
      <table className="w-full text-left text-sm">
        <thead><tr>{["Waktu WIB", "Aksi", "Entitas", "Aktor", "Metadata"].map(label => <th key={label} className="border-b border-forest/15 p-3">{label}</th>)}</tr></thead>
        <tbody>{rows.map(row => <tr key={row.id}>
          <td className="whitespace-nowrap border-b border-forest/10 p-3">{formatTime(row.at)}</td>
          <td className="border-b border-forest/10 p-3 font-mono text-xs">{row.action}</td>
          <td className="border-b border-forest/10 p-3"><span className="block">{row.entityType}</span><span className="block break-all font-mono text-[10px] text-stone-500">{row.entityId}</span></td>
          <td className="border-b border-forest/10 p-3">{row.actor}</td>
          <td className="border-b border-forest/10 p-3 font-mono text-[10px] text-stone-500">{preview(row.metadata)}</td>
        </tr>)}</tbody>
      </table>
      {!rows.length && <p className="py-8 text-sm">Belum ada log untuk saringan ini.</p>}
    </div>
  </main>;
}
