-- Stage 6: check-in gate (physical wristbands + offline device assignments).
-- Additive only; existing tickets/check-ins stay untouched.

CREATE TYPE "ticketing"."WristbandStatus" AS ENUM ('ISSUED', 'VOID');

CREATE TABLE "ticketing"."Wristband" (
  "id" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "ticketId" TEXT NOT NULL,
  "status" "ticketing"."WristbandStatus" NOT NULL DEFAULT 'ISSUED',
  "issuedById" TEXT,
  "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "voidedAt" TIMESTAMP(3),
  CONSTRAINT "Wristband_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Wristband_code_key" ON "ticketing"."Wristband"("code");
CREATE UNIQUE INDEX "Wristband_ticketId_key" ON "ticketing"."Wristband"("ticketId");
CREATE INDEX "Wristband_issuedById_idx" ON "ticketing"."Wristband"("issuedById");
ALTER TABLE "ticketing"."Wristband" ADD CONSTRAINT "Wristband_ticketId_fkey"
  FOREIGN KEY ("ticketId") REFERENCES "ticketing"."Ticket"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ticketing"."Wristband" ADD CONSTRAINT "Wristband_issuedById_fkey"
  FOREIGN KEY ("issuedById") REFERENCES "ticketing"."User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "ticketing"."OfflineAssignment" (
  "id" TEXT NOT NULL,
  "label" TEXT NOT NULL,
  "scheduleId" TEXT NOT NULL,
  "date" DATE NOT NULL,
  "session" TEXT NOT NULL,
  "staffId" TEXT NOT NULL,
  "createdById" TEXT NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "deviceId" TEXT,
  "boundAt" TIMESTAMP(3),
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "revokedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "OfflineAssignment_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "OfflineAssignment_tokenHash_key" ON "ticketing"."OfflineAssignment"("tokenHash");
CREATE INDEX "OfflineAssignment_date_session_idx" ON "ticketing"."OfflineAssignment"("date", "session");
CREATE INDEX "OfflineAssignment_staffId_createdAt_idx" ON "ticketing"."OfflineAssignment"("staffId", "createdAt");
ALTER TABLE "ticketing"."OfflineAssignment" ADD CONSTRAINT "OfflineAssignment_scheduleId_fkey"
  FOREIGN KEY ("scheduleId") REFERENCES "ticketing"."Schedule"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ticketing"."OfflineAssignment" ADD CONSTRAINT "OfflineAssignment_staffId_fkey"
  FOREIGN KEY ("staffId") REFERENCES "ticketing"."User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ticketing"."OfflineAssignment" ADD CONSTRAINT "OfflineAssignment_createdById_fkey"
  FOREIGN KEY ("createdById") REFERENCES "ticketing"."User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "ticketing"."OfflineCheckIn" (
  "id" TEXT NOT NULL,
  "assignmentId" TEXT NOT NULL,
  "clientEventId" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "checkedAt" TIMESTAMP(3) NOT NULL,
  "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "wristband" TEXT,
  "result" TEXT NOT NULL,
  "reason" TEXT,
  CONSTRAINT "OfflineCheckIn_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "OfflineCheckIn_assignmentId_clientEventId_key" ON "ticketing"."OfflineCheckIn"("assignmentId", "clientEventId");
CREATE INDEX "OfflineCheckIn_assignmentId_receivedAt_idx" ON "ticketing"."OfflineCheckIn"("assignmentId", "receivedAt");
ALTER TABLE "ticketing"."OfflineCheckIn" ADD CONSTRAINT "OfflineCheckIn_assignmentId_fkey"
  FOREIGN KEY ("assignmentId") REFERENCES "ticketing"."OfflineAssignment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
