import { requireSocialUser } from "@/lib/social-media/auth";
import { failure, json, readJson, requireSameOrigin } from "@/lib/social-media/http";
import { createCampaign, listCampaigns, socialDb } from "@/lib/social-media/service";
import { campaignSchema } from "@/lib/social-media/validation";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireSocialUser("view");
    return json({ campaigns: await listCampaigns(socialDb()) });
  } catch (error) {
    return failure(error);
  }
}

export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    await requireSocialUser("create");
    const input = await readJson(request, campaignSchema);
    return json(await createCampaign(socialDb(), input), 201);
  } catch (error) {
    return failure(error);
  }
}
