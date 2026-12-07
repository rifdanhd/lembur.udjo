"use client";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { ArrowRight, ShoppingBag, Trash2, Clock3, CheckCircle2, Calendar, Clock, Ticket, ShieldCheck } from "lucide-react";
import { categories, catalogCategories, categoryProducts, categoryBySlug, cartSchema, type CartLine } from "@/lib/ticketing/portal-data";
import { type Catalog, type Receipt, rupiah } from "@/lib/ticketing/types";
import { CART_KEY, CART_EVENT } from "./PortalChrome";
import { QtyStepper } from "./QtyStepper";
import { DateBookingSelector } from "./DateBookingSelector";
import { bookingDates, jakartaDate, pricedSessions, selectedPrice } from "@/lib/ticketing/availability";
import { TICKET_SERVICE_FEE } from "@/lib/ticketing/pricing";

const field = "mt-2 min-h-12 w-full rounded-xl border border-forest/20 bg-white px-4 py-3 text-sm outline-none focus:border-forest focus:ring-2 focus:ring-forest/10 disabled:bg-stone-100";
const primary = "inline-flex min-h-12 items-center justify-center gap-2 text-center rounded-full bg-[#ea580c] px-6 py-3 text-sm font-semibold text-white transition-all hover:bg-[#c2410c] disabled:cursor-not-allowed disabled:opacity-40";
function subscribe(callback: () => void) { window.addEventListener(CART_EVENT, callback); window.addEventListener("storage", callback); return () => { window.removeEventListener(CART_EVENT, callback); window.removeEventListener("storage", callback); }; }
function snapshot() { try { return localStorage.getItem(CART_KEY) || "[]"; } catch { return "[]"; } }
function useCart() {
  const raw = useSyncExternalStore(subscribe, snapshot, () => "[]");
  return useMemo(() => { try { const parsed = cartSchema.safeParse(JSON.parse(raw)); return parsed.success ? parsed.data : []; } catch { return []; } }, [raw]);
}
function storeCart(lines: CartLine[]) {
  const parsed = cartSchema.safeParse(lines);
  if (!parsed.success) throw new Error("Maksimal 20 pengunjung dan 10 pilihan per keranjang.");
  try { localStorage.setItem(CART_KEY, JSON.stringify(parsed.data)); window.dispatchEvent(new Event(CART_EVENT)); }
  catch { throw new Error("Penyimpanan browser belum tersedia. Aktifkan penyimpanan untuk menggunakan keranjang."); }
}
const dateLabel = (value: string) => new Intl.DateTimeFormat("id-ID", { dateStyle: "long", timeZone: "Asia/Jakarta" }).format(new Date(`${value}T00:00:00+07:00`));

