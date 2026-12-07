import Link from "next/link";
import { currentVisitor } from "@/lib/ticketing/visitor-server";
import { ticketingDb } from "@/lib/ticketing/db";
import { rupiah } from "@/lib/ticketing/types";
import {
  Receipt,
  ArrowRight,
  Calendar,
  Clock,
  Ticket,
  CreditCard,
  CheckCircle2,
  Clock3,
  XCircle,
  AlertTriangle,
} from "lucide-react";

export const metadata = {
  title: "Riwayat Transaksi — Lembur Udjo Parahyangan",
};

function formatOrderDate(date: Date) {
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  }).format(date);
}

function formatVisitDate(date: Date) {
  return new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  }).format(date);
}

export default async function BookingsPage() {
  const visitor = await currentVisitor();
  if (!visitor) return null;

  const orders = await ticketingDb().order.findMany({
    where: { visitorId: visitor.id },
    orderBy: { createdAt: "desc" },
    take: 50,
    select: {
      id: true,
      orderNumber: true,
      status: true,
      totalAmount: true,
      createdAt: true,
      paidAt: true,
      expiresAt: true,
      items: {
        select: {
          id: true,
          productName: true,
          quantity: true,
          unitPrice: true,
          lineTotal: true,
          schedule: {
            select: {
              date: true,
              session: true,
            },
          },
        },
      },
      tickets: {
        select: {
          id: true,
          code: true,
          status: true,
        },
      },
    },
  });

  const STATUS_CONFIG: Record<
    string,
    { label: string; badge: string; icon: typeof CheckCircle2 }
  > = {
    PAID: {
      label: "Lunas / Terkonfirmasi",
      badge: "border-emerald-200 bg-emerald-50 text-emerald-800",
      icon: CheckCircle2,
    },
    PENDING: {
      label: "Menunggu Pembayaran",
      badge: "border-amber-200 bg-amber-50 text-amber-800",
      icon: Clock3,
    },
    PAYMENT_REVIEW: {
      label: "Ditinjau Tim",
      badge: "border-purple-200 bg-purple-50 text-purple-800",
      icon: AlertTriangle,
    },
    EXPIRED: {
      label: "Kedaluwarsa",
      badge: "border-stone-200 bg-stone-100 text-stone-600",
      icon: XCircle,
    },
    CANCELLED: {
      label: "Dibatalkan",
      badge: "border-rose-200 bg-rose-50 text-rose-700",
      icon: XCircle,
    },
    REFUNDED: {
      label: "Dana Dikembalikan",
      badge: "border-sky-200 bg-sky-50 text-sky-700",
      icon: CheckCircle2,
    },
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[#d4e0d7] pb-5">
        <div>
          <h2 className="font-serif-ticket text-2xl font-bold text-[#1f4d36]">
            Riwayat Transaksi
          </h2>
          <p className="mt-1 text-sm text-[#44544a]">
            Daftar reservasi dan status pembayaran tiket yang terhubung ke akunmu.
          </p>
        </div>
        <div className="text-xs text-stone-500 font-medium">
          Total: {orders.length} pesanan
        </div>
      </div>

      {orders.length === 0 ? (
        <section className="rounded-3xl border border-[#d4e0d7] bg-white p-10 text-center sm:p-14 shadow-xs">
          <div className="mx-auto flex size-16 items-center justify-center rounded-2xl bg-[#e8f1ea] text-[#1f4d36] mb-4">
            <Receipt size={32} aria-hidden="true" />
          </div>
          <h3 className="font-serif-ticket text-2xl font-bold text-[#1f4d36]">
            Belum Ada Riwayat Transaksi
          </h3>
          <p className="mt-3 max-w-md mx-auto text-sm leading-relaxed text-[#44544a]">
            Pesanan tiket yang kamu buat akan otomatis tersimpan di sini. Mulai reservasi tiket kunjungan ke Lembur Udjo Parahyangan sekarang.
          </p>
          <div className="mt-6 flex justify-center">
            <Link
              href="/order-tickets"
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-[#ea580c] px-8 py-3 font-serif-ticket text-base font-bold uppercase tracking-wider text-white shadow-sm transition-all hover:bg-[#c2410c]"
            >
              Pesan Tiket Sekarang <ArrowRight size={17} />
            </Link>
          </div>
        </section>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => {
            const conf = STATUS_CONFIG[order.status] || {
              label: order.status,
              badge: "border-stone-200 bg-stone-100 text-stone-600",
              icon: Clock3,
            };
            const StatusIcon = conf.icon;
            const primaryItem = order.items[0];
            const hasMultipleItems = order.items.length > 1;
            const totalTickets = order.items.reduce((sum, item) => sum + item.quantity, 0);

            return (
              <article
                key={order.orderNumber}
                className="overflow-hidden rounded-3xl border border-[#d4e0d7] bg-white shadow-xs transition-all hover:shadow-md"
              >
                {/* Header bar */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e8ece9] bg-[#f8faf8] px-6 py-4">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="font-mono text-xs font-bold text-[#1f4d36] bg-white px-2.5 py-1 rounded-md border border-[#d4e0d7]">
                      {order.orderNumber}
                    </span>
                    <span className="text-xs text-stone-500">
                      Dibuat {formatOrderDate(order.createdAt)} WIB
                    </span>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold tracking-wide ${conf.badge}`}
                  >
                    <StatusIcon size={14} />
                    {conf.label}
                  </span>
                </div>

                {/* Body Content */}
                <div className="p-6">
                  <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-5">
                    {/* Items & Schedule */}
                    <div className="space-y-2">
                      <h3 className="font-serif-ticket text-xl font-bold text-[#1f4d36]">
                        {primaryItem?.productName || "Tiket Lembur Udjo"}
                        {hasMultipleItems && (
                          <span className="ml-2 text-xs font-normal text-stone-500 font-sans-ticket">
                            +{order.items.length - 1} jenis tiket lain
                          </span>
                        )}
                      </h3>

                      {primaryItem?.schedule && (
                        <div className="flex flex-wrap items-center gap-4 text-xs text-stone-600 pt-1">
                          <div className="flex items-center gap-1.5">
                            <Calendar size={14} className="text-[#1f4d36]" />
                            <span>{formatVisitDate(primaryItem.schedule.date)}</span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <Clock size={14} className="text-[#1f4d36]" />
                            <span>Sesi {primaryItem.schedule.session} WIB</span>
                          </div>
                          <div className="flex items-center gap-1.5 font-semibold text-[#1f4d36]">
                            <Ticket size={14} />
                            <span>{totalTickets} Tiket</span>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Total Amount */}
                    <div className="text-left md:text-right shrink-0">
                      <p className="text-[11px] font-semibold text-stone-500 uppercase tracking-wide">
                        Total Pembayaran
                      </p>
                      <p className="font-serif-ticket text-2xl font-bold text-[#1f4d36] mt-0.5">
                        {rupiah(order.totalAmount)}
                      </p>
                    </div>
                  </div>

                  {/* Actions footer */}
                  <div className="mt-5 pt-4 border-t border-[#f0f3f1] flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      {order.status === "PAID" && order.tickets.length > 0 && (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-800 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-100">
                          <CheckCircle2 size={13} className="text-emerald-600" />
                          {order.tickets.length} E-Tiket Terbit
                        </span>
                      )}
                      {order.status === "PENDING" && (
                        <span className="text-xs text-amber-700 font-medium">
                          Selesaikan pembayaran sebelum batas waktu habis
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      {order.status === "PAID" && (
                        <Link
                          href="/tiket-saya"
                          className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[#1f4d36] px-5 text-xs font-bold text-white shadow-xs transition-all hover:bg-[#2f6b47]"
                        >
                          <Ticket size={14} /> Lihat E-Tiket
                        </Link>
                      )}
                      {order.status === "PENDING" && (
                        <Link
                          href={`/pesanan/${order.orderNumber}`}
                          className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[#ea580c] px-5 text-xs font-bold text-white shadow-xs transition-all hover:bg-[#c2410c]"
                        >
                          <CreditCard size={14} /> Bayar Sekarang
                        </Link>
                      )}
                      <Link
                        href={`/pesanan/${order.orderNumber}`}
                        className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-stone-300 bg-white px-4 text-xs font-bold text-stone-700 shadow-2xs transition-all hover:bg-stone-50"
                      >
                        Rincian Pesanan
                        <ArrowRight size={14} />
                      </Link>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
