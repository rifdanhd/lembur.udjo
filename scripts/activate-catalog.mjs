import dotenv from "dotenv";
import { PrismaClient } from "@prisma/client";
import { URL } from "url";

dotenv.config({ path: ".env.local" });

const baseUrl = process.env.POSTGRES_URL || process.env.DATABASE_URL;
if (!baseUrl) throw new Error("DATABASE_URL / POSTGRES_URL tidak ditemukan di .env.local");

const url = new URL(baseUrl);
url.searchParams.set("schema", "ticketing");

const prisma = new PrismaClient({
  datasourceUrl: url.toString(),
});

const dateOnly = (daysFromToday) => {
  const date = new Date();
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() + daysFromToday);
  return date;
};

async function main() {
  console.log("🔗 Menghubungkan ke database Neon (schema: ticketing)...");

  // 1. Buat / Aktifkan Kategori (opsional atau pakai kategori bawaan)
  await prisma.bookingCategory.upsert({
    where: { slug: "kunjungan" },
    update: { active: true },
    create: {
      slug: "kunjungan",
      name: "Kunjungan Kawasan",
      description: "Akses tiket masuk reguler kawasan Lembur Udjo Parahyangan",
      image: "/Hero.ecoland.jpg",
      active: true,
      sortOrder: 1,
    },
  });

  // 2. Buat / Aktifkan Produk Tiket
  const testProducts = [
    {
      name: "Tiket Masuk Dewasa",
      slug: "tiket-masuk-dewasa",
      type: "ADULT",
      price: 50000,
      description: "Tiket masuk area Lembur Udjo untuk 1 orang dewasa.",
      policy: "Tiket berlaku sesuai tanggal dan sesi yang dipilih. Tunjukkan e-tiket di meja check-in.",
      active: true,
    },
    {
      name: "Tiket Masuk Anak",
      slug: "tiket-masuk-anak",
      type: "CHILD",
      price: 30000,
      description: "Tiket masuk area Lembur Udjo untuk 1 orang anak (usia 3-10 tahun).",
      policy: "Anak wajib didampingi orang dewasa.",
      active: true,
    },
    {
      name: "Paket Pengalaman Budaya & Angklung",
      slug: "paket-pertunjukan-angklung",
      type: "PERFORMANCE_PACKAGE",
      price: 85000,
      description: "Tiket masuk kawasan plus workshop angklung interaktif.",
      policy: "Harap tiba 15 menit sebelum sesi dimulai.",
      active: true,
    },
  ];

  console.log("🎟️ Menyimpan produk tiket...");
  for (const p of testProducts) {
    await prisma.product.upsert({
      where: { slug: p.slug },
      update: {
        name: p.name,
        price: p.price,
        active: true,
        description: p.description,
        policy: p.policy,
      },
      create: p,
    });
  }

  // Aktifkan juga produk lain jika ada yang nonaktif
  await prisma.product.updateMany({
    where: { active: false },
    data: { active: true },
  });

  // 3. Buat Jadwal / Sesi untuk 14 hari ke depan
  console.log("📅 Membuat sesi jadwal (14 hari ke depan)...");
  const sessions = ["09:00", "13:00", "15:30"];
  let count = 0;

  for (let day = 0; day <= 14; day++) {
    for (const session of sessions) {
      await prisma.schedule.upsert({
        where: {
          date_session: {
            date: dateOnly(day),
            session,
          },
        },
        update: {
          active: true,
          capacity: 100,
        },
        create: {
          date: dateOnly(day),
          session,
          capacity: 100,
          active: true,
        },
      });
      count++;
    }
  }

  // Ambil data untuk verifikasi
  const activeProducts = await prisma.product.findMany({
    where: { active: true },
    select: { id: true, name: true, price: true, type: true },
  });

  const activeSchedules = await prisma.schedule.findMany({
    where: { active: true },
    select: { id: true, date: true, session: true, capacity: true, sold: true },
    orderBy: [{ date: "asc" }, { session: "asc" }],
    take: 6,
  });

  console.log(`\n✅ SUKSES! ${activeProducts.length} produk & ${count} sesi aktif siap diuji.`);
  console.log("\n📋 Produk Aktif:");
  activeProducts.forEach((p) => {
    console.log(`  - [${p.type}] ${p.name} - Rp ${p.price.toLocaleString("id")}`);
  });

  console.log("\n📅 Contoh Sesi Terdekat:");
  activeSchedules.forEach((s) => {
    console.log(`  - ${s.date.toISOString().slice(0, 10)} jam ${s.session} WIB (Kuota: ${s.capacity})`);
  });
}

main()
  .catch((err) => {
    console.error("❌ Error:", err);
  })
  .finally(() => prisma.$disconnect());
