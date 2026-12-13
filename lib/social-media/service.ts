import "server-only";
import { Prisma, type ContentFormat, type ContentKind, type PrismaClient } from "@prisma/client";
import { ticketingDb } from "@/lib/ticketing/db";
import type { SocialUser } from "./auth";
import { integrationSnapshot, notionConfig } from "./integrations";
import { queryNotionDatabase, type FieldMap, type NotionRecord } from "./notion";
import {
  assertPublishable,
  applyTransition,
  approvalIsInvalidated,
  canEditContent,
  WorkflowError,
  type WorkflowAction,
} from "./workflow";
import { jakartaDateKey, parseIsoOrJakarta, startOfJakartaMonth } from "./timezone";
import { iso, safeExternalUrl, slugify, uniqueSlug } from "./utils";
import type { ListContentQuery } from "./validation";

const contentInclude = {
  campaign: { select: { id: true, name: true, slug: true } },
  owner: { select: { id: true, name: true, email: true } },
  tags: { select: { id: true, name: true, slug: true } },
  slides: { orderBy: { position: "asc" } },
  assets: { orderBy: { position: "asc" } },
  approvals: { orderBy: { createdAt: "desc" }, take: 5, include: { reviewer: { select: { name: true, email: true } } } },
  publications: { orderBy: { createdAt: "desc" }, take: 5 },
} satisfies Prisma.ContentItemInclude;

type ContentRow = Prisma.ContentItemGetPayload<{ include: typeof contentInclude }>;

export class ContentError extends Error {
  constructor(public code: string, message: string, public status = 400) {
    super(message);
  }
}

export function socialDb(): PrismaClient {
  return ticketingDb();
}

