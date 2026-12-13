import { requireSocialUser } from "@/lib/social-media/auth";
import { failure, json } from "@/lib/social-media/http";
import { listTags, socialDb } from "@/lib/social-media/service";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireSocialUser("view");
    return json({ tags: await listTags(socialDb()) });
  } catch (error) {
    return failure(error);
  }
}
