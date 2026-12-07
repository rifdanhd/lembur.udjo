-- Stage 7 adds a self-cancellation email; the outbox kind check was created
-- inline with the table, so it must be widened in place.
ALTER TABLE "ticketing"."EmailDelivery" DROP CONSTRAINT "EmailDelivery_kind_check";
ALTER TABLE "ticketing"."EmailDelivery" ADD CONSTRAINT "EmailDelivery_kind_check"
  CHECK ("kind" IN ('RESERVATION', 'PAYMENT', 'TICKETS', 'CANCELLED'));
