import { NextRequest } from "next/server";
import { z } from "zod";
import { ticketingDb } from "@/lib/ticketing/db";
import { STAFF_COOKIE, staffSession } from "@/lib/ticketing/staff-auth";
import { offlineManifest, syncOfflineCheckIns, offlineEventSchema } from "@/lib/ticketing/offline-checkin";
import { boundedJson, BookingError, requireSameOrigin } from "@/lib/ticketing/security";
import { json, failure } from "@/lib/ticketing/http";
import { rateLimit } from "@/lib/ticketing/orders";

const manifestInput = z.object({ action: z.literal("manifest"), token: z.string().length(64), deviceId: z.string().min(8).max(64) }).strict();
const syncInput = z.object({ action: z.literal("sync"), token: z.string().length(64), deviceId: z.string().min(8).max(64), events: z.array(offlineEventSchema).min(1).max(200) }).strict();
const bodySchema = z.discriminatedUnion("action", [manifestInput, syncInput]);

export async function POST(request: NextRequest) {
  try {
    requireSameOrigin(request);
    const db = ticketingDb();
    const staff = await staffSession(db, request.cookies.get(STAFF_COOKIE)?.value);
    if (!staff) throw new BookingError("STAFF_REQUIRED", 403);
    await rateLimit(db, "offline-check-in", staff.id, 60);
    const input = bodySchema.safeParse(await boundedJson(request, 131_072));
    if (!input.success) throw new BookingError("INVALID_INPUT");
    if (input.data.action === "manifest") return json(await offlineManifest(db, staff, input.data.token, input.data.deviceId));
    return json(await syncOfflineCheckIns(db, staff, input.data.token, input.data.deviceId, input.data.events));
  } catch (error) { return failure(error); }
}
