-- Mark sandbox orders/tickets so simulation data never mixes with real sales
-- and can be cleaned up in one pass. Additive; rollback drops the columns.
ALTER TABLE "ticketing"."Order" ADD COLUMN "isSandbox" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "ticketing"."Ticket" ADD COLUMN "isSandbox" BOOLEAN NOT NULL DEFAULT false;

-- Rollback (manual, if needed before production data exists):
-- ALTER TABLE "ticketing"."Order" DROP COLUMN "isSandbox";
-- ALTER TABLE "ticketing"."Ticket" DROP COLUMN "isSandbox";