export function serializeContent(row: ContentRow) {
  return {
    id: row.id,
    externalId: row.externalId,
    kind: row.kind,
    title: row.title,
    slug: row.slug,
    pillar: row.pillar,
    campaignId: row.campaignId,
    campaign: row.campaign,
    objective: row.objective,
    platform: row.platform,
    format: row.format,
    plannedAt: iso(row.plannedAt),
    ownerId: row.ownerId,
    owner: row.owner,
    caption: row.caption,
    hashtags: row.hashtags,
    callToAction: row.callToAction,
    brief: row.brief,
    notes: row.notes,
    revisions: row.revisions,
    status: row.status,
    approvalStatus: row.approvalStatus,
    publicationStatus: row.publicationStatus,
    source: row.source,
    isPublic: row.isPublic,
    publishedUrl: row.publishedUrl,
    publishedAt: iso(row.publishedAt),
    tags: row.tags,
    slides: row.slides,
    assets: row.assets,
    approvals: row.approvals.map((approval) => ({
      id: approval.id,
      decision: approval.decision,
      note: approval.note,
      createdAt: approval.createdAt.toISOString(),
      reviewer: approval.reviewer?.name || approval.reviewer?.email || "Sistem",
    })),
    publications: row.publications.map((publication) => ({
      id: publication.id,
      provider: publication.provider,
      mode: publication.mode,
      status: publication.status,
      scheduledFor: iso(publication.scheduledFor),
      publishedAt: iso(publication.publishedAt),
      externalUrl: publication.externalUrl,
      error: publication.error,
    })),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export type SerializedContent = ReturnType<typeof serializeContent>;

function dateBoundary(value: string | undefined, end = false): Date | null {
  if (!value) return null;
  const raw = value.length === 10 ? `${value}T${end ? "23:59:59.999" : "00:00:00"}+07:00` : value;
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? null : date;
}

function buildWhere(query: ListContentQuery, publicOnly: boolean): Prisma.ContentItemWhereInput {
  const where: Prisma.ContentItemWhereInput = {};
  if (query.status) where.status = query.status;
  if (query.approvalStatus) where.approvalStatus = query.approvalStatus;
  if (query.publicationStatus) where.publicationStatus = query.publicationStatus;
  if (query.kind) where.kind = query.kind;
  if (query.pillar) where.pillar = query.pillar;
  if (query.campaignId) where.campaignId = query.campaignId;
  if (query.format) where.format = query.format;
  if (query.q) {
    where.OR = [
      { title: { contains: query.q, mode: "insensitive" } },
      { caption: { contains: query.q, mode: "insensitive" } },
      { hashtags: { contains: query.q, mode: "insensitive" } },
    ];
  }
  const from = dateBoundary(query.from);
  const to = dateBoundary(query.to, true);
  if (from || to) {
    where.plannedAt = { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) };
  }
  if (publicOnly) {
    where.isPublic = true;
    where.approvalStatus = "APPROVED";
    where.status = { notIn: ["REJECTED", "NEEDS_REVISION"] };
  }
  return where;
}

export async function listContent(db: PrismaClient, query: ListContentQuery, publicOnly = false) {
  const take = query.take ?? 50;
  const skip = query.skip ?? 0;
  const orderField = query.order ?? "plannedAt";
  const where = buildWhere(query, publicOnly);
  const [items, total] = await Promise.all([
    db.contentItem.findMany({
      where,
      include: contentInclude,
      orderBy: orderField === "plannedAt" ? [{ plannedAt: "asc" }, { createdAt: "desc" }] : [{ [orderField]: "desc" }],
      take,
      skip,
    }),
    db.contentItem.count({ where }),
  ]);
  return { items: items.map(serializeContent), total, take, skip };
}

export async function getContent(db: PrismaClient, id: string) {
  const row = await db.contentItem.findUnique({ where: { id }, include: contentInclude });
  if (!row) throw new ContentError("NOT_FOUND", "Konten tidak ditemukan.", 404);
  return serializeContent(row);
}

async function ensureTag(tx: Prisma.TransactionClient, name: string) {
  const clean = name.trim().slice(0, 60);
  const existing = await tx.contentTag.findUnique({ where: { name: clean } });
  if (existing) return existing;
  let slug = slugify(clean) || `tag-${Date.now()}`;
  const slugOwner = await tx.contentTag.findUnique({ where: { slug } });
  if (slugOwner) slug = `${slug}-${Math.random().toString(36).slice(2, 6)}`;
  return tx.contentTag.create({ data: { name: clean, slug } });
}

async function logActivity(
  tx: Prisma.TransactionClient | PrismaClient,
  contentId: string | null,
  actorId: string | null,
  action: string,
  metadata?: Record<string, unknown>,
) {
  await tx.contentActivityLog.create({
    data: { contentId, actorId, action, metadata: metadata ? (metadata as Prisma.InputJsonValue) : undefined },
  });
}

type ContentInput = {
  title?: string;
  kind?: ContentKind;
  pillar?: string;
  objective?: string;
  platform?: string;
  format?: ContentFormat;
  campaignId?: string | null;
  plannedAt?: string | null;
  ownerId?: string | null;
  caption?: string | null;
  hashtags?: string | null;
  callToAction?: string | null;
  brief?: string | null;
  notes?: string | null;
  revisions?: string | null;
  isPublic?: boolean;
  publishedUrl?: string | null;
  tagNames?: string[];
  slides?: Array<{ position?: number; headline?: string | null; body?: string | null; visualBrief?: string | null; altText?: string | null }>;
  assets?: Array<{ kind?: string; label?: string | null; url: string; altText?: string | null; position?: number }>;
};

function scalarData(input: ContentInput) {
  const data: Record<string, unknown> = {};
  const direct = ["title", "kind", "pillar", "objective", "platform", "format", "campaignId", "ownerId", "caption", "hashtags", "callToAction", "brief", "notes", "revisions", "isPublic", "publishedUrl"] as const;
  for (const key of direct) {
    if (input[key] !== undefined) data[key] = input[key];
  }
  if (input.plannedAt !== undefined) data.plannedAt = parseIsoOrJakarta(input.plannedAt);
  return data;
}

function slidesCreate(input: ContentInput["slides"]) {
  return (input || []).map((slide, index) => ({
    position: index,
    headline: slide.headline || null,
    body: slide.body || null,
    visualBrief: slide.visualBrief || null,
    altText: slide.altText || null,
  }));
}

function assetsCreate(input: ContentInput["assets"]) {
  return (input || []).map((asset, index) => ({
    kind: (["IMAGE", "VIDEO", "LINK", "REFERENCE"].includes(asset.kind || "") ? asset.kind : "REFERENCE") as "IMAGE" | "VIDEO" | "LINK" | "REFERENCE",
    label: asset.label || null,
    url: asset.url,
    altText: asset.altText || null,
    position: asset.position ?? index,
  }));
}

export async function createContent(db: PrismaClient, input: ContentInput, actor: SocialUser) {
  if (!input.title) throw new ContentError("TITLE_REQUIRED", "Judul wajib diisi.");
  const plannedAt = input.plannedAt ? parseIsoOrJakarta(input.plannedAt) : null;
  const row = await db.$transaction(async (tx) => {
    const tags = [];
    for (const name of input.tagNames || []) tags.push(await ensureTag(tx, name));
    const created = await tx.contentItem.create({
      data: {
        ...(scalarData(input) as Prisma.ContentItemUncheckedCreateInput),
        title: input.title!,
        plannedAt,
        kind: input.kind || "SOCIAL",
        source: "LOCAL",
        slug: uniqueSlug(input.title!, `${Date.now()}`),
        createdById: actor.id,
        updatedById: actor.id,
        tags: { connect: tags.map((tag) => ({ id: tag.id })) },
        slides: input.slides ? { create: slidesCreate(input.slides) } : undefined,
        assets: input.assets ? { create: assetsCreate(input.assets) } : undefined,
      },
      include: contentInclude,
    });
    await logActivity(tx, created.id, actor.id, "content.created", { title: created.title });
    return created;
  });
  return serializeContent(row);
}

export async function updateContent(db: PrismaClient, id: string, input: ContentInput, actor: SocialUser) {
  const current = await db.contentItem.findUnique({ where: { id } });
  if (!current) throw new ContentError("NOT_FOUND", "Konten tidak ditemukan.", 404);
  if (!canEditContent({ status: current.status, approvalStatus: current.approvalStatus, plannedAt: current.plannedAt })) {
    throw new ContentError("PUBLISHED_READ_ONLY", "Konten yang sudah Published harus dibuka kembali sebelum diedit.", 409);
  }
  const invalidates = approvalIsInvalidated(
    { status: current.status, approvalStatus: current.approvalStatus, plannedAt: current.plannedAt },
    { ...input, plannedAt: input.plannedAt === undefined ? undefined : input.plannedAt },
  );

  const row = await db.$transaction(async (tx) => {
    const data = scalarData(input);
    if (invalidates) {
      data.approvalStatus = "NONE";
      data.status = "DESIGN";
      if (current.publicationStatus === "SCHEDULED_EXTERNALLY") data.publicationStatus = "UNPUBLISHED";
    }
    if (input.tagNames) {
      const tags = [];
      for (const name of input.tagNames) tags.push(await ensureTag(tx, name));
      data.tags = { set: tags.map((tag) => ({ id: tag.id })) };
    }
    if (input.slides) {
      data.slides = { deleteMany: {}, create: slidesCreate(input.slides) };
    }
    if (input.assets) {
      data.assets = { deleteMany: {}, create: assetsCreate(input.assets) };
    }
    const updated = await tx.contentItem.update({
      where: { id },
      data: { ...(data as Prisma.ContentItemUncheckedUpdateInput), updatedById: actor.id } as Prisma.ContentItemUncheckedUpdateInput,
      include: contentInclude,
    });
    await logActivity(tx, id, actor.id, invalidates ? "content.updated_after_approval" : "content.updated", {
      fields: Object.keys(input),
    });
    return updated;
  });
  return serializeContent(row);
}

export async function deleteContent(db: PrismaClient, id: string, actor: SocialUser) {
  const current = await db.contentItem.findUnique({ where: { id }, select: { id: true, title: true } });
  if (!current) throw new ContentError("NOT_FOUND", "Konten tidak ditemukan.", 404);
  await db.$transaction(async (tx) => {
    await logActivity(tx, null, actor.id, "content.deleted", { id, title: current.title });
    await tx.contentItem.delete({ where: { id } });
  });
}

const PERMISSION_FOR_ACTION: Record<WorkflowAction, "approve" | "schedule" | "publish" | "submit_review" | "edit"> = {
  submit_review: "submit_review",
  approve: "approve",
  reject: "approve",
  request_changes: "approve",
  move_ready: "approve",
  schedule: "schedule",
  unschedule: "schedule",
  mark_external_scheduled: "schedule",
  mark_published: "publish",
  reopen: "edit",
};

export async function transitionContent(
  db: PrismaClient,
  id: string,
  input: { action: WorkflowAction; note?: string | null; publishedUrl?: string | null },
  actor: SocialUser,
) {
  const current = await db.contentItem.findUnique({ where: { id } });
  if (!current) throw new ContentError("NOT_FOUND", "Konten tidak ditemukan.", 404);
  const required = PERMISSION_FOR_ACTION[input.action];
  const { can } = await import("./constants");
  if (!can(actor.role, required)) throw new ContentError("FORBIDDEN", "Peran Anda tidak diizinkan melakukan aksi ini.", 403);

  if ((input.action === "reject" || input.action === "request_changes") && !input.note?.trim()) {
    throw new ContentError("NOTE_REQUIRED", "Catatan alasan wajib diisi untuk penolakan atau permintaan revisi.");
  }

  const now = new Date();
  const next = applyTransition(
    {
      status: current.status,
      approvalStatus: current.approvalStatus,
      plannedAt: current.plannedAt,
      publishedUrl: current.publishedUrl,
    },
    input.action,
    { now, publishedUrl: input.publishedUrl || current.publishedUrl },
  );

  const data: Prisma.ContentItemUpdateInput = {
    status: next.status,
    approvalStatus: next.approvalStatus,
    updatedBy: { connect: { id: actor.id } },
  };

  const row = await db.$transaction(async (tx) => {
    if (input.action === "approve" || input.action === "reject" || input.action === "request_changes") {
      await tx.contentApproval.create({
        data: {
          contentId: id,
          reviewerId: actor.id,
          decision: input.action === "approve" ? "APPROVED" : input.action === "reject" ? "REJECTED" : "NEEDS_REVISION",
          note: input.note || null,
        },
      });
    }
    if (input.action === "mark_external_scheduled" || input.action === "schedule") {
      data.publicationStatus = input.action === "mark_external_scheduled" ? "SCHEDULED_EXTERNALLY" : "UNPUBLISHED";
      await tx.contentPublication.create({
        data: {
          contentId: id,
          provider: "METRICOOL",
          mode: "EXTERNAL_HANDOFF",
          status: input.action === "mark_external_scheduled" ? "SCHEDULED_EXTERNALLY" : "PLANNED",
          scheduledFor: current.plannedAt,
        },
      });
    }
    if (input.action === "unschedule") {
      data.publicationStatus = "UNPUBLISHED";
    }
    if (input.action === "mark_published") {
      const url = safeExternalUrl(input.publishedUrl || current.publishedUrl || "");
      if (!url) throw new ContentError("URL_INVALID", "Tautan publikasi harus berupa URL http(s) yang valid.");
      assertPublishable({ status: current.status, approvalStatus: current.approvalStatus, plannedAt: current.plannedAt });
      data.publicationStatus = "PUBLISHED";
      data.publishedUrl = url;
      data.publishedAt = now;
      await tx.contentPublication.create({
        data: {
          contentId: id,
          provider: "METRICOOL",
          mode: "EXTERNAL_HANDOFF",
          status: "PUBLISHED",
          scheduledFor: current.plannedAt,
          publishedAt: now,
          externalUrl: url,
        },
      });
    }
    const updated = await tx.contentItem.update({ where: { id }, data, include: contentInclude });
    await logActivity(tx, id, actor.id, `content.${input.action}`, { note: input.note || null });
    return updated;
  });

  return serializeContent(row);
}

export async function getOverview(db: PrismaClient) {
  const now = new Date();
  const monthKey = jakartaDateKey(now).slice(0, 7);
  const [year, month] = monthKey.split("-").map(Number);
  const monthStart = startOfJakartaMonth(year, month - 1);
  const nextMonth = startOfJakartaMonth(year, month);

  const [thisMonth, pendingReview, approved, scheduled, publishedThisMonth, editorial, upcoming, integrations] = await Promise.all([
    db.contentItem.count({ where: { plannedAt: { gte: monthStart, lt: nextMonth } } }),
    db.contentItem.count({ where: { OR: [{ status: "REVIEW" }, { approvalStatus: "PENDING" }] } }),
    db.contentItem.count({ where: { approvalStatus: "APPROVED" } }),
    db.contentItem.count({ where: { status: "SCHEDULED" } }),
    db.contentItem.count({ where: { status: "PUBLISHED", publishedAt: { gte: monthStart, lt: nextMonth } } }),
    db.contentItem.count({ where: { kind: "EDITORIAL" } }),
    db.contentItem.findMany({
      where: { plannedAt: { gte: now } },
      orderBy: { plannedAt: "asc" },
      take: 5,
      include: contentInclude,
    }),
    integrationSnapshot(db),
  ]);

  return {
    month: monthKey,
    counts: {
      thisMonth,
      pendingReview,
      approved,
      scheduled,
      publishedThisMonth,
      editorial,
    },
    upcoming: upcoming.map(serializeContent),
    integrations,
    generatedAt: now.toISOString(),
  };
}

export async function listCampaigns(db: PrismaClient) {
  const rows = await db.contentCampaign.findMany({
    orderBy: [{ active: "desc" }, { name: "asc" }],
    include: { _count: { select: { items: true } } },
  });
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description,
    objective: row.objective,
    startsAt: iso(row.startsAt),
    endsAt: iso(row.endsAt),
    active: row.active,
    itemCount: row._count.items,
  }));
}

