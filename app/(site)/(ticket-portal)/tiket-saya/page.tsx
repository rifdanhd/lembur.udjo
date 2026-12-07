import Link from "next/link";
import QRCode from "qrcode";
import {
  Ticket,
  Download,
  ArrowRight,
  Calendar,
  Clock,
  User,
  ShieldCheck,
  QrCode,
  Sparkles,
} from "lucide-react";
import { LoginPrompt } from "@/components/ticketing/PortalShared";
import { currentVisitor } from "@/lib/ticketing/visitor-server";
import { ticketingDb } from "@/lib/ticketing/db";
import { sandboxConfig } from "@/lib/ticketing/config";

export const metadata = {
  title: "Tiket Saya — Lembur Udjo Parahyangan",
  description: "Daftar e-tiket resmi dan akses masuk Lembur Udjo Parahyangan.",
};

function formatVisitDate(date: Date) {
  return new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  }).format(date);
}

export default async function MyTicketsPage() {
  const visitor = await currentVisitor();

  if (!visitor) {
    return (
      <div className="pt-28 sm:pt-32 pb-24 px-4 sm:px-6 max-w-xl mx-auto min-h-[75vh]">
        <div className="mb-6">
          <p className="text-[11px] font-bold uppercase tracking-widest text-[#1f4d36]/70">
            AUTENTIKASI PENGUNJUNG
          </p>
          <h1 className="mt-1 font-serif-ticket text-3xl font-bold text-[#1f4d36]">
            Tiket Saya
          </h1>
          <p className="mt-2 text-sm text-[#44544a]">
            Masuk dengan akun pengunjungmu untuk melihat e-tiket dan kode QR akses masuk.
          </p>
        </div>
        <LoginPrompt next="/tiket-saya" />
      </div>
    );
  }

  const tickets = await ticketingDb().ticket.findMany({
    where: { order: { visitorId: visitor.id } },
    orderBy: { issuedAt: "desc" },
    take: 100,
    select: {
      id: true,
      code: true,
      qrToken: true,
      status: true,
      issuedAt: true,
      usedAt: true,
      orderItem: {
        select: {
          productName: true,
          unitPrice: true,
          schedule: {
            select: {
              date: true,
              session: true,
            },
          },
        },
      },
      order: {
        select: {
          orderNumber: true,
          customer: {
            select: {
              name: true,
              email: true,
              whatsapp: true,
            },
          },
          items: {
            select: {
              productName: true,
              schedule: {
                select: {
                  date: true,
                  session: true,
                },
              },
            },
          },
        },
      },
    },
  });

  const ticketsWithQr = await Promise.all(
    tickets.map(async (ticket) => {
      let qrDataUrl = "";
      try {
        qrDataUrl = await QRCode.toDataURL(`LUP1:${ticket.code}:${ticket.qrToken}`, {
          width: 320,
          margin: 1,
          color: {
            dark: "#1f4d36",
            light: "#ffffff",
          },
        });
      } catch {
        qrDataUrl = "";
      }
      return { ...ticket, qrDataUrl };
    })
  );

  const labels: Record<string, string> = {
    ISSUED: "Tiket Aktif",
    USED: "Sudah Digunakan",
    CANCELLED: "Tidak Berlaku",
  };

  const badgeTone: Record<
    string,
    { bg: string; dot: string; text: string; border: string }
  > = {
    ISSUED: {
      bg: "bg-emerald-50",
      dot: "bg-emerald-500",
      text: "text-emerald-800",
      border: "border-emerald-200",
    },
    USED: {
      bg: "bg-stone-100",
      dot: "bg-stone-400",
      text: "text-stone-600",
      border: "border-stone-200",
    },
    CANCELLED: {
      bg: "bg-rose-50",
      dot: "bg-rose-400",
      text: "text-rose-700",
      border: "border-rose-200",
    },
  };

  return (
    <div className="pt-28 sm:pt-32 pb-24 px-4 sm:px-6 max-w-5xl mx-auto min-h-[75vh]">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="mb-6 text-xs text-stone-500">
        <ol className="flex items-center gap-2">
          <li>
            <Link href="/" className="hover:text-forest">
              Beranda
            </Link>
          </li>
          <li>/</li>
          <li>
            <Link href="/order-tickets" className="hover:text-forest">
              Pesan Tiket
            </Link>
          </li>
          <li>/</li>
          <li className="font-semibold text-stone-800">Tiket Saya</li>
        </ol>
      </nav>

      {/* Header section */}
      <div className="mb-8">
        <p className="text-[11px] font-bold uppercase tracking-widest text-[#1f4d36]/70">
          E-TIKET &amp; AKSES MASUK
        </p>
        <h1 className="mt-1 font-serif-ticket text-3xl sm:text-4xl font-bold text-[#1f4d36]">
          Tiket Saya
        </h1>
        <p className="mt-2 text-sm text-[#44544a] max-w-2xl">
          Simpan e-tiket dan tunjukkan kode QR kepada petugas di pintu gerbang Lembur Udjo Parahyangan.
        </p>
      </div>

      {/* Sandbox Notice Banner */}
      {sandboxConfig() && (
        <div className="mb-8 rounded-2xl border border-amber-900/15 bg-[#fff8eb] p-4 text-xs text-amber-950 sm:flex sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="size-5 shrink-0 text-amber-700 mt-0.5" />
            <div>
              <p className="font-bold text-amber-900">Mode Simulasi Pengujian (Sandbox)</p>
              <p className="text-amber-800/90 mt-0.5">
                E-tiket ini diterbitkan melalui simulasi pembayaran Midtrans Sandbox. Kode QR dapat dipindai dan diverifikasi langsung melalui portal petugas.
              </p>
            </div>
          </div>
          <div className="mt-3 sm:mt-0 sm:shrink-0">
            <Link
              href="/admin/tiket/check-in"
              className="inline-flex items-center gap-1.5 rounded-full border border-amber-800/30 bg-white px-3.5 py-1.5 text-xs font-semibold text-amber-900 shadow-2xs hover:bg-amber-50"
            >
              Uji Check-in Petugas &rarr;
            </Link>
          </div>
        </div>
      )}

      {/* Ticket Cards */}
      {ticketsWithQr.length > 0 ? (
        <div className="space-y-6 sm:space-y-8">
          {ticketsWithQr.map((ticket) => {
            const item = ticket.orderItem || ticket.order.items[0];
            const productName = item?.productName || "Tiket Masuk Kawasan";
            const visitDate = item?.schedule ? formatVisitDate(item.schedule.date) : "Jadwal Reguler";
            const sessionText = item?.schedule ? `${item.schedule.session} WIB` : "Jam Operasional";
            const visitorName = ticket.order.customer.name || visitor.email.split("@")[0];
            const tone = badgeTone[ticket.status] || badgeTone.ISSUED;
            const statusText = labels[ticket.status] || ticket.status;

            return (
              <article
                key={ticket.code}
                className="relative overflow-hidden rounded-3xl border border-[#d4e0d7] bg-white shadow-sm transition-all hover:shadow-md"
              >
                {/* Top Brand & Status Strip */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#d4e0d7] bg-[#1f4d36] px-6 py-3.5 text-white sm:px-8">
                  <div className="flex items-center gap-2.5">
                    <div className="flex flex-col">
                      <span className="font-serif-ticket text-lg font-bold tracking-wider leading-none">
                        LEMBUR UDJO
                      </span>
                      <span className="text-[10px] tracking-[.3em] text-white/75 font-medium mt-0.5">
                        PARAHYANGAN
                      </span>
                    </div>
                    <span className="hidden sm:inline-block h-4 w-[1px] bg-white/20 ml-2" />
                    <span className="hidden sm:inline-flex items-center gap-1.5 text-xs text-white/80 font-medium">
                      <Sparkles size={13} className="text-amber-300" /> E-Tiket Masuk
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold tracking-wide uppercase ${tone.bg} ${tone.text} ${tone.border}`}
                    >
                      <span className={`size-2 rounded-full ${tone.dot}`} aria-hidden="true" />
                      {statusText}
                    </span>
                  </div>
                </div>

                {/* Main Stub Grid: Details on Left, Divider in Center, QR Code on Right */}
                <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto_280px] items-stretch p-6 sm:p-8 gap-6 sm:gap-8">
                  {/* Left Column: Ticket details */}
                  <div className="flex flex-col justify-between space-y-6">
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-widest text-[#1f4d36]/70">
                        KATEGORI TIKET
                      </p>
                      <h2 className="mt-1 font-serif-ticket text-2xl sm:text-3xl font-bold text-[#1f4d36] leading-tight">
                        {productName}
                      </h2>
                    </div>

                    {/* Grid metadata */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="flex items-start gap-3 rounded-2xl bg-[#f8faf8] p-3.5 border border-[#e2ece4]">
                        <div className="rounded-xl bg-[#e8f1ea] p-2 text-[#1f4d36]">
                          <Calendar size={18} />
                        </div>
                        <div>
                          <p className="text-[11px] font-semibold text-stone-500 uppercase tracking-wide">
                            Tanggal Kunjungan
                          </p>
                          <p className="text-sm font-bold text-stone-800 mt-0.5">{visitDate}</p>
                        </div>
                      </div>

                      <div className="flex items-start gap-3 rounded-2xl bg-[#f8faf8] p-3.5 border border-[#e2ece4]">
                        <div className="rounded-xl bg-[#e8f1ea] p-2 text-[#1f4d36]">
                          <Clock size={18} />
                        </div>
                        <div>
                          <p className="text-[11px] font-semibold text-stone-500 uppercase tracking-wide">
                            Sesi &amp; Waktu
                          </p>
                          <p className="text-sm font-bold text-stone-800 mt-0.5">{sessionText}</p>
                        </div>
                      </div>

                      <div className="flex items-start gap-3 rounded-2xl bg-[#f8faf8] p-3.5 border border-[#e2ece4]">
                        <div className="rounded-xl bg-[#e8f1ea] p-2 text-[#1f4d36]">
                          <User size={18} />
                        </div>
                        <div className="min-w-0">
                          <p className="text-[11px] font-semibold text-stone-500 uppercase tracking-wide">
                            Pengunjung
                          </p>
                          <p className="text-sm font-bold text-stone-800 mt-0.5 truncate">{visitorName}</p>
                        </div>
                      </div>

                      <div className="flex items-start gap-3 rounded-2xl bg-[#f8faf8] p-3.5 border border-[#e2ece4]">
                        <div className="rounded-xl bg-[#e8f1ea] p-2 text-[#1f4d36]">
                          <Ticket size={18} />
                        </div>
                        <div className="min-w-0">
                          <p className="text-[11px] font-semibold text-stone-500 uppercase tracking-wide">
                            No. Pesanan
                          </p>
                          <p className="text-sm font-bold text-stone-800 font-mono mt-0.5 truncate">
                            {ticket.order.orderNumber}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Code and Action Buttons */}
                    <div className="pt-4 border-t border-[#d4e0d7]/80 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-stone-500 font-medium">Kode Tiket:</span>
                        <span className="font-mono text-xs sm:text-sm font-bold text-[#1f4d36] bg-[#f2f5f2] px-3 py-1 rounded-lg border border-[#d4e0d7] tracking-wider select-all">
                          {ticket.code}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        <a
                          href={`/api/ticketing/orders/${ticket.order.orderNumber}/tickets`}
                          className="inline-flex min-h-10 items-center gap-2 rounded-full bg-[#1f4d36] px-5 text-xs font-bold text-white shadow-xs transition-all hover:bg-[#2f6b47]"
                        >
                          <Download size={15} />
                          Unduh PDF E-Tiket
                        </a>
                        <Link
                          href={`/pesanan/${ticket.order.orderNumber}`}
                          className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-stone-300 bg-white px-4 text-xs font-bold text-stone-700 shadow-2xs transition-all hover:bg-stone-50"
                        >
                          Rincian Pesanan
                          <ArrowRight size={14} />
                        </Link>
                      </div>
                    </div>
                  </div>

                  {/* Perforated Divider (Hidden on mobile, visible on desktop) */}
                  <div className="hidden lg:flex flex-col items-center justify-between relative px-2">
                    <div className="size-6 rounded-full bg-[#f2f5f2] border border-[#d4e0d7] -mt-11" />
                    <div className="w-[1px] flex-1 border-r-2 border-dashed border-[#d4e0d7] my-3" />
                    <div className="size-6 rounded-full bg-[#f2f5f2] border border-[#d4e0d7] -mb-11" />
                  </div>

                  {/* Mobile divider */}
                  <div className="relative flex items-center lg:hidden my-1">
                    <div className="-ml-9 size-6 rounded-full bg-[#f2f5f2] border border-[#d4e0d7]" />
                    <div className="flex-1 border-t-2 border-dashed border-[#d4e0d7]" />
                    <div className="-mr-9 size-6 rounded-full bg-[#f2f5f2] border border-[#d4e0d7]" />
                  </div>

                  {/* Right Column: QR Code Stub */}
                  <div className="flex flex-col items-center justify-center rounded-2xl bg-[#f8faf8] border border-[#e2ece4] p-5 text-center">
                    <div className="relative rounded-2xl bg-white p-3 shadow-xs border border-[#d4e0d7]">
                      {ticket.qrDataUrl ? (
                        <img
                          src={ticket.qrDataUrl}
                          alt={`QR Code ${ticket.code}`}
                          width={180}
                          height={180}
                          className="aspect-square w-40 sm:w-44 rounded-lg"
                        />
                      ) : (
                        <div className="flex size-44 items-center justify-center rounded-lg bg-stone-100 text-stone-400">
                          <QrCode size={48} />
                        </div>
                      )}
                    </div>

                    <div className="mt-4 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#1f4d36]">
                      <QrCode size={15} />
                      Pindai di Gerbang Masuk
                    </div>
                    <p className="mt-1 max-w-[200px] text-[11px] leading-relaxed text-stone-500">
                      Tunjukkan kode QR kepada petugas di pintu masuk kawasan. 1 tiket berlaku untuk 1 pengunjung.
                    </p>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <section className="rounded-3xl border border-[#d4e0d7] bg-white p-10 text-center sm:p-16 shadow-xs">
          <div className="mx-auto flex size-16 items-center justify-center rounded-2xl bg-[#e8f1ea] text-[#1f4d36] mb-4">
            <Ticket size={32} aria-hidden="true" />
          </div>
          <h2 className="font-serif-ticket text-2xl sm:text-3xl font-bold text-[#1f4d36]">
            Belum Ada Tiket yang Terbit
          </h2>
          <p className="mt-3 max-w-md mx-auto text-sm leading-relaxed text-[#44544a]">
            Tiket akan diterbitkan secara otomatis setelah pembayaran pesanan berhasil diverifikasi.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              href="/order-tickets"
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-[#ea580c] px-8 py-3 font-serif-ticket text-base font-bold uppercase tracking-wider text-white shadow-sm transition-all hover:bg-[#c2410c]"
            >
              Pesan Tiket Sekarang <ArrowRight size={17} />
            </Link>
            <Link
              href="/pesanan"
              className="inline-flex min-h-12 items-center justify-center rounded-full border border-stone-300 bg-white px-6 py-3 text-sm font-semibold text-stone-700 shadow-2xs hover:bg-stone-50"
            >
              Cek Status Pesanan
            </Link>
          </div>
        </section>
      )}
    </div>
  );
}
