"use client";
import { useCallback, useState, type FormEvent } from "react";

type Assignment = { id: string; label: string; date: string; session: string; staff: string; device: string | null; boundAt: string | null; expiresAt: string; revoked: boolean; events: number };
type Option = { id: string; label: string };
type Created = { id: string; token: string; label: string; date: string; session: string; staff: string; expiresAt: string };

const field = "mt-2 min-h-12 w-full rounded-xl border border-forest/20 bg-white px-4";

export function OfflineAssignments({ schedules, staff, initialRows }: { schedules: Option[]; staff: Option[]; initialRows: Assignment[] }) {
  const [rows, setRows] = useState<Assignment[]>(initialRows);
  const [created, setCreated] = useState<Created | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const response = await fetch("/api/staff/offline/assignments", { cache: "no-store" });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "Daftar pembagian offline belum dapat dimuat.");
    setRows(data.assignments || []);
  }, []);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setCreated(null);
    const form = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/staff/offline/assignments", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "create", label: String(form.get("label")), scheduleId: String(form.get("scheduleId")), staffId: String(form.get("staffId")) }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Pembagian offline gagal dibuat.");
      setCreated(data); await load();
    } catch (err) { setError(err instanceof Error ? err.message : "Pembagian offline gagal dibuat."); } finally { setBusy(false); }
  }

  async function revoke(id: string) {
    if (!window.confirm("Cabut pembagian ini? Perangkat tidak dapat mengunduh atau menyinkronkan lagi.")) return;
    setError("");
    try {
      const response = await fetch("/api/staff/offline/assignments", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "revoke", id }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Pembagian offline gagal dicabut.");
      await load();
    } catch (err) { setError(err instanceof Error ? err.message : "Pembagian offline gagal dicabut."); }
  }

  const formatDate = (date: string) => new Date(`${date}T00:00:00`).toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" });

  return <section className="mt-8 space-y-6">
    <form onSubmit={create} className="rounded-2xl border border-forest/15 bg-white p-6">
      <h2 className="text-lg font-semibold">Pembagian tiket offline</h2>
      <p className="mt-2 text-sm text-stone-600">Satu pembagian = satu sesi kunjungan dan satu perangkat gate. Token ditampilkan sekali; perangkat pertama yang mengunduh mengikat pembagian ini.</p>
      <div className="mt-5 grid gap-4 sm:grid-cols-3">
        <label className="text-sm">Nama pembagian<input name="label" required minLength={2} maxLength={80} placeholder="Gate utama pagi" className={field} /></label>
        <label className="text-sm">Sesi kunjungan<select name="scheduleId" required className={field}>{schedules.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
        <label className="text-sm">Petugas gate<select name="staffId" required className={field}>{staff.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
      </div>
      <button disabled={busy || !schedules.length || !staff.length} className="mt-5 min-h-12 rounded-full bg-forest px-6 text-white">{busy ? "Membuat…" : "Buat token offline"}</button>
      {!schedules.length && <p className="mt-3 text-sm text-amber-900">Belum ada sesi aktif yang dapat dibagikan.</p>}
    </form>

    {created && <div role="status" className="rounded-2xl border border-amber-300 bg-amber-50 p-5">
      <h3 className="font-semibold text-amber-950">Token untuk {created.label}</h3>
      <p className="mt-2 text-xs text-amber-900">{formatDate(created.date)} · {created.session} WIB · petugas {created.staff}. Masukkan token ini di perangkat gate, lalu unduh daftar tiket. Token tidak dapat ditampilkan lagi.</p>
      <code className="mt-3 block break-all rounded-xl bg-white p-4 font-mono text-xs">{created.token}</code>
    </div>}

    {error && <p role="alert" className="text-sm text-red-800">{error}</p>}

    <div className="overflow-x-auto rounded-2xl border border-forest/15 bg-white p-4">
      <table className="w-full text-left text-sm">
        <thead><tr>{["Pembagian", "Sesi", "Petugas", "Perangkat", "Check-in", "Status", ""].map(label => <th key={label} className="border-b border-forest/15 p-3">{label}</th>)}</tr></thead>
        <tbody>{rows.map(row => <tr key={row.id}>
          <td className="border-b border-forest/10 p-3"><span className="block font-medium">{row.label}</span><span className="text-xs text-stone-500">berlaku s.d. {new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(new Date(row.expiresAt))}</span></td>
          <td className="whitespace-nowrap border-b border-forest/10 p-3">{formatDate(row.date)}<span className="block text-xs">{row.session} WIB</span></td>
          <td className="border-b border-forest/10 p-3">{row.staff}</td>
          <td className="border-b border-forest/10 p-3 font-mono text-xs">{row.device ?? "belum terikat"}</td>
          <td className="border-b border-forest/10 p-3">{row.events}</td>
          <td className="border-b border-forest/10 p-3">{row.revoked ? "Dicabut" : row.device ? "Terikat" : "Menunggu unduh"}</td>
          <td className="border-b border-forest/10 p-3">{!row.revoked && <button onClick={() => void revoke(row.id)} className="min-h-11 underline">Cabut</button>}</td>
        </tr>)}</tbody>
      </table>
      {!rows.length && <p className="py-8 text-sm">Belum ada pembagian offline.</p>}
    </div>
  </section>;
}
