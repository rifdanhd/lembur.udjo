import "server-only";
import { notionConfig } from "./integrations";
import { parseIsoOrJakarta } from "./timezone";
import { safeExternalUrl } from "./utils";

export class NotionError extends Error {
  constructor(public code: string, message: string, public status = 502) {
    super(message);
  }
}

export type FieldMap = {
  title?: string;
  date?: string;
  caption?: string;
  status?: string;
  format?: string;
};

export type NotionRecord = {
  externalId: string;
  title: string;
  caption: string | null;
  plannedAt: Date | null;
  statusHint: string | null;
  formatHint: string | null;
  url: string | null;
  lastEditedAt: string | null;
};

type NotionProperty = {
  type?: string;
  title?: Array<{ plain_text?: string }>;
  rich_text?: Array<{ plain_text?: string }>;
  date?: { start?: string | null } | null;
  select?: { name?: string } | null;
  status?: { name?: string } | null;
  url?: string | null;
};

function plainText(property: NotionProperty | undefined): string {
  if (!property) return "";
  if (property.type === "title") return (property.title || []).map((item) => item.plain_text || "").join("").trim();
  if (property.type === "rich_text") return (property.rich_text || []).map((item) => item.plain_text || "").join("").trim();
  if (property.type === "select") return property.select?.name || "";
  if (property.type === "status") return property.status?.name || "";
  if (property.type === "url") return property.url || "";
  return "";
}

function findProperty(
  properties: Record<string, NotionProperty>,
  fieldMap: FieldMap,
  key: keyof FieldMap,
  predicate: (property: NotionProperty, name: string) => boolean,
): [string, NotionProperty] | null {
  const explicit = fieldMap[key];
  if (explicit && properties[explicit]) return [explicit, properties[explicit]];
  for (const [name, property] of Object.entries(properties)) {
    if (predicate(property, name)) return [name, property];
  }
  return null;
}

export function mapNotionPage(
  page: { id: string; last_edited_time?: string; url?: string; properties?: Record<string, NotionProperty> },
  fieldMap: FieldMap = {},
): NotionRecord {
  const properties = page.properties || {};
  const titleEntry =
    findProperty(properties, fieldMap, "title", (property) => property.type === "title") ||
    Object.entries(properties)[0] ||
    null;
  const dateEntry = findProperty(properties, fieldMap, "date", (property) => property.type === "date");
  const captionEntry = findProperty(
    properties,
    fieldMap,
    "caption",
    (property, name) => property.type === "rich_text" && /caption|keterangan|deskripsi/i.test(name),
  );
  const statusEntry = findProperty(
    properties,
    fieldMap,
    "status",
    (property) => property.type === "status" || (property.type === "select" && Boolean(property.select?.name)),
  );
  const formatEntry = findProperty(
    properties,
    fieldMap,
    "format",
    (property) => property.type === "select" && /carousel|reels|story|stories|image|artikel/i.test(property.select?.name || ""),
  );

  const dateValue = dateEntry?.[1]?.date?.start || null;
  const rawTitle = titleEntry ? plainText(titleEntry[1]) : "";
  const caption = captionEntry ? plainText(captionEntry[1]) : "";

  return {
    externalId: page.id,
    title: rawTitle || "Tanpa judul (Notion)",
    caption: caption || null,
    plannedAt: dateValue ? parseIsoOrJakarta(dateValue) : null,
    statusHint: statusEntry ? plainText(statusEntry[1]) || null : null,
    formatHint: formatEntry ? plainText(formatEntry[1]) || null : null,
    url: safeExternalUrl(page.url),
    lastEditedAt: page.last_edited_time || null,
  };
}

export async function queryNotionDatabase(limit = 50, fieldMap: FieldMap = {}): Promise<NotionRecord[]> {
  const config = notionConfig();
  if (!config.configured) {
    throw new NotionError("NOTION_NOT_CONFIGURED", "NOTION_TOKEN dan NOTION_DATABASE_ID belum diatur di server.", 501);
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000);
  let response: Response;
  try {
    response = await fetch(`https://api.notion.com/v1/databases/${encodeURIComponent(config.databaseId)}/query`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.token}`,
        "Notion-Version": config.version,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ page_size: Math.min(Math.max(limit, 1), 100) }),
      signal: controller.signal,
      cache: "no-store",
    });
  } catch (error) {
    const aborted = error instanceof Error && error.name === "AbortError";
    throw new NotionError(aborted ? "NOTION_TIMEOUT" : "NOTION_UNREACHABLE", aborted ? "Notion tidak merespons tepat waktu." : "Notion tidak dapat dihubungi.");
  } finally {
    clearTimeout(timeout);
  }

  if (!response.ok) {
    const status = response.status === 401 || response.status === 403 ? 502 : 502;
    throw new NotionError(
      "NOTION_REQUEST_FAILED",
      response.status === 401
        ? "Token Notion ditolak. Periksa izin integrasi."
        : response.status === 404
          ? "Database Notion tidak ditemukan atau belum dibagikan ke integrasi."
          : `Notion mengembalikan status ${response.status}.`,
      status,
    );
  }

  const payload = (await response.json().catch(() => null)) as { results?: Array<Record<string, unknown>> } | null;
  if (!payload || !Array.isArray(payload.results)) {
    throw new NotionError("NOTION_INVALID_RESPONSE", "Respons Notion tidak dapat dibaca.");
  }
  return payload.results.map((page) => mapNotionPage(page as Parameters<typeof mapNotionPage>[0], fieldMap));
}
