"use client";

import type { ReactNode } from "react";
import { AlertCircle, Loader2, RefreshCw, Sparkles } from "lucide-react";
import {
  APPROVAL_LABELS,
  FORMAT_LABELS,
  PILLAR_LABELS,
  PUBLICATION_LABELS,
  WORKFLOW_LABELS,
} from "@/lib/social-media/constants";

export const inputClass =
  "min-h-11 w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-base text-stone-900 outline-none transition focus:border-[#1f4d36] focus:ring-2 focus:ring-[#1f4d36]/15 disabled:bg-stone-100 sm:text-sm";
export const labelClass = "mb-1.5 block text-xs font-semibold uppercase tracking-[0.12em] text-stone-500";
export const buttonPrimary =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#1f4d36] px-4 text-sm font-semibold text-white transition hover:bg-[#173c2a] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1f4d36]/40";
export const buttonSecondary =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-stone-300 bg-white px-4 text-sm font-semibold text-stone-700 transition hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-300";
export const buttonDanger =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 text-sm font-semibold text-rose-700 transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-200";

const STATUS_STYLES: Record<string, string> = {
  IDEA: "border-stone-200 bg-stone-100 text-stone-600",
  SCRIPT: "border-sky-200 bg-sky-50 text-sky-700",
  DESIGN: "border-violet-200 bg-violet-50 text-violet-700",
  REVIEW: "border-amber-200 bg-amber-50 text-amber-800",
  READY: "border-emerald-200 bg-emerald-50 text-emerald-700",
  SCHEDULED: "border-indigo-200 bg-indigo-50 text-indigo-700",
  PUBLISHED: "border-teal-200 bg-teal-50 text-teal-700",
  REJECTED: "border-rose-200 bg-rose-50 text-rose-700",
  NEEDS_REVISION: "border-orange-200 bg-orange-50 text-orange-700",
  PENDING: "border-amber-200 bg-amber-50 text-amber-800",
  APPROVED: "border-emerald-200 bg-emerald-50 text-emerald-700",
  NONE: "border-stone-200 bg-stone-100 text-stone-500",
  SCHEDULED_EXTERNALLY: "border-indigo-200 bg-indigo-50 text-indigo-700",
  UNPUBLISHED: "border-stone-200 bg-stone-100 text-stone-500",
  PUBLICATION_FAILED: "border-rose-200 bg-rose-50 text-rose-700",
  CONNECTED: "border-emerald-200 bg-emerald-50 text-emerald-700",
  NEEDS_SETUP: "border-amber-200 bg-amber-50 text-amber-800",
  NOT_CONNECTED: "border-stone-200 bg-stone-100 text-stone-500",
  ERROR: "border-rose-200 bg-rose-50 text-rose-700",
};

export function Badge({ value, label }: { value: string; label?: string }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-none ${STATUS_STYLES[value] || STATUS_STYLES.NONE}`}
    >
      {label || WORKFLOW_LABELS[value as keyof typeof WORKFLOW_LABELS] || APPROVAL_LABELS[value as keyof typeof APPROVAL_LABELS] || PUBLICATION_LABELS[value as keyof typeof PUBLICATION_LABELS] || value}
    </span>
  );
}

export function StatusRow({ content }: { content: { status: string; approvalStatus: string; publicationStatus: string } }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      <Badge value={content.status} />
      <Badge value={content.approvalStatus} />
      {content.publicationStatus !== "UNPUBLISHED" && <Badge value={content.publicationStatus} />}
    </div>
  );
}

export function formatPillar(value: string) {
  return PILLAR_LABELS[value as keyof typeof PILLAR_LABELS] || value;
}

export function formatFormat(value: string) {
  return FORMAT_LABELS[value as keyof typeof FORMAT_LABELS] || value;
}

export function formatWorkflow(value: string) {
  return WORKFLOW_LABELS[value as keyof typeof WORKFLOW_LABELS] || value;
}

export function LoadingState({ label = "Memuat data…" }: { label?: string }) {
  return (
    <div role="status" className="flex items-center justify-center gap-3 rounded-2xl border border-stone-200 bg-white px-6 py-14 text-sm text-stone-600">
      <Loader2 className="size-5 animate-spin" aria-hidden="true" />
      {label}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800">
      <div className="flex items-start gap-3">
        <AlertCircle className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
        <div className="flex-1">
          <p className="font-semibold">Data belum berhasil dimuat</p>
          <p className="mt-1 leading-6">{message}</p>
          {onRetry && (
            <button type="button" onClick={onRetry} className="mt-3 inline-flex min-h-10 items-center gap-2 rounded-lg border border-rose-300 bg-white px-3 text-sm font-semibold text-rose-700">
              <RefreshCw className="size-4" aria-hidden="true" /> Coba lagi
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function EmptyState({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-stone-300 bg-white px-6 py-14 text-center">
      <Sparkles className="mx-auto size-7 text-[#1f4d36]" aria-hidden="true" />
      <h3 className="mt-3 text-base font-semibold text-stone-800">{title}</h3>
      <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-stone-600">{description}</p>
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}

export function Card({ title, value, hint }: { title: string; value: string | number; hint?: string }) {
  return (
    <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-stone-500">{title}</p>
      <p className="mt-3 text-3xl font-semibold tabular-nums text-[#1f4d36]">{value}</p>
      {hint && <p className="mt-1 text-xs leading-5 text-stone-500">{hint}</p>}
    </div>
  );
}

export function downloadFile(url: string) {
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.rel = "noopener";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
}