export function SelectTicket({ category, catalog: initialCatalog, initialProductId }: { category: string; catalog: Catalog; initialProductId?: string }) {
  const [catalog, setCatalog] = useState(initialCatalog);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  async function refreshCatalog(signal?: AbortSignal) {
    try {
      const response = await fetch("/api/ticketing/catalog", { cache: "no-store", signal });
      if (!response.ok) throw new Error("Harga dan jadwal belum dapat dimuat.");
      setCatalog(await response.json());
    } catch { if (!signal?.aborted) setLoadError("Harga dan jadwal belum dapat dimuat. Silakan coba lagi."); }
    finally { if (!signal?.aborted) setLoading(false); }
  }
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/ticketing/catalog", { cache: "no-store", signal: controller.signal })
      .then(response => { if (!response.ok) throw new Error(); return response.json(); })
      .then(data => { if (!controller.signal.aborted) { setCatalog(data); setLoading(false); } })
      .catch(() => { if (!controller.signal.aborted) { setLoadError("Harga dan jadwal belum dapat dimuat. Silakan coba lagi."); setLoading(false); } });
    return () => controller.abort();
  }, []);
  const info = catalogCategories(catalog).find(item => item.slug === category) || categories[0];
  const officialProducts = categoryProducts(catalog, info);
  const [productChoice, setProductId] = useState(officialProducts.find(product => product.id === initialProductId)?.id || officialProducts[0]?.id || "");
  const productId = officialProducts.find(product => product.id === productChoice)?.id || officialProducts[0]?.id || "";
  const example = officialProducts.length === 0;
  const [date, setDate] = useState("");
  const [session, setSession] = useState("");
  const [scheduleId, setScheduleId] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [error, setError] = useState("");
  const [added, setAdded] = useState(false);
  const lines = useCart();
  const today = jakartaDate();
  const dates = bookingDates(catalog, productId, today);
  const selectedDate = dates.some(day => day.date === date && day.status === "available") ? date : dates.find(day => day.status === "available")?.date || "";
  const sessions = pricedSessions(catalog, productId, selectedDate).filter(item => item.date === selectedDate);
  const chosenSession = sessions.find(item => item.id === scheduleId && item.available > 0) || sessions.find(item => item.available > 0);
  const actualScheduleId = chosenSession?.id || "";
  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setAdded(false);
    const schedule = chosenSession;
    if (!example && (loading || loadError)) { setError("Tunggu harga dan jadwal terbaru sebelum melanjutkan."); return; }
    if (!example && (!schedule || !productId)) { setError("Pilih tiket dan jadwal yang tersedia."); return; }
    if (!example && schedule && quantity > schedule.available) { setError("Jumlah pengunjung melebihi ketersediaan sesi ini."); return; }
    const selectedDate = example ? date : schedule!.date;
    const selectedSession = example ? session : schedule!.session;
    if (selectedDate < today) { setError("Pilih tanggal rencana hari ini atau setelahnya."); return; }
    const id = `${info.slug}:${productId || "contoh"}:${selectedDate}:${actualScheduleId || selectedSession}`;
    const existing = lines.find(line => line.id === id);
    if (!example && schedule && quantity + (existing?.quantity || 0) > schedule.available) { setError("Jumlah di keranjang melebihi kuota sesi."); return; }
    const line: CartLine = { id, category: info.slug, categoryName: info.name, date: selectedDate, session: selectedSession, quantity: quantity + (existing?.quantity || 0), example, ...(!example ? { productId, scheduleId: actualScheduleId } : {}) };
    try { storeCart([...lines.filter(item => item.id !== id), line]); setAdded(true); }
    catch (err) { setError(err instanceof Error ? err.message : "Keranjang belum dapat diperbarui."); }
  }
  return (
    <form onSubmit={add} className="grid min-w-0 grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,.75fr)]">
      {/* Kolom Kiri: Pengaturan Jadwal & Pengunjung */}
      <div className="min-w-0 space-y-6 rounded-3xl border border-[#d4e0d7] bg-white p-6 sm:p-8 shadow-xs">
        <div className="relative aspect-[16/7] overflow-hidden rounded-2xl">
          <Image
            src={officialProducts.find((item) => item.id === productId)?.imagePath || info.image}
            alt={officialProducts.find((item) => item.id === productId)?.name || info.name}
            fill
            sizes="(min-width: 1024px) 620px, 100vw"
            className="object-cover"
          />
        </div>

        <div>
          <span className="text-[11px] font-bold uppercase tracking-widest text-[#1f4d36]/70">
            RINCIAN PAKET TIKET
          </span>
          <h2 className="mt-1 font-serif-ticket text-2xl sm:text-3xl font-bold text-[#1f4d36]">
            {officialProducts.find((item) => item.id === productId)?.name || info.name}
          </h2>
        </div>

        {!example && (
          <>
            <p className="text-sm leading-relaxed text-[#44544a]">
              {officialProducts.find((item) => item.id === productId)?.description}
            </p>
            {officialProducts.find((item) => item.id === productId)?.policy && (
              <div className="rounded-2xl bg-[#f2f5f2] border border-[#d4e0d7]/70 p-4 text-xs leading-relaxed text-[#44544a]">
                <h3 className="font-bold text-[#1f4d36] mb-1">Ketentuan Kunjungan:</h3>
                <p className="whitespace-pre-line">
                  {officialProducts.find((item) => item.id === productId)?.policy}
                </p>
              </div>
            )}
          </>
        )}

        {example && (
          <div className="rounded-2xl border border-amber-200/80 bg-amber-50 p-4 text-xs leading-relaxed text-amber-950">
            <strong>Contoh — belum resmi.</strong> Pilihan ini menyimpan rencana kunjungan simulasi. Jadwal dan kuota resmi masih menunggu konfirmasi operasional.
          </div>
        )}

        {!example && (
          <label className="block text-sm font-semibold text-[#1f4d36]">
            Jenis Tiket
            <select
              value={productId}
              onChange={(event) => {
                setProductId(event.target.value);
                setDate("");
                setScheduleId("");
                setLoading(true);
                setLoadError("");
                void refreshCatalog();
              }}
              required
              className="mt-2 min-h-12 w-full rounded-xl border border-[#d4e0d7] bg-white px-4 py-3 text-sm font-sans-ticket outline-none transition-all focus:border-[#1f4d36] focus:ring-2 focus:ring-[#1f4d36]/10"
            >
              {officialProducts.map((product) => (
                <option key={product.id} value={product.id}>
                  {product.name}
                </option>
              ))}
            </select>
          </label>
        )}

        {example ? (
          <div className="grid gap-5 sm:grid-cols-2">
            <label className="block text-sm font-semibold text-[#1f4d36]" htmlFor="plan-date">
              Tanggal Rencana
              <input
                id="plan-date"
                name="date"
                type="date"
                min={today}
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
                className="mt-2 min-h-12 w-full rounded-xl border border-[#d4e0d7] bg-white px-4 py-3 text-sm font-sans-ticket outline-none transition-all focus:border-[#1f4d36] focus:ring-2 focus:ring-[#1f4d36]/10"
              />
              <span className="mt-1.5 block text-xs font-normal text-[#55655b]">
                Jadwal simulasi pengujian.
              </span>
            </label>
            <label className="block text-sm font-semibold text-[#1f4d36]" htmlFor="plan-session">
              Preferensi Sesi
              <select
                id="plan-session"
                value={session}
                onChange={(e) => setSession(e.target.value)}
                required
                className="mt-2 min-h-12 w-full rounded-xl border border-[#d4e0d7] bg-white px-4 py-3 text-sm font-sans-ticket outline-none transition-all focus:border-[#1f4d36] focus:ring-2 focus:ring-[#1f4d36]/10"
              >
                <option value="">Pilih Sesi</option>
                <option value="pagi">Sesi Pagi (09.00 - 12.00 WIB)</option>
                <option value="siang">Sesi Siang (13.00 - 16.00 WIB)</option>
              </select>
              <span className="mt-1.5 block text-xs font-normal text-[#55655b]">
                Jam resmi diumumkan nanti.
              </span>
            </label>
          </div>
        ) : (
          <>
            <DateBookingSelector
              dates={dates}
              value={selectedDate}
              onChange={(value) => {
                setDate(value);
                setScheduleId("");
                setAdded(false);
                setLoading(true);
                setLoadError("");
                void refreshCatalog();
              }}
              loading={loading}
              error={loadError || (catalog.state === "unavailable" ? "Jadwal belum dapat dimuat." : "")}
              onRetry={() => {
                setLoading(true);
                setLoadError("");
                void refreshCatalog();
              }}
            />
            <label className="block text-sm font-semibold text-[#1f4d36]">
              Sesi Waktu Kunjungan
              <select
                value={actualScheduleId}
                onChange={(e) => setScheduleId(e.target.value)}
                required
                disabled={loading || Boolean(loadError) || !chosenSession}
                className="mt-2 min-h-12 w-full rounded-xl border border-[#d4e0d7] bg-white px-4 py-3 text-sm font-sans-ticket outline-none transition-all focus:border-[#1f4d36] focus:ring-2 focus:ring-[#1f4d36]/10"
              >
                {!chosenSession && <option value="">Belum ada sesi tersedia</option>}
                {sessions.map((s) => (
                  <option key={s.id} value={s.id} disabled={s.available === 0}>
                    {s.session} WIB &bull; {s.available ? `${s.available} kuota` : "Habis"} &bull; {rupiah(s.price)}
                  </option>
                ))}
              </select>
            </label>
          </>
        )}

        <label className="block max-w-xs text-sm font-semibold text-[#1f4d36]" htmlFor="visitor-count">
          Jumlah Tiket / Pengunjung
          <input
            id="visitor-count"
            name="quantity"
            type="number"
            min={1}
            max={20}
            value={quantity}
            onChange={(e) => setQuantity(Number(e.target.value))}
            required
            className="mt-2 min-h-12 w-full rounded-xl border border-[#d4e0d7] bg-white px-4 py-3 text-sm font-sans-ticket outline-none transition-all focus:border-[#1f4d36] focus:ring-2 focus:ring-[#1f4d36]/10"
          />
        </label>
        <p className="text-xs leading-relaxed text-[#55655b]">
          Maksimal 20 pengunjung per pemesanan. Untuk rombongan lebih besar (sekolah/instansi), silakan lihat{" "}
          <Link href="/bantuan" className="text-[#1f4d36] font-semibold underline underline-offset-4">
            panduan bantuan rombongan
          </Link>.
        </p>
      </div>

      {/* Kolom Kanan: Ringkasan & Aksi Masuk Keranjang */}
      <aside className="h-fit rounded-3xl border border-[#d4e0d7] bg-[#f8faf8] p-6 sm:p-8 shadow-xs lg:sticky lg:top-32 space-y-5">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-widest text-[#1f4d36]/70">
            RINGKASAN PILIHAN
          </span>
          <h3 className="mt-1 font-serif-ticket text-2xl font-bold text-[#1f4d36]">
            {info.name}
          </h3>
          <p className="mt-2 text-xs leading-relaxed text-[#55655b]">
            {info.description}
          </p>
        </div>

        <div className="border-t border-[#d4e0d7] pt-4">
          <span className="text-xs font-semibold uppercase tracking-wider text-[#55655b]">
            Estimasi Total
          </span>
          <div className="mt-1 font-serif-ticket text-2xl sm:text-3xl font-bold text-[#1f4d36]">
            {example ? (
              <span className="text-base font-medium text-[#55655b]">Simulasi / Menunggu Rilis</span>
            ) : chosenSession ? (
              rupiah(chosenSession.price * quantity)
            ) : (
              "Pilih jadwal sesi"
            )}
          </div>
        </div>

        <button
          type="submit"
          disabled={!example && (loading || Boolean(loadError) || !chosenSession)}
          className="w-full inline-flex min-h-14 items-center justify-center gap-2 rounded-full bg-[#ea580c] px-6 py-4 font-serif-ticket text-lg font-bold uppercase tracking-wider text-white shadow-sm transition-all hover:bg-[#c2410c] disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <ShoppingBag size={18} />
          Tambahkan ke Keranjang
        </button>

        {added && (
          <div role="status" className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-900 text-xs sm:text-sm">
            <p className="flex items-center gap-2 font-bold">
              <CheckCircle2 size={18} className="text-emerald-700 shrink-0" />
              Tiket berhasil ditambahkan!
            </p>
            <div className="mt-3">
              <Link
                href="/keranjang"
                className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 font-semibold text-white shadow-xs hover:bg-emerald-800 transition-colors"
              >
                Buka Keranjang <ArrowRight size={15} />
              </Link>
            </div>
          </div>
        )}

        {error && (
          <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-800">
            {error}
          </p>
        )}
      </aside>
    </form>
  );
}

