-- CapacityUsage is the authoritative allocation ledger. Legacy Schedule
-- counters remain for diagnostics and must not constrain valid ledger updates.
ALTER TABLE "ticketing"."Schedule" DROP CONSTRAINT IF EXISTS "Schedule_quota_check";
ALTER TABLE "ticketing"."Schedule" ADD CONSTRAINT "Schedule_mirror_nonnegative_check"
  CHECK (capacity >= 0 AND reserved >= 0 AND sold >= 0);
