"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  BarChart3,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  FileText,
  LayoutDashboard,
  Library,
  Loader2,
  LogOut,
  Plus,
  RefreshCw,
  Search,
  Send,
  Settings2,
  Sparkles,
  X,
} from "lucide-react";
import {
  SOCIAL_TARGET_HANDLE,
  SOCIAL_TARGET_URL,
  VIEW_LABELS,
  type ContentView,
} from "./labels";
import type { Campaign, Content, Integration, Member, Overview, SyncLog, Tag } from "./types";
import {
  Badge,
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  StatusRow,
  buttonPrimary,
  buttonSecondary,
  downloadFile,
  formatFormat,
  formatPillar,
  inputClass,
} from "./shared";
import ContentEditor from "./ContentEditor";
import IntegrationsView from "./IntegrationsView";
import AnalyticsView from "./AnalyticsView";
import { jakartaDateKey } from "@/lib/social-media/timezone";

type AppData = {
  overview: Overview;
  items: Content[];
  campaigns: Campaign[];
  tags: Tag[];
  members: Member[];
  integrations: Integration[];
  logs: SyncLog[];
};

const NAV_ICONS: Record<ContentView, typeof LayoutDashboard> = {
  overview: LayoutDashboard,
  calendar: CalendarDays,
  library: Library,
  brief: FileText,
  review: CheckCircle2,
  scheduled: Send,
  analytics: BarChart3,
  integrations: Settings2,
};

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { cache: "no-store" });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Permintaan gagal.");
  return data as T;
}

function formatDate(iso: string | null, withTime = true) {
  if (!iso) return "Belum dijadwalkan";
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
    timeZone: "Asia/Jakarta",
  }).format(new Date(iso));
}

function monthLabel(year: number, month: number) {
  return new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric", timeZone: "Asia/Jakarta" }).format(
    new Date(Date.UTC(year, month, 1, 12)),
  );
}

function monthCells(year: number, month: number) {
  const first = new Date(Date.UTC(year, month, 1));
  const startOffset = (first.getUTCDay() + 6) % 7;
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const cells: Array<{ key: string; day: number | null }> = [];
  for (let index = 0; index < startOffset; index += 1) cells.push({ key: `pad-${index}`, day: null });
  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push({ key: `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`, day });
  }
  while (cells.length % 7 !== 0) cells.push({ key: `tail-${cells.length}`, day: null });
  return cells;
}

