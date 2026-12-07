// Seeds the PRD F-3 default sessions (Selasa–Minggu):
//   pertunjukan 15.30, helaran 10.00, agrowalk 08.00; Monday closed.
// Sessions start INACTIVE so an admin reviews dates/prices before publishing.
// Usage: node --import tsx scripts/ticketing-seed-schedules.mjs [--days=30] [--capacity=1000] [--start=YYYY-MM-DD] [--publish]
import { PrismaClient } from "@prisma/client";

const arg = (name, fallback) => {
  const found = process.argv.slice(2).find(value => value.startsWith(`--${name}=`));
  return found ? found.slice(name.length + 3) : fallback;
};
const days = Number(arg("days", "30"));
const capacity = Number(arg("capacity", "1000"));
const publish = process.argv.slice(2).includes("--publish");
const sessions = ["08:00", "10:00", "15:30"];
const start = arg("start", new Date(Date.now() + 86_400_000).toISOString().slice(0, 10));
if (!Number.isInteger(days) || days < 1 || days > 732) throw Error("--days harus 1..732");
if (!Number.isInteger(capacity) || capacity < 1 || capacity > 100_000) throw Error("--capacity harus 1..100000");

const db = new PrismaClient();
const base = Date.parse(`${start}T00:00:00Z`);
if (!Number.isFinite(base)) throw Error("--start harus YYYY-MM-DD");
let created = 0;
for (let offset = 0; offset < days; offset++) {
  const date = new Date(base + offset * 86_400_000);
  if (date.getUTCDay() === 1) continue; // Monday closed
  const day = date.toISOString().slice(0, 10);
  for (const session of sessions) {
    const exists = await db.schedule.findUnique({ where: { date_session: { date: new Date(`${day}T00:00:00Z`), session } }, select: { id: true } });
    if (exists) continue;
    await db.schedule.create({ data: { date: new Date(`${day}T00:00:00Z`), session, capacity, active: publish } });
    created++;
  }
}
console.log(`Sesi dibuat: ${created} (${publish ? "aktif" : "nonaktif, menunggu publikasi admin"}).`);
await db.$disconnect();
