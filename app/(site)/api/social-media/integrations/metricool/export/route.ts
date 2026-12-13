import { requireSocialUser } from "@/lib/social-media/auth";
import { failure } from "@/lib/social-media/http";
import { metricoolCsv, metricoolRows } from "@/lib/social-media/metricool";
import { socialDb } from "@/lib/social-media/service";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    await requireSocialUser("view");
    const url = new URL(request.url);
    const format = url.searchParams.get("format") === "json" ? "json" : "csv";
    const rows = await metricoolRows(socialDb());
    if (format === "json") {
      return new Response(JSON.stringify({ exportedAt: new Date().toISOString(), count: rows.length, rows }, null, 2), {
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Content-Disposition": `attachment; filename="lup-metricool-${new Date().toISOString().slice(0, 10)}.json"`,
          "Cache-Control": "private, no-store",
        },
      });
    }
    return new Response(metricoolCsv(rows), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="lup-metricool-${new Date().toISOString().slice(0, 10)}.csv"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    return failure(error);
  }
}
