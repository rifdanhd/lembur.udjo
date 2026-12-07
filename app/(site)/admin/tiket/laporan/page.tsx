import Link from "next/link";
import { redirect } from "next/navigation";
import { isTicketAdmin } from "@/lib/ticketing/admin-access";
import { reportRange } from "@/lib/ticketing/reports";

export const dynamic = "force-dynamic";
export const metadata = { title: "Laporan CSV", robots: { index: false, follow: false } };

export default async function ReportPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  if (!(await isTicketAdmin())) redirect("/admin/check-in");
  const params = await searchParams;
  const range = reportRange(params.from, params.to);
  const query = `from=${range.from}&to=${range.to}`;
  return <main className="mx-auto max-w-3xl px-5 py-12">
    <nav className="flex flex-wrap gap-4 text-sm"><Link href="/admin/tiket" className="min-h-11 underline">Panel pesanan</Link><Link href="/admin/tiket/dashboard" className="min-h-11 underline">Dashboard</Link><Link href="/admin/tiket/log" className="min-h-11 underline">Log</Link></nav>
    <h1 className="mt-6 text-3xl font-semibold">Laporan CSV</h1>
    <p className="mt-2 text-sm text-stone-600">Rentang memakai tanggal WIB dan dibatasi 5.000 baris per berkas. Berkas memakai BOM UTF-8 agar terbaca benar di Excel.</p>
    <form method="get" className="mt-6 flex flex-wrap items-end gap-4 rounded-2xl border border-forest/15 bg-white p-6">
      <label className="text-sm">Dari<input name="from" type="date" defaultValue={range.from} className="mt-2 min-h-12 rounded-xl border border-forest/20 px-4" /></label>
      <label className="text-sm">Sampai<input name="to" type="date" defaultValue={range.to} className="mt-2 min-h-12 rounded-xl border border-forest/20 px-4" /></label>
      <button className="min-h-12 rounded-full border border-forest/20 px-6">Tampilkan</button>
    </form>
    <div className="mt-6 grid gap-4 sm:grid-cols-2">
      <a href={`/api/staff/reports/orders?${query}`} className="rounded-2xl border border-forest/15 bg-white p-6">
        <p className="font-semibold">Unduh CSV pesanan</p>
        <p className="mt-2 text-xs text-stone-500">{range.from} — {range.to} · status, pelanggan, item, kunjungan, tiket, pembayaran</p>
      </a>
      <a href={`/api/staff/reports/check-ins?${query}`} className="rounded-2xl border border-forest/15 bg-white p-6">
        <p className="font-semibold">Unduh CSV check-in</p>
        <p className="mt-2 text-xs text-stone-500">{range.from} — {range.to} · waktu, tiket, gelang, petugas, sumber</p>
      </a>
    </div>
  </main>;
}
