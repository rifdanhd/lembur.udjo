-- Additive P0 integration: capacity ledger, sandbox markers, and legacy mirror
-- demotion. No existing column, table, or row is dropped or rewritten.

CREATE TYPE "ticketing"."TicketClass" AS ENUM ('MASUK', 'ATRAKSI', 'BUNDLING');
CREATE TYPE "ticketing"."VisitType" AS ENUM ('INDIVIDU', 'KELUARGA', 'ROMBONGAN_SEKOLAH', 'KORPORAT', 'KOMUNITAS');
CREATE TYPE "ticketing"."CapacityDimension" AS ENUM ('TICKET_CLASS', 'PRODUCT', 'BUNDLE', 'SCHEDULE', 'VISIT_TYPE', 'INSTITUTION');

ALTER TABLE "ticketing"."Product"
  ADD COLUMN "ticketClass" "ticketing"."TicketClass" NOT NULL DEFAULT 'MASUK',
  ADD COLUMN "allowedWeekdays" INTEGER[] NOT NULL DEFAULT ARRAY[]::INTEGER[];

CREATE TABLE "ticketing"."ClosedDate" (
  "id" TEXT NOT NULL,
  "date" DATE NOT NULL,
  "reason" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ClosedDate_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ClosedDate_date_key" ON "ticketing"."ClosedDate"("date");

CREATE TABLE "ticketing"."BundleItem" (
  "bundleId" TEXT NOT NULL,
  "componentId" TEXT NOT NULL,
  "quantity" INTEGER NOT NULL DEFAULT 1,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "BundleItem_pkey" PRIMARY KEY ("bundleId", "componentId"),
  CONSTRAINT "BundleItem_quantity_check" CHECK ("quantity" > 0),
  CONSTRAINT "BundleItem_bundleId_fkey" FOREIGN KEY ("bundleId") REFERENCES "ticketing"."Product"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "BundleItem_componentId_fkey" FOREIGN KEY ("componentId") REFERENCES "ticketing"."Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "BundleItem_componentId_idx" ON "ticketing"."BundleItem"("componentId");

CREATE TABLE "ticketing"."CapacityLimit" (
  "id" TEXT NOT NULL,
  "day" TEXT NOT NULL,
  "dimension" "ticketing"."CapacityDimension" NOT NULL,
  "refId" TEXT NOT NULL,
  "capacity" INTEGER NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CapacityLimit_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CapacityLimit_capacity_check" CHECK ("capacity" > 0)
);
CREATE UNIQUE INDEX "CapacityLimit_day_dimension_refId_key" ON "ticketing"."CapacityLimit"("day", "dimension", "refId");
CREATE INDEX "CapacityLimit_dimension_refId_idx" ON "ticketing"."CapacityLimit"("dimension", "refId");

CREATE TABLE "ticketing"."CapacityUsage" (
  "id" TEXT NOT NULL,
  "day" TEXT NOT NULL,
  "dimension" "ticketing"."CapacityDimension" NOT NULL,
  "refId" TEXT NOT NULL,
  "reserved" INTEGER NOT NULL DEFAULT 0,
  "sold" INTEGER NOT NULL DEFAULT 0,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CapacityUsage_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CapacityUsage_counts_check" CHECK ("reserved" >= 0 AND "sold" >= 0)
);
CREATE UNIQUE INDEX "CapacityUsage_day_dimension_refId_key" ON "ticketing"."CapacityUsage"("day", "dimension", "refId");
CREATE INDEX "CapacityUsage_dimension_refId_idx" ON "ticketing"."CapacityUsage"("dimension", "refId");

ALTER TABLE "ticketing"."Order"
  ADD COLUMN "capacityDay" TEXT,
  ADD COLUMN "capacityDemands" JSONB,
  ADD COLUMN "isSandbox" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "ticketing"."Ticket" ADD COLUMN "isSandbox" BOOLEAN NOT NULL DEFAULT false;

-- Bridge legacy schedule counters into the SCHEDULE dimension once, so the
-- ledger becomes the single source without losing already-held seats.
INSERT INTO "ticketing"."CapacityUsage" ("id", "day", "dimension", "refId", "reserved", "sold", "updatedAt")
SELECT 'cap-' || "id", "date"::text, 'SCHEDULE'::"ticketing"."CapacityDimension", "id", "reserved", "sold", NOW()
FROM "ticketing"."Schedule"
WHERE "reserved" > 0 OR "sold" > 0
ON CONFLICT ("day", "dimension", "refId") DO NOTHING;

-- CapacityUsage is the authoritative allocation ledger. Legacy Schedule
-- counters remain for diagnostics and must not constrain valid ledger updates.
ALTER TABLE "ticketing"."Schedule" DROP CONSTRAINT IF EXISTS "Schedule_quota_check";
ALTER TABLE "ticketing"."Schedule" ADD CONSTRAINT "Schedule_mirror_nonnegative_check"
  CHECK (capacity >= 0 AND reserved >= 0 AND sold >= 0);