export async function createCampaign(
  db: PrismaClient,
  input: { name: string; description?: string | null; objective?: string | null; startsAt?: string | null; endsAt?: string | null; active?: boolean },
) {
  const slug = uniqueSlug(input.name, `${Date.now()}`);
  const row = await db.contentCampaign.create({
    data: {
      name: input.name,
      slug,
      description: input.description || null,
      objective: input.objective || null,
      startsAt: parseIsoOrJakarta(input.startsAt),
      endsAt: parseIsoOrJakarta(input.endsAt),
      active: input.active ?? true,
    },
  });
  return { ...row, startsAt: iso(row.startsAt), endsAt: iso(row.endsAt), itemCount: 0 };
}

export async function listTags(db: PrismaClient) {
  const rows = await db.contentTag.findMany({
    orderBy: { name: "asc" },
    include: { _count: { select: { items: true } } },
    take: 300,
  });
  return rows.map((row) => ({ id: row.id, name: row.name, slug: row.slug, itemCount: row._count.items }));
}

export async function publicStories(db: PrismaClient, take = 12) {
  const rows = await db.contentItem.findMany({
    where: { isPublic: true, approvalStatus: "APPROVED", status: { notIn: ["REJECTED", "NEEDS_REVISION"] } },
    orderBy: [{ publishedAt: "desc" }, { plannedAt: "desc" }, { createdAt: "desc" }],
    take: Math.min(Math.max(take, 1), 50),
    include: {
      tags: { select: { name: true, slug: true } },
      slides: { orderBy: { position: "asc" } },
      assets: { orderBy: { position: "asc" }, select: { kind: true, label: true, url: true, altText: true } },
    },
  });
  return rows.map((row) => ({
    id: row.id,
    slug: row.slug,
    title: row.title,
    kind: row.kind,
    pillar: row.pillar,
    format: row.format,
    caption: row.caption,
    callToAction: row.callToAction,
    hashtags: row.hashtags,
    plannedAt: iso(row.plannedAt),
    publishedAt: iso(row.publishedAt),
    publishedUrl: safeExternalUrl(row.publishedUrl),
    slides: row.slides,
    assets: row.assets,
    tags: row.tags,
  }));
}

