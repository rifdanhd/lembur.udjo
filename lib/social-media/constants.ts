import type {
  ContentApprovalStatus,
  ContentFormat,
  ContentKind,
  ContentObjective,
  ContentPillar,
  ContentPublicationStatus,
  ContentWorkflowStatus,
  SocialPlatform,
} from "@prisma/client";

export const SOCIAL_TARGET_HANDLE = "@lembur.udjo";
export const SOCIAL_TARGET_URL = "https://www.instagram.com/lembur.udjo/";
export const JAKARTA_TIME_ZONE = "Asia/Jakarta";

export const CONTENT_VIEWS = [
  "overview",
  "calendar",
  "library",
  "brief",
  "review",
  "scheduled",
  "analytics",
  "integrations",
] as const;

export type ContentView = (typeof CONTENT_VIEWS)[number];

export const VIEW_LABELS: Record<ContentView, string> = {
  overview: "Overview",
  calendar: "Content Calendar",
  library: "Content Library",
  brief: "Creative Brief",
  review: "Review & Approval",
  scheduled: "Scheduled Posts",
  analytics: "Social Analytics",
  integrations: "Integrations & Settings",
};

export const KIND_LABELS: Record<ContentKind, string> = {
  SOCIAL: "Konten sosial",
  EDITORIAL: "Editorial / artikel",
};

export const PILLAR_LABELS: Record<ContentPillar, string> = {
  HERITAGE: "Warisan & sejarah angklung",
  BAMBOO: "Bambu & konservasi",
  MUSIC_EDUCATION: "Edukasi musik",
  PERFORMANCE: "Pementasan",
  TOURISM: "Pengalaman wisata",
  FACILITY_PROGRESS: "Pembangunan kawasan",
  SUNDANESE_CULTURE: "Budaya Sunda",
  BRAND_CAMPAIGN: "Kampanye merek",
  OTHER: "Lainnya",
};

export const OBJECTIVE_LABELS: Record<ContentObjective, string> = {
  AWARENESS: "Awareness",
  CONSIDERATION: "Consideration",
  CONVERSION: "Conversion",
  ENGAGEMENT: "Engagement",
  RETENTION: "Retention",
};

export const PLATFORM_LABELS: Record<SocialPlatform, string> = {
  INSTAGRAM: "Instagram",
  TIKTOK: "TikTok",
  YOUTUBE: "YouTube",
  FACEBOOK: "Facebook",
  MULTIPLE: "Multi-platform",
};

export const FORMAT_LABELS: Record<ContentFormat, string> = {
  CAROUSEL: "Carousel",
  SINGLE_IMAGE: "Single image",
  REELS: "Reels",
  STORIES: "Stories",
  ARTICLE: "Artikel website",
};

export const WORKFLOW_LABELS: Record<ContentWorkflowStatus, string> = {
  IDEA: "Idea",
  SCRIPT: "Script",
  DESIGN: "Design / Production",
  REVIEW: "Review",
  READY: "Ready",
  SCHEDULED: "Scheduled",
  PUBLISHED: "Published",
  REJECTED: "Rejected",
  NEEDS_REVISION: "Needs Revision",
};

export const APPROVAL_LABELS: Record<ContentApprovalStatus, string> = {
  NONE: "Belum diajukan",
  PENDING: "Menunggu review",
  APPROVED: "Disetujui",
  REJECTED: "Ditolak",
  NEEDS_REVISION: "Perlu revisi",
};

export const PUBLICATION_LABELS: Record<ContentPublicationStatus, string> = {
  UNPUBLISHED: "Belum terbit",
  SCHEDULED_EXTERNALLY: "Scheduled externally",
  PUBLISHED: "Published",
  PUBLICATION_FAILED: "Publikasi gagal",
};

export type SocialRole = "ADMIN" | "STAFF" | "EDITOR" | "REVIEWER" | "VIEWER";

export type SocialAction =
  | "view"
  | "create"
  | "edit"
  | "delete"
  | "submit_review"
  | "approve"
  | "schedule"
  | "publish"
  | "settings";

const ROLE_PERMISSIONS: Record<SocialRole, SocialAction[]> = {
  ADMIN: ["view", "create", "edit", "delete", "submit_review", "approve", "schedule", "publish", "settings"],
  EDITOR: ["view", "create", "edit", "submit_review", "schedule", "publish"],
  REVIEWER: ["view", "approve"],
  VIEWER: ["view"],
  // Legacy ticketing staff keep editorial capability but cannot approve.
  STAFF: ["view", "create", "edit", "submit_review", "schedule", "publish"],
};

export function roleOf(value: string): SocialRole {
  return value in ROLE_PERMISSIONS ? (value as SocialRole) : "VIEWER";
}

export function can(role: string, action: SocialAction): boolean {
  return ROLE_PERMISSIONS[roleOf(role)].includes(action);
}

export const ROLE_LABELS: Record<SocialRole, string> = {
  ADMIN: "Administrator",
  STAFF: "Staff (editor)",
  EDITOR: "Editor",
  REVIEWER: "Reviewer",
  VIEWER: "Viewer",
};

export const EDITORIAL_TAG_SUGGESTIONS = [
  "sejarah-angklung",
  "angklung-buhun",
  "daeng-soetigna",
  "udjo-ngalagena",
  "uum-sumiati",
  "unesco-2010",
  "angklung-journey",
  "pembangunan-lup",
  "kawasan-bambu",
  "workshop",
  "pementasan",
  "pengalaman-wisata",
  "budaya-sunda",
  "sau-vs-lup",
  "pra-pembukaan",
] as const;
