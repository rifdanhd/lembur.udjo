"use client";
import { useEffect, useState, type FormEvent } from "react";

type Product = { id: string; name: string; slug: string; active: boolean; ticketClass: string; allowedWeekdays: number[]; bundleItems: { productId: string; quantity: number }[] };
type Closed = { id: string; date: string; reason: string | null };
type Limit = { day: string; dimension: string; refId: string; capacity: number };
type Usage = { day: string; dimension: string; refId: string; reserved: number; sold: number };
const dimensions = ["TICKET_CLASS", "PRODUCT", "BUNDLE", "SCHEDULE", "VISIT_TYPE", "INSTITUTION"];
const classes = ["MASUK", "ATRAKSI", "BUNDLING"];
const weekdays = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];
const field = "mt-1 block min-h-12 w-full rounded-lg border border-forest/20 bg-white px-3 py-2";
const button = "min-h-12 rounded-full bg-forest px-6 text-sm font-semibold text-white disabled:opacity-50";
const small = "min-h-10 rounded-full border border-forest/30 px-4 text-xs font-semibold";

export function CapacityAdmin() {
  const [data, setData] = useState<{ day: string; closed: Closed[]; limits: Limit[]; usage: Usage[]; products: Product[] }>({ day: "", closed: [], limits: [], usage: [], products: [] });
  const [error, setError] = useState(""); const [message, setMessage] = useState(""); const [busy, setBusy] = useState(false);
  const [productId, setProductId] = useState("");
  const [ticketClass, setTicketClass] = useState("MASUK"); const [allowed, setAllowed] = useState<number[]>([]);
  const [bundleId, setBundleId] = useState(""); const [parts, setParts] = useState<{ productId: string; quantity: number }[]>([]);
  const [partId, setPartId] = useState(""); const [partQty, setPartQty] = useState(1);
  async function load() { const response = await fetch("/api/staff/capacity", { cache: "no-store" }); if (!response.ok) throw new Error("Kapasitas belum dapat dimuat."); const result = await response.json(); setData(result); }
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/staff/capacity", { cache: "no-store", signal: controller.signal })
      .then(response => { if (!response.ok) throw new Error("Kapasitas belum dapat dimuat."); return response.json(); })
      .then(result => { if (!controller.signal.aborted) setData(result); })
      .catch(err => { if (!controller.signal.aborted) setError(err.message); });
    return () => controller.abort();
  }, []);
  async function send(payload: unknown) {
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/staff/capacity", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const result = await response.json(); if (!response.ok) throw new Error(result.error || "Perubahan belum disimpan.");
      await load(); setMessage("Perubahan kapasitas tersimpan dan tercatat di log.");
    } catch (err) { setError(err instanceof Error ? err.message : "Layanan tidak tersedia."); } finally { setBusy(false); }
  }
  function pickProduct(id: string) { const product = data.products.find(item => item.id === id) || null; setProductId(id); setTicketClass(product?.ticketClass || "MASUK"); setAllowed(product?.allowedWeekdays || []); }
  function pickBundle(id: string) { setBundleId(id); setParts(data.products.find(item => item.id === id)?.bundleItems || []); }
  function addClosed(event: FormEvent<HTMLFormElement>) { event.preventDefault(); const form = new FormData(event.currentTarget); void send({ action: "closed-date", day: String(form.get("day")), reason: String(form.get("reason") || "") || undefined }); }
  function addLimit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); const form = new FormData(event.currentTarget); void send({ action: "limit", day: String(form.get("day") || "*"), dimension: String(form.get("dimension")), refId: String(form.get("refId")), capacity: Number(form.get("capacity")) }); }
  const label = (dimension: string, refId: string) => dimension === "PRODUCT" || dimension === "BUNDLE" ? data.products.find(item => item.id === refId)?.name || refId : refId;
  return <div className="mt-8 space-y-8">
    {error && <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-900">{error}</p>}{message && <p role="status" className="rounded-xl bg-green-50 p-4">{message}</p>}
    <section className="rounded-2xl border border-forest/15 bg-white p-6"><h2 className="text-xl font-semibold">Jenis tiket & aturan tanggal</h2>
      <label className="mt-4 block text-sm">Ubah produk<select className={field} value={productId} onChange={event => pickProduct(event.target.value)}><option value="">Pilih produk</option>{data.products.map(item => <option key={item.id} value={item.id}>{item.name} ({item.ticketClass})</option>)}</select></label>
      <form onSubmit={event => { event.preventDefault(); void send({ action: "product", id: productId, ticketClass, allowedWeekdays: allowed }); }} className="mt-5 space-y-4">
        <fieldset disabled={busy || !productId} className="space-y-4">
          <label className="block text-sm">Jenis tiket<select className={field} value={ticketClass} onChange={event => setTicketClass(event.target.value)}>{classes.map(value => <option key={value} value={value}>{value}</option>)}</select></label>
          <div className="text-sm">Hari yang diizinkan <span className="text-stone-500">(kosong = semua hari)</span><div className="mt-2 flex flex-wrap gap-3">{weekdays.map((name, index) => <label key={name} className="flex items-center gap-2"><input type="checkbox" checked={allowed.includes(index)} onChange={event => setAllowed(current => event.target.checked ? [...current, index].sort() : current.filter(day => day !== index))} />{name}</label>)}</div></div>
          <button className={button}>Simpan jenis & aturan</button>
        </fieldset>
      </form>
    </section>
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="rounded-2xl border border-forest/15 bg-white p-6"><h2 className="text-xl font-semibold">Tanggal libur & tutup</h2>
        <form onSubmit={addClosed} className="mt-4 space-y-4"><fieldset disabled={busy} className="space-y-4"><label className="block text-sm">Tanggal<input name="day" type="date" required className={field} /></label><label className="block text-sm">Alasan<input name="reason" maxLength={200} className={field} /></label><button className={button}>Tambah tanggal tutup</button></fieldset></form>
        <ul className="mt-6 divide-y divide-forest/10">{data.closed.map(item => <li key={item.id} className="flex items-center justify-between py-3 text-sm"><span>{item.date} · {item.reason || "Tutup"}</span><button disabled={busy} className={small} onClick={() => void send({ action: "closed-date-remove", day: item.date })}>Hapus</button></li>)}</ul>
      </section>
      <section className="rounded-2xl border border-forest/15 bg-white p-6"><h2 className="text-xl font-semibold">Batas kapasitas per hari</h2>
        <form onSubmit={addLimit} className="mt-4 space-y-4"><fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2"><label className="text-sm">Hari (YYYY-MM-DD atau *)<input name="day" defaultValue="*" required pattern="\d{4}-\d{2}-\d{2}|\*" className={field} /></label><label className="text-sm">Dimensi<select name="dimension" className={field}>{dimensions.map(value => <option key={value} value={value}>{value}</option>)}</select></label><label className="text-sm sm:col-span-2">Ref ID<input name="refId" required maxLength={100} className={field} placeholder="produk/sesi/jenis kunjungan/instansi" /></label><label className="text-sm sm:col-span-2">Kapasitas<input name="capacity" type="number" min={1} max={100000} required className={field} /></label><button className={button}>Simpan batas</button></fieldset></form>
        <ul className="mt-6 divide-y divide-forest/10 text-sm">{data.limits.map(item => <li key={`${item.day}:${item.dimension}:${item.refId}`} className="flex items-center justify-between py-3"><span>{item.day} · {item.dimension} · {label(item.dimension, item.refId)} · {item.capacity}</span><button disabled={busy} className={small} onClick={() => void send({ action: "limit-remove", day: item.day, dimension: item.dimension, refId: item.refId })}>Hapus</button></li>)}</ul>
      </section>
    </div>
    <section className="rounded-2xl border border-forest/15 bg-white p-6"><h2 className="text-xl font-semibold">Komposisi bundling</h2>
      <label className="mt-4 block text-sm">Produk bundling<select className={field} value={bundleId} onChange={event => pickBundle(event.target.value)}><option value="">Pilih produk</option>{data.products.filter(item => item.ticketClass === "BUNDLING").map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      <fieldset disabled={busy || !bundleId} className="mt-5 space-y-4"><div className="grid gap-3 sm:grid-cols-3"><label className="text-sm">Komponen<select className={field} value={partId} onChange={event => setPartId(event.target.value)}><option value="">Pilih produk</option>{data.products.filter(item => item.id !== bundleId && item.ticketClass !== "BUNDLING").map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><label className="text-sm">Jumlah<input type="number" min={1} max={100} value={partQty} onChange={event => setPartQty(Number(event.target.value))} className={field} /></label><button type="button" className={button} onClick={() => { if (partId) setParts(current => [...current.filter(part => part.productId !== partId), { productId: partId, quantity: partQty }]); setPartId(""); setPartQty(1); }}>Tambah komponen</button></div>
        <ul className="divide-y divide-forest/10 text-sm">{parts.map(part => <li key={part.productId} className="flex items-center justify-between py-3"><span>{data.products.find(item => item.id === part.productId)?.name || part.productId} × {part.quantity}</span><button type="button" className={small} onClick={() => setParts(current => current.filter(row => row.productId !== part.productId))}>Hapus</button></li>)}</ul>
        <button type="button" className={button} onClick={() => void send({ action: "bundle", id: bundleId, components: parts })} disabled={busy}>Simpan komposisi bundling</button>
      </fieldset>
    </section>
    <section className="rounded-2xl border border-forest/15 bg-white p-6"><h2 className="text-xl font-semibold">Pemakaian {data.day}</h2>
      <ul className="mt-4 divide-y divide-forest/10 text-sm">{data.usage.length ? data.usage.map(item => <li key={`${item.dimension}:${item.refId}`} className="flex items-center justify-between py-3"><span>{item.dimension} · {label(item.dimension, item.refId)}</span><span>ditahan {item.reserved} · terjual {item.sold}</span></li>) : <li className="py-3 text-stone-500">Belum ada pemakaian tercatat hari ini.</li>}</ul>
    </section>
  </div>;
}