export function CartContents({ summary = false, catalog }: { summary?: boolean; catalog?: Catalog }) {
  const router = useRouter();
  const lines = useCart();
  const [error, setError] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [selectAll, setSelectAll] = useState(true);

  function update(id: string, quantity: number) {
    try {
      storeCart(
        quantity
          ? lines.map((line) => (line.id === id ? { ...line, quantity } : line))
          : lines.filter((line) => line.id !== id)
      );
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Perubahan belum tersimpan.");
    }
  }

  function clearAll() {
    try {
      storeCart([]);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mengosongkan keranjang.");
    }
  }

  if (!lines.length) {
    return (
      <div className="rounded-3xl border border-[#d4e0d7] bg-white p-8 sm:p-14 text-center shadow-xs">
        <div className="mx-auto flex size-20 items-center justify-center rounded-3xl bg-[#e8f1ea] text-[#1f4d36] mb-5">
          <ShoppingBag size={38} strokeWidth={1.75} />
        </div>
        <h2 className="font-serif-ticket text-3xl sm:text-4xl font-bold text-[#1f4d36]">
          Keranjang Kunjungan Masih Kosong
        </h2>
        <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-[#44544a]">
          Kamu belum menambahkan tiket atau sesi kunjungan. Silakan jelajahi pilihan tiket dan tentukan jadwal kunjungan kamu.
        </p>
        <div className="mt-8">
          <Link
            href="/order-tickets"
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-[#ea580c] px-8 py-3.5 font-serif-ticket text-lg font-bold uppercase tracking-wider text-white shadow-sm transition-all hover:bg-[#c2410c]"
          >
            Pilih Tiket Sekarang <ArrowRight size={18} />
          </Link>
        </div>
      </div>
    );
  }

  // Ringkasan untuk sidebar checkout
  if (summary) {
    return (
      <div className="rounded-2xl border border-[#d4e0d7] bg-white p-5 space-y-4 shadow-xs">
        <div className="divide-y divide-[#d4e0d7]">
          {lines.map((line) => (
            <div key={line.id} className="py-3.5 first:pt-0 last:pb-0">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h4 className="font-serif-ticket text-lg font-bold text-[#1f4d36]">
                    {line.categoryName || categoryBySlug(line.category)?.name || line.category}
                  </h4>
                  <p className="mt-1 text-xs text-[#55655b]">
                    {dateLabel(line.date)} &bull; {line.session}
                  </p>
                </div>
                <span className="shrink-0 rounded-md bg-[#e8f1ea] px-2.5 py-1 text-xs font-semibold text-[#1f4d36]">
                  {line.quantity} tiket
                </span>
              </div>
            </div>
          ))}
        </div>
        <div className="border-t border-[#d4e0d7] pt-3 flex items-center justify-between text-xs text-[#44544a] font-medium">
          <span>Total Pengunjung</span>
          <span className="font-serif-ticket text-base font-bold text-[#1f4d36]">
            {lines.reduce((sum, line) => sum + line.quantity, 0)} orang
          </span>
        </div>
      </div>
    );
  }

  // Tampilan halaman penuh keranjang (/keranjang)
  const totalVisitors = lines.reduce((sum, line) => sum + line.quantity, 0);
  const subtotal = catalog
    ? lines.reduce((sum, line) => sum + (selectedPrice(catalog, line.productId || "", line.scheduleId || "") || 0) * line.quantity, 0)
    : 0;

  return (
    <div className="space-y-6">
      {/* Pilih Semua */}
      <label className="flex items-center gap-2 text-sm font-semibold text-[#1f4d36] cursor-pointer">
        <input
          type="checkbox"
          checked={selectAll}
          onChange={(e) => setSelectAll(e.target.checked)}
          className="size-4 rounded accent-[#ea580c]"
        />
        Pilih Semua
      </label>

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_360px]">
        {/* Daftar item */}
        <div className="space-y-4">
          {lines.map((line) => (
            <article
              key={line.id}
              className="flex gap-4 rounded-2xl border border-[#e6ebe7] bg-white p-4 sm:p-5 shadow-sm"
            >
              <input
                type="checkbox"
                checked={selectAll}
                onChange={() => {}}
                className="mt-2 size-4 shrink-0 rounded accent-[#ea580c]"
              />
              <div className="relative size-20 sm:size-24 shrink-0 overflow-hidden rounded-xl bg-[#e8f1ea]">
                <Image src="/hero-lembur-udjo.webp" alt="" fill sizes="96px" className="object-cover" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="font-serif-ticket text-lg sm:text-xl font-bold text-[#1f4d36] leading-tight">
                      {line.categoryName || categoryBySlug(line.category)?.name || line.category}
                    </h3>
                    <p className="mt-1 text-xs text-[#7a8e84]">
                      Masuk : {dateLabel(line.date)}
                    </p>
                  </div>
                  <span className="shrink-0 font-serif-ticket text-base sm:text-lg font-bold text-[#1f4d36]">
                    {catalog ? rupiah((selectedPrice(catalog, line.productId || "", line.scheduleId || "") || 0) * line.quantity) : "—"}
                  </span>
                </div>
                <div className="mt-3 flex items-center justify-between">
                  <QtyStepper
                    value={line.quantity}
                    min={1}
                    max={20}
                    onChange={(val) => update(line.id, val)}
                  />
                  <button
                    type="button"
                    onClick={() => update(line.id, 0)}
                    aria-label="Hapus"
                    className="flex size-9 items-center justify-center rounded-full text-stone-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>

        {/* Sidebar ringkasan */}
        <aside className="space-y-4 lg:sticky lg:top-32">
          <div className="rounded-2xl border border-[#e6ebe7] bg-white p-5 shadow-sm space-y-3">
            <div className="flex items-center justify-between text-sm text-[#7a8e84]">
              <span>Subtotal</span>
              <span className="line-through">{rupiah(subtotal)}</span>
            </div>
            <div className="flex items-center justify-between font-serif-ticket text-lg font-bold text-[#1f4d36]">
              <span>Subtotal</span>
              <span>{rupiah(subtotal)}</span>
            </div>
            <div className="space-y-2 pt-2">
              <Link
                href="/order-tickets"
                className="flex w-full items-center justify-center rounded-xl border border-[#1f4d36] px-4 py-3 font-serif-ticket text-base font-bold uppercase tracking-wider text-[#1f4d36] hover:bg-[#e8f1ea] transition-colors"
              >
                TAMBAH TIKET LAIN
              </Link>
              <button
                type="button"
                onClick={() => setConfirmOpen(true)}
                className="flex w-full items-center justify-center rounded-xl bg-[#ea580c] px-4 py-3 font-serif-ticket text-base font-bold uppercase tracking-wider text-white hover:bg-[#c2410c] transition-colors"
              >
                LANJUTKAN PESANAN
              </button>
            </div>
          </div>
        </aside>
      </div>

      {error && (
        <p role="alert" className="text-sm font-semibold text-red-700 bg-red-50 border border-red-200 p-3 rounded-xl">
          {error}
        </p>
      )}

      {/* Modal konfirmasi */}
      {confirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between">
              <h2 className="font-serif-ticket text-xl font-bold text-[#1f4d36]">Pastikan pesanan sudah sesuai</h2>
              <button type="button" onClick={() => setConfirmOpen(false)} className="text-stone-400 hover:text-stone-600">✕</button>
            </div>
            <p className="mt-3 text-sm text-[#44544a]">
              Pastikan bahwa pesanan kamu sudah sesuai. Silakan cek kembali detail pesanan kamu sebelum melakukan pembayaran.
            </p>
            <div className="mt-5 flex gap-3">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="flex-1 rounded-xl border border-[#1f4d36] px-4 py-3 font-serif-ticket text-base font-bold uppercase tracking-wider text-[#1f4d36] hover:bg-[#e8f1ea]"
              >
                TAMBAH PESANAN
              </button>
              <button
                type="button"
                onClick={() => { setConfirmOpen(false); router.push("/checkout"); }}
                className="flex-1 rounded-xl bg-[#1f4d36] px-4 py-3 font-serif-ticket text-base font-bold uppercase tracking-wider text-white hover:bg-[#2f6b47]"
              >
                SUDAH SESUAI
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function PortalCheckout({ visitor, catalog }: { visitor: { name: string; email: string }; catalog: Catalog }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [method, setMethod] = useState<string | null>("qris");
  const [isRep, setIsRep] = useState(true);
  const [repName, setRepName] = useState(visitor.name);
  const [wa, setWa] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const confirmationRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!confirmOpen) return;
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    confirmationRef.current?.querySelector<HTMLButtonElement>("button")?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setConfirmOpen(false);
      if (event.key !== "Tab") return;
      const buttons = confirmationRef.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)");
      const first = buttons?.[0];
      const last = buttons?.[buttons.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => { document.body.style.overflow = overflow; document.removeEventListener("keydown", onKeyDown); previous?.focus(); };
  }, [confirmOpen]);
  const lines = useCart(); const [error, setError] = useState(""); const [busy, setBusy] = useState(false); const key = useRef<string | null>(null);
  const hasExample = lines.some(line => line.example);
  const stale = lines.some(line => !line.example && !pricedSessions(catalog, line.productId || "", line.date).some(schedule => schedule.id === line.scheduleId && schedule.session === line.session && schedule.available >= lines.filter(item => item.scheduleId === line.scheduleId).reduce((sum, item) => sum + item.quantity, 0)));
  const official = lines.length > 0 && !hasExample && !stale;
  const oneSession = new Set(lines.map(line => line.scheduleId)).size === 1;
  const canPay = official && oneSession && catalog.checkoutEnabled && method !== null;
  const blockers = [
    ...(catalog.checkoutEnabled ? [] : ["Pembayaran belum diaktifkan tim."]),
    ...(hasExample ? ["Keranjang memuat rencana contoh (belum resmi). Data contoh tidak dapat dibayar — hapus baris bertanda “Contoh — belum resmi” di keranjang."] : []),
    ...(stale ? ["Sesi pada keranjang sudah tidak tersedia atau kuotanya habis. Hapus baris itu, lalu pilih jadwal yang masih dibuka."] : []),
    ...(!oneSession && official ? ["Satu pesanan hanya dapat berisi satu sesi. Pisahkan rencana kunjungan yang berbeda."] : []),
    ...(lines.length > 0 && !hasExample && !stale && catalog.state !== "available" ? ["Penjualan tiket sedang ditutup. Belum ada jadwal resmi yang dibuka."] : []),
  ];
  const total = official ? lines.reduce((sum, line) => sum + (selectedPrice(catalog, line.productId || "", line.scheduleId || "") || 0) * line.quantity, 0) : null;
  const serviceFee = TICKET_SERVICE_FEE;
  const grandTotal = total === null ? null : total + serviceFee;
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!canPay || busy) return;
    const form = new FormData(event.currentTarget); setBusy(true); setError(""); key.current ||= crypto.randomUUID();
    const quantities = new Map<string, number>(); for (const line of lines) quantities.set(line.productId!, (quantities.get(line.productId!) || 0) + line.quantity);
    try {
      const response = await fetch("/api/ticketing/orders", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ requestKey: key.current, scheduleId: lines[0].scheduleId, items: [...quantities].map(([productId, quantity]) => ({ productId, quantity })), customer: { name: form.get("name"), email: visitor.email, whatsapp: form.get("whatsapp") }, consent: form.get("consent") === "on" }) });
      const data = await response.json(); if (!response.ok) throw new Error(data.error || "Pesanan belum dapat dibuat.");
      storeCart([]); router.push(`/pesanan/${data.orderNumber}`);
    } catch (err) { setError(err instanceof Error ? err.message : "Layanan belum dapat dihubungi."); }
    finally { setBusy(false); }
  }
  return (
    <>
      <div className="grid items-start gap-8 lg:grid-cols-[1.25fr_.85fr]">
      {/* ── Kolom kiri: detail pemesan ── */}
      <div className="space-y-5">
        <h1 className="font-serif-ticket text-3xl sm:text-4xl font-bold text-[#1f4d36]">
          Detail Pemesan
        </h1>

        {/* Card 1: Informasi Pemesan */}
        <section className="rounded-2xl border border-[#e6ebe7] bg-white p-6 shadow-sm">
          <h2 className="font-serif-ticket text-xl font-bold text-[#1f4d36]">Informasi Pemesan</h2>
          <dl className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 text-sm">
            <div>
              <dt className="text-xs font-semibold text-[#7a8e84]">Pengguna</dt>
              <dd className="mt-0.5 font-semibold text-[#1f4d36]">{visitor.name}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold text-[#7a8e84]">Email</dt>
              <dd className="mt-0.5 font-semibold text-[#1f4d36] break-all">{visitor.email}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold text-[#7a8e84]">Nomor Handphone</dt>
              <dd className="mt-0.5 font-semibold text-[#1f4d36]">—</dd>
            </div>
          </dl>
        </section>

        {/* Card 2: Informasi Pengunjung */}
        <section className="rounded-2xl border border-[#e6ebe7] bg-white p-6 shadow-sm">
          <h2 className="font-serif-ticket text-xl font-bold text-[#1f4d36]">Informasi Pengunjung</h2>
          <p className="mt-1 text-xs text-[#7a8e84]">
            Hanya perlu satu orang yang mengisi data sebagai perwakilan pengunjung.
          </p>
          <label className="mt-4 flex items-center gap-2 text-sm text-[#1f4d36] cursor-pointer">
            <input
              type="checkbox"
              checked={isRep}
              onChange={(e) => {
                setIsRep(e.target.checked);
                setRepName(e.target.checked ? visitor.name : "");
              }}
              className="size-4 rounded accent-[#1f4d36]"
            />
            Saya adalah perwakilan pengunjung
          </label>

          <form id="checkout-form" ref={formRef} onSubmit={submit} className="mt-5 space-y-4">
            <div>
              <label htmlFor="checkout-name" className="block text-xs font-semibold text-[#2a4536] mb-1.5">Nama *</label>
              <input
                id="checkout-name"
                name="name"
                value={repName}
                onChange={(e) => setRepName(e.target.value)}
                minLength={2}
                maxLength={100}
                required
                placeholder="Masukkan nama kamu"
                className="h-12 w-full rounded-lg border border-[#d4e0d7] bg-white px-4 text-sm outline-none transition-all focus:border-[#1f4d36] focus:ring-2 focus:ring-[#1f4d36]/10"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="checkout-email" className="block text-xs font-semibold text-[#2a4536] mb-1.5">Email Kamu *</label>
                <input
                  id="checkout-email"
                  name="email"
                  type="email"
                  value={visitor.email}
                  readOnly
                  className="h-12 w-full rounded-lg border border-[#d4e0d7] bg-[#f2f5f2] px-4 text-sm text-[#55655b] outline-none cursor-not-allowed select-none"
                />
              </div>
              <div>
                <label htmlFor="checkout-whatsapp" className="block text-xs font-semibold text-[#2a4536] mb-1.5">Nomor WhatsApp *</label>
                <div className="flex gap-2">
                  <select className="h-12 rounded-lg border border-[#d4e0d7] bg-white px-3 text-sm outline-none focus:border-[#1f4d36]">
                    <option>+62</option>
                  </select>
                  <input
                    id="checkout-whatsapp"
                    name="whatsapp"
                    type="tel"
                    autoComplete="tel"
                    value={wa}
                    onChange={(e) => setWa(e.target.value)}
                    placeholder="Contoh: 081234567890"
                    pattern="(\+62|62|0)8[0-9]{7,12}"
                    maxLength={17}
                    required
                    className="h-12 min-w-0 flex-1 rounded-lg border border-[#d4e0d7] bg-white px-4 text-sm outline-none transition-all focus:border-[#1f4d36] focus:ring-2 focus:ring-[#1f4d36]/10"
                  />
                </div>
              </div>
            </div>

            {/* Persetujuan */}
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                name="consent"
                type="checkbox"
                required
                className="mt-1 size-4 shrink-0 rounded accent-[#1f4d36]"
              />
              <span className="text-xs leading-relaxed text-[#44544a]">
                Saya menyetujui penggunaan data pemesan di atas untuk keperluan pemrosesan pesanan dan penerbitan e-ticket kunjungan ini.
              </span>
            </label>

            {/* Blokir / peringatan */}
            {blockers.length > 0 && (
              <div className="rounded-2xl border border-amber-200/70 bg-amber-50 p-5">
                <p className="text-sm font-bold text-amber-900">Pesanan belum dapat dibuat</p>
                <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-amber-800 list-disc pl-4">
                  {blockers.map((blocker) => (
                    <li key={blocker}>{blocker}</li>
                  ))}
                </ul>
                {lines.length > 0 && (
                  <Link
                    href="/keranjang"
                    className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-[#1f4d36] underline underline-offset-4 hover:text-[#2f6b47]"
                  >
                    Kelola keranjang <ArrowRight size={14} />
                  </Link>
                )}
              </div>
            )}

            {/* Pilih Metode Pembayaran */}
            <div className="rounded-2xl border border-[#e6ebe7] bg-white p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <h2 className="font-serif-ticket text-xl font-bold text-[#1f4d36]">Pilih Metode Pembayaran</h2>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#e8f1ea] px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[#1f4d36]">
                  <ShieldCheck size={12} /> 100% SECURITY GUARANTEE
                </span>
              </div>
              <p className="mt-3 text-sm font-semibold text-[#1f4d36]">QRIS</p>
              <p className="mt-1 text-xs text-[#7a8e84]">
                Pembayaran mudah dengan memindai QR melalui aplikasi perbankan atau dompet digital pilihan kamu.
              </p>
              <label className="mt-4 flex cursor-pointer items-center gap-3 rounded-xl border border-[#d4e0d7] p-3 hover:bg-[#f7faf8]">
                <input
                  type="radio"
                  name="payment-method"
                  checked={method === "qris"}
                  onChange={() => setMethod("qris")}
                  className="size-4 accent-[#1f4d36]"
                />
                <span className="inline-flex items-center gap-2 text-sm font-semibold text-[#1f4d36]">
                  <span className="rounded bg-[#1f4d36] px-2 py-0.5 text-[10px] font-bold text-white">QRIS</span>
                  QRIS
                </span>
              </label>
            </div>

            {/* Total pembayaran */}
            <div className="rounded-2xl bg-[#e8f1ea] px-5 py-4 flex items-center justify-between gap-4 lg:hidden">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-widest text-[#1f4d36]/70">TOTAL PEMBAYARAN</span>
                <div className="mt-0.5 font-serif-ticket text-2xl font-bold text-[#1f4d36]">
                  {total === null ? <span className="text-base font-medium text-[#55655b]">Belum dapat dihitung</span> : rupiah(total)}
                </div>
              </div>
            </div>


            {error && (
              <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800">
                {error}
              </p>
            )}

            <Link
              href="/pesanan/contoh"
              className="inline-flex items-center gap-1.5 text-xs text-[#7a8e84] underline underline-offset-4 hover:text-[#1f4d36] transition-colors"
            >
              Lihat contoh halaman status pesanan <ArrowRight size={13} />
            </Link>
          </form>
        </section>
      </div>

      {/* ── Kolom kanan: ringkasan pesanan ── */}
      <aside className="space-y-4 lg:sticky lg:top-32">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-widest text-[#1f4d36]/60">RINGKASAN</span>
          <h2 className="mt-0.5 font-serif-ticket text-2xl font-bold text-[#1f4d36]">Detail Pesanan</h2>
        </div>

        <div className="rounded-2xl border border-[#e6ebe7] bg-white p-5 shadow-sm space-y-4">
          {lines.map((line) => (
            <div key={line.id} className="flex items-start gap-3">
              <div className="relative size-16 shrink-0 overflow-hidden rounded-xl bg-[#e8f1ea]">
                <Image src="/hero-lembur-udjo.webp" alt="" fill sizes="64px" className="object-cover" />
              </div>
              <div className="flex-1 min-w-0">
                <h4 className="font-serif-ticket text-base font-bold text-[#1f4d36] leading-tight">
                  Tiket Masuk - Pengunjung Domestik
                </h4>
                <p className="mt-1 text-xs text-[#7a8e84]">{dateLabel(line.date)}</p>
                <div className="mt-1 flex items-center justify-between text-xs">
                  <span className="text-[#55655b]">{line.quantity}x Tiket Masuk</span>
                  <span className="font-semibold text-[#1f4d36]">{rupiah((selectedPrice(catalog, line.productId || "", line.scheduleId || "") || 0) * line.quantity)}</span>
                </div>
              </div>
            </div>
          ))}

          {/* Promo code */}
          <button
            type="button"
            className="flex w-full items-center justify-between rounded-xl border border-[#d4e0d7] bg-white px-4 py-3 text-sm font-semibold text-[#1f4d36] hover:bg-[#f7faf8]"
          >
            <span className="flex items-center gap-2">
              <span className="text-red-500">🏷</span> Gunakan Kode Promo
            </span>
            <span className="text-[#7a8e84]">›</span>
          </button>

          <div className="border-t border-[#d4e0d7] pt-3 space-y-2 text-sm">
            <div className="flex items-center justify-between text-[#55655b]">
              <span>Subtotal ({lines.reduce((s, l) => s + l.quantity, 0)} Produk)</span>
              <span className="font-semibold text-[#1f4d36]">{total === null ? "—" : rupiah(total)}</span>
            </div>
            <div className="flex items-center justify-between text-[#55655b]">
              <span>Biaya Layanan</span>
              <span className="font-semibold text-[#1f4d36]">{rupiah(serviceFee)}</span>
            </div>
            <div className="flex items-center justify-between font-serif-ticket text-lg font-bold text-[#1f4d36]">
              <span>Total Pembayaran</span>
              <span>{grandTotal === null ? "—" : rupiah(grandTotal)}</span>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            if (formRef.current?.reportValidity()) setConfirmOpen(true);
          }}
          disabled={!canPay || busy}
          className="w-full inline-flex min-h-14 items-center justify-center gap-2 rounded-full bg-[#ea580c] px-8 py-4 font-serif-ticket text-lg font-bold uppercase tracking-wider text-white shadow-sm transition-all hover:bg-[#c2410c] disabled:cursor-not-allowed disabled:opacity-40 disabled:bg-stone-300"
        >
          {busy ? (
            <>
              <span className="size-4 rounded-full border-2 border-white/40 border-t-white animate-spin" />
              Memproses…
            </>
          ) : !method ? (
            "BELUM PILIH METODE PEMBAYARAN"
          ) : (
            "BAYAR DENGAN QRIS"
          )}
        </button>

        <p className="text-[11px] leading-relaxed text-[#7a8e84]">
          Pastikan data pemesan dan jadwal kunjungan sudah sesuai. Jika membutuhkan bantuan, buka{" "}
          <Link href="/bantuan" className="text-[#1f4d36] underline">Bantuan pemesanan</Link>.
        </p>

        <Link
          href="/keranjang"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4a6356] hover:text-[#1f4d36] underline underline-offset-4 transition-colors"
        >
          ← Edit keranjang
        </Link>
      </aside>
    </div>

      {confirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div ref={confirmationRef} role="dialog" aria-modal="true" aria-labelledby="checkout-confirmation-title" className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between">
              <h2 id="checkout-confirmation-title" className="font-serif-ticket text-xl font-bold text-[#1f4d36]">Apakah data yang kamu isi sudah benar?</h2>
              <button type="button" aria-label="Tutup konfirmasi" onClick={() => setConfirmOpen(false)} className="text-stone-400 hover:text-stone-600">✕</button>
            </div>
            <p className="mt-3 text-sm text-[#44544a]">Apakah rincian di bawah ini sudah sesuai,</p>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-[#7a8e84]">Email</dt>
                <dd className="font-semibold text-[#1f4d36] break-all text-right">{visitor.email}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-[#7a8e84]">Nomor Handphone</dt>
                <dd className="font-semibold text-[#1f4d36] text-right">{wa || "—"}</dd>
              </div>
            </dl>
            <p className="mt-3 text-xs text-[#7a8e84]">
              Setelah pembayaran terverifikasi, e-ticket tersedia di akun dan halaman pesanan kamu.
            </p>
            <div className="mt-5 flex gap-3">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="flex-1 rounded-xl border border-[#1f4d36] px-4 py-3 font-serif-ticket text-base font-bold uppercase tracking-wider text-[#1f4d36] hover:bg-[#e8f1ea]"
              >
                UBAH
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmOpen(false);
                  formRef.current?.requestSubmit();
                }}
                className="flex-1 rounded-xl bg-[#1f4d36] px-4 py-3 font-serif-ticket text-base font-bold uppercase tracking-wider text-white hover:bg-[#2f6b47]"
              >
                SUDAH SESUAI
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export function OrderStatus({ initial, customerEmail }: { initial: Receipt; customerEmail?: string }) {
  const [order, setOrder] = useState(initial);
  const [remaining, setRemaining] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (order.status !== "PENDING") return;
    const timer = setInterval(() => {
      const seconds = Math.max(0, Math.ceil((Date.parse(order.expiresAt) - Date.now()) / 1000));
      setRemaining(`${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`);
    }, 1000);
    return () => clearInterval(timer);
  }, [order]);
  async function refresh() {
    setBusy(true); setError("");
    try {
      const response = await fetch(`/api/ticketing/orders/${order.orderNumber}`, { method: "POST" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setOrder(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Status belum dapat diperbarui.");
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    if (order.status !== "PENDING" || !order.qrAvailable) return;
    let active = true;
    const timer = setInterval(async () => {
      try {
        const response = await fetch(`/api/ticketing/orders/${order.orderNumber}`, { method: "POST" });
        if (!response.ok) return;
        const data = await response.json();
        if (active) setOrder(data);
      } catch { /* keep the QR and let the visitor retry manually */ }
    }, 5_000);
    return () => { active = false; clearInterval(timer); };
  }, [order.orderNumber, order.status, order.qrAvailable]);
  const labels: Record<string, string> = { PENDING: "Menunggu pembayaran", PAID: "Pembayaran terkonfirmasi", EXPIRED: "Batas pembayaran habis", CANCELLED: "Pesanan dibatalkan", REFUNDED: "Dana dikembalikan", PAYMENT_REVIEW: "Perlu pemeriksaan tim" };
  const expiresDate = new Intl.DateTimeFormat("id-ID", { dateStyle: "long", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(new Date(order.expiresAt));
  const subtotal = order.items.reduce((s, i) => s + i.total, 0);
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-[#d4e0d7]">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-widest text-[#1f4d36]/70">
            RINCIAN PEMESANAN TIKET
          </span>
          <h1 className="mt-1 font-serif-ticket text-3xl sm:text-4xl font-bold text-[#1f4d36]">
            Status Pemesanan
          </h1>
        </div>
        <div className="sm:text-right">
          <span className="text-xs text-[#7a8e84]">ID Pemesanan</span>
          <p className="font-mono text-sm font-bold text-[#1f4d36]">{order.orderNumber}</p>
        </div>
      </div>

      {/* Card status */}
      <section className="rounded-2xl border border-[#d4e0d7] bg-white p-6 sm:p-8 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-6 border-b border-[#e6ebe7]">
          <div className="flex items-start gap-4">
            <div className="flex size-12 items-center justify-center rounded-2xl bg-[#fff3e6] text-[#ea580c] shrink-0">
              <Clock3 size={24} />
            </div>
            <div>
              <h2 className="font-serif-ticket text-2xl font-bold text-[#1f4d36]">{labels[order.status] || "Status pesanan"}</h2>
              {order.status === "PENDING" && (
                <p className="mt-1 text-sm text-[#55655b]">
                  Selesaikan pembayaran dalam waktu <strong className="font-mono text-red-600 font-bold">{remaining || "15:00"}</strong>
                </p>
              )}
            </div>
          </div>
          {order.checkoutUrl && order.status === "PENDING" && remaining !== "0:00" && (
            <a
              href={order.checkoutUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-[#ea580c] px-7 py-3 font-serif-ticket text-base font-bold uppercase tracking-wider text-white shadow-md transition-all hover:bg-[#c2410c] hover:scale-[1.02]"
            >
              BAYAR SEKARANG (MIDTRANS) &rarr;
            </a>
          )}
          {order.status === "EXPIRED" && (
            <Link
              href="/order-tickets"
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-[#ea580c] px-6 py-3 font-serif-ticket text-base font-bold uppercase tracking-wider text-white shadow-md transition-all hover:bg-[#c2410c]"
            >
              PESAN TIKET BARU &rarr;
            </Link>
          )}
          {!order.checkoutUrl && !order.qrAvailable && order.status === "PENDING" && (
            <button
              type="button"
              onClick={refresh}
              disabled={busy}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[#ea580c] px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#ea580c] hover:bg-[#ea580c]/5 disabled:opacity-50"
            >
              {busy ? "Memeriksa..." : "Muat Ulang Tautan Bayar"}
            </button>
          )}
        </div>

        {order.status === "PENDING" && order.qrAvailable && (
          <div className="mt-6 flex flex-col gap-5 rounded-2xl border border-[#d4e0d7] bg-[#f7faf8] p-4 sm:flex-row sm:items-center sm:p-5">
            <div className="shrink-0 self-center rounded-xl border border-[#d4e0d7] bg-white p-2.5">
              <Image
                src={`/api/ticketing/orders/${order.orderNumber}/qr`}
                alt={`Kode QRIS untuk pesanan ${order.orderNumber}`}
                width={220}
                height={220}
                unoptimized
                className="size-[220px]"
              />
            </div>
            <div className="min-w-0">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#1f4d36] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white">
                <ShieldCheck size={12} /> QRIS · Midtrans Core API
              </span>
              <h3 className="mt-2 font-serif-ticket text-xl font-bold text-[#1f4d36]">Pindai untuk membayar</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[#55655b]">
                Buka aplikasi bank atau dompet digital, pindai kode di samping, lalu periksa nominal <strong>{rupiah(order.totalAmount)}</strong> sebelum membayar.
              </p>
              <p className="mt-2 text-xs leading-relaxed text-[#7a8e84]">
                Status diperiksa otomatis setiap 5 detik. E-ticket diterbitkan setelah pembayaran terverifikasi Midtrans.
              </p>
              <button
                type="button"
                onClick={refresh}
                disabled={busy}
                className="mt-4 inline-flex min-h-10 items-center justify-center rounded-full border border-[#1f4d36] px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#1f4d36] hover:bg-[#1f4d36]/5 disabled:opacity-50"
              >
                {busy ? "Memeriksa..." : "Saya Sudah Bayar"}
              </button>
            </div>
          </div>
        )}

        <div className="mt-5 divide-y divide-[#e6ebe7]">
          {order.items.map((item, i) => (
            <div key={i} className="flex items-center justify-between py-3 text-sm">
              <span className="text-[#1f4d36] font-medium">{item.quantity}x {item.name}</span>
              <span className="font-semibold text-[#1f4d36]">{rupiah(item.total)}</span>
            </div>
          ))}
        </div>

        <div className="mt-4 border-t border-dashed border-[#d4e0d7] pt-4 space-y-2 text-sm">
          <div className="flex items-center justify-between text-[#55655b]">
            <span>Subtotal</span>
            <span className="font-semibold text-[#1f4d36]">{rupiah(subtotal)}</span>
          </div>
          <div className="flex items-center justify-between text-[#55655b]">
            <span>Biaya Layanan</span>
            <span className="font-semibold text-[#1f4d36]">{rupiah(order.totalAmount - subtotal)}</span>
          </div>
          <div className="flex items-center justify-between font-serif-ticket text-lg font-bold text-[#1f4d36]">
            <span>Total Pembayaran</span>
            <span>{rupiah(order.totalAmount)}</span>
          </div>
          <p className="text-[11px] text-[#7a8e84]">Harga tiket sudah termasuk pajak dan biaya layanan yang berlaku.</p>
        </div>

        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div>
            <p className="text-xs text-[#7a8e84]">Selesaikan Sebelum</p>
            <p className="mt-0.5 font-semibold text-red-600">{expiresDate}</p>
          </div>
          <div>
            <p className="text-xs text-[#7a8e84]">Metode Pembayaran</p>
            <p className="mt-0.5 font-semibold text-[#1f4d36]">QRIS</p>
          </div>
        </div>
      </section>

      {/* Informasi Pengunjung */}
      {order.customer && (
        <section className="rounded-2xl border border-[#e6ebe7] bg-white p-6 shadow-sm">
          <h2 className="font-serif-ticket text-xl font-bold text-[#1f4d36]">Informasi Pengunjung</h2>
          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div>
              <p className="text-xs text-[#7a8e84]">Nama Pengunjung</p>
              <p className="mt-0.5 font-semibold text-[#1f4d36]">{order.customer.name}</p>
            </div>
            <div>
              <p className="text-xs text-[#7a8e84]">Email</p>
              <p className="mt-0.5 font-semibold text-[#1f4d36] break-all">{customerEmail || "—"}</p>
            </div>
            <div className="sm:col-span-2">
              <p className="text-xs text-[#7a8e84]">Nomor Handphone</p>
              <p className="mt-0.5 font-semibold text-[#1f4d36]">{order.customer.whatsapp || "—"}</p>
            </div>
          </div>
        </section>
      )}

      {/* Daftar Pemesanan */}
      <section className="rounded-2xl border border-[#e6ebe7] bg-white p-6 shadow-sm">
        <h2 className="font-serif-ticket text-xl font-bold text-[#1f4d36]">Daftar Pemesanan</h2>
        <p className="mt-1 text-xs text-[#7a8e84]">ID Pemesanan: {order.orderNumber}</p>
        <div className="mt-4 space-y-3">
          {order.items.map((item, i) => (
            <div key={i} className="flex items-center gap-3 rounded-xl border border-[#e6ebe7] p-3">
              <div className="flex size-9 items-center justify-center rounded-lg bg-[#e8f1ea] text-[#1f4d36]">
                <Ticket size={16} />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-[#1f4d36]">{item.name}</p>
                <p className="text-xs text-[#7a8e84]">{dateLabel(item.date)} · {item.session} WIB</p>
              </div>
              <span className="text-sm font-semibold text-[#1f4d36]">{item.quantity}x</span>
            </div>
          ))}
        </div>
      </section>

      {order.status === "PAYMENT_REVIEW" && (
        <p className="text-sm leading-7 text-amber-900 bg-amber-50 border border-amber-200 rounded-xl p-4">
          Hubungi bantuan dengan nomor pesanan ini. Jangan melakukan pembayaran ulang.
        </p>
      )}

      <div className="flex flex-col sm:flex-row gap-3">
        {order.status === "PAID" && (
          <a href={`/api/ticketing/orders/${order.orderNumber}/tickets`} className={primary}>Unduh e-ticket PDF</a>
        )}
        <Link href="/tiket-saya" className={primary}>Lihat tiket saya</Link>
        <button type="button" onClick={refresh} disabled={busy} className="min-h-12 rounded-full border border-forest/20 px-5 text-sm font-semibold text-[#1f4d36] hover:bg-forest/5 disabled:opacity-50">
          {busy ? "Memeriksa…" : "Perbarui status"}
        </button>
      </div>

      {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
    </div>
  );
}
