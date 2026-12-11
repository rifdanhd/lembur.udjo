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

## 2026-12-11 — Local demo readiness on top of `7960175`

- Pushed integration commit `7960175` to `origin/feat/public-portal-ui-reconcile` (no merge, no deploy).
- Added `scripts/demo-setup.mjs`: isolated local seed (3 products, 42 sessions, visitor/STAFF/ADMIN/MONITOR accounts) with a hard guard on `postgresql://localhost/lembur_ticket_demo`.
- Added `scripts/demo-pay.mjs`: simulated QR and settlement without any Midtrans request, same local-database guard.
- Added `localDemoPaymentEnabled()` so local checkout skips the gateway only for `TICKETING_DEMO_PAYMENT=true` on the isolated demo database and non-production.
- Verified manual flow on localhost: login → select date/session → cart → checkout → order → simulated QR → PAID → PDF, with zero outbound Midtrans requests.
- Verified local schema migration `20261211100000_ticketing_capacity_ledger` and demo seed against the latest schema.
- Visual check at 1440/768/390 px: no horizontal overflow; Barlow nav/body components and Libre Caslon headings retained; green palette `#1f4d36` retained. Only real difference vs live public is data state (demo sales open vs live sales closed) and the Next.js dev badge.
- Re-ran `npm run test:ticketing` (51/51 PASS), `npm run test:booking-browser` (32/32 PASS), `npx tsc --noEmit`, and focused ESLint: PASS.
- Guide: `docs/ticketing-local-demo.md`.
