// Pembersih data sandbox (isSandbox=true pada Order dan Ticket).
// Mode dry-run (default): hanya menampilkan apa yang akan dihapus dan kuota
// yang akan dikembalikan, tanpa mengubah database.
// Jalankan dengan DRY_RUN=false untuk benar-benar menghapus dan mengembalikan kuota.
import nextEnv from "@next/env";
import { PrismaClient } from "@prisma/client";

nextEnv.loadEnvConfig(process.cwd());

const dryRun = process.env.DRY_RUN !== "false";
const db = new PrismaClient();

async function main() {
  const sandboxOrders = await db.order.findMany({
    where: { isSandbox: true },
    include: { items: { include: { schedule: true } }, payments: true, tickets: true },
  });
  const sandboxPayments = await db.payment.findMany({ where: { order: { isSandbox: true } } });
  const sandboxTickets = await db.ticket.findMany({ where: { isSandbox: true } });
  const sandboxEmailDeliveries = await db.emailDelivery.findMany({ where: { order: { isSandbox: true } } });
  const sandboxAuditLogs = await db.auditLog.findMany({ where: { action: "SANDBOX_PAYMENT_SIMULATED" } });

  console.log(`Sandbox orders: ${sandboxOrders.length}`);
  console.log(`Sandbox payments: ${sandboxPayments.length}`);
  console.log(`Sandbox tickets: ${sandboxTickets.length}`);
  console.log(`Sandbox email deliveries: ${sandboxEmailDeliveries.length}`);
  console.log(`Sandbox audit logs: ${sandboxAuditLogs.length}`);

  // Hitung kuota yang akan dikembalikan (dari capacityUsage yang terkait dengan
  // order sandbox). Kita rekonstruksi held capacity dari capacityDay + capacityDemands.
  const demandsToRelease = new Map();
  for (const order of sandboxOrders) {
    if (!order.capacityDay || !Array.isArray(order.capacityDemands)) continue;
    for (const demand of order.capacityDemands) {
      const key = `${order.capacityDay}|${demand.dimension}|${demand.refId}`;
      const cur = demandsToRelease.get(key) || { reserved: 0, sold: 0 };
      // Hanya reserved yang akan dikembalikan; sold hanya untuk order yang telah dibayar
      // dan tidak boleh dikembalikan ke kolam publik (aturan bisnis: refund tidak buka kuota).
      cur.reserved += demand.quantity;
      demandsToRelease.set(key, cur);
    }
  }

  console.log("\nKuota reserved yang akan dikembalikan (per day|dimension|refId):");
  for (const [key, val] of [...demandsToRelease.entries()].sort()) {
    console.log(`  ${key}: reserved -${val.reserved}`);
  }

  if (dryRun) {
    console.log("\n[DRY-RUN] Tidak ada perubahan yang dilakukan. Jalankan dengan DRY_RUN=false untuk mengeksekusi.");
    await db.$disconnect();
    return;
  }

  // Kembalikan kuota reserved pada capacityUsage.
  for (const [key, val] of demandsToRelease.entries()) {
    const [day, dimension, refId] = key.split("|");
    const changed = await db.capacityUsage.updateMany({
      where: { day, dimension, refId, reserved: { gte: val.reserved } },
      data: { reserved: { decrement: val.reserved } },
    });
    if (changed.count !== 1) {
      console.error(`Gagal mengembalikan kuota untuk ${key}: ${JSON.stringify(changed)}`);
    }
  }

  // Hapus data sandbox (urutan penting karena foreign key).
  await db.checkIn.deleteMany({ where: { ticket: { isSandbox: true } } });
  await db.wristband.deleteMany({ where: { ticket: { isSandbox: true } } });
  await db.ticket.deleteMany({ where: { isSandbox: true } });
  await db.payment.deleteMany({ where: { order: { isSandbox: true } } });
  await db.orderItem.deleteMany({ where: { order: { isSandbox: true } } });
  await db.emailDelivery.deleteMany({ where: { order: { isSandbox: true } } });
  await db.auditLog.deleteMany({ where: { action: "SANDBOX_PAYMENT_SIMULATED" } });
  await db.order.deleteMany({ where: { isSandbox: true } });

  console.log("\n[EXECUTED] Data sandbox dan kuota reserved telah dikembalikan.");
  await db.$disconnect();
}

main().catch((error) => {
  console.error("Pembersihan sandbox gagal:", error.code || error.message);
  process.exitCode = 1;
}).finally(() => db.$disconnect());
