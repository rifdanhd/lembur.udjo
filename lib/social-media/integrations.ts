import "server-only";
import type { IntegrationProvider, IntegrationStatus, Prisma, PrismaClient } from "@prisma/client";
import { SOCIAL_TARGET_HANDLE, SOCIAL_TARGET_URL } from "./constants";
import { activeInstagramAccount } from "./instagram";

export type IntegrationView = {
  provider: IntegrationProvider;
  label: string;
  status: IntegrationStatus;
  configured: boolean;
  accountHandle: string | null;
  accountUrl: string | null;
  lastSyncAt: string | null;
  lastError: string | null;
  notes: string[];
  requiredEnv: string[];
  config: Record<string, unknown>;
};

function has(env: NodeJS.ProcessEnv, ...keys: string[]): boolean {
  return keys.every((key) => Boolean(env[key]?.trim()));
}

export function notionConfig() {
  const env = process.env;
  const token = env.NOTION_TOKEN?.trim() || "";
  const databaseId = env.NOTION_DATABASE_ID?.trim() || "";
  return {
    token,
    databaseId,
    version: env.NOTION_API_VERSION?.trim() || "2022-06-28",
    configured: Boolean(token && databaseId),
  };
}

export function instagramConfigured(): boolean {
  return has(process.env, "INSTAGRAM_ACCESS_TOKEN", "INSTAGRAM_BUSINESS_ACCOUNT_ID");
}

export function metricoolConfigured(): boolean {
  return has(process.env, "METRICOOL_API_TOKEN", "METRICOOL_BLOG_ID");
}

export function metricoolAutoPublishEnabled(): boolean {
  return process.env.METRICOOL_AUTO_PUBLISH_ENABLED === "true" && metricoolConfigured();
}

export async function ensureIntegrationRows(db: PrismaClient) {
  const providers: IntegrationProvider[] = ["INSTAGRAM", "METRICOOL", "NOTION"];
  await Promise.all(
    providers.map((provider) =>
      db.socialIntegration.upsert({
        where: { provider },
        update: {},
        create: { provider, status: "NOT_CONNECTED" },
      }),
    ),
  );
}

function mergeConfig(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const entries = Object.entries(value as Record<string, unknown>).filter(
    ([key]) => !/(token|secret|password|authorization|credential)/i.test(key),
  );
  return Object.fromEntries(entries);
}

/**
 * Status is derived from what is actually configured and verified.
 * A present token alone is never reported as CONNECTED; only a completed
 * server-side sync (Notion) or an explicitly verified provider can be CONNECTED.
 */