export async function notionPreview(db: PrismaClient, limit = 50) {
  const config = notionConfig();
  const settings = await db.socialIntegration.findUnique({ where: { provider: "NOTION" } });
  const configMap = (settings?.config as Record<string, unknown> | null) || {};
  const fieldMap = (configMap.notionFieldMap as FieldMap | undefined) || {};
  if (!config.configured) {
    return {
      configured: false,
      items: [] as Array<Record<string, unknown>>,
      summary: { new: 0, updated: 0, unchanged: 0 },
      message: "Notion belum dikonfigurasi di server. Kalender internal tetap berfungsi.",
    };
  }
  const records = await queryNotionDatabase(limit, fieldMap);
  const existing = await db.contentItem.findMany({
    where: { externalId: { in: records.map((record) => record.externalId) } },
    select: { externalId: true, title: true, caption: true, plannedAt: true },
  });
  const byExternal = new Map(existing.map((row) => [row.externalId!, row]));
  let created = 0;
  let updated = 0;
  let unchanged = 0;
  const items = records.map((record) => {
    const current = byExternal.get(record.externalId);
    let change: "new" | "updated" | "unchanged" = "new";
    if (current) {
      const titleChanged = current.title !== record.title;
      const captionChanged = (current.caption || null) !== record.caption;
      const plannedChanged = (current.plannedAt?.getTime() ?? null) !== (record.plannedAt?.getTime() ?? null);
      change = titleChanged || captionChanged || plannedChanged ? "updated" : "unchanged";
    }
    if (change === "new") created += 1;
    else if (change === "updated") updated += 1;
    else unchanged += 1;
    return {
      externalId: record.externalId,
      title: record.title,
      caption: record.caption,
      plannedAt: iso(record.plannedAt),
      statusHint: record.statusHint,
      formatHint: record.formatHint,
      url: record.url,
      change,
      existingTitle: current?.title || null,
    };
  });
  return { configured: true, items, summary: { new: created, updated, unchanged }, message: null };
}

