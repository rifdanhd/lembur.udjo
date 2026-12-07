import { cookies } from "next/headers";
import { ticketingDb } from "@/lib/ticketing/db";
import { staffSession, STAFF_COOKIE } from "@/lib/ticketing/staff-auth";
import { CheckInDesk } from "@/components/ticketing/CheckInDesk";
import CrmShell from "@/components/admin/CrmShell";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Check-in Tiket — Admin Lembur Udjo",
  robots: { index: false, follow: false },
};

export default async function CheckInPage() {
  const token = (await cookies()).get(STAFF_COOKIE)?.value;
  const staff = token ? await staffSession(ticketingDb(), token) : null;

  return (
    <CrmShell view="check-in">
      <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
        <div>
          <p className="text-sm font-medium text-bamboo">Pemindai Pintu Masuk</p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-forest">
            Check-in &amp; Validasi Tiket
          </h1>
          <p className="mt-1 text-xs text-stone-500">
            Arahkan kamera ke QR code tiket pengunjung atau masukkan kode tiket secara manual.
          </p>
        </div>
        <div className="mt-6">
          <CheckInDesk staff={staff} />
        </div>
      </div>
    </CrmShell>
  );
}
