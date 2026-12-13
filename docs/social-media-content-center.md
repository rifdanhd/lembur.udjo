# LUP Content Center (Social Media & Editorial)

Internal content command center for Lembur Udjo, plus the public **LUP Stories** page.

## Scope

- Internal content calendar: Idea → Script → Design → Review → Ready → Scheduled → Published.
- Editorial library for articles/stories, with tags and campaign grouping.
- Review & approval with a distinct reviewer role and audit trail.
- Controlled Notion import (preview before write) and Metricool CSV/JSON handoff.
- Public LUP Stories page that only shows content explicitly approved and marked public.
- No automatic publishing. No scraping. No fake “connected” integration state.

## Access & roles

Authentication reuses the existing ticketing staff session (`lup_staff` cookie).
The content module adds roles to `AdminRole`:

| Role | Contents |
| --- | --- |
| `ADMIN` | Everything, including integration settings and members view |
| `REVIEWER` | Approve, reject, request changes; cannot edit content |
| `EDITOR` / `STAFF` | Create and edit content; cannot approve |
| `VIEWER` | Read-only |

`STAFF` is treated as editor-equivalent but cannot approve. Ticketing admin still requires `ADMIN`; the new roles do not grant ticket access.

Login: `/admin/social-media/login`. The app lives at `/admin/social-media` (and `/admin/social-media/<view>`).

## Workflow rules

- Submit for review moves content to `REVIEW` + `PENDING`.
- Only a reviewer can `approve`, `reject`, or `request_changes`.
- `schedule` requires `APPROVED` and a future `plannedAt`.
- `mark_published` requires `APPROVED` and a valid http(s) `publishedUrl`.
- Editing material fields (title, caption, hashtags, CTA, brief, format, platform, planned date, slides, assets) on approved content resets approval to `NONE` and workflow to `DESIGN`.
- Published content is read-only until reopened.

Implemented in `lib/social-media/workflow.ts`; unit tests in `scripts/test-social-media.mjs`.

## Timezone

All scheduling and calendar logic uses Asia/Jakarta (fixed UTC+7) without extra dependencies. Helpers live in `lib/social-media/timezone.ts`.

## Instagram OAuth (Unified Login / Facebook Login for Business)

Final redirect URL to register in **Meta Developers → Instagram API → API setup with Unified Login → Redirect URL**:

```
https://app.lemburudjoparahyangan.com/api/social-media/integrations/instagram/callback
```

It must match `META_INSTAGRAM_REDIRECT_URI` **exactly** (scheme, host, path, no trailing slash).

Admin flow:

1. Log in to `/admin/social-media` as `ADMIN`.
2. Open `/admin/social-media/integrations`.
3. Click **Connect Instagram** (or **Reconnect**).
4. Authorize the Facebook/Instagram account through Meta.
5. The callback validates `state`, exchanges the authorization code server-side for the configured Business Integration System User token, inspects it with `debug_token`, discovers the assigned Instagram asset, reads its username directly, and **only accepts `@lembur.udjo`**. Other accounts (for example `@digital.lemburudjo`) are rejected. No User-token long-lived exchange is performed.
6. The token is encrypted with AES-256-GCM before storage in `SocialAccount`; the raw token is never returned to the browser.

Endpoints:

- `GET /api/social-media/integrations/instagram/connect` — starts OAuth (admin only).
- `GET /api/social-media/integrations/instagram/callback` — validates and completes OAuth.
- `POST /api/social-media/integrations/instagram/disconnect` — deactivates local access. Revoke the SUAT in Meta Business Settings → Integrations → Connected apps when removing authorization at Meta.

Status becomes `CONNECTED` only after the code exchange, SUAT validation, assigned/business Instagram asset discovery, and exact username match all succeed. Environment token presence alone remains `NEEDS_SETUP`.

Required server variables:

```env
NEXT_PUBLIC_META_APP_ID=
META_INSTAGRAM_CONFIG_ID=
META_APP_SECRET=
META_INSTAGRAM_REDIRECT_URI=
META_GRAPH_API_VERSION=
INSTAGRAM_TARGET_USERNAME="lembur.udjo"
SOCIAL_TOKEN_ENCRYPTION_KEY=
```

Generate the encryption key with `openssl rand -base64 32`. Do not reuse the app secret as the encryption key.

Minimum permission for the current read-only account connection is `instagram_basic`, with the **Instagram account asset** granted in the Unified Login configuration. Discovery uses `/me/assigned_instagram_accounts` and, if empty, the client business portfolio’s `/instagram_accounts` edge. `pages_show_list` and `pages_read_engagement` are not required for this asset path. Add `instagram_content_publish` only when publishing is separately approved and implemented.

Publishing remains **disabled** until app review/permissions are verified and a separate approval is given. No real content is published by this implementation.

## Integrations

Status is never inferred from UI or environment presence alone.