function mapFormatHint(hint: string | null): ContentFormat {
  const value = (hint || "").toLowerCase();
  if (value.includes("carousel")) return "CAROUSEL";
  if (value.includes("reel")) return "REELS";
  if (value.includes("stor")) return "STORIES";
  if (value.includes("artikel") || value.includes("article")) return "ARTICLE";
  if (value.includes("single") || value.includes("image")) return "SINGLE_IMAGE";
  return "CAROUSEL";
}

export async function importNotionContent(db: PrismaClient, limit: number, actor: SocialUser) {
  const config = notionConfig();
  if (!config.configured) throw new ContentError("NOTION_NOT_CONFIGURED", "Notion belum dikonfigurasi di server.", 501);
  const settings = await db.socialIntegration.findUnique({ where: { provider: "NOTION" } });
  const configMap = (settings?.config as Record<string, unknown> | null) || {};
  const fieldMap = (configMap.notionFieldMap as FieldMap | undefined) || {};
  const startedAt = new Date();
  let records: NotionRecord[] = [];
  try {
    records = await queryNotionDatabase(limit, fieldMap);
  } catch (error) {
    await db.socialIntegration.update({
      where: { provider: "NOTION" },
      data: { status: "ERROR", lastError: error instanceof Error ? error.message : "Notion gagal dihubungi.", updatedById: actor.id },
    });
    throw error;
  }

  let created = 0;
  let updated = 0;
  let skipped = 0;
  await db.$transaction(async (tx) => {
    for (const record of records) {
      const existing = await tx.contentItem.findUnique({ where: { externalId: record.externalId } });
      if (!existing) {
        const item = await tx.contentItem.create({
          data: {
            externalId: record.externalId,
            source: "NOTION",
            title: record.title,
            slug: uniqueSlug(record.title, record.externalId),
            kind: "SOCIAL",
            format: mapFormatHint(record.formatHint),
            plannedAt: record.plannedAt,
            caption: record.caption,
            status: "IDEA",
            approvalStatus: "NONE",
            publicationStatus: "UNPUBLISHED",
            createdById: actor.id,
            updatedById: actor.id,
          },
        });
        await logActivity(tx, item.id, actor.id, "content.imported_from_notion", { externalId: record.externalId });
        created += 1;
        continue;
      }
      const changed =
        existing.title !== record.title ||
        (existing.caption || null) !== record.caption ||
        (existing.plannedAt?.getTime() ?? null) !== (record.plannedAt?.getTime() ?? null);
      if (!changed) {
        skipped += 1;
        continue;
      }
      await tx.contentItem.update({
        where: { id: existing.id },
        data: {
          title: record.title,
          caption: record.caption,
          plannedAt: record.plannedAt,
          updatedById: actor.id,
        },
      });
      await logActivity(tx, existing.id, actor.id, "content.updated_from_notion", { externalId: record.externalId });
      updated += 1;
    }
  });

  const finishedAt = new Date();
  await db.$transaction(async (tx) => {
    await tx.syncLog.create({
      data: {
        provider: "NOTION",
        direction: "IMPORT",
        status: "SUCCESS",
        created,
        updated,
        skipped,
        message: "Import terkontrol selesai.",
        startedAt,
        finishedAt,
      },
    });
    await tx.socialIntegration.update({
      where: { provider: "NOTION" },
      data: { status: "CONNECTED", lastSyncAt: finishedAt, lastError: null, updatedById: actor.id },
    });
  });

  return { created, updated, skipped, total: records.length, finishedAt: finishedAt.toISOString() };
}

