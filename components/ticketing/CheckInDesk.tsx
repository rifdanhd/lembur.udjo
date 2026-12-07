"use client";
import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { AdminRole } from "@prisma/client";

type Detector = { detect(video: HTMLVideoElement): Promise<{ rawValue: string }[]> };
type CachedTicket = { code: string; qrToken: string; product: string; orderNumber: string };
type QueuedEvent = { clientEventId: string; code: string; checkedAt: string; wristband?: string };
type Cache = {
  token: string; deviceId: string;
  assignment: { label: string; date: string; session: string; staff: string; expiresAt: string };
  tickets: CachedTicket[]; used: string[]; queue: QueuedEvent[];
};
const CACHE_KEY = "lup-checkin-offline";
const DEVICE_KEY = "lup-checkin-device";

function readCache(): Cache | null {
  try { const raw = localStorage.getItem(CACHE_KEY); return raw ? JSON.parse(raw) as Cache : null; } catch { return null; }
}
function writeCache(cache: Cache | null) {
  try { if (cache) localStorage.setItem(CACHE_KEY, JSON.stringify(cache)); else localStorage.removeItem(CACHE_KEY); } catch { /* storage unavailable */ }
}

// The cached assignment is external state (one browser profile = one gate
// device), so it is read through a store instead of mirrored in an effect.
let cached: Cache | null | undefined;
const listeners = new Set<() => void>();
function subscribeCache(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }
function cacheSnapshot() { if (cached === undefined) cached = readCache(); return cached; }
function setCacheStore(next: Cache | null) { cached = next; writeCache(next); listeners.forEach(listener => listener()); }
// One browser profile is one gate device; the assignment is bound to this id.
function deviceIdentity() {
  try {
    const existing = localStorage.getItem(DEVICE_KEY);
    if (existing) return existing;
    const id = `gate-${crypto.randomUUID()}`;
    localStorage.setItem(DEVICE_KEY, id);
    return id;
  } catch { return `gate-${crypto.randomUUID()}`; }
}
function localCode(value: string) {
  const trimmed = value.trim();
  const qr = /^LUP1:(LUT-[a-f0-9]{24}):([a-f0-9]{64})$/.exec(trimmed);
  if (qr) return { code: qr[1], qrToken: qr[2] };
  if (/^LUT-[a-f0-9]{24}$/.test(trimmed)) return { code: trimmed, qrToken: null };
  return null;
}

