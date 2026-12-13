import { requireSocialUser } from "@/lib/social-media/auth";
import { ContentError, importNotionContent, socialDb } from "@/lib/social-media/service";
import { failure, json, requireSameOrigin } from "@/lib/social-media/http";
import { notionPreviewSchema } from "@/lib/social-media/validation";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    const actor = await requireSocialUser("create");
    const url = new URL(request.url);
    const query = notionPreviewSchema.parse(Object.fromEntries(url.searchParams.entries()));
    const result = await importNotionContent(socialDb(), query.limit ?? 50, actor);
    if (result.total === 0) throw new ContentError("NOTION_EMPTY", "Tidak ada halaman yang dapat diimpor.", 404);
    return json(result);
  } catch (error) {
    return failure(error);
  }
}
