"use client";

import { useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ExternalLink,
  Loader2,
  Plus,
  Save,
  Trash2,
  X,
} from "lucide-react";
import {
  BUTTON_LABELS,
  FORMAT_LABELS,
  OBJECTIVE_LABELS,
  PILLAR_LABELS,
  PLATFORM_LABELS,
} from "./labels";
import type { Asset, Campaign, Content, Member, Slide } from "./types";
import { Badge, ErrorState, buttonDanger, buttonPrimary, buttonSecondary, inputClass, labelClass } from "./shared";
import { allowedActions, type WorkflowAction } from "@/lib/social-media/workflow";
import { toJakartaInput } from "@/lib/social-media/timezone";

type Props = {
  content: Content | null;
  defaultKind?: "SOCIAL" | "EDITORIAL";
  campaigns: Campaign[];
  members: Member[];
  onClose: () => void;
  onSaved: (message: string) => void;
};

type FormState = {
  title: string;
  kind: "SOCIAL" | "EDITORIAL";
  pillar: string;
  objective: string;
  platform: string;
  format: string;
  campaignId: string;
  plannedAt: string;
  ownerId: string;
  caption: string;
  hashtags: string;
  callToAction: string;
  brief: string;
  notes: string;
  revisions: string;
  isPublic: boolean;
  publishedUrl: string;
  tagNames: string;
  slides: Slide[];
  assets: Asset[];
};

const emptySlide = (): Slide => ({ headline: "", body: "", visualBrief: "", altText: "" });

function initialForm(content: Content | null, defaultKind: "SOCIAL" | "EDITORIAL" = "SOCIAL"): FormState {
  return {
    title: content?.title || "",
    kind: content?.kind || defaultKind,
    pillar: content?.pillar || "HERITAGE",
    objective: content?.objective || "AWARENESS",
    platform: content?.platform || "INSTAGRAM",
    format: content?.format || "CAROUSEL",
    campaignId: content?.campaignId || "",
    plannedAt: toJakartaInput(content?.plannedAt),
    ownerId: content?.ownerId || "",
    caption: content?.caption || "",
    hashtags: content?.hashtags || "",
    callToAction: content?.callToAction || "",
    brief: content?.brief || "",
    notes: content?.notes || "",
    revisions: content?.revisions || "",
    isPublic: Boolean(content?.isPublic),
    publishedUrl: content?.publishedUrl || "",
    tagNames: (content?.tags || []).map((tag) => tag.name).join(", "),
    slides: content?.slides?.length ? content.slides.map((slide) => ({ ...slide })) : [emptySlide()],
    assets: content?.assets?.length
      ? content.assets.map((asset) => ({ ...asset }))
      : [{ kind: "REFERENCE", label: "", url: "", altText: "" }],
  };
}

