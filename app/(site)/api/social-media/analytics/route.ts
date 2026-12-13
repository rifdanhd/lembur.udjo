import { requireSocialUser } from "@/lib/social-media/auth";
import { failure, json } from "@/lib/social-media/http";
import { analyticsSnapshot, socialDb } from "@/lib/social-media/service";
import { analyticsQuerySchema } from "@/lib/social-media/validation";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    await requireSocialUser("view");
    const url = new URL(request.url);
    const query = analyticsQuerySchema.parse(Object.fromEntries(url.searchParams.entries()));
    return json(await analyticsSnapshot(socialDb(), query));
  } catch (error) {
    return failure(error);
  }
}
