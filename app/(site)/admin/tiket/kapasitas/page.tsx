import Link from "next/link";
import { redirect } from "next/navigation";
import { isTicketAdmin } from "@/lib/ticketing/admin-access";
import { CapacityAdmin } from "@/components/ticketing/CapacityAdmin";
export const metadata = { title: "Kelola kapasitas kunjungan", robots: { index: false, follow: false } };
export default async function CapacityPage() {
  if (!(await isTicketAdmin())) redirect("/admin/check-in");
  return <main className="mx-auto max-w-6xl px-5 py-12"><Link href="/admin/tiket" className="text-sm underline">Kembali ke pesanan</Link><h1 className="mt-6 text-3xl font-semibold">Kapasitas, jenis tiket & tanggal tutup</h1><p className="mt-3 text-sm text-stone-600">Kuota ditahan atomik saat dipesan. Batas dengan hari <code>*</code> berlaku sebagai default; batas tanggal tertentu menimpanya. Hari libur menolak pemesanan baru.</p><CapacityAdmin /></main>;
}