export default function SocialMediaApp({
  view,
  user,
}: {
  view: ContentView;
  user: { name: string; role: string; roleLabel: string };
}) {
  const router = useRouter();
  const [data, setData] = useState<AppData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [editor, setEditor] = useState<{ content: Content | null } | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [kindFilter, setKindFilter] = useState("");
  const today = new Date();
  const [cursor, setCursor] = useState({ year: Number(jakartaDateKey(today).slice(0, 4)), month: Number(jakartaDateKey(today).slice(5, 7)) - 1 });
  const [calendarMode, setCalendarMode] = useState<"month" | "week" | "list">("month");
  const [refreshing, setRefreshing] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const requestId = useRef(0);

  const load = useCallback(async () => {
    const id = ++requestId.current;
    setRefreshing(true);
    setError("");
    try {
      const [overview, content, campaigns, tags, members, integrations] = await Promise.all([
        getJson<Overview>("/api/social-media/overview"),
        getJson<{ items: Content[] }>("/api/social-media/content?take=200&order=plannedAt"),
        getJson<{ campaigns: Campaign[] }>("/api/social-media/campaigns"),
        getJson<{ tags: Tag[] }>("/api/social-media/tags"),
        getJson<{ members: Member[] }>("/api/social-media/members"),
        getJson<{ integrations: Integration[]; logs: SyncLog[] }>("/api/social-media/integrations"),
      ]);
      if (id !== requestId.current) return;
      setData({
        overview,
        items: content.items,
        campaigns: campaigns.campaigns,
        tags: tags.tags,
        members: members.members,
        integrations: integrations.integrations,
        logs: integrations.logs,
      });
    } catch (err) {
      if (id !== requestId.current) return;
      setError(err instanceof Error ? err.message : "Data konten belum berhasil dimuat.");
      if (err instanceof Error && /sesi/i.test(err.message)) router.push("/admin/social-media/login");
    } finally {
      if (id === requestId.current) setLoading(false);
      if (id === requestId.current) setRefreshing(false);
    }
  }, [router]);

  useEffect(() => {
    const id = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(id);
  }, [load]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 5000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const filtered = useMemo(() => {
    const items = data?.items || [];
    return items.filter((item) => {
      if (statusFilter && item.status !== statusFilter && item.approvalStatus !== statusFilter) return false;
      if (kindFilter && item.kind !== kindFilter) return false;
      if (search) {
        const haystack = `${item.title} ${item.caption || ""} ${item.tags.map((tag) => tag.name).join(" ")}`.toLowerCase();
        if (!haystack.includes(search.toLowerCase())) return false;
      }
      return true;
    });
  }, [data, statusFilter, kindFilter, search]);

  const byDay = useMemo(() => {
    const map = new Map<string, Content[]>();
    for (const item of filtered) {
      if (!item.plannedAt) continue;
      const key = jakartaDateKey(item.plannedAt);
      const list = map.get(key) || [];
      list.push(item);
      map.set(key, list);
    }
    return map;
  }, [filtered]);

  function saved(message: string) {
    setEditor(null);
    setNotice(message);
    void load();
  }

  async function logout() {
    setLoggingOut(true);
    try {
      await fetch("/api/staff/session", { method: "DELETE" });
    } finally {
      router.push("/admin/social-media/login");
      router.refresh();
    }
  }

  function shiftMonth(delta: number) {
    setCursor((current) => {
      const date = new Date(Date.UTC(current.year, current.month + delta, 1));
      return { year: date.getUTCFullYear(), month: date.getUTCMonth() };
    });
  }

  const pending = filtered.filter((item) => item.status === "REVIEW" || item.approvalStatus === "PENDING");
  const scheduled = filtered.filter((item) => item.status === "SCHEDULED" || item.publicationStatus === "SCHEDULED_EXTERNALLY");
  const editorial = filtered.filter((item) => item.kind === "EDITORIAL");

  function openNew(kind: "SOCIAL" | "EDITORIAL") {
    setNewKind(kind);
    setEditor({ content: null });
  }
  const [newKind, setNewKind] = useState<"SOCIAL" | "EDITORIAL">("SOCIAL");

  return (
    <div className="min-h-screen bg-[#f2f5f2] text-stone-900">
      <div className="mx-auto flex max-w-[1500px] flex-col lg:flex-row">
        <aside className="lg:sticky lg:top-0 lg:h-screen lg:w-72 lg:shrink-0 lg:border-r lg:border-stone-200 lg:bg-white">
          <div className="flex items-center gap-3 px-5 py-5">
            <span className="flex size-11 items-center justify-center rounded-2xl bg-[#d4e0d7] text-[#1f4d36]">
              <Sparkles className="size-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm font-semibold text-[#1f4d36]">LUP Content</p>
              <p className="text-[10px] uppercase tracking-[0.18em] text-stone-500">Digital Command Center</p>
            </div>
          </div>
          <nav aria-label="Menu social media" className="px-3 pb-4">
            <ul className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 lg:grid-cols-1">
              {(Object.keys(VIEW_LABELS) as ContentView[]).map((item) => {
                const Icon = NAV_ICONS[item];
                const active = view === item;
                return (
                  <li key={item}>
                    <Link
                      href={item === "overview" ? "/admin/social-media" : `/admin/social-media/${item}`}
                      aria-current={active ? "page" : undefined}
                      className={`flex min-h-11 items-center gap-2.5 rounded-xl px-3 text-sm font-medium transition ${active ? "bg-[#1f4d36] text-white" : "text-stone-700 hover:bg-[#d4e0d7]/60"}`}
                    >
                      <Icon className="size-4 shrink-0" aria-hidden="true" />
                      <span className="truncate">{VIEW_LABELS[item]}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
          <div className="border-t border-stone-200 px-5 py-4">
            <p className="text-xs font-semibold text-stone-800">{user.name}</p>
            <p className="mt-0.5 text-[11px] text-stone-500">{user.roleLabel}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Link href="/admin" className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-2.5 text-xs font-semibold text-stone-600">
                <ArrowLeft className="size-3.5" aria-hidden="true" /> Admin
              </Link>
              <button type="button" onClick={logout} disabled={loggingOut} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-2.5 text-xs font-semibold text-stone-600">
                <LogOut className="size-3.5" aria-hidden="true" /> Keluar
              </button>
            </div>
          </div>
        </aside>

        <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <header className="mb-6 flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-stone-500">Lembur Udjo Parahyangan</p>
              <h1 className="mt-1 text-2xl font-semibold text-[#1f4d36] sm:text-3xl">{VIEW_LABELS[view]}</h1>
              <p className="mt-1 text-sm text-stone-600">
                Target akun <a className="font-semibold underline underline-offset-2" href={SOCIAL_TARGET_URL} target="_blank" rel="noopener noreferrer">{SOCIAL_TARGET_HANDLE}</a> · zona waktu Asia/Jakarta
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => void load()} disabled={refreshing} className={buttonSecondary}>
                {refreshing ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <RefreshCw className="size-4" aria-hidden="true" />}
                Muat ulang
              </button>
              <button type="button" onClick={() => openNew("SOCIAL")} className={buttonPrimary}>
                <Plus className="size-4" aria-hidden="true" /> Buat konten
              </button>
            </div>
          </header>

          {notice && (
            <div role="status" className="mb-5 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
              <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span className="flex-1">{notice}</span>
              <button type="button" onClick={() => setNotice("")} aria-label="Tutup notifikasi"><X className="size-4" aria-hidden="true" /></button>
            </div>
          )}

          {loading ? (
            <LoadingState />
          ) : error ? (
            <ErrorState message={error} onRetry={() => void load()} />
          ) : !data ? (
            <ErrorState message="Data kosong." onRetry={() => void load()} />
          ) : view === "overview" ? (
            <OverviewSection data={data} onOpen={(content) => setEditor({ content })} onNew={openNew} />
          ) : view === "integrations" ? (
            <IntegrationsView
              integrations={data.integrations}
              logs={data.logs}
              onRefresh={() => void load()}
              onNotice={setNotice}
              canSettings={user.role === "ADMIN"}
            />
          ) : view === "analytics" ? (
            <AnalyticsView campaigns={data.campaigns} />
          ) : (
            <>
              <section className="mb-5 grid gap-3 rounded-2xl border border-stone-200 bg-white p-4 sm:grid-cols-[1fr_180px_180px]">
                <label className="relative block">
                  <span className="sr-only">Cari konten</span>
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-stone-400" aria-hidden="true" />
                  <input className={`${inputClass} pl-9`} value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cari judul, caption, tag…" />
                </label>
                <select aria-label="Filter status" className={inputClass} value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
                  <option value="">Semua status</option>
                  <option value="IDEA">Idea</option>
                  <option value="SCRIPT">Script</option>
                  <option value="DESIGN">Design</option>
                  <option value="REVIEW">Review</option>
                  <option value="READY">Ready</option>
                  <option value="SCHEDULED">Scheduled</option>
                  <option value="PUBLISHED">Published</option>
                  <option value="REJECTED">Rejected</option>
                  <option value="NEEDS_REVISION">Needs Revision</option>
                  <option value="APPROVED">Approved</option>
                  <option value="PENDING">Menunggu review</option>
                </select>
                <select aria-label="Filter jenis" className={inputClass} value={kindFilter} onChange={(event) => setKindFilter(event.target.value)}>
                  <option value="">Semua jenis</option>
                  <option value="SOCIAL">Konten sosial</option>
                  <option value="EDITORIAL">Editorial</option>
                </select>
              </section>

              {view === "calendar" && (
                <CalendarSection
                  mode={calendarMode}
                  setMode={setCalendarMode}
                  cursor={cursor}
                  shiftMonth={shiftMonth}
                  byDay={byDay}
                  items={filtered}
                  onOpen={(content) => setEditor({ content })}
                  onNew={() => openNew("SOCIAL")}
                />
              )}

              {view === "library" && (
                <LibrarySection
                  items={editorial}
                  onOpen={(content) => setEditor({ content })}
                  onNew={() => openNew("EDITORIAL")}
                />
              )}

              {view === "brief" && (
                <BriefSection items={filtered} onOpen={(content) => setEditor({ content })} />
              )}

              {view === "review" && (
                <ReviewSection items={pending} onOpen={(content) => setEditor({ content })} />
              )}

              {view === "scheduled" && (
                <ScheduledSection items={scheduled} onOpen={(content) => setEditor({ content })} />
              )}
            </>
          )}
        </main>
      </div>

      {editor && (
        <ContentEditor
          content={editor.content}
          campaigns={data?.campaigns || []}
          members={data?.members || []}
          defaultKind={newKind}
          onClose={() => setEditor(null)}
          onSaved={saved}
        />
      )}
    </div>
  );
}

function OverviewSection({ data, onOpen, onNew }: { data: AppData; onOpen: (content: Content) => void; onNew: (kind: "SOCIAL" | "EDITORIAL") => void }) {
  const { counts, integrations, upcoming } = data.overview;
  return (
    <div className="space-y-6">
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <Card title="Konten bulan ini" value={counts.thisMonth} hint="Berdasarkan rencana tayang Asia/Jakarta" />
        <Card title="Menunggu review" value={counts.pendingReview} hint="Perlu keputusan reviewer" />
        <Card title="Approved" value={counts.approved} hint="Lolos approval" />
        <Card title="Terjadwal" value={counts.scheduled} hint="Termasuk scheduled externally" />
        <Card title="Published bulan ini" value={counts.publishedThisMonth} hint="Ditandai Published di sistem" />
        <Card title="Editorial library" value={counts.editorial} hint="Konten reusable" />
      </section>

      <section className="rounded-2xl border border-stone-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-[#1f4d36]">Status integrasi</h2>
          <Link href="/admin/social-media/integrations" className="text-xs font-semibold text-[#1f4d36] underline underline-offset-2">Kelola integrasi</Link>
        </div>
        <div className="mt-4 grid gap-3 md:grid-cols-3">
          {integrations.map((integration) => (
            <div key={integration.provider} className="rounded-xl border border-stone-200 bg-[#f2f5f2] p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="font-semibold text-stone-800">{integration.label}</p>
                <Badge value={integration.status} />
              </div>
              <p className="mt-2 text-xs leading-5 text-stone-600">
                {integration.status === "CONNECTED"
                  ? "Terhubung dan tersinkron."
                  : integration.configured
                    ? "Kredensial terdeteksi, belum diverifikasi penuh."
                    : "Belum terhubung. Modul lain tetap berfungsi."}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-stone-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-[#1f4d36]">Jadwal terdekat</h2>
          <div className="flex gap-2">
            <button type="button" className={buttonSecondary} onClick={() => onNew("EDITORIAL")}><Plus className="size-4" aria-hidden="true" /> Editorial</button>
            <button type="button" className={buttonPrimary} onClick={() => onNew("SOCIAL")}><Plus className="size-4" aria-hidden="true" /> Konten</button>
          </div>
        </div>
        {upcoming.length === 0 ? (
          <div className="mt-4">
            <EmptyState title="Belum ada jadwal mendatang" description="Buat konten pertama atau impor dari Notion untuk mulai mengisi kalender." />
          </div>
        ) : (
          <ul className="mt-4 divide-y divide-stone-100">
            {upcoming.map((item) => (
              <li key={item.id}>
                <button type="button" onClick={() => onOpen(item)} className="flex w-full flex-wrap items-center gap-3 py-3 text-left hover:bg-[#f2f5f2]">
                  <span className="w-36 shrink-0 text-xs font-semibold text-stone-500">{formatDate(item.plannedAt)}</span>
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold text-stone-800">{item.title}</span>
                  <span className="text-xs text-stone-500">{formatFormat(item.format)}</span>
                  <StatusRow content={item} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function CalendarSection({
  mode,
  setMode,
  cursor,
  shiftMonth,
  byDay,
  items,
  onOpen,
  onNew,
}: {
  mode: "month" | "week" | "list";
  setMode: (mode: "month" | "week" | "list") => void;
  cursor: { year: number; month: number };
  shiftMonth: (delta: number) => void;
  byDay: Map<string, Content[]>;
  items: Content[];
  onOpen: (content: Content) => void;
  onNew: () => void;
}) {
  const cells = useMemo(() => monthCells(cursor.year, cursor.month), [cursor]);
  const todayKey = jakartaDateKey();
  return (
    <section className="rounded-2xl border border-stone-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 p-4">
        <div className="flex items-center gap-2">
          {mode !== "list" && (
            <>
              <button type="button" aria-label="Bulan sebelumnya" className={buttonSecondary} onClick={() => shiftMonth(-1)}><ChevronLeft className="size-4" aria-hidden="true" /></button>
              <p className="min-w-44 text-center text-sm font-semibold capitalize text-stone-800">{monthLabel(cursor.year, cursor.month)}</p>
              <button type="button" aria-label="Bulan berikutnya" className={buttonSecondary} onClick={() => shiftMonth(1)}><ChevronRight className="size-4" aria-hidden="true" /></button>
            </>
          )}
        </div>
        <div className="flex gap-1 rounded-xl border border-stone-200 bg-[#f2f5f2] p-1" role="group" aria-label="Tampilan kalender">
          {(["month", "week", "list"] as const).map((item) => (
            <button key={item} type="button" onClick={() => setMode(item)} aria-pressed={mode === item} className={`min-h-9 rounded-lg px-3 text-xs font-semibold capitalize ${mode === item ? "bg-[#1f4d36] text-white" : "text-stone-600"}`}>
              {item === "month" ? "Bulan" : item === "week" ? "Minggu" : "Daftar"}
            </button>
          ))}
        </div>
        <button type="button" className={buttonPrimary} onClick={onNew}><Plus className="size-4" aria-hidden="true" /> Konten</button>
      </div>
      {mode === "month" && (
        <div className="overflow-x-auto p-4">
          <div className="min-w-[720px]">
            <div className="grid grid-cols-7 gap-2 pb-2 text-center text-[10px] font-semibold uppercase tracking-[0.12em] text-stone-500">
              {["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"].map((day) => <div key={day}>{day}</div>)}
            </div>
            <div className="grid grid-cols-7 gap-2">
              {cells.map((cell) => (
                <div key={cell.key} className={`min-h-28 rounded-xl border p-2 ${cell.day ? "border-stone-200 bg-white" : "border-transparent bg-[#f2f5f2]/60"} ${cell.key === todayKey ? "ring-2 ring-[#1f4d36]/30" : ""}`}>
                  {cell.day && (
                    <>
                      <p className="text-xs font-semibold text-stone-400">{cell.day}</p>
                      <ul className="mt-1 space-y-1">
                        {(byDay.get(cell.key) || []).slice(0, 3).map((item) => (
                          <li key={item.id}>
                            <button type="button" onClick={() => onOpen(item)} className="w-full truncate rounded-md bg-[#d4e0d7]/70 px-1.5 py-1 text-left text-[11px] font-medium text-[#1f4d36] hover:bg-[#d4e0d7]">
                              {item.title}
                            </button>
                          </li>
                        ))}
                        {(byDay.get(cell.key) || []).length > 3 && (
                          <li className="text-[10px] text-stone-500">+{((byDay.get(cell.key) || []).length - 3)} lagi</li>
                        )}
                      </ul>
                    </>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
      {mode === "week" && (
        <div className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
          {cells.filter((cell) => cell.day).slice(0, 7).map((cell) => (
            <div key={cell.key} className="min-h-32 rounded-xl border border-stone-200 p-3">
              <p className="text-xs font-semibold text-stone-500">{cell.key}</p>
              <ul className="mt-2 space-y-1.5">
                {(byDay.get(cell.key) || []).map((item) => (
                  <li key={item.id}>
                    <button type="button" onClick={() => onOpen(item)} className="w-full rounded-lg border border-stone-200 bg-[#f2f5f2] p-1.5 text-left text-[11px] font-medium text-stone-700">
                      <span className="block truncate">{item.title}</span>
                      <span className="mt-0.5 block text-[10px] text-stone-500">{formatFormat(item.format)}</span>
                    </button>
                  </li>
                ))}
                {(byDay.get(cell.key) || []).length === 0 && <li className="text-[11px] text-stone-400">Kosong</li>}
              </ul>
            </div>
          ))}
        </div>
      )}
      {mode === "list" && (
        <ul className="divide-y divide-stone-100">
          {items.length === 0 && <li className="p-6"><EmptyState title="Belum ada konten" description="Konten yang dibuat akan tampil di sini." /></li>}
          {items.map((item) => (
            <li key={item.id}>
              <button type="button" onClick={() => onOpen(item)} className="flex w-full flex-wrap items-center gap-3 px-4 py-3 text-left hover:bg-[#f2f5f2]">
                <span className="w-40 shrink-0 text-xs font-semibold text-stone-500">{formatDate(item.plannedAt)}</span>
                <span className="min-w-0 flex-1 truncate text-sm font-semibold text-stone-800">{item.title}</span>
                <span className="text-xs text-stone-500">{formatPillar(item.pillar)}</span>
                <StatusRow content={item} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function LibrarySection({ items, onOpen, onNew }: { items: Content[]; onOpen: (content: Content) => void; onNew: () => void }) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-stone-600">Konten editorial reusable: sejarah, budaya, kawasan, dan pengalaman. Tampil di website publik setelah disetujui dan ditandai publik.</p>
        <button type="button" className={buttonPrimary} onClick={onNew}><Plus className="size-4" aria-hidden="true" /> Editorial baru</button>
      </div>
      {items.length === 0 ? (
        <EmptyState title="Library masih kosong" description="Tambahkan topik seperti sejarah angklung, Angklung Buhun, Daeng Soetigna, UNESCO 2010, atau Angklung Journey." action={<button className={buttonPrimary} onClick={onNew}><Plus className="size-4" aria-hidden="true" /> Buat editorial</button>} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {items.map((item) => (
            <article key={item.id} className="flex flex-col rounded-2xl border border-stone-200 bg-white p-4">
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-base font-semibold leading-snug text-stone-800">{item.title}</h3>
                <Badge value={item.status} />
              </div>
              <p className="mt-2 line-clamp-3 text-sm leading-6 text-stone-600">{item.caption || item.brief || "Belum ada ringkasan."}</p>
              <div className="mt-3 flex flex-wrap gap-1">
                {item.tags.slice(0, 5).map((tag) => <span key={tag.id} className="rounded-full bg-[#d4e0d7] px-2 py-0.5 text-[10px] font-semibold text-[#1f4d36]">#{tag.name}</span>)}
              </div>
              {item.slides.length > 0 && (
                <div className="mt-3 rounded-xl border border-stone-200 bg-[#f2f5f2] p-2">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-stone-500">Preview carousel · {item.slides.length} slide</p>
                  <p className="mt-1 truncate text-xs text-stone-700">{item.slides[0]?.headline || item.slides[0]?.body || "Slide tanpa teks"}</p>
                </div>
              )}
              <div className="mt-auto flex items-center justify-between pt-4">
                <span className="text-[11px] text-stone-500">{item.isPublic ? "Tampil publik (jika approved)" : "Internal"}</span>
                <button type="button" className={buttonSecondary} onClick={() => onOpen(item)}>Kelola</button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

function BriefSection({ items, onOpen }: { items: Content[]; onOpen: (content: Content) => void }) {
  return (
    <div className="space-y-4">
      {items.length === 0 ? (
        <EmptyState title="Belum ada creative brief" description="Buat konten lalu isi creative brief dan slide carousel untuk tim desain." />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {items.map((item) => (
            <article key={item.id} className="rounded-2xl border border-stone-200 bg-white p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="font-semibold text-stone-800">{item.title}</h3>
                  <p className="mt-1 text-xs text-stone-500">{formatFormat(item.format)} · {formatPillar(item.pillar)} · {item.slides.length} slide</p>
                </div>
                <StatusRow content={item} />
              </div>
              <p className="mt-3 line-clamp-4 whitespace-pre-line text-sm leading-6 text-stone-600">{item.brief || "Creative brief belum diisi."}</p>
              <div className="mt-3 flex items-center justify-between">
                <span className="text-[11px] text-stone-500">{item.owner?.name || item.owner?.email || "PIC belum ditentukan"}</span>
                <button type="button" className={buttonSecondary} onClick={() => onOpen(item)}>Buka brief</button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

function ReviewSection({ items, onOpen }: { items: Content[]; onOpen: (content: Content) => void }) {
  return (
    <div className="space-y-4">
      {items.length === 0 ? (
        <EmptyState title="Tidak ada konten menunggu review" description="Konten yang dikirim untuk review akan muncul di sini. Reviewer dapat menyetujui atau meminta revisi." />
      ) : (
        <ul className="space-y-3">
          {items.map((item) => (
            <li key={item.id} className="rounded-2xl border border-amber-200 bg-white p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="font-semibold text-stone-800">{item.title}</h3>
                  <p className="mt-1 text-xs text-stone-500">Rencana tayang: {formatDate(item.plannedAt)} · {formatFormat(item.format)}</p>
                  <div className="mt-2"><StatusRow content={item} /></div>
                </div>
                <button type="button" className={buttonPrimary} onClick={() => onOpen(item)}>Review</button>
              </div>
              {item.caption && <p className="mt-3 line-clamp-3 text-sm leading-6 text-stone-600">{item.caption}</p>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ScheduledSection({ items, onOpen }: { items: Content[]; onOpen: (content: Content) => void }) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-stone-200 bg-white p-4">
        <div>
          <p className="text-sm font-semibold text-stone-800">Handoff publikasi</p>
          <p className="mt-1 text-xs leading-5 text-stone-600">Website tidak memposting otomatis. Ekspor jadwal, buka Metricool, lalu tandai Scheduled Externally setelah dijadwalkan.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={buttonSecondary} onClick={() => downloadFile("/api/social-media/integrations/metricool/export?format=csv")}>Export CSV</button>
          <button type="button" className={buttonSecondary} onClick={() => downloadFile("/api/social-media/integrations/metricool/export?format=json")}>Export JSON</button>
          <a className={buttonPrimary} href="https://app.metricool.com/" target="_blank" rel="noopener noreferrer">Open in Metricool <ExternalLink className="size-4" aria-hidden="true" /></a>
        </div>
      </div>
      {items.length === 0 ? (
        <EmptyState title="Belum ada konten terjadwal" description="Setujui konten lalu jadwalkan. Gunakan handoff Metricool untuk publikasi manual." />
      ) : (
        <ul className="space-y-3">
          {items.map((item) => (
            <li key={item.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-stone-200 bg-white p-4">
              <Clock className="size-4 shrink-0 text-stone-400" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold text-stone-800">{item.title}</p>
                <p className="mt-0.5 text-xs text-stone-500">{formatDate(item.plannedAt)} · {formatFormat(item.format)}</p>
              </div>
              <StatusRow content={item} />
              {item.publishedUrl && (
                <a href={item.publishedUrl} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold text-[#1f4d36] underline underline-offset-2">Hasil publikasi</a>
              )}
              <button type="button" className={buttonSecondary} onClick={() => onOpen(item)}>Kelola</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
