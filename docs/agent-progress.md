# Agent progress

## 2026-12-11 — P0 integration on `feat/public-portal-ui-reconcile`

Baseline: `e78c28e` (green public portal UI + QRIS/service fee/phone OTP/MONITOR).

### Completed
- Added authoritative capacity ledger (`CapacityUsage` / `CapacityLimit` / `ClosedDate` / `BundleItem`) with additive migration `20261211100000_ticketing_capacity_ledger`; legacy `Schedule.reserved/sold` demoted to diagnostic mirror.
- Checkout reservation now holds capacity atomically inside the order transaction; expiry, settlement, denial, and refund paths release/commit ledger holds and tolerate mirror drift without blocking valid ledger updates.
- Catalog and admin capacity reads use the ledger; admin schedule shrink/move validation uses ledger usage.
- Added sandbox markers (`Order.isSandbox`, `Ticket.isSandbox`); gate check-in rejects sandbox tickets unless an explicit isolated-test flag is set on a disposable local DB.
- Sandbox config now rejects production-shaped Midtrans keys and keeps sandbox/production mutually exclusive; sandbox checkout still requires `TICKETING_SALES_APPROVED=true`.
- Kept localStorage cart, public portal UI, QRIS Core API + service fee, phone OTP, MONITOR role, and account pages unchanged.

### Tests
- `npm run test:ticketing`: **50/50 PASS** (concurrency, signed webhook replay, late settlement, quota release, sandbox gate, QRIS charge, admin ledger validation).
- `npm run test:booking-browser`: **32/32 PASS** at desktop/tablet/mobile.
- `npx tsc --noEmit`: PASS.
- `npx eslint` on touched files: PASS.

### Remaining / next
- Apply the migration to an approved staging copy after backup + reconciliation; not applied to shared/production DB.
- Real Midtrans HTTPS webhook, email inbox, physical gate camera, and production adapter remain out of scope/blocked.
- No push, merge, or deploy performed.
