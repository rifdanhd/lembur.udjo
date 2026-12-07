-- Additive only: legacy visitors stay unverified and keep a NULL WhatsApp.
ALTER TABLE "VisitorAccount" ADD COLUMN "whatsapp" TEXT;

CREATE TABLE "EmailVerificationOtp" (
  "visitorId" TEXT NOT NULL,
  "codeHash" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "resendAfter" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "EmailVerificationOtp_pkey" PRIMARY KEY ("visitorId"),
  CONSTRAINT "EmailVerificationOtp_attempts_check" CHECK ("attempts" BETWEEN 0 AND 5),
  CONSTRAINT "EmailVerificationOtp_visitorId_fkey" FOREIGN KEY ("visitorId")
    REFERENCES "VisitorAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "EmailVerificationOtp_expiresAt_idx" ON "EmailVerificationOtp"("expiresAt");
