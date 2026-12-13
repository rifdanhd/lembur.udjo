export type Slide = {
  id?: string;
  position?: number;
  headline: string | null;
  body: string | null;
  visualBrief: string | null;
  altText: string | null;
};

export type Asset = {
  id?: string;
  kind: "IMAGE" | "VIDEO" | "LINK" | "REFERENCE";
  label: string | null;
  url: string;
  altText?: string | null;
  position?: number;
};

export type Content = {
  id: string;
  externalId: string | null;
  kind: "SOCIAL" | "EDITORIAL";
  title: string;
  slug: string | null;
  pillar: string;
  campaignId: string | null;
  campaign: { id: string; name: string; slug: string } | null;
  objective: string;
  platform: string;
  format: string;
  plannedAt: string | null;
  ownerId: string | null;
  owner: { id: string; name: string | null; email: string } | null;
  caption: string | null;
  hashtags: string | null;
  callToAction: string | null;
  brief: string | null;
  notes: string | null;
  revisions: string | null;
  status: string;
  approvalStatus: string;
  publicationStatus: string;
  source: "LOCAL" | "NOTION";
  isPublic: boolean;
  publishedUrl: string | null;
  publishedAt: string | null;
  tags: Array<{ id: string; name: string; slug: string }>;
  slides: Slide[];
  assets: Asset[];
  approvals: Array<{ id: string; decision: string; note: string | null; createdAt: string; reviewer: string }>;
  publications: Array<{
    id: string;
    provider: string;
    mode: string;
    status: string;
    scheduledFor: string | null;
    publishedAt: string | null;
    externalUrl: string | null;
    error: string | null;
  }>;
  createdAt: string;
  updatedAt: string;
};

export type Overview = {
  month: string;
  counts: {
    thisMonth: number;
    pendingReview: number;
    approved: number;
    scheduled: number;
    publishedThisMonth: number;
    editorial: number;
  };
  upcoming: Content[];
  integrations: Integration[];
  generatedAt: string;
};

export type Integration = {
  provider: "INSTAGRAM" | "METRICOOL" | "NOTION";
  label: string;
  status: "NOT_CONNECTED" | "NEEDS_SETUP" | "CONNECTED" | "ERROR";
  configured: boolean;
  accountHandle: string | null;
  accountUrl: string | null;
  lastSyncAt: string | null;
  lastError: string | null;
  notes: string[];
  requiredEnv: string[];
  config: Record<string, unknown>;
};

export type Campaign = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  objective: string | null;
  startsAt: string | null;
  endsAt: string | null;
  active: boolean;
  itemCount: number;
};

export type Tag = { id: string; name: string; slug: string; itemCount: number };

export type Member = { id: string; name: string | null; email: string; role: string };

export type SyncLog = {
  id: string;
  provider: string;
  direction: string;
  status: string;
  created: number;
  updated: number;
  skipped: number;
  message: string | null;
  startedAt: string;
  finishedAt: string | null;
};

export type Analytics = {
  available: boolean;
  reason: string | null;
  range: { from: string; to: string };
  sources: string[];
  lastCapturedAt: string | null;
  totals: {
    followers: number | null;
    reach: number | null;
    views: number | null;
    interactions: number | null;
    saves: number | null;
    shares: number | null;
    engagementRate: number | null;
  } | null;
  byFormat: Array<{ key: string; reach: number | null; views: number | null; interactions: number | null; count: number }>;
  byCampaign: Array<{ key: string; reach: number | null; views: number | null; interactions: number | null; count: number }>;
  series: Array<Record<string, unknown>>;
  };
