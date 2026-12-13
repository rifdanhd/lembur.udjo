-- LUP Digital Content Management
-- Additive migration only. No ticketing, booking, payment, or Payload table is
-- altered or dropped. All statements are safe to re-run except CREATE TYPE,
-- which is guarded by pg_type checks.

-- Extend the existing staff role enum without redefining it.
ALTER TYPE "AdminRole" ADD VALUE IF NOT EXISTS 'EDITOR';
ALTER TYPE "AdminRole" ADD VALUE IF NOT EXISTS 'REVIEWER';
ALTER TYPE "AdminRole" ADD VALUE IF NOT EXISTS 'VIEWER';

DO $$ BEGIN
  CREATE TYPE "ContentKind" AS ENUM ('SOCIAL', 'EDITORIAL');
EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN
  CREATE TYPE "ContentPillar" AS ENUM ('HERITAGE', 'BAMBOO', 'MUSIC_EDUCATION', 'PERFORMANCE', 'TOURISM', 'FACILITY_PROGRESS', 'SUNDANESE_CULTURE', 'BRAND_CAMPAIGN', 'OTHER');
EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN
  CREATE TYPE "ContentObjective" AS ENUM ('AWARENESS', 'CONSIDERATION', 'CONVERSION', 'ENGAGEMENT', 'RETENTION');
EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN
  CREATE TYPE "SocialPlatform" AS ENUM ('INSTAGRAM', 'TIKTOK', 'YOUTUBE', 'FACEBOOK', 'MULTIPLE');
EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN
  CREATE TYPE "ContentFormat" AS ENUM ('CAROUSEL', 'SINGLE_IMAGE', 'REELS', 'STORIES', 'ARTICLE');
EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN
  CREATE TYPE "ContentWorkflowStatus" AS ENUM ('IDEA', 'SCRIPT', 'DESIGN', 'REVIEW', 'READY', 'SCHEDULED', 'PUBLISHED', 'REJECTED', 'NEEDS_REVISION');
EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN
  CREATE TYPE "ContentApprovalStatus" AS ENUM ('NONE', 'PENDING', 'APPROVED', 'REJECTED', 'NEEDS_REVISION');
EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN
  CREATE TYPE "ContentPublicationStatus" AS ENUM ('UNPUBLISHED', 'SCHEDULED_EXTERNALLY', 'PUBLISHED', 'PUBLICATION_FAILED');
EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN
  CREATE TYPE "ContentSource" AS ENUM ('LOCAL', 'NOTION');
EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN
  CREATE TYPE "ContentAssetKind" AS ENUM ('IMAGE', 'VIDEO', 'LINK', 'REFERENCE');
EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN
  CREATE TYPE "ApprovalDecision" AS ENUM ('APPROVED', 'REJECTED', 'NEEDS_REVISION');
EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN
  CREATE TYPE "PublicationProvider" AS ENUM ('METRICOOL', 'INSTAGRAM', 'MANUAL', 'WEBSITE');
EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN
  CREATE TYPE "PublicationMode" AS ENUM ('LOCAL_ONLY', 'EXTERNAL_HANDOFF', 'OFFICIAL_API');
EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN
  CREATE TYPE "PublicationStatus" AS ENUM ('PLANNED', 'SCHEDULED_EXTERNALLY', 'PUBLISHED', 'FAILED');
EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN
  CREATE TYPE "IntegrationProvider" AS ENUM ('INSTAGRAM', 'METRICOOL', 'NOTION');
EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN
  CREATE TYPE "IntegrationStatus" AS ENUM ('NOT_CONNECTED', 'NEEDS_SETUP', 'CONNECTED', 'ERROR');
EXCEPTION WHEN duplicate_object THEN null; END $$;

