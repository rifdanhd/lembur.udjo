import { NextRequest } from "next/server";
import { z } from "zod";
import { ticketAdmin } from "@/lib/ticketing/admin-access";
import { ticketingDb } from "@/lib/ticketing/db";
import { createOfflineAssignment, listOfflineAssignments, revokeOfflineAssignment } from "@/lib/ticketing/offline-checkin";
import { boundedJson, BookingError, requireSameOrigin } from "@/lib/ticketing/security";
import { json, failure } from "@/lib/ticketing/http";

const bodySchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create"), label: z.string().min(2).max(80), scheduleId: z.string().min(1).max(100), staffId: z.string().min(1).max(100) }).strict(),
  z.object({ action: z.literal("revoke"), id: z.string().min(1).max(100) }).strict(),
]);

export async function GET() {
  try {
    if (!(await ticketAdmin())) return json({ error: "Akses admin tiket diperlukan." }, 403);
    return json({ assignments: await listOfflineAssignments(ticketingDb()) });
  } catch (error) { return failure(error); }
}

export async function POST(request: NextRequest) {
  try {
    requireSameOrigin(request);
    const admin = await ticketAdmin();
    if (!admin) return json({ error: "Akses admin tiket diperlukan." }, 403);
    const input = bodySchema.safeParse(await boundedJson(request, 4096));
    if (!input.success) throw new BookingError("INVALID_INPUT");
    const db = ticketingDb();
    if (input.data.action === "revoke") {
      await revokeOfflineAssignment(db, input.data.id);
      return json({ revoked: true });
    }
    // The token is returned exactly once; only its digest is stored.
    return json(await createOfflineAssignment(db, admin.id, { label: input.data.label, scheduleId: input.data.scheduleId, staffId: input.data.staffId }), 201);
  } catch (error) { return failure(error); }
}
