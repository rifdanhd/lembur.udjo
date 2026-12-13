import { NextRequest, NextResponse } from "next/server";
import { currentSocialUser } from "@/lib/social-media/auth";
import { can } from "@/lib/social-media/constants";
import {
  connectInstagram,
  INSTAGRAM_STATE_COOKIE,
  instagramRedirectUri,
  publicAppOrigin,
  recordInstagramError,
} from "@/lib/social-media/instagram";
import { socialDb } from "@/lib/social-media/service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function back(request: NextRequest, status: string) {
  const origin = publicAppOrigin(request.headers) || new URL(request.url).origin;
  return NextResponse.redirect(new URL(`/admin/social-media/integrations?instagram=${status}`, origin));
}

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const state = url.searchParams.get("state");
  const stored = request.cookies.get(INSTAGRAM_STATE_COOKIE)?.value;
  const code = url.searchParams.get("code");

  if (!state || !stored || state !== stored) {
    const response = back(request, "state");
    response.cookies.delete({ name: INSTAGRAM_STATE_COOKIE, path: "/api/social-media/integrations/instagram" });
    return response;
  }
  if (url.searchParams.get("error")) {
    const response = back(request, "denied");
    response.cookies.delete({ name: INSTAGRAM_STATE_COOKIE, path: "/api/social-media/integrations/instagram" });
    return response;
  }
  if (!code) {
    const response = back(request, "missing-code");
    response.cookies.delete({ name: INSTAGRAM_STATE_COOKIE, path: "/api/social-media/integrations/instagram" });
    return response;
  }

  const user = await currentSocialUser();
  if (!user || !can(user.role, "settings")) {
    return NextResponse.redirect(new URL("/admin/social-media/login", request.url));
  }

  try {
    const publicOrigin = publicAppOrigin(request.headers) || url.origin;
    await connectInstagram(socialDb(), {
      code,
      redirectUri: instagramRedirectUri(publicOrigin),
      actorId: user.id,
    });
    const response = back(request, "connected");
    response.cookies.delete({ name: INSTAGRAM_STATE_COOKIE, path: "/api/social-media/integrations/instagram" });
    return response;
  } catch (error) {
    const message = recordInstagramError(error);
    const db = socialDb();
    await db.socialIntegration
      .upsert({
        where: { provider: "INSTAGRAM" },
        update: { status: "ERROR", lastError: message, updatedById: user.id },
        create: { provider: "INSTAGRAM", status: "ERROR", lastError: message, updatedById: user.id },
      })
      .catch(() => null);
    await db.syncLog
      .create({
        data: {
          provider: "INSTAGRAM",
          direction: "oauth-connect",
          status: "error",
          message,
          finishedAt: new Date(),
        },
      })
      .catch(() => null);
    const response = back(request, "error");
    response.cookies.delete({ name: INSTAGRAM_STATE_COOKIE, path: "/api/social-media/integrations/instagram" });
    return response;
  }
}
