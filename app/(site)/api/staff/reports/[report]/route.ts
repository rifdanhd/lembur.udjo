import { NextRequest } from "next/server";
import { isTicketAdmin } from "@/lib/ticketing/admin-access";
import { ticketingDb } from "@/lib/ticketing/db";
import { checkInsCsv, ordersCsv } from "@/lib/ticketing/reports";
import { BookingError } from "@/lib/ticketing/security";
import { failure, json } from "@/lib/ticketing/http";

export async function GET(request: NextRequest, context: { params: Promise<{ report: string }> }) {
  try {
    if (!(await isTicketAdmin())) return json({ error: "Akses admin tiket diperlukan." }, 403);
    const { report } = await context.params;
    const build = report === "orders" ? ordersCsv : report === "check-ins" ? checkInsCsv : null;
    if (!build) throw new BookingError("NOT_FOUND", 404);
    const params = request.nextUrl.searchParams;
    const { csv, filename } = await build(ticketingDb(), params.get("from"), params.get("to"));
    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "private, no-store",
        "X-Robots-Tag": "noindex, nofollow",
      },
    });
  } catch (error) { return failure(error); }
}
