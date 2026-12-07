"use client";

import Image from "next/image";
import { useState } from "react";
import { QtyStepper } from "./QtyStepper";
import { rupiah } from "@/lib/ticketing/types";

interface TicketCardProps {
  id: string;
  title: string;
  description: string;
  price: number | null;
  disabled?: boolean;
  maxQuantity?: number;
  imagePath?: string;
  quantity: number;
  onQuantityChange: (qty: number) => void;
  details?: string[];
}

export function TicketCard({
  id,
  title,
  description,
  price,
  imagePath = "/hero-lembur-udjo.webp",
  quantity,
  onQuantityChange,
  disabled = false,
  maxQuantity = 20,
  details = [
    "Akses seluruh area publik dan taman bambu.",
    "Bebas berfoto dan menikmati pertunjukan spontan jika tersedia.",
    "Tiket berlaku sesuai tanggal yang dipilih.",
  ],
}: TicketCardProps) {
  const [showDetail, setShowDetail] = useState(false);

  return (
    <article data-product-id={id} className="relative overflow-hidden rounded-2xl border border-[#d4e0d7] bg-white shadow-xs transition-shadow hover:shadow-md">
      <div className="grid grid-cols-1 md:grid-cols-[200px_1fr_220px]">
        {/* KOLOM 1: Thumbnail Foto */}
        <div className="relative hidden md:block md:h-full min-h-[140px] bg-stone-100 overflow-hidden">
          <Image
            src={imagePath}
            alt={title}
            fill
            sizes="(min-width: 768px) 200px, 100vw"
            className="object-cover object-center"
          />
        </div>

        {/* KOLOM 2: Info & Deskripsi */}
        <div className="p-6 md:p-8 flex flex-col justify-between">
          <div>
            <h3 className="font-serif-ticket text-2xl font-bold tracking-wide text-[#1f4d36] leading-snug">
              {title}
            </h3>
            <p className="mt-2.5 text-xs sm:text-sm leading-relaxed text-[#44544a]">
              {description}
            </p>
          </div>

          <div className="mt-4">
            <button
              type="button"
              onClick={() => setShowDetail(!showDetail)}
              className="text-xs font-semibold text-[#1f4d36] underline underline-offset-4 hover:text-[#2f6b47]"
            >
              {showDetail ? "Tutup detail" : "Lihat detail"}
            </button>

            {showDetail && (
              <div className="mt-3 rounded-xl bg-[#e8f1ea]/40 p-4 text-xs text-[#2e4738] space-y-1.5 border border-[#d4e0d7]">
                <p className="font-bold text-[#1f4d36]">Ketentuan Tiket:</p>
                <ul className="list-disc list-inside space-y-1 text-stone-600">
                  {details.map((d, i) => (
                    <li key={i}>{d}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>

        {/* KOLOM 3: Buy & Qty Stepper (Tiket border putus-putus dengan lekukan tiket) */}
        <div className="relative flex flex-row md:flex-col items-center md:items-end justify-between md:justify-center gap-4 p-6 md:p-8 border-t-2 md:border-t-0 md:border-l-2 border-dashed border-[#d4e0d7] bg-white">
          {/* Lekukan Lingkaran Atas / Kiri */}
          <div className="hidden md:block absolute -top-3 -left-3 size-6 rounded-full bg-[#f2f5f2] border border-[#d4e0d7]/30" />
          {/* Lekukan Lingkaran Bawah / Kanan */}
          <div className="hidden md:block absolute -bottom-3 -left-3 size-6 rounded-full bg-[#f2f5f2] border border-[#d4e0d7]/30" />

          {/* Lekukan Mobile (Kiri & Kanan di garis horizontal) */}
          <div className="md:hidden absolute -left-3 -top-3 size-6 rounded-full bg-[#f2f5f2] border border-[#d4e0d7]/30" />
          <div className="md:hidden absolute -right-3 -top-3 size-6 rounded-full bg-[#f2f5f2] border border-[#d4e0d7]/30" />

          <div className="text-left md:text-right">
            <span className="block text-[11px] text-[#4a6356] font-medium">Harga</span>
            <div className="font-serif-ticket text-2xl font-bold text-[#1f4d36]">
              {price === null ? "Belum tersedia" : rupiah(price)}
            </div>
            <span className="text-[11px] text-stone-500">/ orang</span>
          </div>

          <div className="pt-1">
            <p className="mb-2 text-xs font-medium text-[#526055]">Jumlah pengunjung</p>
            <QtyStepper value={quantity} onChange={onQuantityChange} disabled={disabled} max={maxQuantity} />
          </div>
        </div>
      </div>
    </article>
  );
}

