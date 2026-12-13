"use client";

import { useCallback, useEffect, useState } from "react";
import { BarChart3, Info, Loader2, RefreshCw } from "lucide-react";
import type { Analytics, Campaign } from "./types";
import { FORMAT_LABELS } from "./labels";
import { Card, EmptyState, ErrorState, LoadingState, buttonSecondary, inputClass, labelClass } from "./shared";

function dateInput(daysAgo: number) {
  const date = new Date(Date.now() - daysAgo * 86_400_000);
  return date.toISOString().slice(0, 10);
}

function number(value: number | null) {
  if (value === null) return "—";
  return new Intl.NumberFormat("id-ID").format(value);
}

export default function AnalyticsView({ campaigns }: { campaigns: Campaign[] }) {
  const [from, setFrom] = useState(dateInput(30));
  const [to, setTo] = useState(dateInput(0));
  const [campaignId, setCampaignId] = useState("");
  const [format, setFormat] = useState("");
  const [data, setData] = useState<Analytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ from, to });
      if (campaignId) params.set("campaignId", campaignId);
      if (format) params.set("format", format);
      const res = await fetch(`/api/social-media/analytics?${params.toString()}`, { cache: "no-store" });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(payload.error || "Analytics gagal dimuat.");
      setData(payload);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Analytics gagal dimuat.");
    } finally {
      setLoading(false);
    }
  }, [from, to, campaignId, format]);

  useEffect(() => {
    const id = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(id);
  }, [load]);

  return (
    <div className="space-y-5">
      <section className="grid gap-3 rounded-2xl border border-stone-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-5">
        <div>
          <label className={labelClass} htmlFor="an-from">Dari</label>
          <input id="an-from" type="date" className={inputClass} value={from} onChange={(event) => setFrom(event.target.value)} />
        </div>
        <div>
          <label className={labelClass} htmlFor="an-to">Sampai</label>
          <input id="an-to" type="date" className={inputClass} value={to} onChange={(event) => setTo(event.target.value)} />
        </div>
        <div>
          <label className={labelClass} htmlFor="an-campaign">Campaign</label>
          <select id="an-campaign" className={inputClass} value={campaignId} onChange={(event) => setCampaignId(event.target.value)}>
            <option value="">Semua campaign</option>
            {campaigns.map((campaign) => <option key={campaign.id} value={campaign.id}>{campaign.name}</option>)}
          </select>
        </div>
        <div>
          <label className={labelClass} htmlFor="an-format">Format</label>
          <select id="an-format" className={inputClass} value={format} onChange={(event) => setFormat(event.target.value)}>
            <option value="">Semua format</option>
            {Object.entries(FORMAT_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </div>
        <div className="flex items-end">
          <button type="button" className={buttonSecondary} onClick={() => void load()} disabled={loading}>
            {loading ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <RefreshCw className="size-4" aria-hidden="true" />} Muat
          </button>
        </div>
      </section>

      {error ? (
        <ErrorState message={error} onRetry={() => void load()} />
      ) : loading ? (
        <LoadingState label="Memuat analytics…" />
      ) : !data || !data.available ? (
        <div className="space-y-4">
          <EmptyState
            title="No Data — analytics belum tersedia"
            description={data?.reason || "Belum ada metrik sah yang tersimpan. Angka 0 tidak ditampilkan sebagai data ketika sumber tidak tersedia."}
            action={<button type="button" className={buttonSecondary} onClick={() => void load()}><RefreshCw className="size-4" aria-hidden="true" /> Coba lagi</button>}
          />
          <div className="rounded-2xl border border-stone-200 bg-white p-5">
            <p className="flex items-center gap-2 text-sm font-semibold text-stone-800"><Info className="size-4 text-[#1f4d36]" aria-hidden="true" /> Adapter analytics</p>
            <p className="mt-2 text-sm leading-6 text-stone-600">
              Tabel <code className="rounded bg-stone-100 px-1">SocialMetric</code> siap menerima data dari adaptor resmi.
              Integrasi Instagram/Metricool harus memiliki kredensial sah dan endpoint yang didukung sebelum data dapat diisi.
            </p>
            <p className="mt-2 text-xs text-stone-500">Rentang diminta: {data?.range.from.slice(0, 10)} → {data?.range.to.slice(0, 10)}</p>
          </div>
        </div>
      ) : (
        <>
          <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <Card title="Followers" value={number(data.totals?.followers ?? null)} hint="Tergantung sumber metrik" />
            <Card title="Reach" value={number(data.totals?.reach ?? null)} />
            <Card title="Views" value={number(data.totals?.views ?? null)} />
            <Card title="Interactions" value={number(data.totals?.interactions ?? null)} />
            <Card title="Saves" value={number(data.totals?.saves ?? null)} />
            <Card title="Shares" value={number(data.totals?.shares ?? null)} />
          </section>
          <section className="rounded-2xl border border-stone-200 bg-white p-5 text-sm text-stone-600">
            <p className="flex items-center gap-2 font-semibold text-stone-800"><BarChart3 className="size-4 text-[#1f4d36]" aria-hidden="true" /> Sumber & sinkronisasi</p>
            <p className="mt-2">Sumber: {data.sources.join(", ") || "—"}</p>
            <p className="mt-1">Rentang: {data.range.from.slice(0, 10)} → {data.range.to.slice(0, 10)}</p>
            <p className="mt-1">Sinkron terakhir: {data.lastCapturedAt ? new Date(data.lastCapturedAt).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" }) : "—"}</p>
            <p className="mt-1">Engagement rate rata-rata: {data.totals?.engagementRate === null || data.totals?.engagementRate === undefined ? "—" : `${(data.totals.engagementRate * 100).toFixed(2)}%`}</p>
          </section>
          <section className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-2xl border border-stone-200 bg-white p-5">
              <h2 className="text-sm font-semibold text-[#1f4d36]">Per format</h2>
              <ul className="mt-3 space-y-2 text-sm">
                {data.byFormat.map((row) => (
                  <li key={row.key} className="flex justify-between gap-2 border-b border-stone-100 pb-2">
                    <span className="text-stone-600">{FORMAT_LABELS[row.key as keyof typeof FORMAT_LABELS] || row.key}</span>
                    <span className="tabular-nums text-stone-800">reach {number(row.reach)} · views {number(row.views)} · int {number(row.interactions)}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-2xl border border-stone-200 bg-white p-5">
              <h2 className="text-sm font-semibold text-[#1f4d36]">Per campaign</h2>
              <ul className="mt-3 space-y-2 text-sm">
                {data.byCampaign.map((row) => (
                  <li key={row.key} className="flex justify-between gap-2 border-b border-stone-100 pb-2">
                    <span className="text-stone-600">{campaigns.find((campaign) => campaign.id === row.key)?.name || row.key}</span>
                    <span className="tabular-nums text-stone-800">reach {number(row.reach)} · views {number(row.views)} · int {number(row.interactions)}</span>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
