import { NextResponse } from "next/server";
import { ZodError, type ZodType } from "zod";
import { SocialAuthError } from "./auth";
import { NotionError } from "./notion";
import { InstagramError } from "./instagram";
import { ContentError } from "./service";
import { WorkflowError } from "./workflow";

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex, nofollow",
      "Referrer-Policy": "no-referrer",
    },
  });
}

export function failure(error: unknown) {
  if (error instanceof SocialAuthError) return json({ error: error.message, code: "AUTH" }, error.status);
  if (error instanceof ContentError) return json({ error: error.message, code: error.code }, error.status);
  if (error instanceof WorkflowError) return json({ error: error.message, code: error.code }, error.status);
  if (error instanceof NotionError) return json({ error: error.message, code: error.code }, error.status);
  if (error instanceof InstagramError) return json({ error: error.message, code: error.code }, error.status);
  if (error instanceof ZodError) {
    return json(
      {
        error: error.issues[0]?.message || "Data yang dikirim tidak valid.",
        code: "INVALID_INPUT",
        issues: error.issues.map((issue) => ({ path: issue.path.join("."), message: issue.message })),
      },
      422,
    );
  }
  console.error("social-media: request failed");
  return json({ error: "Layanan konten sedang tidak tersedia. Silakan coba lagi.", code: "UNAVAILABLE" }, 503);
}

export async function readJson<T>(request: Request, schema: ZodType<T>, limit = 262_144): Promise<T> {
  if (!(request.headers.get("content-type") || "").toLowerCase().startsWith("application/json")) {
    throw new ContentError("JSON_REQUIRED", "Permintaan harus berformat JSON.", 415);
  }
  const length = Number(request.headers.get("content-length") || 0);
  if (length > limit) throw new ContentError("BODY_TOO_LARGE", "Data terlalu besar.", 413);
  const text = await request.text();
  if (text.length > limit) throw new ContentError("BODY_TOO_LARGE", "Data terlalu besar.", 413);
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new ContentError("INVALID_JSON", "Format JSON tidak valid.", 400);
  }
  return schema.parse(raw);
}

export function requireSameOrigin(request: Request) {
  if (["GET", "HEAD", "OPTIONS"].includes(request.method)) return;
  const origin = request.headers.get("origin");
  const host = request.headers.get("host") || new URL(request.url).host;
  if (!origin) throw new ContentError("ORIGIN_REQUIRED", "Permintaan lintas situs ditolak.", 403);
  let parsed: URL;
  try {
    parsed = new URL(origin);
  } catch {
    throw new ContentError("ORIGIN_INVALID", "Asal permintaan tidak valid.", 403);
  }
  if (!["https:", "http:"].includes(parsed.protocol) || parsed.host !== host) {
    throw new ContentError("ORIGIN_REJECTED", "Asal permintaan tidak diizinkan.", 403);
  }
  if (request.headers.get("sec-fetch-site") === "cross-site") {
    throw new ContentError("ORIGIN_REJECTED", "Asal permintaan tidak diizinkan.", 403);
  }
}
