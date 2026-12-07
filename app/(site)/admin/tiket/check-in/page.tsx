import { redirect } from "next/navigation";
import { isTicketMonitor } from "@/lib/ticketing/admin-access";
import { CheckInHistory } from "@/components/ticketing/CheckInHistory";
import CrmShell from "@/components/admin/CrmShell";

export const metadata = {
  title: "Riwayat Check-in — Admin Lembur Udjo",
  robots: { index: false, follow: false },
};

export default async function HistoryPage() {
  if (!(await isTicketMonitor())) redirect("/admin/login");

  return (
    <CrmShell view="check-in">
      <div className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8">
        <div>
          <p className="text-sm font-medium text-bamboo">Pemindai &amp; Gerbang Masuk</p>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-forest sm:text-3xl">
            Riwayat Check-in Pengunjung
          </h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-stone-600">
            Daftar tiket pengunjung yang telah berhasil dipindai dan diverifikasi di pintu masuk kawasan.
          </p>
        </div>
        <div className="mt-6">
          <CheckInHistory />
        </div>
      </div>
    </CrmShell>
  );
}
