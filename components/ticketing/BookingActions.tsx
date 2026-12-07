"use client";

import { rupiah } from "@/lib/ticketing/types";
import { TICKET_SERVICE_FEE } from "@/lib/ticketing/pricing";
import { useState } from "react";

interface BookingActionsProps {
  totalAmount: number;
  totalCount: number;
  onAddToCart: () => boolean | void;
  onBuyNow?: () => void;
  disabled?: boolean;
}

export function BookingActions({ totalAmount, totalCount, onAddToCart, onBuyNow, disabled = false }: BookingActionsProps) {
  const [feedback, setFeedback] = useState("");
  const unavailable = disabled || totalCount <= 0;
  function add() {
    if (unavailable || onAddToCart() === false) return;
    setFeedback("Tiket sudah ditambahkan. Buka keranjang untuk melanjutkan pemesanan.");
  }
  return (
    <section aria-label="Ringkasan pilihan tiket" className="mt-7 rounded-2xl border border-[#d4e0d7] bg-white p-5 sm:p-6">
      {feedback && <p role="status" className="mb-4 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-950">{feedback}</p>}
      <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
        <div>
          <p className="text-sm text-[#526055]">{totalCount > 0 ? `Subtotal · ${totalCount} tiket` : "Belum ada tiket dipilih"}</p>
          {totalCount > 0 && <p className="mt-1 font-serif-ticket text-3xl font-bold text-[#1f4d36]">{rupiah(totalAmount)}</p>}
          <p id="booking-next-help" className="mt-2 text-xs leading-5 text-stone-500">{totalCount > 0 ? `Biaya layanan ${rupiah(TICKET_SERVICE_FEE)} ditambahkan saat pembayaran. Kuota belum ditahan di keranjang.` : "Tentukan jumlah pengunjung dengan tombol + pada tiket di atas."}</p>
        </div>
        <div className="flex shrink-0 flex-col gap-2">
          <button type="button" onClick={onBuyNow || add} disabled={unavailable} aria-describedby="booking-next-help" className="min-h-12 rounded-xl bg-[#1f4d36] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#163b29] disabled:cursor-not-allowed disabled:bg-stone-200 disabled:text-stone-500">Lanjut ke keranjang <span aria-hidden="true">→</span></button>
          <button type="button" onClick={add} disabled={unavailable} className="min-h-11 px-4 text-sm font-medium text-[#1f4d36] underline underline-offset-4 disabled:cursor-not-allowed disabled:text-stone-400">Tambah ke keranjang & pilih lagi</button>
        </div>
      </div>
    </section>
  );
}
