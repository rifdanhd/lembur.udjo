import { requireSocialUser } from "@/lib/social-media/auth";
import { failure, json } from "@/lib/social-media/http";
import { getOverview, socialDb } from "@/lib/social-media/service";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireSocialUser("view");
    return json(await getOverview(socialDb()));
  } catch (error) {
    return failure(error);
  }
}
