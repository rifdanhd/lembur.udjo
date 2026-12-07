import Link from "next/link";
import { redirect } from "next/navigation";
import { isTicketAdmin } from "@/lib/ticketing/admin-access";
import { ticketingDb } from "@/lib/ticketing/db";
import { listOfflineAssignments } from "@/lib/ticketing/offline-checkin";
import { OfflineAssignments } from "@/components/ticketing/OfflineAssignments";

export const dynamic = "force-dynamic";
export const metadata = { title: "Check-in offline", robots: { index: false, follow: false } };

export default async function OfflinePage() {
  if (!(await isTicketAdmin())) redirect("/admin/check-in");
  const db = ticketingDb();
  const today = new Date(new Date().toISOString().slice(0, 10));
  const [schedules, staff, assignments] = await Promise.all([
    db.schedule.findMany({ where: { active: true, date: { gte: today } }, orderBy: [{ date: "asc" }, { session: "asc" }], take: 60, select: { id: true, date: true, session: true, capacity: true } }),
    db.user.findMany({ where: { active: true }, orderBy: { email: "asc" }, take: 200, select: { id: true, name: true, email: true } }),
    listOfflineAssignments(db),
  ]);
  return <main className="mx-auto max-w-6xl px-5 py-12">
    <Link href="/admin/tiket" className="text-sm underline">Kembali ke pesanan</Link>
    <h1 className="mt-6 text-3xl font-semibold">Check-in offline</h1>
    <p className="mt-3 text-sm text-stone-600">Unduh daftar tiket ke satu perangkat gate per pembagian. Check-in tetap tercatat saat jaringan putus, lalu disinkronkan tanpa duplikat.</p>
    <OfflineAssignments
      initialRows={assignments}
      schedules={schedules.map(item => ({ id: item.id, label: `${new Intl.DateTimeFormat("id-ID", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Jakarta" }).format(item.date)} · ${item.session} WIB · kuota ${item.capacity}` }))}
      staff={staff.map(item => ({ id: item.id, label: item.name || item.email }))}
    />
  </main>;
}
