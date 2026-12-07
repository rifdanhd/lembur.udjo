import { NextRequest } from "next/server";
import { ticketingDb } from "@/lib/ticketing/db";
import { orderNumberSchema } from "@/lib/ticketing/validation";
import { BookingError, requireSameOrigin } from "@/lib/ticketing/security";
import { cancelOrderByVisitor } from "@/lib/ticketing/cancellation";
import { failure, json, limited, authorizeOrder } from "@/lib/ticketing/http";

export const runtime = "nodejs";

export async function POST(request: NextRequest, context: { params: Promise<{ orderNumber: string }> }) {
  try {
    requireSameOrigin(request);
    const parsed = orderNumberSchema.safeParse((await context.params).orderNumber);
    if (!parsed.success) throw new BookingError("NOT_FOUND", 404);
    await authorizeOrder(request, parsed.data);
    await limited(request, "cancel", 10);
    return json(await cancelOrderByVisitor(ticketingDb(), parsed.data));
  } catch (error) { return failure(error); }
}
