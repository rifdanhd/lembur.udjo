import { requireSocialUser } from "@/lib/social-media/auth";
import { failure, json, requireSameOrigin } from "@/lib/social-media/http";
import { disconnectInstagram } from "@/lib/social-media/instagram";
import { socialDb } from "@/lib/social-media/service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    const actor = await requireSocialUser("settings");
    const result = await disconnectInstagram(socialDb(), actor.id);
    return json({ ok: true, ...result });
  } catch (error) {
    return failure(error);
  }
}
