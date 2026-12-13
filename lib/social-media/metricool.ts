import "server-only";
import type { PrismaClient } from "@prisma/client";
import { SOCIAL_TARGET_HANDLE } from "./constants";
import { formatJakarta } from "./timezone";
import { toCsv } from "./utils";
import { metricoolAutoPublishEnabled, metricoolConfigured } from "./integrations";

export type MetricoolExportRow = {
  id: string;
  title: string;
  plannedAt: string;
  plannedAtWib: string;
  format: string;
  platform: string;
  caption: string;
  hashtags: string;
  callToAction: string;
  slideCount: number;
  brief: string;
  tags: string;
  publishedUrl: string;
  status: string;
  approvalStatus: string;
};

export async function metricoolRows(db: PrismaClient): Promise<MetricoolExportRow[]> {
  const rows = await db.contentItem.findMany({
    where: {
      approvalStatus: "APPROVED",
      status: { in: ["READY", "SCHEDULED", "PUBLISHED"] },
    },
    orderBy: { plannedAt: "asc" },
    include: { slides: true, tags: true },
    take: 500,
  });
  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    plannedAt: row.plannedAt?.toISOString() || "",
    plannedAtWib: row.plannedAt ? formatJakarta(row.plannedAt) : "",
    format: row.format,
    platform: row.platform,
    caption: row.caption || "",
    hashtags: row.hashtags || "",
    callToAction: row.callToAction || "",
    slideCount: row.slides.length,
    brief: row.brief || "",
    tags: row.tags.map((tag) => tag.name).join(" "),
    publishedUrl: row.publishedUrl || "",
    status: row.status,
    approvalStatus: row.approvalStatus,
  }));
}

export function metricoolCsv(rows: MetricoolExportRow[]): string {
  return toCsv(rows as unknown as Array<Record<string, unknown>>, [
    "title",
    "plannedAtWib",
    "format",
    "platform",
    "caption",
    "hashtags",
    "callToAction",
    "slideCount",
    "brief",
    "tags",
    "publishedUrl",
    "status",
    "approvalStatus",
  ]);
}

export function metricoolHandoff() {
  const configured = metricoolConfigured();
  const autoPublish = metricoolAutoPublishEnabled();
  return {
    targetHandle: SOCIAL_TARGET_HANDLE,
    openUrl: "https://app.metricool.com/",
    configured,
    autoPublishAvailable: false,
    autoPublishRequested: autoPublish,
    message: configured
      ? "Kredensial Metricool terdeteksi, tetapi auto-publishing belum diaktifkan karena endpoint/izin resmi belum divalidasi. Gunakan export dan jadwalkan manual di Metricool."
      : "Metricool API belum dikonfigurasi. Gunakan export CSV/JSON lalu jadwalkan manual di Metricool.",
  };
}
