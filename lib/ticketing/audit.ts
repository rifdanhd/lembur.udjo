import type { PrismaClient } from "@prisma/client";

export async function auditTrail(db: PrismaClient, action?: string | null, take = 200) {
  const rows = await db.auditLog.findMany({
    where: action ? { action } : {},
    orderBy: { createdAt: "desc" },
    take: Math.min(Math.max(take, 1), 500),
    include: { actor: { select: { name: true, email: true } } },
  });
  return rows.map(row => ({
    id: row.id,
    at: row.createdAt.toISOString(),
    action: row.action,
    entityType: row.entityType,
    entityId: row.entityId,
    actor: row.actor?.name || row.actor?.email || "Sistem",
    metadata: row.metadata,
  }));
}

export async function auditActions(db: PrismaClient) {
  const rows = await db.auditLog.groupBy({ by: ["action"], _count: { _all: true }, orderBy: { action: "asc" } });
  return rows.map(row => ({ action: row.action, count: row._count._all }));
}
