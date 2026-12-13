import { z } from "zod";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((value) => (value ? value : null));

const dateTime = z
  .string()
  .trim()
  .max(40)
  .optional()
  .nullable()
  .refine((value) => !value || !Number.isNaN(new Date(value).getTime()), "Tanggal tidak valid.")
  .transform((value) => (value ? value : null));

export const slideSchema = z.object({
  position: z.number().int().min(0).max(50).optional(),
  headline: optionalText(200),
  body: optionalText(2000),
  visualBrief: optionalText(2000),
  altText: optionalText(500),
});

export const assetSchema = z.object({
  kind: z.enum(["IMAGE", "VIDEO", "LINK", "REFERENCE"]).default("REFERENCE"),
  label: optionalText(160),
  url: z.string().trim().min(1).max(4000),
  altText: optionalText(500),
  position: z.number().int().min(0).max(200).optional(),
});

const baseContent = {
  title: z.string().trim().min(1, "Judul wajib diisi.").max(160),
  kind: z.enum(["SOCIAL", "EDITORIAL"]).optional(),
  pillar: z
    .enum([
      "HERITAGE",
      "BAMBOO",
      "MUSIC_EDUCATION",
      "PERFORMANCE",
      "TOURISM",
      "FACILITY_PROGRESS",
      "SUNDANESE_CULTURE",
      "BRAND_CAMPAIGN",
      "OTHER",
    ])
    .optional(),
  objective: z.enum(["AWARENESS", "CONSIDERATION", "CONVERSION", "ENGAGEMENT", "RETENTION"]).optional(),
  platform: z.enum(["INSTAGRAM", "TIKTOK", "YOUTUBE", "FACEBOOK", "MULTIPLE"]).optional(),
  format: z.enum(["CAROUSEL", "SINGLE_IMAGE", "REELS", "STORIES", "ARTICLE"]).optional(),
  campaignId: z.string().trim().max(40).optional().nullable(),
  plannedAt: dateTime,
  ownerId: z.string().trim().max(40).optional().nullable(),
  caption: optionalText(5000),
  hashtags: optionalText(1200),
  callToAction: optionalText(600),
  brief: optionalText(6000),
  notes: optionalText(6000),
  revisions: optionalText(6000),
  isPublic: z.boolean().optional(),
  publishedUrl: z
    .string()
    .trim()
    .max(2000)
    .optional()
    .nullable()
    .refine((value) => !value || /^https?:\/\//i.test(value), "Tautan publikasi harus diawali http(s).")
    .transform((value) => (value ? value : null)),
  tagNames: z.array(z.string().trim().min(1).max(60)).max(20).optional(),
  slides: z.array(slideSchema).max(30).optional(),
  assets: z.array(assetSchema).max(30).optional(),
};

export const createContentSchema = z.object(baseContent);
export const updateContentSchema = z.object(baseContent).partial().refine((value) => Object.keys(value).length > 0, {
  message: "Tidak ada perubahan yang dikirim.",
});

export const transitionSchema = z.object({
  action: z.enum([
    "submit_review",
    "approve",
    "reject",
    "request_changes",
    "move_ready",
    "schedule",
    "unschedule",
    "mark_external_scheduled",
    "mark_published",
    "reopen",
  ]),
  note: optionalText(2000),
  publishedUrl: z
    .string()
    .trim()
    .max(2000)
    .optional()
    .nullable()
    .refine((value) => !value || /^https?:\/\//i.test(value), "Tautan publikasi harus diawali http(s)."),
});

export const listContentQuerySchema = z.object({
  view: z.enum(["all", "month", "week", "list"]).optional(),
  from: z.string().trim().optional(),
  to: z.string().trim().optional(),
  status: z
    .enum([
      "IDEA",
      "SCRIPT",
      "DESIGN",
      "REVIEW",
      "READY",
      "SCHEDULED",
      "PUBLISHED",
      "REJECTED",
      "NEEDS_REVISION",
    ])
    .optional(),
  approvalStatus: z.enum(["NONE", "PENDING", "APPROVED", "REJECTED", "NEEDS_REVISION"]).optional(),
  publicationStatus: z.enum(["UNPUBLISHED", "SCHEDULED_EXTERNALLY", "PUBLISHED", "PUBLICATION_FAILED"]).optional(),
  kind: z.enum(["SOCIAL", "EDITORIAL"]).optional(),
  pillar: z
    .enum([
      "HERITAGE",
      "BAMBOO",
      "MUSIC_EDUCATION",
      "PERFORMANCE",
      "TOURISM",
      "FACILITY_PROGRESS",
      "SUNDANESE_CULTURE",
      "BRAND_CAMPAIGN",
      "OTHER",
    ])
    .optional(),
  campaignId: z.string().trim().max(40).optional(),
  format: z.enum(["CAROUSEL", "SINGLE_IMAGE", "REELS", "STORIES", "ARTICLE"]).optional(),
  q: z.string().trim().max(160).optional(),
  publicOnly: z.enum(["true", "false"]).optional(),
  take: z.coerce.number().int().min(1).max(100).optional(),
  skip: z.coerce.number().int().min(0).max(100_000).optional(),
  order: z.enum(["plannedAt", "updatedAt", "createdAt"]).optional(),
});

export type ListContentQuery = z.infer<typeof listContentQuerySchema>;

export const campaignSchema = z.object({
  name: z.string().trim().min(1).max(160),
  description: optionalText(2000),
  objective: optionalText(200),
  startsAt: dateTime,
  endsAt: dateTime,
  active: z.boolean().optional(),
});

export const tagSchema = z.object({
  name: z.string().trim().min(1).max(60),
});

export const integrationSettingsSchema = z.object({
  accountHandle: z.string().trim().max(120).optional().nullable(),
  notionDatabaseId: z.string().trim().max(200).optional().nullable(),
  notionFieldMap: z
    .object({
      title: z.string().trim().max(80).optional(),
      date: z.string().trim().max(80).optional(),
      caption: z.string().trim().max(80).optional(),
      status: z.string().trim().max(80).optional(),
      format: z.string().trim().max(80).optional(),
    })
    .optional(),
});

export const notionPreviewSchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export const analyticsQuerySchema = z.object({
  from: z.string().trim().optional(),
  to: z.string().trim().optional(),
  campaignId: z.string().trim().max(40).optional(),
  format: z.enum(["CAROUSEL", "SINGLE_IMAGE", "REELS", "STORIES", "ARTICLE"]).optional(),
});
