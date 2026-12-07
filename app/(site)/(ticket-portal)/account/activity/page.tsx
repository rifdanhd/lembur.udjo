import { currentVisitor } from "@/lib/ticketing/visitor-server";
import { LoginPrompt } from "@/components/ticketing/PortalShared";
import { Clock } from "lucide-react";

export const metadata = { title: "Log Aktivitas — Lembur Udjo" };

export default async function ActivityPage() {
  const visitor = await currentVisitor();
  if (!visitor) return <LoginPrompt next="/account/activity" />;

  return (
    <section className="rounded-3xl border border-[#d4e0d7] bg-white p-6 sm:p-8 shadow-xs">
      <div className="border-b border-[#d4e0d7] pb-5">
        <h2 className="font-serif-ticket text-2xl font-bold text-[#1f4d36]">
          Log Aktivitas
        </h2>
        <p className="mt-1 text-sm text-[#44544a]">
          Riwayat sesi masuk dan pembaruan akun pengunjungmu.
        </p>
      </div>

      <div className="mt-8 rounded-2xl border border-dashed border-[#d4e0d7] bg-[#f8faf8] p-10 text-center">
        <div className="mx-auto flex size-12 items-center justify-center rounded-xl bg-white shadow-2xs text-stone-400 mb-3 border border-[#d4e0d7]">
          <Clock size={22} />
        </div>
        <p className="text-sm font-bold text-stone-700">Belum Ada Catatan Aktivitas</p>
        <p className="mt-1 text-xs text-stone-500 max-w-sm mx-auto leading-relaxed">
          Aktivitas autentikasi penting dan riwayat perubahan data akun akan dicatat di sini secara otomatis.
        </p>
      </div>
    </section>
  );
}
