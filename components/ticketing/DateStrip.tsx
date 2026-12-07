"use client";

import { useRef, useMemo } from "react";
import { rupiah } from "@/lib/ticketing/types";

interface DateItem {
  date: string; // YYYY-MM-DD
  dayLabel: string; // Hari Ini / Senin / dst
  dateLabel: string; // 14 Nov
  fullMonthYear: string; // November 2026
  price: number;
}

interface DateStripProps {
  selectedDate: string;
  onSelectDate: (date: string) => void;
  dayPrices?: Record<string, number>;
  defaultBasePrice?: number;
}

const DAY_NAMES = [
  "Minggu",
  "Senin",
  "Selasa",
  "Rabu",
  "Kamis",
  "Jumat",
  "Sabtu",
];
const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
];
const FULL_MONTHS = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

export function DateStrip({
  selectedDate,
  onSelectDate,
  dayPrices = {},
  defaultBasePrice = 50000,
}: DateStripProps) {
  const stripRef = useRef<HTMLDivElement>(null);

  // Buat 30 hari ke depan mulai hari ini
  const dates = useMemo(() => {
    const list: DateItem[] = [];
    const now = new Date();
    now.setHours(0, 0, 0, 0);

    for (let i = 0; i < 30; i++) {
      const d = new Date(now);
      d.setDate(now.getDate() + i);

      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, "0");
      const dd = String(d.getDate()).padStart(2, "0");
      const iso = `${yyyy}-${mm}-${dd}`;

      // Harga weekend vs weekday contoh fallback
      const isWeekend = d.getDay() === 0 || d.getDay() === 6;
      const dynamicPrice =
        dayPrices[iso] ?? (isWeekend ? defaultBasePrice * 1.5 : defaultBasePrice);

      list.push({
        date: iso,
        dayLabel: i === 0 ? "Hari Ini" : DAY_NAMES[d.getDay()],
        dateLabel: `${d.getDate()} ${MONTH_NAMES[d.getMonth()]}`,
        fullMonthYear: `${FULL_MONTHS[d.getMonth()]} ${yyyy}`,
        price: dynamicPrice,
      });
    }
    return list;
  }, [dayPrices, defaultBasePrice]);

  const activeDateItem =
    dates.find((d) => d.date === selectedDate) || dates[0];

  const handleNextScroll = () => {
    if (stripRef.current) {
      stripRef.current.scrollBy({ left: 320, behavior: "smooth" });
    }
  };

  const handleDateInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    if (val) {
      onSelectDate(val);
    }
  };

  const minDate = dates[0]?.date;
  const maxDate = dates[dates.length - 1]?.date;

  return (
    <div className="w-full">
      {/* Header baris: Judul + Cari Tanggal */}
      <div className="flex items-center justify-between gap-4 pb-2">
        <h2 className="font-serif-ticket text-xl sm:text-2xl font-bold tracking-wide text-[#1f4d36]">
          Pilih waktu kunjunganmu
        </h2>

        <div className="flex items-center gap-2">
          <label className="flex items-center gap-2 rounded-full border border-[#d4e0d7] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#1f4d36] hover:border-[#1f4d36] cursor-pointer shadow-xs transition-colors">
            <span className="hidden sm:inline">Cari Tanggal</span>
            <svg
              viewBox="0 0 24 24"
              className="size-4 fill-none stroke-current stroke-2 stroke-linecap-round stroke-linejoin-round text-[#1f4d36]"
            >
              <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
              <line x1="16" y1="2" x2="16" y2="6" />
              <line x1="8" y1="2" x2="8" y2="6" />
              <line x1="3" y1="10" x2="21" y2="10" />
            </svg>
            <input
              type="date"
              min={minDate}
              max={maxDate}
              value={selectedDate}
              onChange={handleDateInput}
              aria-label="Pilih tanggal kunjungan"
              className="sr-only"
            />
          </label>
        </div>
      </div>

      {/* Teks Bulan & Tahun */}
      <div className="font-serif-ticket text-base sm:text-lg font-semibold text-[#4a6356] pt-1 pb-3">
        {activeDateItem?.fullMonthYear}
      </div>

      {/* Strip Tanggal Horizontal */}
      <div className="relative flex items-center">
        <div
          ref={stripRef}
          className="flex gap-2.5 overflow-x-auto scroll-smooth pb-2 pt-1 scrollbar-hide w-full"
        >
          {dates.map((item) => {
            const isSelected = item.date === selectedDate;
            return (
              <button
                key={item.date}
                type="button"
                onClick={() => onSelectDate(item.date)}
                className={`flex shrink-0 flex-col items-center justify-between rounded-xl p-3 text-center transition-all min-w-[120px] sm:min-w-[130px] border ${
                  isSelected
                    ? "bg-[#1f4d36] text-white border-[#1f4d36] shadow-md"
                    : "bg-white text-[#1f4d36] border-[#d4e0d7] hover:border-[#1f4d36]/60 hover:bg-[#e8f1ea]/30"
                }`}
              >
                <span
                  className={`text-[12px] font-medium leading-tight ${
                    isSelected ? "text-white/85" : "text-[#4a6356]"
                  }`}
                >
                  {item.dayLabel}, {item.dateLabel}
                </span>
                <span
                  className={`mt-2 font-serif-ticket text-sm sm:text-base font-bold ${
                    isSelected ? "text-white" : "text-[#1f4d36]"
                  }`}
                >
                  {rupiah(item.price)}
                </span>
              </button>
            );
          })}
        </div>

        {/* Tombol Panah Kanan */}
        <button
          type="button"
          onClick={handleNextScroll}
          aria-label="Scroll tanggal ke kanan"
          className="hidden lg:flex size-10 shrink-0 ml-2 items-center justify-center rounded-full border border-[#d4e0d7] bg-white text-[#1f4d36] hover:bg-[#1f4d36] hover:text-white transition-colors shadow-sm"
        >
          &rarr;
        </button>
      </div>
    </div>
  );
}

