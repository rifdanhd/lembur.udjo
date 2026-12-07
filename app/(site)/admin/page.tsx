import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { isAuthed } from "@/lib/crm/auth";
import { getCrmLeads } from "@/lib/crm/payload";
import { jakartaDate } from "@/lib/crm/dashboard";
import type { Lead } from "@/lib/crm/types";
import { staffSummary, type StaffSummary } from "@/lib/ticketing/staff";
import { ticketingDb } from "@/lib/ticketing/db";
import CrmApp from "@/components/admin/CrmApp";

export const metadata: Metadata = {
  title: "CRM & Admin — Lembur Udjo Parahyangan",
  robots: { index: false, follow: false },
};

export default async function AdminPage() {
  if (!(await isAuthed())) redirect("/admin/login");

  let leads: Lead[] = [];
  let error = "";
  let ticketSummary: StaffSummary | null = null;

  try {
    const [loadedLeads, loadedSummary] = await Promise.all([
      getCrmLeads().catch((err) => {
        console.error("Gagal memuat CRM leads:", err);
        error = "Data lead CRM belum berhasil dimuat.";
        return [] as Lead[];
      }),
      staffSummary(ticketingDb()).catch((err) => {
        console.warn("Gagal memuat ringkasan tiket di dashboard:", err);
        return null;
      }),
    ]);
    leads = loadedLeads;
    ticketSummary = loadedSummary;
  } catch (err) {
    console.error("Gagal memuat data admin:", err);
    error = "Data belum berhasil dimuat. Silakan coba perbarui data.";
  }

  return (
    <CrmApp
      initialLeads={leads}
      initialError={error}
      initialToday={jakartaDate()}
      initialTicketSummary={ticketSummary}
    />
  );
}
