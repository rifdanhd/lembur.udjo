import Link from "next/link";
import { PortalTitle, LoginPrompt } from "@/components/ticketing/PortalShared";
import { currentVisitor } from "@/lib/ticketing/visitor-server";
import { ticketingDb } from "@/lib/ticketing/db";
import { rupiah } from "@/lib/ticketing/types";
export const metadata = { title: "Pesanan Saya" };
const labels: Record<string,string> = { PENDING: "Menunggu pembayaran", PAID: "Terkonfirmasi", EXPIRED: "Kedaluwarsa", CANCELLED: "Dibatalkan", REFUNDED: "Dana dikembalikan", PAYMENT_REVIEW: "Ditinjau tim" };
const tones: Record<string,string> = {
  PENDING: "border-amber-200 bg-amber-50 text-amber-800",
  PAID: "border-emerald-200 bg-emerald-50 text-emerald-800",
  EXPIRED: "border-stone-200 bg-stone-50 text-stone-600",
  CANCELLED: "border-rose-200 bg-rose-50 text-rose-700",
  REFUNDED: "border-stone-200 bg-stone-50 text-stone-600",
  PAYMENT_REVIEW: "border-amber-200 bg-amber-50 text-amber-900",
};
function visitDate(value: Date) {
  return new Intl.DateTimeFormat("id-ID", { dateStyle: "long", timeZone: "Asia/Jakarta" }).format(value);
}
export default async function OrdersPage() {
  const visitor = await currentVisitor();
  if (!visitor) return <><PortalTitle title="Pesanan saya" description="Periksa batas pembayaran dan konfirmasi pesanan yang terhubung ke akunmu." /><LoginPrompt next="/pesanan" /></>;
  const orders = await ticketingDb().order.findMany({
    where: { visitorId: visitor.id },
    orderBy: { createdAt: "desc" },
    take: 50,
    select: {
      orderNumber: true, status: true, totalAmount: true, createdAt: true,
      items: { select: { productName: true, quantity: true, schedule: { select: { date: true, session: true } } } },
      tickets: { select: { status: true } },
    },
  });
  return <><PortalTitle title="Pesanan saya" description="Riwayat pesanan, status pembayaran, jadwal kunjungan, dan e-ticket yang terhubung ke akunmu." />
    {orders.length ? <div className="grid gap-4 sm:grid-cols-2">{orders.map(order => {
      const downloadable = order.tickets.some(ticket => ticket.status === "ISSUED" || ticket.status === "USED");
      const schedules = [...new Map(order.items.map(item => [`${item.schedule.date.toISOString()}|${item.schedule.session}`, item.schedule])).values()];
      return <article key={order.orderNumber} className="flex flex-col rounded-2xl border border-forest/10 bg-white p-6">
        <div className="flex items-start justify-between gap-3">
          <p className="break-all text-xs text-stone-500">{order.orderNumber}</p>
          <span className={`shrink-0 rounded-full border px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider ${tones[order.status] || "border-stone-200 bg-stone-50 text-stone-700"}`}>{labels[order.status] || order.status}</span>
        </div>
        <h2 className="mt-4 font-semibold text-forest">{order.items.map(item => `${item.productName} × ${item.quantity}`).join(", ")}</h2>
        <p className="mt-2 text-xs leading-6 text-stone-600">{schedules.map(schedule => `${visitDate(schedule.date)} · ${schedule.session} WIB`).join(" · ")}</p>
        <p className="mt-1 text-xs text-stone-500">Dibuat {visitDate(order.createdAt)}</p>
        <p className="mt-3 text-sm font-semibold">{rupiah(order.totalAmount)}</p>
        <div className="mt-5 flex flex-wrap items-center gap-4 border-t border-forest/10 pt-4 text-xs">
          <Link href={`/pesanan/${order.orderNumber}`} className="inline-flex min-h-11 items-center underline">Lihat status →</Link>
          {downloadable && <a href={`/api/ticketing/orders/${order.orderNumber}/tickets`} className="inline-flex min-h-11 items-center font-semibold text-bamboo underline underline-offset-4">Unduh e-ticket PDF</a>}
          {order.tickets.length > 0 && <Link href="/tiket-saya" className="inline-flex min-h-11 items-center underline">Lihat tiket</Link>}
        </div>
      </article>;
    })}</div> : <section className="rounded-2xl border border-forest/10 bg-white p-8"><h2 className="font-playfair text-2xl">Belum ada pesanan</h2><p className="mt-3 text-sm leading-7 text-stone-500">Pilihan dalam keranjang belum menjadi reservasi sampai checkout berhasil. Pesanan yang dibuat akan tampil di sini.</p><Link href="/order-tickets" className="mt-5 inline-flex min-h-11 items-center text-sm font-semibold underline">Jelajahi kategori</Link></section>}
    <Link href="/pesanan/contoh" className="mt-5 inline-flex min-h-11 items-center text-xs underline">Lihat contoh halaman status</Link></>;
}
