// Local-only browser acceptance for the offline gate panel. Never load shared .env files.
import { chromium } from '@playwright/test';
import { PrismaClient } from '@prisma/client';
import { randomBytes, randomUUID } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { assertLocalAuthDatabase } from '../lib/ticketing/local-config.ts';
import { hashPassword } from '../lib/ticketing/visitor-auth.ts';

assertLocalAuthDatabase();
const db = new PrismaClient();
const base = 'http://app.localhost:3001';
const password = 'Gate-Lokal-Panjang-123';
const suffix = `offline-${randomUUID()}`;
const evidence = '.local/checkin-offline';
const results = [];
let browser;
const contexts = [];

function pass(id, actual) { results.push({ id, status: 'PASS', actual }); console.log('PASS', id, actual); }
const jakartaDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

async function context() { const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } }); contexts.push(ctx); return ctx; }

async function login(page, email) {
  await page.goto(base + '/admin/check-in', { waitUntil: 'networkidle' });
  // The click must land after hydration; otherwise the native fallback submits.
  await page.waitForTimeout(300);
  await page.getByLabel('Email petugas', { exact: true }).fill(email);
  await page.getByLabel('Kata sandi', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Masuk sebagai petugas', exact: true }).click();
  await page.getByText('Petugas:', { exact: false }).waitFor();
}

const fixtures = { admin: null, staff: null, product: null, schedule: null, customer: null, order: null, item: null, ticket: null };

try {
  for (let i = 0; i < 90; i++) {
    // Node cannot resolve app.localhost; probe the loopback address with the app Host header.
    try { if ((await fetch('http://127.0.0.1:3001/admin/check-in', { headers: { Host: 'app.localhost:3001' } })).ok) break; } catch { /* starting */ }
    if (i === 89) throw Error('Server lokal port 3001 belum siap.');
    await new Promise(resolve => setTimeout(resolve, 1000));
  }

  // Fixtures: one paid ticket for the last session today (WIB).
  fixtures.admin = await db.user.create({ data: { name: 'Admin Offline', email: `admin@${suffix}.test`, role: 'ADMIN', passwordHash: await hashPassword(password) } });
  fixtures.staff = await db.user.create({ data: { name: 'Petugas Offline', email: `staff@${suffix}.test`, role: 'STAFF', passwordHash: await hashPassword(password) } });
  fixtures.product = await db.product.create({ data: { name: 'Tiket Offline', slug: suffix, type: 'ADULT', price: 75000 } });
  // Sessions are unique per date; a previous aborted run may already own this one.
  const existingSchedule = await db.schedule.findFirst({ where: { date: new Date(`${jakartaDay}T00:00:00Z`), session: '23:59' } });
  fixtures.createdSchedule = !existingSchedule;
  fixtures.schedule = existingSchedule ?? await db.schedule.create({ data: { date: new Date(`${jakartaDay}T00:00:00Z`), session: '23:59', capacity: 10 } });
  fixtures.customer = await db.customer.create({ data: { name: 'Tamu Offline', email: `guest@${suffix}.test` } });
  fixtures.order = await db.order.create({ data: { orderNumber: `LU-${randomBytes(12).toString('hex')}`, customerId: fixtures.customer.id, status: 'PAID', totalAmount: 75000, expiresAt: new Date(Date.now() + 3_600_000), paidAt: new Date() } });
  fixtures.item = await db.orderItem.create({ data: { orderId: fixtures.order.id, productId: fixtures.product.id, scheduleId: fixtures.schedule.id, productName: fixtures.product.name, unitPrice: 75000, quantity: 1, lineTotal: 75000 } });
  const ticketCode = `LUT-${randomBytes(12).toString('hex')}`;
  fixtures.ticket = await db.ticket.create({ data: { orderId: fixtures.order.id, orderItemId: fixtures.item.id, code: ticketCode, qrToken: randomBytes(32).toString('hex') } });
  const wristbandCode = `LUB-${randomBytes(8).toString('hex')}`;

  browser = await chromium.launch({ headless: true, channel: 'chromium', args: ['--host-resolver-rules=MAP app.localhost 127.0.0.1'] });
  mkdirSync(evidence, { recursive: true });

  // Admin creates the distribution and reads the one-time token.
  const adminContext = await context(), adminPage = await adminContext.newPage();
  adminPage.setDefaultTimeout(60000);
  await login(adminPage, fixtures.admin.email);
  await adminPage.goto(base + '/admin/tiket/offline', { waitUntil: 'networkidle' });
  await adminPage.getByLabel('Nama pembagian', { exact: true }).fill('Gate browser');
  await adminPage.locator('select[name=scheduleId]').selectOption(fixtures.schedule.id);
  await adminPage.locator('select[name=staffId]').selectOption(fixtures.staff.id);
  await adminPage.getByRole('button', { name: 'Buat token offline', exact: true }).click();
  await adminPage.getByText('Token untuk Gate browser', { exact: true }).waitFor();
  const token = (await adminPage.locator('div[role=status] code').textContent()).trim();
  assert.equal(token.length, 64);
  const assignment = await db.offlineAssignment.findFirstOrThrow({ where: { staffId: fixtures.staff.id } });
  assert.equal(assignment.deviceId, null);
  await adminPage.screenshot({ path: `${evidence}/admin-token.png`, fullPage: true });
  pass('ADMIN-TOKEN', 'Admin UI created an unbound distribution and showed a 64-character token once');

  // Gate device downloads the manifest with the same token.
  const gateContext = await context(), gatePage = await gateContext.newPage();
  gatePage.setDefaultTimeout(60000);
  await login(gatePage, fixtures.staff.email);
  await gatePage.getByLabel('Token pembagian offline', { exact: true }).fill(token);
  await gatePage.getByRole('button', { name: 'Unduh daftar tiket', exact: true }).click();
  await gatePage.getByText('Daftar offline siap', { exact: false }).waitFor();
  const bound = await db.offlineAssignment.findUniqueOrThrow({ where: { id: assignment.id } });
  assert.ok(bound.deviceId && bound.deviceId.startsWith('gate-'), 'Assignment binds the gate device');
  await gatePage.screenshot({ path: `${evidence}/gate-manifest.png`, fullPage: true });
  pass('GATE-MANIFEST', 'Gate device downloaded 1 ticket and bound the assignment to its browser profile');

  // Real offline: the browser loses the network, check-in is queued locally.
  await gateContext.setOffline(true);
  await gatePage.getByLabel('Kode tiket atau isi QR', { exact: true }).fill(ticketCode);
  await gatePage.getByLabel('Kode gelang (opsional, untuk gelang cetak)', { exact: true }).fill(wristbandCode);
  await gatePage.getByRole('button', { name: 'Check-in offline', exact: true }).click();
  await gatePage.getByText('tercatat offline', { exact: false }).waitFor();
  assert.equal(await db.checkIn.count({ where: { ticket: { code: ticketCode } } }), 0);
  const cached = await gatePage.evaluate(() => JSON.parse(localStorage.getItem('lup-checkin-offline')));
  assert.equal(cached.queue.length, 1);
  assert.equal(cached.queue[0].wristband, wristbandCode);
  await gatePage.screenshot({ path: `${evidence}/gate-offline-queue.png`, fullPage: true });
  pass('GATE-OFFLINE', 'With the network disabled the scan was queued in localStorage and nothing reached the server');

  // Network returns: the queue syncs exactly once.
  await gateContext.setOffline(false);
  await gatePage.getByRole('button', { name: /Sinkronkan 1 check-in/ }).click();
  await gatePage.getByText('1 check-in tersinkron', { exact: false }).waitFor();
  const used = await db.ticket.findFirstOrThrow({ where: { code: ticketCode }, include: { wristband: true } });
  assert.equal(used.status, 'USED');
  assert.equal(used.wristband?.code, wristbandCode);
  assert.equal(await db.checkIn.count({ where: { ticketId: used.id } }), 1);
  const event = await db.offlineCheckIn.findFirstOrThrow({ where: { assignmentId: assignment.id } });
  assert.equal(event.result, 'APPLIED');
  await gatePage.screenshot({ path: `${evidence}/gate-synced.png`, fullPage: true });
  pass('GATE-SYNC', 'Queue synced once: ticket USED, wristband recorded, one offline event APPLIED');
} catch (error) {
  results.push({ id: 'RUN', status: 'FAIL', actual: error.message });
  console.error(error);
  process.exitCode = 1;
} finally {
  mkdirSync(evidence, { recursive: true });
  writeFileSync(`${evidence}/results.json`, JSON.stringify({ runAt: new Date().toISOString(), database: '127.0.0.1:55432/ticketing_auth_local only', results }, null, 2));
  for (const ctx of contexts) await ctx.close().catch(() => {});
  await browser?.close().catch(() => {});
  // Delete by id in FK order; relation filters on RESTRICT keys are easy to miss.
  if (fixtures.staff) {
    const assignments = await db.offlineAssignment.findMany({ where: { staffId: fixtures.staff.id }, select: { id: true } });
    await db.offlineCheckIn.deleteMany({ where: { assignmentId: { in: assignments.map(row => row.id) } } });
    await db.offlineAssignment.deleteMany({ where: { staffId: fixtures.staff.id } });
  }
  if (fixtures.ticket) {
    await db.wristband.deleteMany({ where: { ticketId: fixtures.ticket.id } });
    await db.checkIn.deleteMany({ where: { ticketId: fixtures.ticket.id } });
    await db.ticket.deleteMany({ where: { id: fixtures.ticket.id } });
  }
  if (fixtures.item) await db.orderItem.deleteMany({ where: { id: fixtures.item.id } });
  if (fixtures.order) await db.order.deleteMany({ where: { id: fixtures.order.id } });
  if (fixtures.customer) await db.customer.deleteMany({ where: { id: fixtures.customer.id } });
  if (fixtures.product) await db.product.deleteMany({ where: { id: fixtures.product.id } });
  // Reused sessions belong to the local harness; only delete one this run created.
  if (fixtures.schedule?.id && fixtures.createdSchedule) await db.schedule.deleteMany({ where: { id: fixtures.schedule.id } });
  if (fixtures.staff) { await db.staffSession.deleteMany({ where: { userId: fixtures.staff.id } }); await db.user.deleteMany({ where: { id: fixtures.staff.id } }); }
  if (fixtures.admin) { await db.staffSession.deleteMany({ where: { userId: fixtures.admin.id } }); await db.user.deleteMany({ where: { id: fixtures.admin.id } }); }
  await db.$disconnect();
  console.log('Evidence:', evidence);
}
