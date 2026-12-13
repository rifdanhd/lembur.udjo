import "server-only";
import type { PrismaClient, SocialAccount } from "@prisma/client";
import { SOCIAL_TARGET_HANDLE } from "./constants";
import { InstagramError, metaConfig } from "./meta-oauth";
import { discoverUnifiedInstagram, verifyUnifiedToken } from "./meta-unified";
import { decryptSecret, encryptSecret } from "./secrets";
import { iso } from "./utils";

export {
  authorizeUrl,
  createOAuthState,
  InstagramError,
  INSTAGRAM_CALLBACK_PATH,
  INSTAGRAM_STATE_COOKIE,
  instagramRedirectUri,
  metaConfig,
  publicAppOrigin,
} from "./meta-oauth";

async function graphJson<T>(path: string, params: Record<string, string>): Promise<T> {
  const config = metaConfig();
  const url = new URL(`https://graph.facebook.com/${config.graphVersion}/${path.replace(/^\//, "")}`);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  let response: Response;
  try {
    response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(15_000) });
  } catch {
    throw new InstagramError("GRAPH_UNREACHABLE", "Tidak dapat menghubungi Meta Graph API.", 502);
  }
  const payload = (await response.json().catch(() => null)) as
    | (T & { error?: { message?: string; code?: number; type?: string } })
    | null;
  if (!response.ok || payload?.error) {
    if (payload?.error?.code === 190) throw new InstagramError("TOKEN_INVALID", "Token Meta tidak valid atau sudah dicabut.", 401);
    if (payload?.error?.code === 200) throw new InstagramError("PERMISSION_MISSING", "Akses aset Instagram tidak diberikan.", 403);
    const message = payload?.error?.message || `Meta Graph API menolak permintaan (${response.status}).`;
    throw new InstagramError("GRAPH_ERROR", message.slice(0, 400), 502);
  }
  return payload as T;
}

type TokenResponse = { access_token?: string; token_type?: string; expires_in?: number };
type DebugResponse = {
  data?: {
    app_id?: string;
    type?: string;
    application?: string;
    is_valid?: boolean;
    scopes?: string[];
    user_id?: string;
    expires_at?: number;
  };
};

export async function exchangeCode(code: string, redirectUri: string): Promise<string> {
  const config = metaConfig();
  if (!config.configured) {
    throw new InstagramError("META_NOT_CONFIGURED", "META_APP_SECRET belum diatur di server.", 503);
  }
  const result = await graphJson<TokenResponse>("oauth/access_token", {
    client_id: config.appId,
    client_secret: config.appSecret,
    redirect_uri: redirectUri,
    code,
  });
  if (!result.access_token) throw new InstagramError("TOKEN_MISSING", "Meta tidak mengembalikan access token.", 502);
  return result.access_token;
}

export async function inspectToken(token: string): Promise<DebugResponse["data"]> {
  const config = metaConfig();
  const result = await graphJson<DebugResponse>("debug_token", {
    input_token: token,
    access_token: `${config.appId}|${config.appSecret}`,
  });
  const data = result.data;
  if (!data?.is_valid) throw new InstagramError("TOKEN_INVALID", "Access token Meta tidak valid.", 401);
  if (data.app_id && data.app_id !== config.appId) {
    throw new InstagramError("APP_MISMATCH", "Token bukan milik aplikasi Meta LUP ini.", 403);
  }
  return data;
}

export async function connectInstagram(
  db: PrismaClient,
  input: { code: string; redirectUri: string; actorId: string },
) {
  const config = metaConfig();
  const shortLived = await exchangeCode(input.code, input.redirectUri);
  const debug = await inspectToken(shortLived);
  const verified = verifyUnifiedToken(debug, config.appId);
  const ig = await discoverUnifiedInstagram(graphJson, shortLived, config.targetUsername);
  const accessToken = shortLived;
  const tokenType = "SYSTEM_USER";
  const now = new Date();

  const account = await db.socialAccount.upsert({
    where: { provider_externalId: { provider: "INSTAGRAM", externalId: ig.id } },
    update: {
      username: config.targetUsername,
      displayName: ig.name || null,
      pageId: null,
      pageName: null,
      accessTokenEncrypted: encryptSecret(accessToken),
      tokenType,
      scopes: verified.scopes,
      tokenExpiresAt: verified.expiresAt,
      verifiedAt: now,
      revokedAt: null,
      isActive: true,
      lastError: null,
    },
    create: {
      provider: "INSTAGRAM",
      externalId: ig.id,
      username: config.targetUsername,
      displayName: ig.name || null,
      pageId: null,
      pageName: null,
      accessTokenEncrypted: encryptSecret(accessToken),
      tokenType,
      scopes: verified.scopes,
      tokenExpiresAt: verified.expiresAt,
      verifiedAt: now,
    },
  });

  await db.socialIntegration.upsert({
    where: { provider: "INSTAGRAM" },
    update: {
      status: "CONNECTED",
      accountHandle: SOCIAL_TARGET_HANDLE,
      config: {
        instagramUserId: account.externalId,
        instagramUsername: account.username,
        pageId: account.pageId,
        pageName: account.pageName,
        tokenType: account.tokenType,
        scopes: account.scopes,
        connectedAt: iso(account.connectedAt),
        verifiedAt: iso(account.verifiedAt),
        tokenExpiresAt: iso(account.tokenExpiresAt),
      },
      lastSyncAt: now,
      lastError: null,
      updatedById: input.actorId,
    },
    create: {
      provider: "INSTAGRAM",
      status: "CONNECTED",
      accountHandle: SOCIAL_TARGET_HANDLE,
      config: {
        instagramUserId: account.externalId,
        instagramUsername: account.username,
        pageId: account.pageId,
        pageName: account.pageName,
        tokenType: account.tokenType,
        scopes: account.scopes,
        connectedAt: iso(account.connectedAt),
        verifiedAt: iso(account.verifiedAt),
        tokenExpiresAt: iso(account.tokenExpiresAt),
      },
      lastSyncAt: now,
      updatedById: input.actorId,
    },
  });

  await db.syncLog.create({
    data: {
      provider: "INSTAGRAM",
      direction: "oauth-connect",
      status: "ok",
      message: `Terhubung ke @${config.targetUsername} (${account.externalId}) via ${tokenType} token.`,
      finishedAt: new Date(),
    },
  });

  return account;
}