- **Notion** — `CONNECTED` only after a successful import writes `lastSyncAt`. Import is preview-first, deduplicated by Notion page ID (`externalId`), and creates items as `IDEA` without approving or publishing them. Requires `NOTION_TOKEN` + `NOTION_DATABASE_ID`.
- **Metricool** — handoff only. Export CSV/JSON from Scheduled or Integrations, then schedule manually in Metricool. `autoPublishAvailable` is hard-disabled in `lib/social-media/metricool.ts` regardless of env.
- **Instagram** — account link is informational (`@lembur.udjo`). Analytics stay unavailable until a verified data source exists; the UI shows “No Data” instead of zeroes.

## Analytics policy

`SocialMetric` is ready for an official adapter. With no valid metrics, `/api/social-media/analytics` returns `available: false` and a reason. The UI renders “No Data — analytics belum tersedia”, never fabricated zeros.

## Public LUP Stories

`/lup-stories` is a public, ISR (5 min) page calling `publicStories()`. It only includes items where `isPublic = true` and `approvalStatus = APPROVED`, excluding rejected/needs-revision items. It shows only stored content and links out to verified publication URLs; it does not scrape Instagram.

## Database

New models and enums were added to `prisma/schema.prisma` and an additive migration was written:

`prisma/migrations/20261212090000_lup_content_management/migration.sql` (includes the multi-account-ready `SocialAccount` table)

**The migration has NOT been applied to any real database.** Deployment requires explicit approval and a backup. Apply with the existing ticketing DB workflow after review:

```bash
npm run db:migrate
```

The schema lives in the PostgreSQL `ticketing` schema via `DATABASE_URL` (`schema=ticketing`).

## API surface

All under `app/(site)/api/social-media/`:

- `GET /overview`
- `GET|POST /content`, `GET|PATCH|DELETE /content/[id]`
- `POST /content/[id]/transition`
- `GET|POST /campaigns`, `GET|POST /tags`, `GET /members`
- `GET /analytics`
- `GET|PATCH /integrations`
- `POST /integrations/notion/preview`, `POST /integrations/notion/import`
- `GET /integrations/metricool/export?format=csv|json`, `GET /integrations/metricool/handoff`
- `GET /integrations/instagram/connect`, `GET /integrations/instagram/callback`, `POST /integrations/instagram/disconnect`

Mutations require same-origin requests and a valid staff session. Responses are `Cache-Control: private, no-store`.

## Tests

```bash
npm run test:social-media
npx tsc --noEmit
npx eslint components/social-media lib/social-media "app/(site)/api/social-media" "app/(site)/admin/social-media" "app/(site)/lup-stories"
```

## Production build & deployment

Requirements:

- Node.js `>=20.9` (use the server's existing Node 20/22 LTS; do not rely on a newer unsupported runtime).
- A real local `node_modules` inside the deployed checkout. Do not build from a `node_modules` symlink that points outside the project root; Turbopack rejects packages outside `turbopack.root`.
- Production booking origin in the build environment, e.g. `BOOKING_PUBLIC_URL=https://ticket.lemburudjoparahyangan.com`. The portal layout validates this value during build.

Steps:

```bash
npm ci
npm run build          # Turbopack; use `npx next build --webpack` as fallback
npx next start -p 3001 # service already runs this on loopback
```

After build, confirm the route is registered (the build route table must include):

```
ƒ /api/social-media/integrations/instagram/callback
```

Deployment checks:

1. Back up the database before `npm run db:migrate`; the migration is additive only.
2. Set all server variables listed above in the VPS `.env` (never commit them).
3. Nginx must forward the original `Host` and set `X-Forwarded-Proto` (already in `deploy/nginx-subdomains.conf.example`). The callback origin is derived from the request host; without Host forwarding the redirect will point at the internal loopback host.
4. Restart `lembur-udjo.service` only after the build and migration succeed.
5. Smoke-test without completing OAuth (safe, no code exchange):

```bash
curl -sS -o /dev/null -w '%{http_code} %{redirect_url}\n' \
  https://app.lemburudjoparahyangan.com/api/social-media/integrations/instagram/callback
```

Expected: `307` to `/admin/social-media/integrations?instagram=state`. A `404` means the new build is not deployed on the app host. A `200` would indicate the proxy is no longer stripping/forwarding correctly.

## Limitations

- DB migration is unverified because no approved database was used.
- Instagram OAuth is implemented but cannot be end-to-end verified until `META_APP_SECRET` and the Meta redirect URL are configured, and `@lembur.udjo` authorization is completed by an admin.
- Direct Instagram publishing and analytics ingestion remain intentionally inactive pending verified permissions/app review.
- No image upload pipeline; assets are URLs/references.
- Account discovery requires the Instagram asset to be granted to the SUAT. A missing or inaccessible asset blocks connection; adding Page permissions is not the remedy for this Unified Login path.
- Analytics requires an external metrics adapter.
- Metricool auto-publishing is intentionally unavailable.
- Existing uncommitted repository changes were left untouched.