export async function integrationSnapshot(db: PrismaClient): Promise<IntegrationView[]> {
  await ensureIntegrationRows(db);
  const rows = await db.socialIntegration.findMany();
  const byProvider = new Map(rows.map((row) => [row.provider, row]));
  const notion = notionConfig();
  const igOn = instagramConfigured();
  const metricoolOn = metricoolConfigured();
  const igAccount = await activeInstagramAccount(db);

  const notionRow = byProvider.get("NOTION");
  const igRow = byProvider.get("INSTAGRAM");
  const metricoolRow = byProvider.get("METRICOOL");

  const igStatus: IntegrationStatus = igAccount?.verifiedAt
    ? "CONNECTED"
    : igRow?.status === "ERROR" && igRow.lastError
      ? "ERROR"
      : igOn
        ? "NEEDS_SETUP"
        : "NOT_CONNECTED";

  const notionStatus: IntegrationStatus = !notion.configured
    ? "NOT_CONNECTED"
    : notionRow?.lastSyncAt
      ? "CONNECTED"
      : notionRow?.status === "ERROR"
        ? "ERROR"
        : "NEEDS_SETUP";

  return [
    {
      provider: "INSTAGRAM",
      label: "Instagram",
      status: igStatus,
      configured: Boolean(igAccount) || igOn,
      accountHandle: igAccount ? `@${igAccount.username}` : SOCIAL_TARGET_HANDLE,
      accountUrl: igAccount ? `https://www.instagram.com/${igAccount.username}/` : SOCIAL_TARGET_URL,
      lastSyncAt: igAccount?.verifiedAt?.toISOString() || igRow?.lastSyncAt?.toISOString() || null,
      lastError: igRow?.lastError || igAccount?.lastError || null,
      notes: igAccount
        ? [
            `Terhubung dan terverifikasi sebagai @${igAccount.username}.`,
            `Token ${igAccount.tokenType === "SYSTEM_USER" ? "System-user" : igAccount.tokenType} tersimpan terenkripsi di server.`,
            igAccount.tokenExpiresAt
              ? `Perkiraan kedaluwarsa token: ${igAccount.tokenExpiresAt.toISOString()}.`
              : "Token dilaporkan tidak memiliki tanggal kedaluwarsa.",
            "Publikasi otomatis tetap nonaktif sampai pengujian dan persetujuan admin selesai.",
          ]
        : igOn
          ? [
              "Kredensial Instagram Graph terdeteksi dari environment, belum diverifikasi lewat OAuth.",
              "Gunakan Connect Instagram untuk verifikasi akun @lembur.udjo dan penyimpanan token terenkripsi.",
              "Metrik hanya ditampilkan jika ada data sah yang tersimpan.",
            ]
          : [
              "Instagram belum terhubung.",
              "Hubungkan melalui dashboard agar token disimpan terenkripsi dan akun @lembur.udjo diverifikasi.",
              "Konten tetap dapat dikelola sebagai jadwal lokal dan handoff manual.",
            ],
      requiredEnv: [
        "NEXT_PUBLIC_META_APP_ID",
        "META_APP_SECRET",
        "META_INSTAGRAM_CONFIG_ID",
        "META_INSTAGRAM_REDIRECT_URI",
        "SOCIAL_TOKEN_ENCRYPTION_KEY",
      ],
      config: igAccount
        ? {
            instagramUserId: igAccount.externalId,
            instagramUsername: igAccount.username,
            displayName: igAccount.displayName,
            pageId: igAccount.pageId,
            pageName: igAccount.pageName,
            tokenType: igAccount.tokenType,
            scopes: igAccount.scopes,
            connectedAt: igAccount.connectedAt.toISOString(),
            verifiedAt: igAccount.verifiedAt?.toISOString() || null,
            tokenExpiresAt: igAccount.tokenExpiresAt?.toISOString() || null,
            connectionMode: "OAUTH",
          }
        : { ...mergeConfig(igRow?.config), connectionMode: igOn ? "ENV" : "NONE" },
    },
    {
      provider: "METRICOOL",
      label: "Metricool",
      status: metricoolOn ? "NEEDS_SETUP" : "NOT_CONNECTED",
      configured: metricoolOn,
      accountHandle: SOCIAL_TARGET_HANDLE,
      accountUrl: "https://app.metricool.com/",
      lastSyncAt: metricoolRow?.lastSyncAt?.toISOString() || null,
      lastError: metricoolRow?.lastError || null,
      notes: [
        "Akses Metricool di ChatGPT berbeda dari kredensial API yang dibutuhkan website ini.",
        "Website ini tidak mengklaim auto-publishing. Gunakan export CSV/JSON dan tombol Open in Metricool.",
        metricoolOn
          ? "Token API terdeteksi, tetapi adaptor auto-publish belum diaktifkan/divalidasi."
          : "Tambahkan METRICOOL_API_TOKEN dan METRICOOL_BLOG_ID bila akun memiliki akses API resmi.",
      ],
      requiredEnv: ["METRICOOL_API_TOKEN", "METRICOOL_BLOG_ID"],
      config: mergeConfig(metricoolRow?.config),
    },
    {
      provider: "NOTION",
      label: "Notion",
      status: notionStatus,
      configured: notion.configured,
      accountHandle: notionRow?.accountHandle || null,
      accountUrl: "https://www.notion.so/",
      lastSyncAt: notionRow?.lastSyncAt?.toISOString() || null,
      lastError: notionRow?.lastError || null,
      notes: notion.configured
        ? ["Import/sync terkontrol tersedia. Setiap import memakai externalId untuk mencegah duplikat."]
        : ["Tambahkan NOTION_TOKEN dan NOTION_DATABASE_ID untuk mengaktifkan import terkontrol."],
      requiredEnv: ["NOTION_TOKEN", "NOTION_DATABASE_ID", "NOTION_API_VERSION (opsional)"],
      config: mergeConfig(notionRow?.config),
    },
  ];
}

export async function updateIntegrationSettings(
  db: PrismaClient,
  provider: IntegrationProvider,
  input: { accountHandle?: string | null; config?: Record<string, unknown>; actorId: string },
) {
  const configured =
    provider === "NOTION"
      ? notionConfig().configured
      : provider === "METRICOOL"
        ? metricoolConfigured()
        : Boolean(await activeInstagramAccount(db)) || instagramConfigured();
  return db.socialIntegration.upsert({
    where: { provider },
    update: {
      accountHandle: input.accountHandle?.trim() || null,
      config: input.config === undefined ? undefined : (input.config as Prisma.InputJsonValue),
      status: configured ? "NEEDS_SETUP" : "NOT_CONNECTED",
      lastError: null,
      updatedById: input.actorId,
    },
    create: {
      provider,
      accountHandle: input.accountHandle?.trim() || null,
      config: input.config as Prisma.InputJsonValue,
      status: configured ? "NEEDS_SETUP" : "NOT_CONNECTED",
      updatedById: input.actorId,
    },
  });
}

export async function recentSyncLogs(db: PrismaClient, limit = 10) {
  const rows = await db.syncLog.findMany({ orderBy: { startedAt: "desc" }, take: Math.min(Math.max(limit, 1), 50) });
  return rows.map((row) => ({
    id: row.id,
    provider: row.provider,
    direction: row.direction,
    status: row.status,
    created: row.created,
    updated: row.updated,
    skipped: row.skipped,
    message: row.message,
    startedAt: row.startedAt.toISOString(),
    finishedAt: row.finishedAt?.toISOString() || null,
  }));
}
