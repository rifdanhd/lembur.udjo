import type { PrismaClient } from "@prisma/client";
import { jakartaDate } from "./availability";

export type DashboardData = {
  day: string;
  generatedAt: string;
  ordersToday: number;
  revenueToday: number;
  tickets: { issuedToday: number; usedToday: number; issuedOverall: number; usedOverall: number };
  checkIns: { today: number; offlineToday: number };
  totals: { counts: Record<string, number>; paidTotal: number; reviewTotal: number };
  upcoming: { id: string; date: string; session: string; capacity: number; booked: number; available: number }[];
};

export async function dashboardData(db: PrismaClient, now = new Date()): Promise<DashboardData> {
  const day = jakartaDate(now);
  const start = new Date(`${day}T00:00:00+07:00`);
  const end = new Date(start.getTime() + 86_400_000);
  const horizonDay = new Date(start.getTime() + 7 * 86_400_000).toISOString().slice(0, 10);
  const [ordersToday, paidToday, issuedToday, usedToday, checkInsToday, offlineToday, statusTotals, ticketTotals, schedules] = await Promise.all([
    db.order.count({ where: { createdAt: { gte: start, lt: end } } }),
    db.order.aggregate({ where: { status: "PAID", paidAt: { gte: start, lt: end } }, _sum: { totalAmount: true } }),
    db.ticket.count({ where: { issuedAt: { gte: start, lt: end } } }),
    db.ticket.count({ where: { usedAt: { gte: start, lt: end } } }),
    db.checkIn.count({ where: { checkedAt: { gte: start, lt: end } } }),
    db.checkIn.count({ where: { checkedAt: { gte: start, lt: end }, source: { startsWith: "OFFLINE" } } }),
    db.order.groupBy({ by: ["status"], _count: { _all: true }, _sum: { totalAmount: true } }),
    db.ticket.groupBy({ by: ["status"], _count: { _all: true } }),
    db.schedule.findMany({
      where: { active: true, date: { gte: start, lt: new Date(`${horizonDay}T00:00:00Z`) } },
      orderBy: [{ date: "asc" }, { session: "asc" }],
      take: 100,
      select: { id: true, date: true, session: true, capacity: true },
    }),
  ]);

  // Capacity comes from the ledger, not the legacy Schedule.reserved/sold mirror.
  const usage = schedules.length
    ? await db.capacityUsage.findMany({
      where: { dimension: "SCHEDULE", refId: { in: schedules.map(schedule => schedule.id) }, day: { gte: day } },
      select: { refId: true, day: true, reserved: true, sold: true },
    })
    : [];
  const booked = new Map<string, number>();
  for (const row of usage) booked.set(`${row.refId}@${row.day}`, (booked.get(`${row.refId}@${row.day}`) || 0) + row.reserved + row.sold);

  const counts: Record<string, number> = {};
  let paidTotal = 0;
  let reviewTotal = 0;
  for (const row of statusTotals) {
    counts[row.status] = row._count._all;
    if (row.status === "PAID") paidTotal = row._sum.totalAmount || 0;
    if (row.status === "PAYMENT_REVIEW") reviewTotal = row._sum.totalAmount || 0;
  }
  const ticketCounts = { ISSUED: 0, USED: 0 };
  for (const row of ticketTotals) if (row.status in ticketCounts) ticketCounts[row.status as keyof typeof ticketCounts] = row._count._all;

  return {
    day,
    generatedAt: now.toISOString(),
    ordersToday,
    revenueToday: paidToday._sum.totalAmount || 0,
    tickets: { issuedToday, usedToday, issuedOverall: ticketCounts.ISSUED, usedOverall: ticketCounts.USED },
    checkIns: { today: checkInsToday, offlineToday: offlineToday },
    totals: { counts, paidTotal, reviewTotal },
    upcoming: schedules.map(schedule => {
      const day = schedule.date.toISOString().slice(0, 10);
      const taken = booked.get(`${schedule.id}@${day}`) || 0;
      return { id: schedule.id, date: day, session: schedule.session, capacity: schedule.capacity, booked: taken, available: Math.max(0, schedule.capacity - taken) };
    }),
  };
}
