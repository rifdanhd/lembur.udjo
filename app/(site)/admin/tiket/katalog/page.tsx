import { redirect } from "next/navigation";
import { isTicketAdmin } from "@/lib/ticketing/admin-access";
import { CatalogAdmin } from "@/components/ticketing/CatalogAdmin";
import { StaffUsers } from "@/components/ticketing/StaffUsers";
import CrmShell from "@/components/admin/CrmShell";

export const metadata = {
  title: "Katalog & Jadwal Tiket — Admin Lembur Udjo",
  robots: { index: false, follow: false },
};

export default async function CatalogPage() {
  if (!(await isTicketAdmin())) redirect("/admin/login");

  return (
    <CrmShell view="katalog">
      <div className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8">
        <div>
          <p className="text-sm font-medium text-bamboo">Konfigurasi Penjualan</p>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-forest sm:text-3xl">
            Katalog Produk &amp; Jadwal Sesi
          </h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-stone-600">
            Kelola kategori tiket, harga, kuota per sesi, dan pengaturan hak akses petugas tiket.
          </p>
        </div>
        <div className="mt-6 space-y-8">
          <CatalogAdmin />
          <StaffUsers />
        </div>
      </div>
    </CrmShell>
  );
}
