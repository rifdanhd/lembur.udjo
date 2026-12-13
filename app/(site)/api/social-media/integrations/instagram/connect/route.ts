import { NextResponse } from "next/server";
import { currentSocialUser } from "@/lib/social-media/auth";
import { can } from "@/lib/social-media/constants";
import {
  authorizeUrl,
  createOAuthState,
  INSTAGRAM_STATE_COOKIE,
  metaConfig,
  publicAppOrigin,
} from "@/lib/social-media/instagram";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function loginRedirect(request: Request) {
  return NextResponse.redirect(new URL("/admin/social-media/login", request.url));
}

export async function GET(request: Request) {
  const user = await currentSocialUser();
  if (!user || !can(user.role, "settings")) return loginRedirect(request);

  const config = metaConfig();
  if (!config.configured) {
    return NextResponse.redirect(new URL("/admin/social-media/integrations?instagram=setup", request.url));
  }

  try {
    const state = createOAuthState();
    const origin = publicAppOrigin(request.headers) || new URL(request.url).origin;
    const response = NextResponse.redirect(authorizeUrl(origin, state));
    response.cookies.set(INSTAGRAM_STATE_COOKIE, state, {
      httpOnly: true,
      sameSite: "lax",
      secure: new URL(request.url).protocol === "https:",
      path: "/api/social-media/integrations/instagram",
      maxAge: 10 * 60,
    });
    return response;
  } catch {
    return NextResponse.redirect(new URL("/admin/social-media/integrations?instagram=setup", request.url));
  }
}