export function CheckInDesk({ staff }: { staff: { id: string; name: string | null; role: AdminRole } | null }) {
  const router = useRouter();
  const cache = useSyncExternalStore(subscribeCache, cacheSnapshot, () => null);
  const [error, setError] = useState(""); const [message, setMessage] = useState(""); const [busy, setBusy] = useState(false); const [camera, setCamera] = useState(false);
  const [wristband, setWristband] = useState(""); const [syncing, setSyncing] = useState(false);
  const video = useRef<HTMLVideoElement>(null); const stream = useRef<MediaStream | null>(null); const timer = useRef<ReturnType<typeof setTimeout> | null>(null); const running = useRef(false);
  function stop() { running.current = false; if (timer.current) clearTimeout(timer.current); stream.current?.getTracks().forEach(track => track.stop()); stream.current = null; setCamera(false); }
  useEffect(() => () => { running.current = false; if (timer.current) clearTimeout(timer.current); stream.current?.getTracks().forEach(track => track.stop()); }, []);

  // Offline queueing never blocks the gate: the ticket is validated against the
  // downloaded assignment and re-validated by the server on sync.
  function queueOffline(value: string) {
    const parsed = localCode(value);
    if (!parsed) { setError("Format kode tiket tidak dikenali."); return; }
    const current = cacheSnapshot();
    if (!current) { setError("Daftar offline belum diunduh."); return; }
    if (current.used.includes(parsed.code) || current.queue.some(event => event.code === parsed.code)) {
      setError(`${parsed.code}: tiket sudah check-in atau menunggu sinkron.`); return;
    }
    const ticket = current.tickets.find(item => item.code === parsed.code);
    if (!ticket || (parsed.qrToken && ticket.qrToken !== parsed.qrToken)) { setError(`${parsed.code}: tiket tidak ada di pembagian offline ini.`); return; }
    const next: Cache = { ...current, queue: [...current.queue, { clientEventId: crypto.randomUUID(), code: parsed.code, checkedAt: new Date().toISOString(), ...(wristband.trim() ? { wristband: wristband.trim() } : {}) }] };
    setCacheStore(next);
    setError(""); setMessage(`${parsed.code}: tercatat offline${wristband.trim() ? ` · gelang ${wristband.trim()}` : ""}. ${next.queue.length} check-in menunggu sinkron.`);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setMessage("");
    const form = new FormData(event.currentTarget);
    const code = String(form.get("code") || "");
    if (cacheSnapshot()) { queueOffline(code); return; }
    setBusy(true);
    try {
      const response = await fetch(staff ? "/api/staff/check-in" : "/api/staff/session", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(Object.fromEntries(form)) });
      const data = await response.json(); if (!response.ok) throw new Error(data.error || "Permintaan gagal.");
      if (!staff) { router.refresh(); return; }
      setMessage(data.orderNumber
        ? `Gelang ${data.wristband} · tiket ${data.ticket} (${data.orderNumber}) sudah check-in ${data.checkedInAt ? new Intl.DateTimeFormat("id-ID", { timeStyle: "short", timeZone: "Asia/Jakarta" }).format(new Date(data.checkedInAt)) : "—"}.`
        : `${data.code}: check-in berhasil. Gelang ${data.wristband}. ${data.program} · ${data.session} WIB`);
      setWristband("");
    } catch (err) { setError(err instanceof Error ? err.message : "Layanan belum tersedia."); } finally { setBusy(false); }
  }

  async function download(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    const form = new FormData(event.currentTarget);
    try {
      const device = deviceIdentity();
      const token = String(form.get("token"));
      const response = await fetch("/api/staff/offline", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "manifest", token, deviceId: device }) });
      const data = await response.json(); if (!response.ok) throw new Error(data.error || "Daftar offline belum dapat diunduh.");
      setCacheStore({ token, deviceId: device, assignment: data.assignment, tickets: data.tickets, used: data.used, queue: [] });
      setMessage(`Daftar offline siap: ${data.tickets.length} tiket · ${data.assignment.date} ${data.assignment.session} WIB.`);
    } catch (err) { setError(err instanceof Error ? err.message : "Daftar offline belum dapat diunduh."); } finally { setBusy(false); }
  }

  async function sync() {
    const current = cacheSnapshot();
    if (!current || !current.queue.length) return;
    setSyncing(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/staff/offline", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "sync", token: current.token, deviceId: current.deviceId, events: current.queue }) });
      const data = await response.json(); if (!response.ok) throw new Error(data.error || "Sinkronisasi gagal.");
      const results = (data.results || []) as Array<{ clientEventId: string; result: string; code: string; reason: string | null }>;
      const settled = new Set(results.filter(result => result.result !== "REJECTED").map(result => result.clientEventId));
      const rejected = results.filter(result => result.result === "REJECTED");
      const latest = cacheSnapshot() || current;
      setCacheStore({
        ...latest,
        used: [...new Set([...latest.used, ...results.filter(result => result.result === "APPLIED").map(result => result.code)])],
        queue: latest.queue.filter(event => !settled.has(event.clientEventId)),
      });
      setMessage(`${results.length - rejected.length} check-in tersinkron${rejected.length ? `, ${rejected.length} ditolak` : ""}.`);
      if (rejected.length) setError(rejected.map(result => `${result.code}: ${result.reason === "TICKET_USED" ? "sudah dipakai" : result.reason}`).join(" · "));
    } catch (err) { setError(err instanceof Error ? err.message : "Sinkronisasi gagal."); } finally { setSyncing(false); }
  }

  function exitOffline() {
    setCacheStore(null); setError(""); setMessage("Kembali ke mode online.");
  }

  async function start() {
    setError(""); setMessage("");
    const Constructor = (window as unknown as { BarcodeDetector?: new(options: { formats: string[] }) => Detector }).BarcodeDetector;
    if (!Constructor) { setError("Pemindai QR belum didukung browser ini. Gunakan kode manual."); return; }
    try {
      const detector = new Constructor({ formats: ["qr_code"] });
      stream.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
      if (!video.current) { stop(); return; }
      video.current.srcObject = stream.current; await video.current.play(); running.current = true; setCamera(true);
      const scan = async () => {
        if (!running.current || !video.current) return;
        try {
          const codes = await detector.detect(video.current);
          if (codes[0]) {
            stop();
            if (cacheSnapshot()) { queueOffline(codes[0].rawValue); return; }
            setBusy(true);
            const response = await fetch("/api/staff/check-in", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: codes[0].rawValue, ...(wristband.trim() ? { wristband: wristband.trim() } : {}) }) });
            const data = await response.json(); if (!response.ok) throw new Error(data.error || "QR tidak dapat divalidasi.");
            setMessage(data.orderNumber
              ? `Gelang ${data.wristband} · tiket ${data.ticket} (${data.orderNumber}) sudah check-in.`
              : `${data.code}: check-in berhasil. Gelang ${data.wristband}. ${data.program} · ${data.session} WIB`);
            setWristband(""); setBusy(false); return;
          }
        } catch (err) { stop(); setBusy(false); setError(err instanceof Error ? err.message : "Pemindaian gagal. Gunakan kode manual."); return; }
        timer.current = setTimeout(() => void scan(), 350);
      };
      void scan();
    } catch { stop(); setError("Kamera belum dapat diakses. Periksa izin kamera atau gunakan kode manual."); }
  }

  const field = "mt-2 min-h-12 w-full rounded-xl border border-forest/20 bg-white px-4";
  return <div className="mt-8 rounded-2xl border border-forest/15 bg-white p-6">
    {staff?.role === "ADMIN" && <nav className="mb-5 flex flex-wrap gap-4 text-sm"><Link href="/admin/tiket" className="min-h-11 underline">Panel pesanan</Link><Link href="/admin/tiket/dashboard" className="min-h-11 underline">Dashboard</Link><Link href="/admin/tiket/laporan" className="min-h-11 underline">Laporan</Link><Link href="/admin/tiket/log" className="min-h-11 underline">Log</Link><Link href="/admin/tiket/check-in" className="min-h-11 underline">Riwayat check-in</Link><Link href="/admin/tiket/offline" className="min-h-11 underline">Pembagian offline</Link><Link href="/admin/tiket/katalog" className="min-h-11 underline">Katalog & petugas</Link></nav>}
    {staff && <div className="mb-6 flex flex-wrap items-center justify-between gap-4"><p className="text-sm">Petugas: {staff.name} · {staff.role}</p><button className="min-h-11 underline" onClick={async () => { stop(); const response = await fetch("/api/staff/session", { method: "DELETE" }); if (response.ok) router.refresh(); else setError("Belum dapat keluar. Coba lagi."); }}>Keluar</button></div>}
    {/* method="post" is the pre-hydration fallback: a fast Enter never puts the password in the URL. */}
    <form onSubmit={submit} method="post"><fieldset disabled={busy || syncing} className="space-y-5">
      {staff ? <>
        <label className="block text-sm">Kode tiket atau isi QR<input name="code" autoComplete="off" required maxLength={150} className={field} /></label>
        <label className="block text-sm">Kode gelang (opsional, untuk gelang cetak)<input name="wristband" value={wristband} onChange={event => setWristband(event.target.value)} autoComplete="off" maxLength={32} placeholder="LUB-…" className={field} /></label>
      </> : <>
        <label className="block text-sm">Email petugas<input name="email" type="email" required autoComplete="username" className={field} /></label>
        <label className="block text-sm">Kata sandi<input name="password" type="password" required autoComplete="current-password" maxLength={128} className={field} /></label>
      </>}
      <button className="min-h-12 rounded-full bg-forest px-6 text-white">{busy ? "Memproses…" : staff ? cache ? "Check-in offline" : "Validasi & check-in" : "Masuk sebagai petugas"}</button>
    </fieldset></form>
    {staff && <div className="mt-6 space-y-4"><video ref={video} playsInline muted className={camera ? "w-full rounded-xl" : "hidden"} /><button type="button" disabled={busy || syncing} onClick={camera ? stop : () => void start()} className="min-h-12 rounded-full border border-forest/20 px-6">{camera ? "Hentikan kamera" : "Pindai QR dengan kamera"}</button><p className="text-xs text-stone-500">Tiket hanya berlaku pada tanggal kunjungan dalam WIB. Gelang hanya dapat tertaut ke satu tiket.</p></div>}
    {staff && <section className="mt-8 border-t border-forest/10 pt-6">
      <h2 className="text-sm font-semibold">Mode offline · satu perangkat per pembagian</h2>
      {cache ? <div className="mt-3 space-y-3 text-sm">
        <p><strong>{cache.assignment.label}</strong> · {cache.assignment.date} {cache.assignment.session} WIB · petugas {cache.assignment.staff}</p>
        <p className="text-xs text-stone-500">Perangkat {cache.deviceId} · {cache.tickets.length} tiket di daftar · {cache.queue.length} menunggu sinkron</p>
        <div className="flex flex-wrap gap-3">
          <button type="button" disabled={syncing || !cache.queue.length} onClick={() => void sync()} className="min-h-12 rounded-full bg-forest px-6 text-white disabled:opacity-50">{syncing ? "Menyinkronkan…" : `Sinkronkan ${cache.queue.length} check-in`}</button>
          <button type="button" onClick={exitOffline} className="min-h-12 rounded-full border border-forest/20 px-6">Kembali online</button>
        </div>
      </div> : <form onSubmit={download} className="mt-3 flex flex-wrap items-end gap-3">
        <label className="min-w-0 flex-1 text-sm">Token pembagian offline<input name="token" required minLength={64} maxLength={64} autoComplete="off" className={field} /></label>
        <button disabled={busy} className="min-h-12 rounded-full border border-forest/20 px-6">{busy ? "Mengunduh…" : "Unduh daftar tiket"}</button>
      </form>}
      <p className="mt-3 text-xs text-stone-500">Token mengikat perangkat pertama yang mengunduh. Sinkronisasi ulang aman: setiap check-in punya id peristiwa sendiri.</p>
    </section>}
    {error && <p role="alert" className="mt-5 text-sm text-red-800">{error}</p>}
    {message && <p role="status" className="mt-5 text-sm text-green-800">{message}</p>}
  </div>;
}
