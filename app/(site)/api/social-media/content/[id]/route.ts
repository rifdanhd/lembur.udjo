import { requireSocialUser } from "@/lib/social-media/auth";
import { failure, json, readJson, requireSameOrigin } from "@/lib/social-media/http";
import { deleteContent, getContent, socialDb, updateContent } from "@/lib/social-media/service";
import { updateContentSchema } from "@/lib/social-media/validation";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Context) {
  try {
    await requireSocialUser("view");
    return json(await getContent(socialDb(), (await params).id));
  } catch (error) {
    return failure(error);
  }
}

export async function PATCH(request: Request, { params }: Context) {
  try {
    requireSameOrigin(request);
    const actor = await requireSocialUser("edit");
    const input = await readJson(request, updateContentSchema);
    return json(await updateContent(socialDb(), (await params).id, input, actor));
  } catch (error) {
    return failure(error);
  }
}

export async function DELETE(request: Request, { params }: Context) {
  try {
    requireSameOrigin(request);
    const actor = await requireSocialUser("delete");
    await deleteContent(socialDb(), (await params).id, actor);
    return json({ ok: true });
  } catch (error) {
    return failure(error);
  }
}