export async function disconnectInstagram(db: PrismaClient, actorId: string) {
  const account = await db.socialAccount.findFirst({
    where: { provider: "INSTAGRAM", isActive: true, revokedAt: null },
    orderBy: { verifiedAt: "desc" },
  });
  let revocation = "no-active-account";
  if (account) {
    // A Business Integration System User token is revoked in Meta Business Settings.
    // /me/permissions is a User-token operation, so disconnect only deactivates local use.
    revocation = "local-only";
    await db.socialAccount.update({
      where: { id: account.id },
      data: { isActive: false, revokedAt: new Date(), lastError: null },
    });
  }

  const envConfigured = Boolean(
    process.env.INSTAGRAM_ACCESS_TOKEN?.trim() && process.env.INSTAGRAM_BUSINESS_ACCOUNT_ID?.trim(),
  );
  await db.socialIntegration.upsert({
    where: { provider: "INSTAGRAM" },
    update: {
      status: envConfigured ? "NEEDS_SETUP" : "NOT_CONNECTED",
      accountHandle: null,
      config: {},
      lastError: null,
      updatedById: actorId,
    },
    create: {
      provider: "INSTAGRAM",
      status: envConfigured ? "NEEDS_SETUP" : "NOT_CONNECTED",
      updatedById: actorId,
    },
  });
  await db.syncLog.create({
    data: {
      provider: "INSTAGRAM",
      direction: "oauth-disconnect",
      status: "ok",
      message: `Koneksi Instagram diputus (${revocation}).`,
      finishedAt: new Date(),
    },
  });
  return { revocation };
}

export async function activeInstagramAccount(db: PrismaClient): Promise<SocialAccount | null> {
  return db.socialAccount.findFirst({
    where: { provider: "INSTAGRAM", username: "lembur.udjo", tokenType: "SYSTEM_USER", isActive: true, revokedAt: null, verifiedAt: { not: null }, OR: [{ tokenExpiresAt: null }, { tokenExpiresAt: { gt: new Date() } }] },
    orderBy: { verifiedAt: "desc" },
  });
}

/**
 * Read-only credential access for future publishing/analytics adapters.
 * The raw token must never be returned by an HTTP handler.
 */
export async function activeInstagramCredentials(db: PrismaClient) {
  const account = await activeInstagramAccount(db);
  if (!account) return null;
  if (account.tokenExpiresAt && account.tokenExpiresAt.getTime() < Date.now()) {
    throw new InstagramError("TOKEN_EXPIRED", "Token Instagram sudah kedaluwarsa. Sambungkan ulang.", 401);
  }
  const accessToken = decryptSecret(account.accessTokenEncrypted);
  try {
    const config = metaConfig();
    verifyUnifiedToken(await inspectToken(accessToken), config.appId);
  } catch (error) {
    if (error instanceof InstagramError && ["TOKEN_INVALID", "TOKEN_EXPIRED", "APP_MISMATCH", "TOKEN_TYPE_MISMATCH", "SCOPE_MISSING"].includes(error.code)) {
      await db.socialAccount.update({ where: { id: account.id }, data: { isActive: false, revokedAt: new Date(), lastError: error.message } });
      await db.socialIntegration.updateMany({ where: { provider: "INSTAGRAM" }, data: { status: "ERROR", lastError: error.message } });
      await db.syncLog.create({ data: { provider: "INSTAGRAM", direction: "token-health", status: "error", message: error.message, finishedAt: new Date() } });
    }
    throw error;
  }
  return { account, accessToken, targetUsername: metaConfig().targetUsername };
}

export function recordInstagramError(error: unknown): string {
  if (error instanceof InstagramError) return error.message.slice(0, 500);
  return "Autentikasi Instagram gagal. Periksa konfigurasi Meta lalu coba lagi.";
}
