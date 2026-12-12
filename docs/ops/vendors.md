# Vendors

Every outside service KYvKY depends on, what breaks if it lapses, what does not transfer, and the one monthly check.
Account holder for every row is the owner. Logins, emails, recovery codes, prices and card details live only in the owner's password manager. `[owner]` cells are the owner's to fill. Limits: [`docs/data-budget.md`](../data-budget.md).

## Inventory

| Vendor | Used for | Plan | Limit we depend on | What breaks if it lapses | Renewal / card expiry | 2FA + recovery stored | Transfers? |
|---|---|---|---|---|---|---|---|
| Vercel | Hosting, 9 crons (`vercel.json`) | [owner] | Function time, cron count | Whole site and all Vercel crons | [owner] | [owner] | Co-op seat; full transfer only |
| Supabase | Database, auth, dataset storage | [owner] | Pro plan in a shared org | Every page with data, sign-in, syncs | [owner] | [owner] | Co-op seat; full transfer only |
| GitHub | Repo, CI, ~10 scheduled Actions | [owner] | Actions minutes | Deploys, LRC calendar, source health, audits | [owner] | [owner] | Co-op seat; full transfer only |
| LegiScan | Bills, votes, people | Free Public API | Monthly query cap (data-budget) | New bills and votes stop; pages keep stored data | [owner] | [owner] | **No**, see below |
| Open States | Roster and contact data | [owner] | Per-key rate limit | Roster freezes; existing members kept | [owner] | [owner] | **No**, per-person key |
| Anthropic | Plain-language bill summaries | [owner] | Console spend limit (WS4-07) | New bills get no summary; old ones stay | [owner] | [owner] | **No**, per-person key |
| Resend | Digest, welcome and alert email from `kyvky.org` | Free, about 100/day | Daily send cap | Digest and welcome email stop; auth email too if Supabase SMTP uses Resend [verify] | [owner] | [owner] | Co-op seat |
| Hostinger | DNS zone for `kyvky.org`, mailbox, legacy domains | [owner] | none | DNS for the site and mail; reply-to mail stops; DKIM fails so mail goes to spam. Registrar too [verify] | [owner] | [owner] | Full transfer only |
| Mapbox | District maps, address geocoding (`src/lib/mapbox-geocode.ts`) | [owner] | Free map loads | Maps and map-based lookup stop. Token has no URL restriction (owner, 2026-11-23; WS2-04) | [owner] | [owner] | **No**, per-person key |
| PostHog | Product analytics | [owner] | Free event cap | Measurement stops; site unaffected | [owner] | [owner] | Co-op seat |
| Sentry | Errors and `[page]` alerts | [owner] | Free event cap | Error alerts and pages stop | [owner] | [owner] | Co-op seat |
| Slack | `#errors`, `#status-reports`, page channel | [owner] | none | Alerts stop arriving | [owner] | [owner] | Co-op seat |
| Adobe Fonts | Heading typeface (kit `yru3sto`) | [owner] | none | Headings fall back to size-matched Georgia; no outage | [owner] | [owner] | **No**, personal licence |
| Google Fonts | Body font via `next/font/google` | no account | none | Built at deploy; no runtime dependency | n/a | n/a | yes |
| LRC (legislature.ky.gov) | Calendar, committee materials, enrollment actions | no account | Polite fetch rate | LRC-sourced sections go stale | n/a | n/a | yes |
| Nominatim | ZIP geocoding (`src/app/api/geo/zip/route.ts`) | no account | 1 request/second | ZIP lookup fails; address lookup unaffected | n/a | n/a | yes |
| Wayback CDX | Repair script only (`scripts/repair-missing-agenda-items.ts`) | no account | none | Nothing at runtime | n/a | n/a | yes |
| Google Search Console | Search verification (`src/app/layout.tsx`) | [owner] | none | Search reports only | n/a | [owner] | Co-op seat |
| Bing Webmaster | Search verification | [owner] | none | Search reports only | n/a | [owner] | Co-op seat |
| Claude Code Routines | Two daily ops sessions (TASKS.md) | [owner] | none | Daily agent checks stop | [owner] | [owner] | **No**; retire with WS5-07 |

OpenAI: no row. `openai` and the transcribe code are gone from the repo (checked 2026-12-12).

## Does not transfer

- **LegiScan:** the key belongs to its account holder, and LegiScan allows one Public key per person. A partner coordinates with LegiScan **before** any switch, and two keys never run.
- **Adobe Fonts:** the licence is personal. Switch the typeface first (WS6-17b).
- **Open States, Anthropic and Mapbox keys:** per person. A partner issues its own, and the old ones are revoked after cutover.
- **Claude Code Routines:** none should exist after WS5-07.
- **Partner modes:** data partnership (no accounts move); co-operation (admin seats, owner stays account holder); full transfer (order written only if WS8-16 chooses it).

## Monthly check

First working day of each month, December 2026 to April 2027 (owner phone-calendar reminder, about 15 minutes). Record **one** `check` entry in [`log.md`](log.md), 10 lines or fewer.

- LegiScan month total: `npm run check:legiscan-quota`, against the plan in `docs/data-budget.md`.
- Anthropic spend against the Console limit (WS4-07).
- Quarterly (January and April only): the free-tier usage lines in `docs/data-budget.md` (WS4-01).
- Quarterly (January and April): dependency and framework currency. Open Dependabot security alerts and PRs are merged or triaged (WS1-07). The end-of-support dates for Next, Node and MUI v5 are checked against each project's published support policy. WS2's deferred MUI v5 triggers are checked. Record the result in the `check` entry. After W4 this line continues quarterly under maintain mode (WS5-16).
- Owner hours this month and PR label counts: [placeholder until WS5-05 merges].
- Pages this month, and how many needed action ([session runbook](session-2027.md)).
- Any renewal or card expiry in the next 60 days.

No cash ledger: charges are read from vendor billing history in W4 (WS9-14).
