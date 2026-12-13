import { requireSocialUser } from "@/lib/social-media/auth";
import { failure, json } from "@/lib/social-media/http";
import { metricoolHandoff } from "@/lib/social-media/metricool";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireSocialUser("view");
    return json(metricoolHandoff());
  } catch (error) {
    return failure(error);
  }
}
