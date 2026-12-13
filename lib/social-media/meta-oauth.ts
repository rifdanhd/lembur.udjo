import { randomBytes } from "node:crypto";

export const INSTAGRAM_CALLBACK_PATH = "/api/social-media/integrations/instagram/callback";
export const INSTAGRAM_STATE_COOKIE = "lup_ig_oauth";

export class InstagramError extends Error {
  constructor(
    public code: string,
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

export function metaConfig() {
  const appId =
    process.env.NEXT_PUBLIC_META_APP_ID?.trim() ||
    process.env.META_APP_ID?.trim() ||
    process.env.INSTAGRAM_APP_ID?.trim() ||
    "";
  const appSecret = process.env.META_APP_SECRET?.trim() || process.env.INSTAGRAM_APP_SECRET?.trim() || "";
  const configId = process.env.META_INSTAGRAM_CONFIG_ID?.trim() || "";
  const graphVersion = process.env.META_GRAPH_API_VERSION?.trim() || "v27.0";
  const targetUsername = (process.env.INSTAGRAM_TARGET_USERNAME?.trim() || "lembur.udjo").replace(/^@/, "").toLowerCase();
  if (targetUsername !== "lembur.udjo") throw new InstagramError("TARGET_MISMATCH", "Target Instagram harus @lembur.udjo.", 503);
  return {
    appId,
    appSecret,
    configId,
    graphVersion,
    targetUsername,
    configured: Boolean(appId && appSecret && configId),
  };
}

export function instagramRedirectUri(origin: string): string {
  const configured = process.env.META_INSTAGRAM_REDIRECT_URI?.trim();
  if (!configured) {
    if (process.env.NODE_ENV === "production") throw new InstagramError("REDIRECT_MISSING", "META_INSTAGRAM_REDIRECT_URI belum diatur.", 503);
    return `${origin.replace(/\/$/, "")}${INSTAGRAM_CALLBACK_PATH}`;
  }
  const uri = new URL(configured);
  if (uri.origin !== new URL(origin).origin || uri.pathname !== INSTAGRAM_CALLBACK_PATH || uri.search || uri.hash) {
    throw new InstagramError("REDIRECT_MISMATCH", "Redirect Instagram harus memakai host login admin dan path callback yang tepat.", 503);
  }
  if (process.env.NODE_ENV === "production" && uri.protocol !== "https:") throw new InstagramError("REDIRECT_INSECURE", "Redirect Instagram produksi wajib HTTPS.", 503);
  return uri.toString();
}

/**
 * Origin publik aplikasi untuk pengalihan OAuth. Diutamakan konfigurasi server
 * (META_INSTAGRAM_REDIRECT_URI) agar tidak bergantung pada host dari permintaan
 * klien yang dapat ditiru. Jika belum dikonfigurasi, mencoba header forwarded
 * yang divalidasi (https + host) sebagai fallback; tidak pernah percaya pada
 * host mentah dari request karena bisa menyebabkan open redirect.
 */
export function publicAppOrigin(headers: Headers): string {
  const configured = process.env.META_INSTAGRAM_REDIRECT_URI?.trim();
  if (configured) {
    try {
      return new URL(configured).origin;
    } catch {
      // Konfigurasi tidak valid; coba fallback forwarded headers di bawah.
    }
  }
  const proto = headers.get("x-forwarded-proto");
  const host = headers.get("x-forwarded-host");
  if (proto === "https:" && host && /^[a-z0-9.-]+(:\d+)?$/i.test(host)) {
    try {
      return new URL(`${proto}//${host}`).origin;
    } catch {
      // Host forwarded tidak valid; biarkan pemanggil menentukan fallback.
    }
  }
  return "";
}

export function createOAuthState(): string {
  return randomBytes(24).toString("base64url");
}

export function authorizeUrl(origin: string, state: string): string {
  const config = metaConfig();
  if (!config.appId) throw new InstagramError("APP_ID_MISSING", "NEXT_PUBLIC_META_APP_ID belum diatur.", 503);
  if (!config.configId) throw new InstagramError("CONFIG_ID_MISSING", "META_INSTAGRAM_CONFIG_ID belum diatur.", 503);
  const params = new URLSearchParams({
    client_id: config.appId,
    redirect_uri: instagramRedirectUri(origin),
    state,
    response_type: "code",
    display: "popup",
  });
  params.set("config_id", config.configId);
  params.set("override_default_response_type", "true");
  return `https://www.facebook.com/dialog/oauth?${params.toString()}`;
}
