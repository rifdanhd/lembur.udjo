// Local-only demo seed for the green ticket portal.
// Refuses to touch anything except the isolated local database `lembur_ticket_demo`.
import nextEnv from "@next/env";
import { PrismaClient } from "@prisma/client";

nextEnv.loadEnvConfig(process.cwd());

const urls = [process.env.POSTGRES_URL, process.env.DATABASE_URL, process.env.DATABASE_URL_UNPOOLED].filter(Boolean);
function assertLocalDemoDatabase() {
  if (urls.length !== 3) throw new Error("POSTGRES_URL, DATABASE_URL, and DATABASE_URL_UNPOOLED must all be set in .env.local.");
  for (const value of urls) {
    const url = new URL(value);
    if (!["127.0.0.1", "localhost"].includes(url.hostname) || url.pathname !== "/lembur_ticket_demo") {
      throw new Error("Refusing to seed: this script only runs against postgresql://localhost/lembur_ticket_demo.");
    }
  }
}

const url = new URL(process.env.POSTGRES_URL);
url.searchParams.set("schema", "ticketing");
const prisma = new PrismaClient({ datasourceUrl: url.toString() });

const day = (offset) => {
  const value = new Date();
  value.setUTCHours(0, 0, 0, 0);
  value.setUTCDate(value.getUTCDate() + offset);
  return value;
};

const products = [
  { name: "Tiket Masuk Dewasa", slug: "tiket-masuk-dewasa", type: "ADULT", price: 50000, description: "Tiket masuk kawasan untuk 1 orang dewasa.", policy: "Berlaku sesuai tanggal dan sesi yang dipilih." },
  { name: "Tiket Masuk Anak", slug: "tiket-masuk-anak", type: "CHILD", price: 30000, description: "Tiket masuk kawasan untuk 1 anak (3-10 tahun).", policy: "Anak wajib didampingi orang dewasa." },
  { name: "Paket Pengalaman Budaya", slug: "paket-pengalaman-budaya", type: "PERFORMANCE_PACKAGE", price: 85000, description: "Kunjungan kawasan plus pengalaman pertunjukan budaya.", policy: "Harap tiba 15 menit sebelum sesi." },
];

const accounts = [
  { email: "demo@lemburudjo.test", password: "Demo-Ticket-2026", name: "Demo Pengunjung" },
  { email: "staff@lemburudjo.test", password: "Staff-Ticket-2026", name: "Demo Staff", role: "STAFF" },
  { email: "admin@lemburudjo.test", password: "Admin-Ticket-2026", name: "Demo Admin", role: "ADMIN" },
  { email: "monitor@lemburudjo.test", password: "Monitor-Ticket-2026", name: "Demo Monitor", role: "MONITOR" },
];

try {
  assertLocalDemoDatabase();
  const { hashPassword } = await import("../lib/ticketing/visitor-auth.ts");

  const category = await prisma.bookingCategory.upsert({
    where: { slug: "kunjungan" },
    update: { name: "Kunjungan Kawasan", description: "Akses tiket masuk reguler kawasan Lembur Udjo Parahyangan", image: "/Hero.ecoland.jpg", active: true, sortOrder: 1 },
    create: { slug: "kunjungan", name: "Kunjungan Kawasan", description: "Akses tiket masuk reguler kawasan Lembur Udjo Parahyangan", image: "/Hero.ecoland.jpg", active: true, sortOrder: 1 },
  });

  for (const product of products) {
    await prisma.product.upsert({
      where: { slug: product.slug },
      update: { ...product, active: true, categoryId: category.id },
      create: { ...product, active: true, categoryId: category.id },
    });
  }

  const schedules = [];
  for (let offset = 1; offset <= 14; offset++) {
    for (const session of ["09:00", "13:00", "15:30"]) {
      schedules.push(await prisma.schedule.upsert({
        where: { date_session: { date: day(offset), session } },
        update: { active: true, capacity: 100 },
        create: { date: day(offset), session, capacity: 100, active: true },
      }));
    }
  }

  const activeProducts = await prisma.product.findMany({ where: { slug: { in: products.map((product) => product.slug) } } });
  for (const product of activeProducts) {
    for (const schedule of schedules) {
      await prisma.productSchedule.upsert({
        where: { productId_scheduleId: { productId: product.id, scheduleId: schedule.id } },
        update: { price: product.price, active: true },
        create: { productId: product.id, scheduleId: schedule.id, price: product.price, active: true },
      });
    }
  }

  for (const account of accounts) {
    const passwordHash = await hashPassword(account.password);
    if (account.role) {
      await prisma.user.upsert({ where: { email: account.email }, update: { name: account.name, role: account.role, active: true, passwordHash }, create: { email: account.email, name: account.name, role: account.role, active: true, passwordHash } });
    } else {
      await prisma.visitorAccount.upsert({ where: { email: account.email }, update: { name: account.name, passwordHash }, create: { email: account.email, name: account.name, passwordHash } });
    }
  }

  console.log("Demo seed selesai di database lokal lembur_ticket_demo (schema ticketing).");
  console.log(`${activeProducts.length} produk aktif, ${schedules.length} sesi aktif (14 hari ke depan), 3 sesi per hari.`);
  console.log("\nAkun demo:");
  for (const account of accounts) {
    console.log(`  ${account.role ? `${account.role.padEnd(7)}` : "VISITOR"}  ${account.email}  /  ${account.password}`);
  }
  console.log("\nPortal pengunjung: http://localhost:3000/beranda-tiket");
  console.log("Admin tiket:       http://localhost:3000/admin/tiket");
} finally {
  await prisma.$disconnect();
}