CREATE TABLE IF NOT EXISTS "ContentCampaign" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT,
    "objective" TEXT,
    "startsAt" TIMESTAMP(3),
    "endsAt" TIMESTAMP(3),
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ContentCampaign_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "ContentTag" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ContentTag_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "ContentItem" (
    "id" TEXT NOT NULL,
    "externalId" TEXT,
    "kind" "ContentKind" NOT NULL DEFAULT 'SOCIAL',
    "title" TEXT NOT NULL,
    "slug" TEXT,
    "pillar" "ContentPillar" NOT NULL DEFAULT 'HERITAGE',
    "campaignId" TEXT,
    "objective" "ContentObjective" NOT NULL DEFAULT 'AWARENESS',
    "platform" "SocialPlatform" NOT NULL DEFAULT 'INSTAGRAM',
    "format" "ContentFormat" NOT NULL DEFAULT 'CAROUSEL',
    "plannedAt" TIMESTAMP(3),
    "ownerId" TEXT,
    "caption" TEXT,
    "hashtags" TEXT,
    "callToAction" TEXT,
    "brief" TEXT,
    "notes" TEXT,
    "revisions" TEXT,
    "status" "ContentWorkflowStatus" NOT NULL DEFAULT 'IDEA',
    "approvalStatus" "ContentApprovalStatus" NOT NULL DEFAULT 'NONE',
    "publicationStatus" "ContentPublicationStatus" NOT NULL DEFAULT 'UNPUBLISHED',
    "source" "ContentSource" NOT NULL DEFAULT 'LOCAL',
    "isPublic" BOOLEAN NOT NULL DEFAULT false,
    "publishedUrl" TEXT,
    "publishedAt" TIMESTAMP(3),
    "createdById" TEXT,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ContentItem_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "ContentSlide" (
    "id" TEXT NOT NULL,
    "contentId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "headline" TEXT,
    "body" TEXT,
    "visualBrief" TEXT,
    "altText" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ContentSlide_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "ContentAsset" (
    "id" TEXT NOT NULL,
    "contentId" TEXT NOT NULL,
    "kind" "ContentAssetKind" NOT NULL DEFAULT 'REFERENCE',
    "label" TEXT,
    "url" TEXT NOT NULL,
    "altText" TEXT,
    "position" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ContentAsset_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "ContentApproval" (
    "id" TEXT NOT NULL,
    "contentId" TEXT NOT NULL,
    "reviewerId" TEXT,
    "decision" "ApprovalDecision" NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ContentApproval_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "ContentPublication" (
    "id" TEXT NOT NULL,
    "contentId" TEXT NOT NULL,
    "provider" "PublicationProvider" NOT NULL DEFAULT 'METRICOOL',
    "mode" "PublicationMode" NOT NULL DEFAULT 'EXTERNAL_HANDOFF',
    "status" "PublicationStatus" NOT NULL DEFAULT 'PLANNED',
    "scheduledFor" TIMESTAMP(3),
    "publishedAt" TIMESTAMP(3),
    "externalUrl" TEXT,
    "externalId" TEXT,
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ContentPublication_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "SocialIntegration" (
    "id" TEXT NOT NULL,
    "provider" "IntegrationProvider" NOT NULL,
    "status" "IntegrationStatus" NOT NULL DEFAULT 'NOT_CONNECTED',
    "accountHandle" TEXT,
    "config" JSONB,
    "lastSyncAt" TIMESTAMP(3),
    "lastError" TEXT,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "SocialIntegration_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "SyncLog" (
    "id" TEXT NOT NULL,
    "provider" "IntegrationProvider" NOT NULL,
    "direction" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "created" INTEGER NOT NULL DEFAULT 0,
    "updated" INTEGER NOT NULL DEFAULT 0,
    "skipped" INTEGER NOT NULL DEFAULT 0,
    "message" TEXT,
    "metadata" JSONB,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),
    CONSTRAINT "SyncLog_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "ContentActivityLog" (
    "id" TEXT NOT NULL,
    "contentId" TEXT,
    "actorId" TEXT,
    "action" TEXT NOT NULL,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ContentActivityLog_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "SocialMetric" (
    "id" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "metricKey" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "contentId" TEXT,
    "followers" INTEGER,
    "reach" INTEGER,
    "views" INTEGER,
    "interactions" INTEGER,
    "saves" INTEGER,
    "shares" INTEGER,
    "engagementRate" DOUBLE PRECISION,
    "source" TEXT NOT NULL,
    "capturedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SocialMetric_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "_ContentTags" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,
    CONSTRAINT "_ContentTags_AB_pkey" PRIMARY KEY ("A","B")
);

CREATE UNIQUE INDEX IF NOT EXISTS "ContentCampaign_slug_key" ON "ContentCampaign"("slug");
CREATE INDEX IF NOT EXISTS "ContentCampaign_active_startsAt_idx" ON "ContentCampaign"("active", "startsAt");
CREATE UNIQUE INDEX IF NOT EXISTS "ContentTag_name_key" ON "ContentTag"("name");
CREATE UNIQUE INDEX IF NOT EXISTS "ContentTag_slug_key" ON "ContentTag"("slug");
CREATE INDEX IF NOT EXISTS "ContentTag_name_idx" ON "ContentTag"("name");
CREATE UNIQUE INDEX IF NOT EXISTS "ContentItem_externalId_key" ON "ContentItem"("externalId");
CREATE UNIQUE INDEX IF NOT EXISTS "ContentItem_slug_key" ON "ContentItem"("slug");
CREATE INDEX IF NOT EXISTS "ContentItem_status_plannedAt_idx" ON "ContentItem"("status", "plannedAt");
CREATE INDEX IF NOT EXISTS "ContentItem_kind_approvalStatus_idx" ON "ContentItem"("kind", "approvalStatus");
CREATE INDEX IF NOT EXISTS "ContentItem_publicationStatus_plannedAt_idx" ON "ContentItem"("publicationStatus", "plannedAt");
CREATE INDEX IF NOT EXISTS "ContentItem_campaignId_idx" ON "ContentItem"("campaignId");
CREATE INDEX IF NOT EXISTS "ContentItem_ownerId_idx" ON "ContentItem"("ownerId");
CREATE INDEX IF NOT EXISTS "ContentItem_isPublic_approvalStatus_idx" ON "ContentItem"("isPublic", "approvalStatus");
CREATE INDEX IF NOT EXISTS "ContentSlide_contentId_idx" ON "ContentSlide"("contentId");
CREATE UNIQUE INDEX IF NOT EXISTS "ContentSlide_contentId_position_key" ON "ContentSlide"("contentId", "position");
CREATE INDEX IF NOT EXISTS "ContentAsset_contentId_idx" ON "ContentAsset"("contentId");
CREATE INDEX IF NOT EXISTS "ContentApproval_contentId_createdAt_idx" ON "ContentApproval"("contentId", "createdAt");
CREATE INDEX IF NOT EXISTS "ContentApproval_reviewerId_idx" ON "ContentApproval"("reviewerId");
CREATE INDEX IF NOT EXISTS "ContentPublication_contentId_status_idx" ON "ContentPublication"("contentId", "status");
CREATE INDEX IF NOT EXISTS "ContentPublication_status_scheduledFor_idx" ON "ContentPublication"("status", "scheduledFor");
CREATE UNIQUE INDEX IF NOT EXISTS "SocialIntegration_provider_key" ON "SocialIntegration"("provider");
CREATE INDEX IF NOT EXISTS "SocialIntegration_provider_status_idx" ON "SocialIntegration"("provider", "status");
CREATE INDEX IF NOT EXISTS "SyncLog_provider_startedAt_idx" ON "SyncLog"("provider", "startedAt");
CREATE INDEX IF NOT EXISTS "ContentActivityLog_contentId_createdAt_idx" ON "ContentActivityLog"("contentId", "createdAt");
CREATE INDEX IF NOT EXISTS "ContentActivityLog_actorId_createdAt_idx" ON "ContentActivityLog"("actorId", "createdAt");
CREATE UNIQUE INDEX IF NOT EXISTS "SocialMetric_metricKey_key" ON "SocialMetric"("metricKey");
CREATE INDEX IF NOT EXISTS "SocialMetric_provider_date_idx" ON "SocialMetric"("provider", "date");
CREATE INDEX IF NOT EXISTS "SocialMetric_contentId_date_idx" ON "SocialMetric"("contentId", "date");
CREATE INDEX IF NOT EXISTS "_ContentTags_B_index" ON "_ContentTags"("B");

DO $$ BEGIN
  ALTER TABLE "ContentItem" ADD CONSTRAINT "ContentItem_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "ContentCampaign"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN
  ALTER TABLE "ContentItem" ADD CONSTRAINT "ContentItem_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN
  ALTER TABLE "ContentItem" ADD CONSTRAINT "ContentItem_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN
  ALTER TABLE "ContentItem" ADD CONSTRAINT "ContentItem_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN
  ALTER TABLE "ContentSlide" ADD CONSTRAINT "ContentSlide_contentId_fkey" FOREIGN KEY ("contentId") REFERENCES "ContentItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN
  ALTER TABLE "ContentAsset" ADD CONSTRAINT "ContentAsset_contentId_fkey" FOREIGN KEY ("contentId") REFERENCES "ContentItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN
  ALTER TABLE "ContentApproval" ADD CONSTRAINT "ContentApproval_contentId_fkey" FOREIGN KEY ("contentId") REFERENCES "ContentItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN
  ALTER TABLE "ContentApproval" ADD CONSTRAINT "ContentApproval_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN
  ALTER TABLE "ContentPublication" ADD CONSTRAINT "ContentPublication_contentId_fkey" FOREIGN KEY ("contentId") REFERENCES "ContentItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN
  ALTER TABLE "SocialIntegration" ADD CONSTRAINT "SocialIntegration_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN
  ALTER TABLE "ContentActivityLog" ADD CONSTRAINT "ContentActivityLog_contentId_fkey" FOREIGN KEY ("contentId") REFERENCES "ContentItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN
  ALTER TABLE "ContentActivityLog" ADD CONSTRAINT "ContentActivityLog_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN
  ALTER TABLE "SocialMetric" ADD CONSTRAINT "SocialMetric_contentId_fkey" FOREIGN KEY ("contentId") REFERENCES "ContentItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN
  ALTER TABLE "_ContentTags" ADD CONSTRAINT "_ContentTags_A_fkey" FOREIGN KEY ("A") REFERENCES "ContentItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN
  ALTER TABLE "_ContentTags" ADD CONSTRAINT "_ContentTags_B_fkey" FOREIGN KEY ("B") REFERENCES "ContentTag"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

CREATE TABLE IF NOT EXISTS "SocialAccount" (
    "id" TEXT NOT NULL,
    "provider" "IntegrationProvider" NOT NULL DEFAULT 'INSTAGRAM',
    "externalId" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "displayName" TEXT,
    "pageId" TEXT,
    "pageName" TEXT,
    "accessTokenEncrypted" TEXT NOT NULL,
    "tokenType" TEXT NOT NULL DEFAULT 'PAGE',
    "scopes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "tokenExpiresAt" TIMESTAMP(3),
    "connectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "verifiedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "SocialAccount_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "SocialAccount_provider_externalId_key" ON "SocialAccount"("provider", "externalId");
CREATE INDEX IF NOT EXISTS "SocialAccount_provider_isActive_idx" ON "SocialAccount"("provider", "isActive");
