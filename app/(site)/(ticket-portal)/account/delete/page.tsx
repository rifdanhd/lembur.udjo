import Link from "next/link";
import { currentVisitor } from "@/lib/ticketing/visitor-server";
import { LoginPrompt } from "@/components/ticketing/PortalShared";
import { AlertCircle, HelpCircle } from "lucide-react";

export const metadata = { title: "Hapus Akun — Lembur Udjo" };

export default async function DeletePage() {
  const visitor = await currentVisitor();
  if (!visitor) return <LoginPrompt next="/account/delete" />;

  return (
    <section className="rounded-3xl border border-rose-200 bg-white p-6 sm:p-8 shadow-xs">
      <div className="border-b border-rose-100 pb-5">
        <h2 className="font-serif-ticket text-2xl font-bold text-rose-700">
          Hapus Akun Pengunjung
        </h2>
        <p className="mt-1 text-sm text-stone-600">
          Penutupan akun pengunjung dan penghapusan data reservasi terkait.
        </p>
      </div>

      <div className="mt-6 space-y-4">
        <div className="flex items-start gap-3 rounded-2xl border border-rose-150 bg-rose-50/70 p-5">
          <AlertCircle size={20} className="text-rose-600 shrink-0 mt-0.5" />
          <div className="text-xs text-rose-900 leading-relaxed">
            <strong className="font-bold">Peringatan:</strong> Menghapus akun akan menghilangkan akses terhadap seluruh e-tiket yang aktif serta riwayat pemesanan yang telah dilakukan.
          </div>
        </div>

        <p className="text-sm text-stone-600 leading-relaxed">
          Untuk menjaga keamanan tiket kunjungan yang belum terpakai, penghapusan akun memerlukan konfirmasi dari tim layanan pelanggan Lembur Udjo Parahyangan.
        </p>

        <div className="pt-2">
          <Link
            href="/bantuan"
            className="inline-flex min-h-11 items-center gap-2 rounded-full border border-rose-300 bg-white px-6 py-2.5 text-xs font-bold uppercase tracking-wider text-rose-700 shadow-2xs transition-all hover:bg-rose-50"
          >
            <HelpCircle size={15} /> Hubungi Tim Bantuan
          </Link>
        </div>
      </div>
    </section>
  );
}
