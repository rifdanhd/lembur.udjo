import { requireSocialUser } from "@/lib/social-media/auth";
import { failure, json, readJson, requireSameOrigin } from "@/lib/social-media/http";
import { integrationSnapshot, recentSyncLogs, updateIntegrationSettings } from "@/lib/social-media/integrations";
import { socialDb } from "@/lib/social-media/service";
import { integrationSettingsSchema } from "@/lib/social-media/validation";
import { z } from "zod";

export const dynamic = "force-dynamic";

const patchSchema = z.object({
  provider: z.enum(["INSTAGRAM", "METRICOOL", "NOTION"]),
  accountHandle: z.string().trim().max(120).optional().nullable(),
  notionDatabaseId: z.string().trim().max(200).optional().nullable(),
  notionFieldMap: z
    .object({
      title: z.string().trim().max(80).optional(),
      date: z.string().trim().max(80).optional(),
      caption: z.string().trim().max(80).optional(),
      status: z.string().trim().max(80).optional(),
      format: z.string().trim().max(80).optional(),
    })
    .optional(),
});

export async function GET() {
  try {
    await requireSocialUser("view");
    const db = socialDb();
    const [integrations, logs] = await Promise.all([integrationSnapshot(db), recentSyncLogs(db)]);
    return json({ integrations, logs });
  } catch (error) {
    return failure(error);
  }
}

export async function PATCH(request: Request) {
  try {
    requireSameOrigin(request);
    const actor = await requireSocialUser("settings");
    const parsed = await readJson(request, patchSchema);
    const settings = integrationSettingsSchema.parse(parsed);
    const config =
      parsed.provider === "NOTION"
        ? {
            notionDatabaseId: settings.notionDatabaseId || null,
            notionFieldMap: settings.notionFieldMap || {},
          }
        : undefined;
    await updateIntegrationSettings(socialDb(), parsed.provider, {
      accountHandle: settings.accountHandle,
      config,
      actorId: actor.id,
    });
    return json({ ok: true });
  } catch (error) {
    return failure(error);
  }
}
