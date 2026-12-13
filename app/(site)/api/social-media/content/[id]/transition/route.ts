import { requireSocialUser } from "@/lib/social-media/auth";
import { failure, json, readJson, requireSameOrigin } from "@/lib/social-media/http";
import { socialDb, transitionContent } from "@/lib/social-media/service";
import { transitionSchema } from "@/lib/social-media/validation";

export const dynamic = "force-dynamic";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    requireSameOrigin(request);
    const actor = await requireSocialUser("view");
    const input = await readJson(request, transitionSchema);
    return json(await transitionContent(socialDb(), (await params).id, input, actor));
  } catch (error) {
    return failure(error);
  }
}
