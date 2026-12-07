-- Additive: server-side cart with capacity holds and order ledger snapshot.

ALTER TABLE "ticketing"."Order"
  ADD COLUMN "capacityDay" TEXT,
  ADD COLUMN "capacityDemands" JSONB;

CREATE TABLE "ticketing"."Cart" (
  "id" TEXT NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "visitorId" TEXT,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Cart_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ticketing"."CartItem" (
  "id" TEXT NOT NULL,
  "cartId" TEXT NOT NULL,
  "lineKey" TEXT NOT NULL,
  "example" BOOLEAN NOT NULL DEFAULT false,
  "category" TEXT NOT NULL,
  "categoryName" TEXT,
  "productId" TEXT,
  "scheduleId" TEXT,
  "day" TEXT,
  "date" TEXT NOT NULL,
  "session" TEXT NOT NULL,
  "quantity" INTEGER NOT NULL,
  "demands" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CartItem_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Cart_tokenHash_key" ON "ticketing"."Cart"("tokenHash");
CREATE INDEX "Cart_visitorId_idx" ON "ticketing"."Cart"("visitorId");
CREATE INDEX "Cart_expiresAt_idx" ON "ticketing"."Cart"("expiresAt");
CREATE UNIQUE INDEX "CartItem_cartId_lineKey_key" ON "ticketing"."CartItem"("cartId", "lineKey");
CREATE INDEX "CartItem_cartId_idx" ON "ticketing"."CartItem"("cartId");
CREATE INDEX "CartItem_scheduleId_idx" ON "ticketing"."CartItem"("scheduleId");

ALTER TABLE "ticketing"."Cart"
  ADD CONSTRAINT "Cart_visitorId_fkey" FOREIGN KEY ("visitorId") REFERENCES "ticketing"."VisitorAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "ticketing"."CartItem"
  ADD CONSTRAINT "CartItem_cartId_fkey" FOREIGN KEY ("cartId") REFERENCES "ticketing"."Cart"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Bridge legacy schedule counters into the SCHEDULE dimension once, so the
-- ledger becomes the single source without losing already-held seats.
INSERT INTO "ticketing"."CapacityUsage" ("id", "day", "dimension", "refId", "reserved", "sold", "updatedAt")
SELECT 'cap-' || "id", "date"::text, 'SCHEDULE'::"ticketing"."CapacityDimension", "id", "reserved", "sold", NOW()
FROM "ticketing"."Schedule"
WHERE "reserved" > 0 OR "sold" > 0
ON CONFLICT ("day", "dimension", "refId") DO NOTHING;
