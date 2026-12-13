import { requireSocialUser } from "@/lib/social-media/auth";
import { failure, json, readJson, requireSameOrigin } from "@/lib/social-media/http";
import { createContent, listContent, socialDb } from "@/lib/social-media/service";
import { createContentSchema, listContentQuerySchema } from "@/lib/social-media/validation";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    await requireSocialUser("view");
    const url = new URL(request.url);
    const query = listContentQuerySchema.parse(Object.fromEntries(url.searchParams.entries()));
    return json(await listContent(socialDb(), query));
  } catch (error) {
    return failure(error);
  }
}

export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    const actor = await requireSocialUser("create");
    const input = await readJson(request, createContentSchema);
    return json(await createContent(socialDb(), input, actor), 201);
  } catch (error) {
    return failure(error);
  }
}
