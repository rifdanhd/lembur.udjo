"use client";

import { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Download, ExternalLink, Loader2, RefreshCw, Unplug } from "lucide-react";
import type { Integration, SyncLog } from "./types";
import { Badge, EmptyState, ErrorState, buttonPrimary, buttonSecondary, downloadFile, inputClass, labelClass } from "./shared";

type PreviewItem = {
  externalId: string;
  title: string;
  caption: string | null;
  plannedAt: string | null;
  statusHint: string | null;
  formatHint: string | null;
  change: "new" | "updated" | "unchanged";
  existingTitle: string | null;
};

export default function IntegrationsView({
  integrations,
  logs,
  onRefresh,
  onNotice,
  canSettings,
}: {
  integrations: Integration[];
  logs: SyncLog[];
  onRefresh: () => void;
  onNotice: (message: string) => void;
  canSettings: boolean;
}) {
  const notion = integrations.find((item) => item.provider === "NOTION");
  const metricool = integrations.find((item) => item.provider === "METRICOOL");
  const instagram = integrations.find((item) => item.provider === "INSTAGRAM");
  const igConfig = (instagram?.config || {}) as Record<string, unknown>;
  const igConnected = instagram?.status === "CONNECTED";
  const [oauthNotice, setOauthNotice] = useState("");
  const [databaseId, setDatabaseId] = useState(String(notion?.config?.notionDatabaseId || ""));
  const [fieldMap, setFieldMap] = useState<Record<string, string>>(
    (notion?.config?.notionFieldMap as Record<string, string> | undefined) || {},
  );
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [preview, setPreview] = useState<{ items: PreviewItem[]; summary: { new: number; updated: number; unchanged: number }; message: string | null } | null>(null);
  const [result, setResult] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const status = new URLSearchParams(window.location.search).get("instagram");
      if (!status) return;
      const messages: Record<string, string> = {
        connected: "Instagram berhasil terhubung dan akun @lembur.udjo telah diverifikasi.",
        error: "Koneksi Instagram gagal. Periksa pesan error pada kartu Instagram.",
        denied: "Izin Instagram dibatalkan sebelum selesai.",
        state: "Sesi OAuth tidak valid atau kedaluwarsa. Silakan coba Connect Instagram lagi.",
        "missing-code": "Meta tidak mengirim authorization code. Silakan ulangi koneksi.",
        setup: "META_APP_SECRET atau konfigurasi OAuth belum lengkap di server.",
      };
      setOauthNotice(messages[status] || "Status koneksi Instagram diperbarui.");
      window.history.replaceState({}, "", window.location.pathname);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  async function patchSettings() {
    setBusy("settings");
    setError("");
    try {
      const res = await fetch("/api/social-media/integrations", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider: "NOTION", notionDatabaseId: databaseId || null, notionFieldMap: fieldMap }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Pengaturan gagal disimpan.");
      onNotice("Pengaturan integrasi disimpan.");
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Pengaturan gagal disimpan.");
    } finally {
      setBusy("");
    }
  }

  async function runPreview() {
    setBusy("preview");
    setError("");
    setResult("");
    try {
      const res = await fetch("/api/social-media/integrations/notion/preview", { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Preview Notion gagal.");
      setPreview(data);
      if (data.message) onNotice(data.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Preview Notion gagal.");
    } finally {
      setBusy("");
    }
  }

  async function disconnectInstagram() {
    if (!window.confirm("Putuskan koneksi Instagram? Token lokal akan dihapus dan publikasi otomatis tetap nonaktif. Anda dapat menghubungkan ulang kapan saja.")) return;
    setBusy("disconnect");
    setError("");
    try {
      const res = await fetch("/api/social-media/integrations/instagram/disconnect", { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Gagal memutus koneksi Instagram.");
      setResult("Koneksi Instagram diputus. Token lokal tidak lagi dipakai.");
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memutus koneksi Instagram.");
    } finally {
      setBusy("");
    }
  }

  async function runImport() {
    if (!window.confirm("Impor perubahan di atas ke Content Calendar internal? Item baru dibuat sebagai Idea dan tidak otomatis disetujui atau dipublikasikan.")) return;
    setBusy("import");
    setError("");
    try {
      const res = await fetch("/api/social-media/integrations/notion/import", { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Import Notion gagal.");
      setResult(`Import selesai: ${data.created} baru, ${data.updated} diperbarui, ${data.skipped} tanpa perubahan.`);
      setPreview(null);
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Import Notion gagal.");
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="space-y-6">
      {error && <ErrorState message={error} />}
      {result && <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{result}</p>}
      {oauthNotice && <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{oauthNotice}</p>}

      <section className="grid gap-4 lg:grid-cols-3">
        {[instagram, metricool, notion].filter(Boolean).map((integration) => (
          <article key={integration!.provider} className="rounded-2xl border border-stone-200 bg-white p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-[#1f4d36]">{integration!.label}</h2>
              <Badge value={integration!.status} />
            </div>
            <p className="mt-2 text-xs text-stone-500">
              {integration!.configured ? "Kredensial server terdeteksi." : "Belum dikonfigurasi."}
            </p>
            {integration!.accountUrl && (
              <a href={integration!.accountUrl} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[#1f4d36] underline underline-offset-2">
                {integration!.accountHandle || "Buka"} <ExternalLink className="size-3" aria-hidden="true" />
              </a>
            )}
            <ul className="mt-3 space-y-1.5 text-xs leading-5 text-stone-600">
              {integration!.notes.map((note) => <li key={note}>• {note}</li>)}
            </ul>
            <div className="mt-3 rounded-lg bg-[#f2f5f2] px-3 py-2">
              <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-stone-500">Env vars</p>
              <p className="mt-1 break-words font-mono text-[11px] text-stone-700">{integration!.requiredEnv.join(", ")}</p>
            </div>
            {integration!.lastSyncAt && <p className="mt-2 text-[11px] text-stone-500">Sinkron terakhir: {new Date(integration!.lastSyncAt).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })}</p>}
            {integration!.lastError && <p className="mt-2 text-[11px] text-rose-600">Error: {integration!.lastError}</p>}
            {integration!.provider === "INSTAGRAM" && (
              <div className="mt-4 space-y-3 border-t border-stone-100 pt-4">
                {igConnected ? (
                  <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-[11px]">
                    <div><dt className="text-stone-500">Username</dt><dd className="font-semibold text-stone-800">{igConfig.instagramUsername ? `@${String(igConfig.instagramUsername)}` : "—"}</dd></div>
                    <div><dt className="text-stone-500">Account ID</dt><dd className="break-all font-mono text-stone-800">{igConfig.instagramUserId ? String(igConfig.instagramUserId) : "—"}</dd></div>
                    <div><dt className="text-stone-500">Tipe token</dt><dd className="font-semibold text-stone-800">{igConfig.tokenType ? String(igConfig.tokenType) : "—"}</dd></div>
                    <div><dt className="text-stone-500">Terhubung</dt><dd className="font-semibold text-stone-800">{igConfig.connectedAt ? new Date(String(igConfig.connectedAt)).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" }) : "—"}</dd></div>
                    <div className="col-span-2"><dt className="text-stone-500">Izin</dt><dd className="break-words text-stone-700">{Array.isArray(igConfig.scopes) && igConfig.scopes.length ? igConfig.scopes.join(", ") : "—"}</dd></div>
                    <div className="col-span-2"><dt className="text-stone-500">Token kedaluwarsa</dt><dd className="text-stone-700">{igConfig.tokenExpiresAt ? new Date(String(igConfig.tokenExpiresAt)).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" }) : "Tidak dilaporkan"}</dd></div>
                  </dl>
                ) : (
                  <p className="text-xs leading-5 text-stone-600">Belum terhubung. Klik Connect untuk login resmi Meta dan verifikasi @lembur.udjo.</p>
                )}
                <div className="flex flex-wrap gap-2">
                  {canSettings && (
                    <form action="/api/social-media/integrations/instagram/connect" method="GET">
                      <button type="submit" className={buttonPrimary}>
                        {igConnected ? "Reconnect" : "Connect Instagram"}
                      </button>
                    </form>
                  )}
                  {canSettings && igConnected && (
                    <button type="button" className={buttonSecondary} onClick={disconnectInstagram} disabled={Boolean(busy)}>
                      {busy === "disconnect" ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Unplug className="size-4" aria-hidden="true" />} Disconnect
                    </button>
                  )}
                </div>
              </div>
            )}
          </article>
        ))}
      </section>

      <section className="rounded-2xl border border-stone-200 bg-white p-5">
        <h2 className="text-base font-semibold text-[#1f4d36]">Notion import terkontrol</h2>
        <p className="mt-1 text-sm leading-6 text-stone-600">
          Preview selalu dijalankan sebelum import. Duplikat dicegah dengan <code className="rounded bg-stone-100 px-1">externalId</code> (Notion page ID). Import tidak mengubah approval atau publikasi.
        </p>
        {!notion?.configured ? (
          <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            <p className="flex items-center gap-2 font-semibold"><AlertCircle className="size-4" aria-hidden="true" /> Needs Setup</p>
            <p className="mt-1">Tambahkan <code>NOTION_TOKEN</code> dan <code>NOTION_DATABASE_ID</code> di server. Content Calendar internal tetap berfungsi penuh tanpa Notion.</p>
          </div>
        ) : (
          <>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div>
                <label className={labelClass} htmlFor="notion-db">Database ID (opsional, override env)</label>
                <input id="notion-db" className={inputClass} value={databaseId} onChange={(event) => setDatabaseId(event.target.value)} placeholder="Dari URL database Notion" disabled={!canSettings} />
              </div>
              {(["title", "date", "caption", "status", "format"] as const).map((field) => (
                <div key={field}>
                  <label className={labelClass} htmlFor={`notion-map-${field}`}>Nama properti {field}</label>
                  <input id={`notion-map-${field}`} className={inputClass} value={fieldMap[field] || ""} onChange={(event) => setFieldMap((current) => ({ ...current, [field]: event.target.value }))} placeholder="Kosongkan untuk deteksi otomatis" disabled={!canSettings} />
                </div>
              ))}
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {canSettings && (
                <button type="button" className={buttonSecondary} onClick={patchSettings} disabled={Boolean(busy)}>
                  {busy === "settings" && <Loader2 className="size-4 animate-spin" aria-hidden="true" />} Simpan mapping
                </button>
              )}
              <button type="button" className={buttonPrimary} onClick={runPreview} disabled={Boolean(busy) || !notion.configured}>
                {busy === "preview" ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <RefreshCw className="size-4" aria-hidden="true" />} Preview perubahan
              </button>
              {preview && preview.items.some((item) => item.change !== "unchanged") && (
                <button type="button" className={buttonPrimary} onClick={runImport} disabled={Boolean(busy)}>
                  {busy === "import" && <Loader2 className="size-4 animate-spin" aria-hidden="true" />} Import {preview.summary.new + preview.summary.updated} perubahan
                </button>
              )}
            </div>
          </>
        )}
        {preview && (
          <div className="mt-5 overflow-x-auto">
            <p className="mb-2 text-xs font-semibold text-stone-600">
              Preview: {preview.summary.new} baru · {preview.summary.updated} diperbarui · {preview.summary.unchanged} tanpa perubahan
            </p>
            {preview.items.length === 0 ? (
              <EmptyState title="Tidak ada halaman Notion" description={preview.message || "Database tidak mengembalikan halaman."} />
            ) : (
              <table className="w-full min-w-[640px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-stone-200 text-[10px] uppercase tracking-[0.12em] text-stone-500">
                    <th className="py-2 pr-3">Judul</th>
                    <th className="py-2 pr-3">Rencana</th>
                    <th className="py-2 pr-3">Perubahan</th>
                    <th className="py-2">External ID</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.items.map((item) => (
                    <tr key={item.externalId} className="border-b border-stone-100">
                      <td className="py-2 pr-3 font-medium text-stone-800">{item.title}{item.existingTitle && item.change === "updated" && <span className="ml-2 text-xs text-stone-400">(dari: {item.existingTitle})</span>}</td>
                      <td className="py-2 pr-3 text-stone-600">{item.plannedAt ? new Date(item.plannedAt).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" }) : "—"}</td>
                      <td className="py-2 pr-3"><Badge value={item.change === "new" ? "READY" : item.change === "updated" ? "REVIEW" : "NONE"} label={item.change === "new" ? "Baru" : item.change === "updated" ? "Berubah" : "Sama"} /></td>
                      <td className="py-2 font-mono text-[11px] text-stone-500">{item.externalId.slice(0, 8)}…</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-stone-200 bg-white p-5">
        <h2 className="text-base font-semibold text-[#1f4d36]">Metricool handoff</h2>
        <p className="mt-1 text-sm leading-6 text-stone-600">
          {metricool?.notes[1] || "Auto-publishing tidak aktif. Gunakan export dan penjadwalan manual."}
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" className={buttonSecondary} onClick={() => downloadFile("/api/social-media/integrations/metricool/export?format=csv")}><Download className="size-4" aria-hidden="true" /> Export CSV</button>
          <button type="button" className={buttonSecondary} onClick={() => downloadFile("/api/social-media/integrations/metricool/export?format=json")}><Download className="size-4" aria-hidden="true" /> Export JSON</button>
          <a className={buttonPrimary} href="https://app.metricool.com/" target="_blank" rel="noopener noreferrer">Open in Metricool <ExternalLink className="size-4" aria-hidden="true" /></a>
        </div>
      </section>

      <section className="rounded-2xl border border-stone-200 bg-white p-5">
        <h2 className="text-base font-semibold text-[#1f4d36]">Riwayat sinkronisasi</h2>
        {logs.length === 0 ? (
          <p className="mt-3 text-sm text-stone-500">Belum ada sinkronisasi.</p>
        ) : (
          <ul className="mt-3 divide-y divide-stone-100 text-sm">
            {logs.map((log) => (
              <li key={log.id} className="flex flex-wrap items-center gap-2 py-2.5">
                <CheckCircle2 className="size-4 text-emerald-600" aria-hidden="true" />
                <span className="font-semibold text-stone-700">{log.provider}</span>
                <span className="text-xs text-stone-500">{log.direction}</span>
                <span className="text-xs text-stone-500">{new Date(log.startedAt).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })}</span>
                <span className="ml-auto text-xs text-stone-600">+{log.created} · ~{log.updated} · ={log.skipped}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
