"use client";

import { useState, useMemo } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { DateBookingSelector } from "./DateBookingSelector";
import { TicketCard } from "./TicketCard";
import { BookingActions } from "./BookingActions";
import { RESERVATION_URL } from "@/lib/site-domains";
import { CART_KEY, CART_EVENT } from "./PortalChrome";
import { cartSchema, type PortalCategory, categoryProducts as getCategoryProducts } from "@/lib/ticketing/portal-data";
import { type Catalog } from "@/lib/ticketing/types";
import { bookingDates, jakartaDate, pricedSessions } from "@/lib/ticketing/availability";

interface OrderTicketFlowProps {
  catalog: Catalog;
  categories: PortalCategory[];
  initialCategorySlug?: string;
}

export function OrderTicketFlow({
  catalog,
  categories,
  initialCategorySlug,
}: OrderTicketFlowProps) {
  const router = useRouter();

  // Kategori aktif
  const [activeTab, setActiveTab] = useState(
    initialCategorySlug || categories[0]?.slug || "kunjungan"
  );

  const currentCategory =
    categories.find((c) => c.slug === activeTab) || categories[0];

  const today = jakartaDate();
  const [requestedDate, setRequestedDate] = useState("");
  const [requestedSession, setRequestedSession] = useState("");
  const [filter, setFilter] = useState("all");
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [error, setError] = useState("");
  const products = useMemo(() => getCategoryProducts(catalog, currentCategory), [catalog, currentCategory]);
  const dates = useMemo(() => {
    const days = [...new Set(products.flatMap(product => bookingDates(catalog, product.id, today).map(day => day.date)))].sort();
    const offers = products.flatMap(product => pricedSessions(catalog, product.id));
    return days.map(date => {
      const sessions = offers.filter(offer => offer.date === date);
      const available = [...new Map(sessions.map(session => [session.id, session.available])).values()].reduce((sum, value) => sum + value, 0);
      const priced = sessions.filter(session => session.available > 0);
      return { date, available, price: sessions.length ? Math.min(...(priced.length ? priced : sessions).map(session => session.price)) : null,
        status: !sessions.length ? "unavailable" as const : available > 0 ? "available" as const : "sold_out" as const };
    });
  }, [catalog, products, today]);
  const selectedDate = dates.some(day => day.date === requestedDate && day.status === "available")
    ? requestedDate : dates.find(day => day.status === "available")?.date || today;
  const sessions = [...new Map(products.flatMap(product => pricedSessions(catalog, product.id, selectedDate)).filter(session => session.available > 0).map(session => [session.id, session])).values()];
  const chosenSession = sessions.find(session => session.id === requestedSession) || sessions[0];
  const productsForCategory = products.map(product => {
    const offer = chosenSession && pricedSessions(catalog, product.id, selectedDate).find(session => session.id === chosenSession.id);
    return { ...product, price: offer?.price ?? null, available: offer?.available ?? 0,
      imagePath: product.imagePath || currentCategory?.image || "/hero-lembur-udjo.webp" };
  });
  const typeLabels: Record<string, string> = { ADULT: "Dewasa", CHILD: "Anak", GROUP: "Rombongan", PERFORMANCE_PACKAGE: "Paket pertunjukan" };
  const filters = [{ key: "all", label: "Semua" }, ...[...new Set(products.map(product => product.type).filter(Boolean))].map(type => ({ key: type!, label: typeLabels[type!] || type! }))];
  const displayedProducts = filter === "all" ? productsForCategory : productsForCategory.filter(product => product.type === filter);
  const totalCount = productsForCategory.reduce((sum, product) => sum + (quantities[product.id] || 0), 0);
  const totalAmount = productsForCategory.reduce((sum, product) => sum + (product.price ?? 0) * (quantities[product.id] || 0), 0);
  const bookable = catalog.checkoutEnabled && dates.some(day => day.status === "available");
  const canAdd = bookable && Boolean(chosenSession) && totalCount > 0 && totalCount <= Math.min(20, chosenSession?.available || 0);

  const handleQtyChange = (productId: string, value: number) => {
    const product = productsForCategory.find(product => product.id === productId);
    if (!product || product.price === null || !Number.isInteger(value) || value < 0) return;
    if (totalCount - (quantities[productId] || 0) + value > Math.min(20, chosenSession?.available || 0)) {
      setError("Jumlah tiket melebihi kuota sesi atau batas 20 orang per pesanan."); return;
    }
    setError(""); setQuantities(previous => ({ ...previous, [productId]: value }));
  };
  const handleAddToCart = () => {
    if (!canAdd || !chosenSession) return false;
    try {
      const stored = cartSchema.safeParse(JSON.parse(localStorage.getItem(CART_KEY) || "[]"));
      if (!stored.success) throw new Error("Keranjang tidak valid. Periksa kembali isi keranjang Anda.");
      const updated = [...stored.data];
      for (const product of productsForCategory) {
        const quantity = quantities[product.id] || 0;
        if (!quantity) continue;
        if (product.price === null) throw new Error("Produk belum tersedia pada sesi ini.");
        const existing = updated.find(line => !line.example && line.productId === product.id && line.scheduleId === chosenSession.id);
        if (existing) existing.quantity += quantity;
        else updated.push({ id: `${product.id}-${chosenSession.id}`, category: activeTab, categoryName: currentCategory?.name,
          productId: product.id, scheduleId: chosenSession.id, date: selectedDate, session: chosenSession.session, quantity, example: false });
      }
      const parsed = cartSchema.safeParse(updated);
      if (!parsed.success) throw new Error("Maksimal 20 tiket per keranjang. Periksa isi keranjang sebelum menambahkan lagi.");
      const inSession = parsed.data.filter(line => !line.example && line.scheduleId === chosenSession.id).reduce((sum, line) => sum + line.quantity, 0);
      if (inSession > chosenSession.available) throw new Error("Jumlah tiket pada keranjang melebihi sisa kuota sesi.");
      localStorage.setItem(CART_KEY, JSON.stringify(parsed.data)); window.dispatchEvent(new Event(CART_EVENT));
      setError(""); setQuantities({}); return true;
    } catch (failure) { setError(failure instanceof Error ? failure.message : "Keranjang belum dapat disimpan."); return false; }
  };
  const handleBuyNow = () => { if (handleAddToCart()) router.push("/keranjang"); };

  return (
    <>
      {/* 1. HERO BANNER HALAMAN ORDER (Tinggi ~380px) */}
      <section className="relative isolate min-h-[260px] sm:min-h-[300px] flex flex-col items-center justify-center text-center px-6 pt-28 pb-20 overflow-hidden">
        <Image
          src="/hero-lembur-udjo.webp"
          alt="Lembur Udjo Parahyangan"
          fill
          priority
          sizes="100vw"
          className="-z-20 object-cover object-center"
        />
        <div className="absolute inset-0 -z-10 bg-gradient-to-b from-[#0a2316]/60 via-[#0a2316]/75 to-[#0a2316]/90" />

        <div className="relative z-10 max-w-3xl mx-auto flex flex-col items-center">
          <h1 className="font-serif-ticket text-3xl sm:text-5xl font-bold tracking-tight text-white leading-tight">
            {currentCategory?.name || "Katalog Tiket"}
          </h1>

          <div className="mt-3 flex items-center gap-2 text-xs sm:text-sm text-white/75 font-sans">
            <Link href="/beranda-tiket" className="hover:text-white">
              Beranda
            </Link>
            <span>/</span>
            <span className="text-white">Pesan Tiket</span>
            <span>/</span>
            <b className="text-white font-medium">{currentCategory?.name}</b>
          </div>
        </div>
      </section>

      {/* 2. PANEL UTAMA TUMPANG TINDIH KE HERO (-mt-14) */}
      <div className="max-w-5xl mx-auto px-4 sm:px-6 -mt-14 sm:-mt-16 relative z-20 pb-20">
        <div className="rounded-2xl sm:rounded-3xl border border-[#d4e0d7] bg-white p-5 sm:p-8 shadow-lg">
          <ol aria-label="Langkah pemesanan" className="mb-7 grid grid-cols-4 gap-2 border-b border-[#d4e0d7] pb-5">
            {["Pilih tiket", "Data pemesan", "Pembayaran", "E-ticket"].map((step, index) => <li key={step} aria-current={index === 0 ? "step" : undefined} className={`text-center text-xs sm:text-sm ${index === 0 ? "font-semibold text-[#1f4d36]" : "text-stone-500"}`}><span className={`mx-auto mb-2 flex size-7 items-center justify-center rounded-full text-xs ${index === 0 ? "bg-[#1f4d36] text-white" : "bg-stone-100 text-stone-500"}`}>{index + 1}</span>{step}</li>)}
          </ol>
          <h2 className="font-serif-ticket text-2xl font-bold text-[#1f4d36]">Pilih jenis kunjungan</h2>
          <p className="mb-5 mt-2 text-sm leading-6 text-[#526055]">{currentCategory?.description}</p>
          {/* Tabs Kategori */}
          <div className="flex border-b border-[#d4e0d7] overflow-x-auto scrollbar-hide gap-6 sm:gap-8 pb-1">
            {categories.map((c) => {
              const isActive = c.slug === activeTab;
              return (
                <button
                  key={c.slug}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => { setActiveTab(c.slug); setQuantities({}); setRequestedSession(""); setFilter("all"); setError(""); }}
                  className={`pb-3 font-serif-ticket text-lg sm:text-xl font-bold tracking-wide transition-colors whitespace-nowrap relative ${
                    isActive
                      ? "text-[#1f4d36]"
                      : "text-stone-400 hover:text-stone-700"
                  }`}
                >
                  {c.name}
                  {isActive && (
                    <span className="absolute bottom-0 inset-x-0 h-0.5 bg-[#1f4d36] rounded-full" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Strip Pemilih Tanggal */}
          {bookable && <div className="mt-6">
            <DateBookingSelector dates={dates} value={selectedDate} onChange={date => { setRequestedDate(date); setRequestedSession(""); setQuantities({}); setError(""); }} />
            {chosenSession && <label className="mt-5 block text-sm font-semibold text-[#1f4d36]">Sesi Waktu Kunjungan
              <select className="mt-2 min-h-12 w-full rounded-xl border border-[#d4e0d7] bg-white px-4 text-sm" value={chosenSession.id} onChange={event => { setRequestedSession(event.target.value); setQuantities({}); setError(""); }}>
                {sessions.map(session => <option key={session.id} value={session.id}>{session.session} WIB · {session.available} kuota</option>)}
              </select>
            </label>}
          </div>}
        </div>

        {bookable && <>
        {/* 3. FILTER CHIPS (Semua, Domestik, Internasional) */}
        <div className="mt-8 flex flex-wrap items-center gap-2.5">
          {filters.map((chip) => {
            const isChipOn = filter === chip.key;
            return (
              <button
                key={chip.key}
                type="button"
                onClick={() => setFilter(chip.key)}
                className={`rounded-full px-5 py-2 text-xs font-semibold transition-all border ${
                  isChipOn
                    ? "bg-[#1f4d36] text-white border-[#1f4d36] shadow-xs"
                    : "bg-white text-[#1f4d36] border-[#d4e0d7] hover:border-[#1f4d36]"
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>


        {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}

        {/* 4. DAFTAR KARTU TIKET */}
        <div className="mt-6 space-y-5">
          {displayedProducts.map((p) => (
            <TicketCard
              key={p.id}
              id={p.id}
              title={p.name}
              description={p.description || ""}
              price={p.price}
              imagePath={p.imagePath}
              quantity={quantities[p.id] || 0}
              onQuantityChange={(qty) => handleQtyChange(p.id, qty)}
              disabled={p.price === null || p.available === 0}
              maxQuantity={Math.min(20, p.available)}
              details={p.policy ? [p.policy] : ["Ketentuan kunjungan mengikuti informasi program dan sesi yang dipilih."]}
            />
          ))}
        </div>

        </>}
        {!bookable && <section aria-labelledby="booking-unavailable-title" className="mt-6 rounded-2xl border border-[#d4e0d7] bg-white p-6 sm:p-8">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#956237]">{catalog.state === "unavailable" ? "Jadwal belum tersedia" : "Pemesanan belum tersedia"}</p>
          <h2 id="booking-unavailable-title" className="mt-3 font-serif-ticket text-3xl font-bold text-[#1f4d36]">{catalog.state === "unavailable" ? "Jadwal belum dapat dimuat" : !catalog.checkoutEnabled ? "Pemesanan online belum dibuka" : "Belum ada jadwal untuk kunjungan ini"}</h2>
          <p role="status" className="mt-3 max-w-xl text-sm leading-7 text-[#526055]">Belum ada tanggal yang dapat dipesan untuk kategori ini. Silakan hubungi tim reservasi.</p>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row"><a href={RESERVATION_URL} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-12 items-center justify-center rounded-xl bg-[#1f4d36] px-6 py-3 text-sm font-semibold text-white hover:bg-[#163b29]">Hubungi tim reservasi</a><Link href="/tiket-saya" className="inline-flex min-h-12 items-center justify-center rounded-xl border border-[#d4e0d7] px-5 py-3 text-sm font-semibold text-[#1f4d36]">Sudah punya tiket? Lihat tiket saya</Link></div>
        </section>}

        {/* 5. STICKY ACTION BAR (Total + Tambah Keranjang + Beli Sekarang) */}
        {bookable && <BookingActions
          totalAmount={totalAmount}
          totalCount={totalCount}
          onAddToCart={handleAddToCart}
          onBuyNow={handleBuyNow}
          disabled={!canAdd}
        />}
      </div>

      {/* 6. LENGKUNGAN OMBAK SVG MENUJU FOOTER */}
      <svg
        className="w-full h-16 sm:h-20 text-[#1f4d36] fill-current block -mb-[1px]"
        viewBox="0 0 1440 80"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path d="M0 80V40Q180 0 360 35T720 35T1080 35T1440 30V80z" />
      </svg>
    </>
  );
}