export async function analyticsSnapshot(
  db: PrismaClient,
  query: { from?: string; to?: string; campaignId?: string; format?: ContentFormat },
) {
  const from = dateBoundary(query.from) || new Date(Date.now() - 30 * 86_400_000);
  const to = dateBoundary(query.to, true) || new Date();
  const where: Prisma.SocialMetricWhereInput = { date: { gte: from, lte: to } };
  if (query.campaignId || query.format) {
    where.content = {
      ...(query.campaignId ? { campaignId: query.campaignId } : {}),
      ...(query.format ? { format: query.format } : {}),
    };
  }
  const rows = await db.socialMetric.findMany({
    where,
    orderBy: { date: "asc" },
    include: { content: { select: { id: true, title: true, campaignId: true, format: true } } },
  });

  if (rows.length === 0) {
    return {
      available: false,
      reason: "No Data — belum ada metrik sah yang tersimpan. Nilai 0 tidak ditampilkan sebagai data.",
      range: { from: from.toISOString(), to: to.toISOString() },
      sources: [],
      lastCapturedAt: null,
      totals: null,
      byFormat: [],
      byCampaign: [],
      series: [],
    };
  }

  const sum = (key: "followers" | "reach" | "views" | "interactions" | "saves" | "shares") => {
    const values = rows.map((row) => row[key]).filter((value): value is number => typeof value === "number");
    return values.length ? values.reduce((total, value) => total + value, 0) : null;
  };
  const rates = rows.map((row) => row.engagementRate).filter((value): value is number => typeof value === "number");
  const byFormat = new Map<string, { reach: number | null; views: number | null; interactions: number | null; count: number }>();
  const byCampaign = new Map<string, { reach: number | null; views: number | null; interactions: number | null; count: number }>();
  for (const row of rows) {
    const formatKey = row.content?.format || "TIDAK_DIKETAHUI";
    const campaignKey = row.content?.campaignId || "TANPA_KAMPANYE";
    for (const [map, key] of [
      [byFormat, formatKey],
      [byCampaign, campaignKey],
    ] as const) {
      const entry = map.get(key) || { reach: null, views: null, interactions: null, count: 0 };
      entry.count += 1;
      for (const metric of ["reach", "views", "interactions"] as const) {
        const value = row[metric];
        if (typeof value === "number") entry[metric] = (entry[metric] ?? 0) + value;
      }
      map.set(key, entry);
    }
  }

  return {
    available: true,
    reason: null,
    range: { from: from.toISOString(), to: to.toISOString() },
    sources: Array.from(new Set(rows.map((row) => row.source))),
    lastCapturedAt: rows.reduce((latest, row) => (row.capturedAt > latest ? row.capturedAt : latest), rows[0].capturedAt).toISOString(),
    totals: {
      followers: sum("followers"),
      reach: sum("reach"),
      views: sum("views"),
      interactions: sum("interactions"),
      saves: sum("saves"),
      shares: sum("shares"),
      engagementRate: rates.length ? rates.reduce((total, value) => total + value, 0) / rates.length : null,
    },
    byFormat: Array.from(byFormat.entries()).map(([key, value]) => ({ key, ...value })),
    byCampaign: Array.from(byCampaign.entries()).map(([key, value]) => ({ key, ...value })),
    series: rows.map((row) => ({
      date: row.date.toISOString().slice(0, 10),
      provider: row.provider,
      reach: row.reach,
      views: row.views,
      interactions: row.interactions,
      saves: row.saves,
      shares: row.shares,
    })),
  };
}

export { WorkflowError };
