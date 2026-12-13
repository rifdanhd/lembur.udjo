import { InstagramError } from "./meta-oauth";

export type TokenDebug = {
  app_id?: string;
  type?: string;
  is_valid?: boolean;
  scopes?: string[];
  expires_at?: number;
};

export function verifyUnifiedToken(data: TokenDebug | undefined, appId: string, now = Date.now()) {
  if (!data?.is_valid) throw new InstagramError("TOKEN_INVALID", "Token Meta tidak valid atau sudah dicabut.", 401);
  if (data.app_id !== appId) throw new InstagramError("APP_MISMATCH", "Token bukan milik aplikasi Meta LUP.", 403);
  if (data.type !== "SYSTEM_USER") throw new InstagramError("TOKEN_TYPE_MISMATCH", "Konfigurasi ini memerlukan System-user access token.", 403);
  if (!data.scopes?.includes("instagram_basic")) throw new InstagramError("SCOPE_MISSING", "Izin instagram_basic belum diberikan.", 403);
  const expiresAt = data.expires_at && data.expires_at > 0 ? new Date(data.expires_at * 1000) : null;
  if (expiresAt && expiresAt.getTime() <= now) throw new InstagramError("TOKEN_EXPIRED", "Token Meta sudah kedaluwarsa.", 401);
  return { scopes: data.scopes, expiresAt };
}

type Edge = { data?: { id: string }[]; paging?: { cursors?: { after?: string }; next?: string } };
type GraphGet = <T>(path: string, params: Record<string, string>) => Promise<T>;

async function collectIds(graph: GraphGet, path: string, token: string) {
  const ids = new Set<string>();
  let after: string | undefined;
  for (let page = 0; page < 20; page++) {
    const result = await graph<Edge>(path, { fields: "id", limit: "100", access_token: token, ...(after ? { after } : {}) });
    for (const account of result.data || []) if (/^\d+$/.test(account.id)) ids.add(account.id);
    const next = result.paging?.next ? result.paging.cursors?.after : undefined;
    if (!next) return ids;
    if (next === after) throw new InstagramError("DISCOVERY_FAILED", "Meta mengulang halaman daftar akun Instagram.", 502);
    after = next;
  }
  throw new InstagramError("DISCOVERY_FAILED", "Daftar akun Instagram dari Meta melebihi batas pemeriksaan.", 502);
}

export async function discoverUnifiedInstagram(graph: GraphGet, token: string, targetUsername = "lembur.udjo") {
  const ids = new Set<string>();
  let discoveryError: unknown;
  try {
    for (const id of await collectIds(graph, "me/assigned_instagram_accounts", token)) ids.add(id);
  } catch (error) { discoveryError = error; }

  // Some business integrations expose the granted Instagram asset through the client portfolio.
  if (ids.size === 0) {
    try {
      const me = await graph<{ client_business_id?: string }>("me", { fields: "client_business_id", access_token: token });
      if (me.client_business_id && /^\d+$/.test(me.client_business_id)) {
        for (const id of await collectIds(graph, `${me.client_business_id}/instagram_accounts`, token)) ids.add(id);
      }
    } catch (error) { discoveryError = error; }
  }
  if (ids.size === 0 && discoveryError) {
    if (discoveryError instanceof InstagramError && discoveryError.code === "PERMISSION_MISSING") throw discoveryError;
    throw new InstagramError("DISCOVERY_FAILED", "Aset Instagram tidak dapat ditemukan dengan izin yang diberikan.", 403);
  }

  const found: string[] = [];
  for (const id of ids) {
    const account = await graph<{ id?: string; username?: string; name?: string }>(id, { fields: "id,username,name", access_token: token });
    if (account.id !== id || !account.username) throw new InstagramError("DISCOVERY_FAILED", "Meta tidak mengembalikan identitas akun Instagram yang lengkap.", 502);
    const username = account.username.replace(/^@/, "").toLowerCase();
    found.push(username);
    if (username === targetUsername) return { id, username, name: account.name || null };
  }
  throw new InstagramError("TARGET_ACCOUNT_MISSING", `Akun @${targetUsername} tidak ditemukan. Akun terdeteksi: ${found.map(name => `@${name}`).join(", ") || "tidak ada"}.`, 409);
}
