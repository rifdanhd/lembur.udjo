import Link from "next/link";
import { notFound } from "next/navigation";
import { LoginPrompt } from "@/components/ticketing/PortalShared";
import { OrderStatus } from "@/components/ticketing/PortalFlow";
import { currentVisitor } from "@/lib/ticketing/visitor-server";
import { ticketingDb } from "@/lib/ticketing/db";
import { ownedOrder } from "@/lib/ticketing/visitor-auth";
import { orderNumberSchema } from "@/lib/ticketing/validation";
import { receipt } from "@/lib/ticketing/orders";
import { BookingError } from "@/lib/ticketing/security";

export const metadata = { title: "Rincian & Status Pesanan — Lembur Udjo Parahyangan" };

export default async function StatusPage({ params }: { params: Promise<{ orderNumber: string }> }) {
  const { orderNumber } = await params;

  if (orderNumber === "contoh") {
    return (
      <div className="pt-28 sm:pt-32 pb-24 px-4 sm:px-6 max-w-4xl mx-auto min-h-[75vh]">
        <div className="rounded-2xl border border-dashed border-amber-800/25 bg-amber-50/50 p-7 sm:p-10">
          <p className="text-xs font-semibold uppercase tracking-widest text-amber-800">Contoh — bukan pesanan</p>
          <h2 className="mt-2 font-serif-ticket text-2xl font-bold text-[#1f4d36]">Menunggu pembayaran simulasi</h2>
          <p className="mt-3 text-sm leading-relaxed text-[#44544a]">
            Nomor pesanan dan rincian transaksi akan muncul di sini setelah pemesanan dibuat.
          </p>
          <div className="mt-6 flex flex-wrap gap-4">
            <Link href="/checkout" className="inline-flex min-h-11 items-center rounded-full bg-[#ea580c] px-6 text-sm font-semibold text-white hover:bg-[#c2410c]">
              Kembali ke checkout
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!orderNumberSchema.safeParse(orderNumber).success) notFound();

  const visitor = await currentVisitor();
  if (!visitor) {
    return (
      <div className="pt-28 sm:pt-32 pb-24 px-4 sm:px-6 max-w-xl mx-auto min-h-[75vh]">
        <div className="mb-6">
          <h1 className="font-serif-ticket text-3xl font-bold text-[#1f4d36]">Status Pesanan</h1>
          <p className="mt-1 text-sm text-[#44544a]">Masuk dengan akun pemilik pesanan untuk melanjutkan.</p>
        </div>
        <LoginPrompt next={`/pesanan/${orderNumber}`} />
      </div>
    );
  }

  try {
    await ownedOrder(ticketingDb(), visitor.id, orderNumber);
  } catch (error) {
    if (error instanceof BookingError && error.code === "NOT_FOUND") notFound();
    throw error;
  }

  const initialReceipt = await receipt(ticketingDb(), orderNumber);

  return (
    <div className="pt-28 sm:pt-32 pb-24 px-4 sm:px-6 max-w-4xl mx-auto min-h-[75vh]">
      {/* Breadcrumbs */}
      <div className="flex items-center gap-2 text-xs sm:text-sm text-[#4a6356] font-medium mb-6">
        <Link href="/beranda-tiket" className="hover:text-[#1f4d36] hover:underline">
          Beranda
        </Link>
        <span>/</span>
        <Link href="/order-tickets" className="hover:text-[#1f4d36] hover:underline">
          Pesan Tiket
        </Link>
        <span>/</span>
        <Link href="/account/bookings" className="hover:text-[#1f4d36] hover:underline">
          Riwayat Pesanan
        </Link>
        <span>/</span>
        <span className="text-[#1f4d36] font-bold">{orderNumber}</span>
      </div>

      <OrderStatus initial={initialReceipt} customerEmail={visitor.email} />
    </div>
  );
}
