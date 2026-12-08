// Pemeriksa kuota: bandingkan capacityUsage tiap jadwal dengan hasil hitung
// ulang dari order non-sandbox (isSandbox=false). Laporkan selisihnya.
import nextEnv from "@next/env";
import { PrismaClient } from "@prisma/client";

nextEnv.loadEnvConfig(process.cwd());

const db = new PrismaClient();

async function main() {
  // Ambil semua capacityUsage dengan dimensi SCHEDULE.
  const usage = await db.capacityUsage.findMany({
    where: { dimension: "SCHEDULE" },
    include: { ...( {} ) },
  });

  // Hitung ulang reserved dan sold dari order non-sandbox yang memiliki capacityDay dan capacityDemands.
  const orders = await db.order.findMany({
    where: { isSandbox: false, capacityDay: { not: null }, capacityDemands: { not: null } },
    select: { capacityDay: true, capacityDemands: true, status: true, totalAmount: true },
  });

  // Rekonstruksi: reserved untuk PENDING, sold untuk PAID.
  const recomputed = new Map();
  for (const order of orders) {
    if (!order.capacityDay || !Array.isArray(order.capacityDemands)) continue;
    for (const demand of order.capacityDemands) {
      const key = `${order.capacityDay}|${demand.dimension}|${demand.refId}`;
      const cur = recomputed.get(key) || { reserved: 0, sold: 0 };
      if (order.status === "PENDING") cur.reserved += demand.quantity;
      if (order.status === "PAID") cur.sold += demand.quantity;
      recomputed.set(key, cur);
    }
  }

  let mismatches = 0;
  console.log("Perbandingan capacityUsage (SCHEDULE) vs hitung ulang dari order non-sandbox:");
  console.log("day | refId | usage.reserved | recomputed.reserved | usage.sold | recomputed.sold | match");
  for (const row of usage) {
    const key = `${row.day}|${row.dimension}|${row.refId}`;
    const exp = recomputed.get(key) || { reserved: 0, sold: 0 };
    const match = row.reserved === exp.reserved && row.sold === exp.sold;
    if (!match) mismatches++;
    console.log(`${row.day} | ${row.refId} | ${row.reserved} | ${exp.reserved} | ${row.sold} | ${exp.sold} | ${match}`);
  }

  // Tampilkan kunci yang ada di recomputed tapi tidak di usage (kurang baris).
  for (const [key, exp] of recomputed.entries()) {
    const found = usage.find(row => `${row.day}|${row.dimension}|${row.refId}` === key);
    if (!found) {
      mismatches++;
      console.log(`${key.split("|")[0]} | ${key.split("|")[2]} | 0 | ${exp.reserved} | 0 | ${exp.sold} | MISSING_ROW`);
    }
  }

  console.log(`\nTotal selisih: ${mismatches}`);
  await db.$disconnect();
}

main().catch((error) => {
  console.error("Pemeriksa kuota gagal:", error.code || error.message);
  process.exitCode = 1;
}).finally(() => db.$disconnect());
