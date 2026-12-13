import { requireSocialUser } from "@/lib/social-media/auth";
import { failure, json } from "@/lib/social-media/http";
import { socialDb } from "@/lib/social-media/service";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireSocialUser("view");
    const members = await socialDb().user.findMany({
      where: { active: true },
      select: { id: true, name: true, email: true, role: true },
      orderBy: { email: "asc" },
      take: 200,
    });
    return json({ members });
  } catch (error) {
    return failure(error);
  }
}
