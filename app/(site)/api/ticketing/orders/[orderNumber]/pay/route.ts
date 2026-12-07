import { NextRequest } from "next/server";
import { ticketingDb } from "@/lib/ticketing/db";
import { orderNumberSchema } from "@/lib/ticketing/validation";
import { BookingError, requireSameOrigin } from "@/lib/ticketing/security";
import { resumeCheckout } from "@/lib/ticketing/orders";
import { midtransProvider } from "@/lib/ticketing/midtrans";
import { failure, json, limited, authorizeOrder } from "@/lib/ticketing/http";

export const runtime = "nodejs";
type Context = { params: Promise<{ orderNumber: string }> };
export async function POST(request: NextRequest, context: Context) {
  try {
    requireSameOrigin(request);
    const parsed = orderNumberSchema.safeParse((await context.params).orderNumber);
    if (!parsed.success) throw new BookingError("NOT_FOUND", 404);
    await authorizeOrder(request, parsed.data);
    await limited(request, "pay", 10);
    return json(await resumeCheckout(ticketingDb(), parsed.data, midtransProvider()));
  } catch (error) { return failure(error); }
}
