# Runbook: LRC, Open States, Supabase and email

What to do when a data source, the database or email breaks. LegiScan has its own runbook ([legiscan.md](legiscan.md)).
Every incident gets an `incident` entry in [`docs/ops/log.md`](../log.md). Items marked [verify] are confirmed by the owner during WS9-11a.

## LRC

- **Signals:** a breach on any `lrc-*` source in `src/lib/source-health.ts` (calendar: 30 h stale or 21 days with nothing; committee materials: 14 days with nothing); "calendar HTML parsed to 0 day headings" from `src/lib/ky-lrc-calendar-sync.ts`; a jump in dead material links in `probe-legacy-material-urls.yml`; HTTP 403 or 429 from any `legislature.ky.gov` host.
- **Schedules:** calendar from `.github/workflows/sync-lrc-calendar.yml` (12:00 and 18:00 UTC daily, 06:00 Sundays). Committee materials 13:30, enrollment actions 14:45 daily and popular names 15:30 Sundays (UTC) are Vercel crons in `vercel.json`.
- **Stop:**
  - Calendar: disable `sync-lrc-calendar.yml` in GitHub → Actions.
  - Vercel `lrc-*` crons have no runtime switch. Open a one-line PR removing the cron entry from `vercel.json` (a W3 hotfix is allowed).
  - On a 403 or 429, stop all LRC jobs and wait 24 hours before one retry.
- **Diagnose:**
  - Save **one** copy of the failing page with the project User-Agent into `fixtures/lrc/` as `<page>-YYYYMMDD.html`. Diff its structure against the existing fixture there.
  - Run the module's `:dry` script (`npm run sync:ky:lrc-calendar:dry`, `sync:ky:lrc-committee-materials:dry`, `sync:ky:lrc-enrollment-actions:dry`, `sync:ky:lrc-popular-names:dry`) against production env only if the owner approves. It writes nothing, but it fetches.
- **Recover:** fix the parser against the saved fixture, with a test (for example `src/lib/lrc-legislative-calendar-parser.test.ts`). Re-enable the job or restore the cron, and watch one run.
- **Never:** loop live fetches, add a crawl target, or run Wayback backfills during an incident. If LRC blocks us, the owner contacts LRC's Public Information Office [verify the address on legislature.ky.gov]; agents never do.

## Open States

- **Signals:** a `legislators` stalled or zero-yield breach (36 h stale or 7 days with nothing), or "Open States unreachable (transient)" repeating for more than 3 days. Roster sync runs daily at 06:00 UTC (`/api/sync?source=legislators` in `vercel.json`).
- **Stop / first action:** do nothing for 72 hours. The roster is kept, and a member is deactivated only after 2 consecutive misses (`OS_MISS_THRESHOLD` in `src/lib/ky-sync-pipeline.ts`), so a partial response cannot empty it.
- **Diagnose:**
  - Check Open States' own status [verify a status page exists].
  - Run WS9-13's seat query (read-only, owner). Expected: **100 House and 38 Senate seats** (Ky. Const. § 35, checked 2026-12-12), each with one active member, minus any named vacancy.
- **Recover:** run `npm run sync:ky:legislators` once (owner; about 10 Open States calls and 10 or fewer LegiScan calls). If an outage lasts more than 14 days during session, open an issue proposing the CC0 bulk-data path. Do not build it during the incident.
- **Never:** loop retries without backoff, or create a second API key.

## Supabase

- **Signals:** a "Health check failed (infra)" page from `/api/cron/health-check` (returns 503 when Supabase is unreachable), or Supabase errors in Sentry.
- **First 15 minutes:** check status.supabase.com, and confirm with one `/api/cron/health-check` call from the owner (Bearer `CRON_SECRET`).
- **During an outage:** do nothing to data. Cached pages may keep serving [verify]. Syncs are hash-gated and self-heal, so **never** backfill to catch up.
- **Restore, only for data loss or corruption:**
  - (a) Dashboard restore of the latest daily backup. It replaces the database: accounts, follows and logs written after the backup are lost. Retention [verify in Dashboard → Database → Backups].
  - (b) Restore to a new project, if the plan offers it [verify]. Repoint env vars in Vercel only after checks pass, **then redeploy production**.
  - (c) The CLI dump procedure that WS9-11a drills.
- **After any restore:** run `npm run sync:ky:dataset:dry` to price the reconcile (at most about 26 LegiScan queries, `PLANNED_RUN_COST` in `scripts/check-quota.ts`), then `npm run sync:ky:dataset` (owner), then `npm run health:sources`.
- **Never:** restore over production without first taking a dump of the current state, or put a dump in the repo, a GitHub artifact, a cloud agent container or a shared drive (it holds account emails).

## Email

- **Signals:** Sentry `[page]` rules for failed digest sends or Resend webhook errors, where the owner set them up (WS9-02); bounce or complaint counts (aggregate only); mail landing in spam; Resend free-tier warnings (about 100 a day).
- **Stop:** set `DIGEST_DRY_RUN=true` in Vercel, **then redeploy production**. If the weekly email (WS7-09c) has shipped, also unset `MY_LEGISLATORS_SEND` in the same redeploy. If a redeploy is not possible, a hotfix PR removing the `/api/cron/notify` entry from `vercel.json` also stops it. `?dryRun=true` affects manual calls only; the scheduled cron URL has no query.
- **Diagnose:**
  - `dig TXT resend._domainkey.kyvky.org` and SPF on `send.kyvky.org` (public DNS); the domain's status in the Resend dashboard.
  - The webhook URL is `https://www.kyvky.org/api/webhooks/resend` (`src/app/api/webhooks/resend/route.ts`). Use `www`: the apex only redirects. Hard bounces and complaints are suppressed automatically there.
  - Render problems: `docs/email-client-qa.md`.
- **Recover:** fix DNS in Hostinger, wait for propagation, unset `DIGEST_DRY_RUN` in Vercel, **then redeploy production**, and watch one send.
- **Never:** send test blasts to real subscribers; run `preview:digest` with `--send` or `--inject`; remove the postal-address footer (`KYVKY_POSTAL_ADDRESS` in `src/lib/kyvky-contact.ts`) or `List-Unsubscribe`.
