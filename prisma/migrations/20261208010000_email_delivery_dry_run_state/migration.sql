-- Izinkan status DRY_RUN pada EmailDelivery untuk menandai pesan uji coba
-- yang tidak benar-benar dikirim (sandbox, penerima di luar allowlist).
-- Additive; rollback mengembalikan daftar state lama.
ALTER TABLE "ticketing"."EmailDelivery" DROP CONSTRAINT "EmailDelivery_state_check";
ALTER TABLE "ticketing"."EmailDelivery" ADD CONSTRAINT "EmailDelivery_state_check"
  CHECK ("state" IN ('PENDING', 'SENDING', 'SENT', 'FAILED', 'CANCELLED', 'DRY_RUN'));

-- Rollback (manual, jika diperlukan sebelum data produksi menggunakan DRY_RUN):
-- ALTER TABLE "ticketing"."EmailDelivery" DROP CONSTRAINT "EmailDelivery_state_check";
-- ALTER TABLE "ticketing"."EmailDelivery" ADD CONSTRAINT "EmailDelivery_state_check"
--   CHECK ("state" IN ('PENDING', 'SENDING', 'SENT', 'FAILED', 'CANCELLED'));
