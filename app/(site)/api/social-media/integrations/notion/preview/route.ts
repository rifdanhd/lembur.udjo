import { requireSocialUser } from "@/lib/social-media/auth";
import { failure, json } from "@/lib/social-media/http";
import { notionPreview, socialDb } from "@/lib/social-media/service";
import { notionPreviewSchema } from "@/lib/social-media/validation";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    await requireSocialUser("view");
    const url = new URL(request.url);
    const query = notionPreviewSchema.parse(Object.fromEntries(url.searchParams.entries()));
    return json(await notionPreview(socialDb(), query.limit ?? 50));
  } catch (error) {
    return failure(error);
  }
}