function payload(form: FormState) {
  return {
    title: form.title.trim(),
    kind: form.kind,
    pillar: form.pillar,
    objective: form.objective,
    platform: form.platform,
    format: form.format,
    campaignId: form.campaignId || null,
    plannedAt: form.plannedAt || null,
    ownerId: form.ownerId || null,
    caption: form.caption.trim() || null,
    hashtags: form.hashtags.trim() || null,
    callToAction: form.callToAction.trim() || null,
    brief: form.brief.trim() || null,
    notes: form.notes.trim() || null,
    revisions: form.revisions.trim() || null,
    isPublic: form.isPublic,
    publishedUrl: form.publishedUrl.trim() || null,
    tagNames: form.tagNames.split(",").map((tag) => tag.trim().replace(/^#/, "")).filter(Boolean),
    slides: form.slides
      .filter((slide) => slide.headline || slide.body || slide.visualBrief || slide.altText)
      .map((slide) => ({
        headline: slide.headline || null,
        body: slide.body || null,
        visualBrief: slide.visualBrief || null,
        altText: slide.altText || null,
      })),
    assets: form.assets
      .filter((asset) => asset.url.trim())
      .map((asset) => ({ kind: asset.kind, label: asset.label || null, url: asset.url.trim(), altText: asset.altText || null })),
  };
}

function diffPayload(form: FormState, content: Content) {
  const next = payload(form);
  const original = {
    title: content.title,
    kind: content.kind,
    pillar: content.pillar,
    objective: content.objective,
    platform: content.platform,
    format: content.format,
    campaignId: content.campaignId,
    plannedAt: toJakartaInput(content.plannedAt) || null,
    ownerId: content.ownerId,
    caption: content.caption,
    hashtags: content.hashtags,
    callToAction: content.callToAction,
    brief: content.brief,
    notes: content.notes,
    revisions: content.revisions,
    isPublic: content.isPublic,
    publishedUrl: content.publishedUrl,
    tagNames: content.tags.map((tag) => tag.name),
    slides: content.slides.map((slide) => ({
      headline: slide.headline,
      body: slide.body,
      visualBrief: slide.visualBrief,
      altText: slide.altText,
    })),
    assets: content.assets.map((asset) => ({ kind: asset.kind, label: asset.label, url: asset.url, altText: asset.altText || null })),
  };
  const diff: Record<string, unknown> = {};
  for (const key of Object.keys(next) as Array<keyof typeof next>) {
    if (JSON.stringify(next[key]) !== JSON.stringify(original[key])) diff[key] = next[key];
  }
  return diff;
}

const ACTIONS_FOR_STATUS = (content: Content): WorkflowAction[] =>
  allowedActions({
    status: content.status as never,
    approvalStatus: content.approvalStatus as never,
    plannedAt: content.plannedAt ? new Date(content.plannedAt) : null,
    publishedUrl: content.publishedUrl,
  });

export default function ContentEditor({ content, defaultKind = "SOCIAL", campaigns, members, onClose, onSaved }: Props) {
  const [form, setForm] = useState<FormState>(() => initialForm(content, defaultKind));
  const [saving, setSaving] = useState(false);
  const [acting, setActing] = useState("");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [message, setMessage] = useState("");
  const actions = useMemo(() => (content ? ACTIONS_FOR_STATUS(content) : []), [content]);

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function updateSlide(index: number, key: keyof Slide, value: string) {
    setForm((current) => ({
      ...current,
      slides: current.slides.map((slide, position) => (position === index ? { ...slide, [key]: value } : slide)),
    }));
  }

  function updateAsset(index: number, key: keyof Asset, value: string) {
    setForm((current) => ({
      ...current,
      assets: current.assets.map((asset, position) => (position === index ? { ...asset, [key]: value } : asset)),
    }));
  }

  function moveSlide(index: number, direction: -1 | 1) {
    setForm((current) => {
      const slides = [...current.slides];
      const target = index + direction;
      if (target < 0 || target >= slides.length) return current;
      [slides[index], slides[target]] = [slides[target], slides[index]];
      return { ...current, slides };
    });
  }

  async function save() {
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const isNew = !content;
      const body = isNew ? payload(form) : diffPayload(form, content);
      if (!isNew && Object.keys(body).length === 0) {
        setMessage("Tidak ada perubahan untuk disimpan.");
        return;
      }
      const res = await fetch(isNew ? "/api/social-media/content" : `/api/social-media/content/${content!.id}`, {
        method: isNew ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Konten gagal disimpan.");
      onSaved(isNew ? "Konten baru dibuat." : "Perubahan konten disimpan.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Konten gagal disimpan.");
    } finally {
      setSaving(false);
    }
  }

  async function runAction(action: WorkflowAction) {
    if (!content) return;
    const labels = BUTTON_LABELS[action] || action;
    if (action === "mark_published") {
      if (!form.publishedUrl.trim()) {
        setError("Isi tautan hasil publikasi terlebih dahulu.");
        return;
      }
      if (!window.confirm(`Tandai “${content.title}” sebagai Published? Pastikan konten benar-benar sudah tayang.`)) return;
    }
    if (action === "mark_external_scheduled") {
      if (
        !window.confirm(
          `Tandai “${content.title}” sebagai Scheduled Externally?\n\nIni hanya mencatat bahwa jadwal dibuat di Metricool/manual. Website tidak memposting otomatis.`,
        )
      )
        return;
    }
    if ((action === "reject" || action === "request_changes") && !note.trim()) {
      setError("Tulis catatan alasan pada kolom Catatan review.");
      return;
    }
    setActing(action);
    setError("");
    setMessage("");
    try {
      const res = await fetch(`/api/social-media/content/${content.id}/transition`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, note: note.trim() || null, publishedUrl: form.publishedUrl.trim() || null }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Aksi workflow gagal.");
      onSaved(`Aksi “${labels}” berhasil.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Aksi workflow gagal.");
    } finally {
      setActing("");
    }
  }

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-stone-900/45 p-3 backdrop-blur-sm sm:p-6" role="presentation">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="content-editor-title"
        className="mx-auto max-w-4xl rounded-2xl border border-stone-200 bg-[#f2f5f2] text-stone-900 shadow-2xl"
      >
        <header className="sticky top-0 z-10 flex items-start gap-3 rounded-t-2xl border-b border-stone-200 bg-[#f2f5f2]/95 px-5 py-4 backdrop-blur">
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-stone-500">
              {content ? "Edit konten" : "Konten baru"}
            </p>
            <h2 id="content-editor-title" className="truncate text-lg font-semibold text-[#1f4d36]">
              {form.title || "Tanpa judul"}
            </h2>
            {content && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                <Badge value={content.status} />
                <Badge value={content.approvalStatus} />
                <Badge value={content.publicationStatus} />
              </div>
            )}
          </div>
          <button type="button" onClick={onClose} aria-label="Tutup editor" className="flex size-11 items-center justify-center rounded-xl text-stone-500 hover:bg-white">
            <X className="size-5" aria-hidden="true" />
          </button>
        </header>

        <div className="space-y-6 px-5 py-5">
          {error && <ErrorState message={error} />}
          {message && <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{message}</p>}

          <section className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className={labelClass} htmlFor="ce-title">Judul</label>
              <input id="ce-title" className={inputClass} value={form.title} onChange={(event) => set("title", event.target.value)} maxLength={160} />
            </div>
            <div>
              <label className={labelClass} htmlFor="ce-kind">Jenis</label>
              <select id="ce-kind" className={inputClass} value={form.kind} onChange={(event) => set("kind", event.target.value as FormState["kind"])}>
                <option value="SOCIAL">Konten sosial</option>
                <option value="EDITORIAL">Editorial / artikel</option>
              </select>
            </div>
            <div>
              <label className={labelClass} htmlFor="ce-pillar">Content pillar</label>
              <select id="ce-pillar" className={inputClass} value={form.pillar} onChange={(event) => set("pillar", event.target.value)}>
                {Object.entries(PILLAR_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </div>
            <div>
              <label className={labelClass} htmlFor="ce-campaign">Campaign</label>
              <select id="ce-campaign" className={inputClass} value={form.campaignId} onChange={(event) => set("campaignId", event.target.value)}>
                <option value="">Tanpa campaign</option>
                {campaigns.filter((campaign) => campaign.active).map((campaign) => (
                  <option key={campaign.id} value={campaign.id}>{campaign.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass} htmlFor="ce-objective">Objective / funnel</label>
              <select id="ce-objective" className={inputClass} value={form.objective} onChange={(event) => set("objective", event.target.value)}>
                {Object.entries(OBJECTIVE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </div>
            <div>
              <label className={labelClass} htmlFor="ce-platform">Platform</label>
              <select id="ce-platform" className={inputClass} value={form.platform} onChange={(event) => set("platform", event.target.value)}>
                {Object.entries(PLATFORM_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </div>
            <div>
              <label className={labelClass} htmlFor="ce-format">Format</label>
              <select id="ce-format" className={inputClass} value={form.format} onChange={(event) => set("format", event.target.value)}>
                {Object.entries(FORMAT_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </div>
            <div>
              <label className={labelClass} htmlFor="ce-planned">Rencana tayang (Asia/Jakarta)</label>
              <input id="ce-planned" type="datetime-local" className={inputClass} value={form.plannedAt} onChange={(event) => set("plannedAt", event.target.value)} />
            </div>
            <div>
              <label className={labelClass} htmlFor="ce-owner">Owner / PIC</label>
              <select id="ce-owner" className={inputClass} value={form.ownerId} onChange={(event) => set("ownerId", event.target.value)}>
                <option value="">Belum ditentukan</option>
                {members.map((member) => (
                  <option key={member.id} value={member.id}>{member.name || member.email}</option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className={labelClass} htmlFor="ce-caption">Caption</label>
              <textarea id="ce-caption" className={inputClass} rows={4} value={form.caption} onChange={(event) => set("caption", event.target.value)} maxLength={5000} />
            </div>
            <div>
              <label className={labelClass} htmlFor="ce-hashtags">Hashtags</label>
              <input id="ce-hashtags" className={inputClass} value={form.hashtags} onChange={(event) => set("hashtags", event.target.value)} placeholder="#AngklungJourney #LemburUdjo" />
            </div>
            <div>
              <label className={labelClass} htmlFor="ce-cta">Call to action</label>
              <input id="ce-cta" className={inputClass} value={form.callToAction} onChange={(event) => set("callToAction", event.target.value)} />
            </div>
            <div className="sm:col-span-2">
              <label className={labelClass} htmlFor="ce-brief">Creative brief</label>
              <textarea id="ce-brief" className={inputClass} rows={3} value={form.brief} onChange={(event) => set("brief", event.target.value)} />
            </div>
            <div className="sm:col-span-2">
              <label className={labelClass} htmlFor="ce-tags">Tag (pisahkan dengan koma)</label>
              <input id="ce-tags" className={inputClass} value={form.tagNames} onChange={(event) => set("tagNames", event.target.value)} placeholder="sejarah-angklung, unesco-2010" />
            </div>
          </section>

          <section aria-labelledby="ce-slides" className="rounded-2xl border border-stone-200 bg-white p-4">
            <div className="flex items-center justify-between gap-3">
              <h3 id="ce-slides" className="text-sm font-semibold uppercase tracking-[0.12em] text-stone-600">
                Slide carousel ({form.slides.length})
              </h3>
              <button type="button" className={buttonSecondary} onClick={() => set("slides", [...form.slides, emptySlide()])}>
                <Plus className="size-4" aria-hidden="true" /> Slide
              </button>
            </div>
            <div className="mt-4 space-y-4">
              {form.slides.map((slide, index) => (
                <div key={index} className="rounded-xl border border-stone-200 bg-[#f2f5f2] p-3">
                  <div className="mb-2 flex items-center justify-between">
                    <p className="text-xs font-semibold uppercase tracking-[0.14em] text-stone-500">Slide {index + 1}</p>
                    <div className="flex gap-1">
                      <button type="button" aria-label={`Naikkan slide ${index + 1}`} className="flex size-9 items-center justify-center rounded-lg border border-stone-200 bg-white text-stone-600" onClick={() => moveSlide(index, -1)}>
                        <ArrowUp className="size-4" aria-hidden="true" />
                      </button>
                      <button type="button" aria-label={`Turunkan slide ${index + 1}`} className="flex size-9 items-center justify-center rounded-lg border border-stone-200 bg-white text-stone-600" onClick={() => moveSlide(index, 1)}>
                        <ArrowDown className="size-4" aria-hidden="true" />
                      </button>
                      <button type="button" aria-label={`Hapus slide ${index + 1}`} className="flex size-9 items-center justify-center rounded-lg border border-rose-200 bg-white text-rose-600" onClick={() => set("slides", form.slides.filter((_, position) => position !== index))}>
                        <Trash2 className="size-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <input className={inputClass} aria-label={`Headline slide ${index + 1}`} placeholder="Headline" value={slide.headline || ""} onChange={(event) => updateSlide(index, "headline", event.target.value)} />
                    <input className={inputClass} aria-label={`Alt text slide ${index + 1}`} placeholder="Alt text" value={slide.altText || ""} onChange={(event) => updateSlide(index, "altText", event.target.value)} />
                    <textarea className={`${inputClass} sm:col-span-2`} rows={2} aria-label={`Body slide ${index + 1}`} placeholder="Body / copy" value={slide.body || ""} onChange={(event) => updateSlide(index, "body", event.target.value)} />
                    <textarea className={`${inputClass} sm:col-span-2`} rows={2} aria-label={`Visual brief slide ${index + 1}`} placeholder="Visual brief" value={slide.visualBrief || ""} onChange={(event) => updateSlide(index, "visualBrief", event.target.value)} />
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section aria-labelledby="ce-assets" className="rounded-2xl border border-stone-200 bg-white p-4">
            <div className="flex items-center justify-between gap-3">
              <h3 id="ce-assets" className="text-sm font-semibold uppercase tracking-[0.12em] text-stone-600">Referensi visual & asset</h3>
              <button type="button" className={buttonSecondary} onClick={() => set("assets", [...form.assets, { kind: "REFERENCE", label: "", url: "", altText: "" }])}>
                <Plus className="size-4" aria-hidden="true" /> Asset
              </button>
            </div>
            <div className="mt-4 space-y-3">
              {form.assets.map((asset, index) => (
                <div key={index} className="grid gap-2 sm:grid-cols-[130px_1fr_1fr_auto]">
                  <select aria-label={`Jenis asset ${index + 1}`} className={inputClass} value={asset.kind} onChange={(event) => updateAsset(index, "kind", event.target.value)}>
                    <option value="REFERENCE">Referensi</option>
                    <option value="IMAGE">Gambar</option>
                    <option value="VIDEO">Video</option>
                    <option value="LINK">Tautan</option>
                  </select>
                  <input aria-label={`Label asset ${index + 1}`} className={inputClass} placeholder="Label" value={asset.label || ""} onChange={(event) => updateAsset(index, "label", event.target.value)} />
                  <input aria-label={`URL asset ${index + 1}`} className={inputClass} placeholder="https://…" value={asset.url} onChange={(event) => updateAsset(index, "url", event.target.value)} />
                  <button type="button" aria-label={`Hapus asset ${index + 1}`} className={buttonDanger} onClick={() => set("assets", form.assets.filter((_, position) => position !== index))}>
                    <Trash2 className="size-4" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          </section>

          <section className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className={labelClass} htmlFor="ce-published-url">Link hasil publikasi</label>
              <input id="ce-published-url" className={inputClass} value={form.publishedUrl} onChange={(event) => set("publishedUrl", event.target.value)} placeholder="https://www.instagram.com/p/…" />
            </div>
            <div className="flex items-end">
              <label className="flex min-h-11 w-full items-center gap-3 rounded-xl border border-stone-300 bg-white px-3 text-sm">
                <input type="checkbox" checked={form.isPublic} onChange={(event) => set("isPublic", event.target.checked)} className="size-4 accent-[#1f4d36]" />
                Tampilkan di website publik setelah disetujui
              </label>
            </div>
            <div>
              <label className={labelClass} htmlFor="ce-notes">Notes</label>
              <textarea id="ce-notes" className={inputClass} rows={2} value={form.notes} onChange={(event) => set("notes", event.target.value)} />
            </div>
            <div>
              <label className={labelClass} htmlFor="ce-revisions">Catatan revisi</label>
              <textarea id="ce-revisions" className={inputClass} rows={2} value={form.revisions} onChange={(event) => set("revisions", event.target.value)} />
            </div>
          </section>

          {content && (
            <section className="rounded-2xl border border-stone-200 bg-white p-4">
              <h3 className="text-sm font-semibold uppercase tracking-[0.12em] text-stone-600">Review & workflow</h3>
              <label className={`${labelClass} mt-3`} htmlFor="ce-note">Catatan review / transisi</label>
              <textarea id="ce-note" className={inputClass} rows={2} value={note} onChange={(event) => setNote(event.target.value)} placeholder="Wajib untuk Tolak atau Minta revisi." />
              <div className="mt-3 flex flex-wrap gap-2">
                {actions.length === 0 && <p className="text-sm text-stone-500">Tidak ada aksi workflow yang tersedia untuk status ini.</p>}
                {actions.map((action) => (
                  <button
                    key={action}
                    type="button"
                    className={action === "reject" || action === "request_changes" ? buttonDanger : buttonSecondary}
                    disabled={Boolean(acting)}
                    onClick={() => runAction(action)}
                  >
                    {acting === action && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
                    {BUTTON_LABELS[action] || action}
                  </button>
                ))}
                {content.publicationStatus === "SCHEDULED_EXTERNALLY" && (
                  <a href="https://app.metricool.com/" target="_blank" rel="noopener noreferrer" className={buttonSecondary}>
                    Open in Metricool <ExternalLink className="size-4" aria-hidden="true" />
                  </a>
                )}
              </div>
              {content.approvals.length > 0 && (
                <ul className="mt-4 space-y-2 border-t border-stone-200 pt-3 text-sm">
                  {content.approvals.map((approval) => (
                    <li key={approval.id} className="text-stone-600">
                      <span className="font-semibold text-stone-800">{approval.reviewer}</span> · {approval.decision} ·{" "}
                      {new Date(approval.createdAt).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })}
                      {approval.note && <span className="mt-0.5 block text-stone-500">{approval.note}</span>}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </div>

        <footer className="sticky bottom-0 flex flex-wrap justify-end gap-2 rounded-b-2xl border-t border-stone-200 bg-[#f2f5f2]/95 px-5 py-4 backdrop-blur">
          <button type="button" className={buttonSecondary} onClick={onClose}>Tutup</button>
          <button type="button" className={buttonPrimary} onClick={save} disabled={saving || !form.title.trim()}>
            {saving ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Save className="size-4" aria-hidden="true" />}
            Simpan
          </button>
        </footer>
      </section>
    </div>
  );
}
