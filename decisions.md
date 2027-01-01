# Design decisions (append-only)

Do not rewrite earlier entries. Append new dated sections at the bottom.

---

## 2026-05-09

- Adopted UI/UX Operating Principles for designer-assisted work (modes Generative vs Critique; conflict resolution layers hierarchy / trade-off / decision questions; documentation via `TASKS.md` UX tracker + this file). Existing roadmap sections in `TASKS.md` retained; UX subsection added for Active/Done/Blocked/Notes.
- Home page product choice: **prioritize new-user orientation** over bill-first entry. **Optimization:** comprehension and correct first visit path (map / roster before deep bill exploration). **Cost:** returning users who primarily track bills see map as the hero primary CTA until they scroll.
- Topic exploration: **single module** (`Explore by topic`) combining trending tiles (when data exists) and full chip list under subheadings, replacing two separate section headers.
- Home loading UX: orientation copy and topic module stay visible during fetch; spinner scoped to bill rails only so static guidance does not compete with a full-page wait state.
- Members roster filtered view: restoring missing `profileHref` on `MemberCard` was a **bugfix** (parity with grouped layout).
- Member profile: document outline uses **`h1` via `profileNameHeading` on `MemberCard`**, section **`h2`** for Sponsored bills / Voting record, **`h3`** for Recent votes; back navigation uses **`Link`** (`Button component={Link}`) instead of `router.push`.
- Member roster cards: **stretch `Link` overlay** + `pointer-events` on nested controls for keyboard and SR access to profile navigation (WCAG 2.1.1); portrait **`alt`** text when name known; legislator list refresh control **`aria-label`**.
- **Legislator outbound links:** Open States `links[]` ranked to prefer **Legislator-Profile.aspx** / **DistrictNumber** over generic LRC pages; **social** hosts excluded from stored campaign `website`; **HTTPS** normalization at sync and in `kyLegislatureProfileUrl` / `kyLegislatorCampaignWebsite`; **Ballotpedia** enrichment uses **`normalizeBallotpediaForStorage`**; dual Open States fetch merges preserve **`links`** when the offices-only pass omits them. Existing DB rows refresh only after **re-running legislator sync** (and optional bio enrichment).
- **Future:** Persist **all** outbound links (including social) in structured JSON + **backfill**; surface in UI by category.
- **Verification:** Script **`scripts/verify-legislator-external-links.ts`** (`npm run verify:legislator-links`) performs systematic HTTP checks on stored/computed legislator URLs; intended for manual runs and eventual CI. **Limitation:** confirms reachability and status codes, not that page content still matches the legislator (content drift requires different checks).

---

## 2026-05-10

Follow Bills + Email Digests — spec scope and v1 boundaries. Full spec: [docs/specs/follow-bills.md](./docs/specs/follow-bills.md).

- **Scope boundary — no dashboard in v1.** Profile is the only management surface. Followed state surfaces inline in existing UI (Follow button on bill detail, bookmark on `KYBillCard`, `?follows=me` browse filter, filled chip for followed topics). **Trade-off:** ships faster, validates demand before investing in a dashboard; users with many followed bills get a plain list rather than analytics. **Revisit if:** users ask for digest preview, activity history, or per-bill timeline views.
- **Auth model — login required to follow.** No anonymous email follows. **Trade-off:** simpler data model, one canonical user record, stronger account-recovery story; narrower reach (drops drive-by email signups). **Revisit if:** marketing pushes for friction-free email capture.
- **Email content — factual only, no AI summaries in v1.** Uses verified `ky_bills` fields (number, title, status, sponsors) plus event labels. **Trade-off:** lower differentiation but higher trust; avoids AI mis-summary in a civic context. **Revisit if:** retention or open rates suggest users want context.
- **Defaults for new accounts:** `digest_frequency = daily` (7 AM ET), event preset = "Major milestones only" (★), topic filters = empty (explicit opt-in). **Optimization:** clarity + safety — no surprise mass emails after signup; users who never customize still get useful digests. **Revisit if:** open rates suggest defaults are too aggressive or too quiet.
- **Cron time — single `0 11 * * *` UTC entry.** Accepts 1h DST shift (7 AM EDT / 6 AM EST). **Trade-off:** simplicity over per-season precision and per-user time zones. **Revisit if:** after first DST transition (Nov 2026) or once open-rate data justifies revisiting send time / adding time-zone preferences.
- **Digest cap — 10 events per email**, grouped by bill, with overflow link to `/bills?follows=me`. **Trade-off:** keeps emails scannable; "power followers" trade some immediacy for the linked filtered view.
- **Welcome email — sent on first email verification**, not on signup. **Optimization:** Resend deliverability reputation, list hygiene. **Trade-off:** unverified users don't get the welcome; mitigated by the verification email itself prompting next steps.
- **Topic taxonomy in preferences — defer expansion.** Use existing `ky_bills.topics` (20 KY categories) as the v1 checkbox grid; postpone the decision on whether to AI-tag currently-untagged bills until the official-vs-inferred taxonomy investigation completes. **Optimization:** prioritize official LegiScan subjects (`legiscan_subjects` from migration `015`) where surfaced. **Trade-off:** topic-followers may silently miss bills the keyword classifier didn't recognize; individual bill follows are the recommended workaround for users who care about specific bills. **Revisit if:** investigation finds AI tags are user-visible and material, or if user reports of missed bills emerge.
- **Hierarchy / friction:** Bill detail primary action remains "read the bill"; Follow is secondary. Unfollow is one-click (low consequence); account deletion requires typed-email confirmation (irreversible).

---

## 2026-05-11

**Follow Bills — pre-build verification (before M3).** Code-reviewed surfaces against [docs/specs/follow-bills.md](./docs/specs/follow-bills.md) § Pre-build verification; no feature implementation in this pass.

### KYBillCard bookmark (followed indicator)

- **Placement:** Add the indicator inside the **header slot**, on the **same row** as `ChamberChip` / `MetaChip`, using `display: flex`, `alignItems: center`, `justifyContent: 'space-between'`, `flexWrap: 'wrap'`, `gap: 1` so chips wrap as today and the bookmark sits on the **trailing edge** when space allows. Keeps the body slot (bill number + title) unchanged and avoids competing with sponsor avatars in the footer.
- **Interaction model:** Matches spec — **status only, not a control** (whole card remains the single link). Use **Lucide `Bookmark`** filled when followed; omit when not followed. **No 44×44 requirement** for this glyph.
- **Accessibility:** Expose **`aria-label="Followed"`** on a wrapping `span` with **`role="img"`** (and **`aria-hidden` on the SVG**), so the name is not conveyed by color alone and the indicator does not steal focus from the card link.
- **Tooltip wrapping:** The optional outer `Tooltip` unchanged; ensure the bookmark lives **inside** the same DOM subtree as the rest of the card content so hover/open behavior stays predictable.

### Bills browse — “Following” filter (`?follows=me`)

- **Consistency:** Reuse the existing **active filter chips** strip ([`BillsBrowse.tsx`](./src/components/bills/BillsBrowse.tsx)) — when scoped to followed bills, show a **deletable chip** labeled **Following** (same pattern as chamber/status/committee/topic/search chips). Include **`follows` in `browsePagerResetKey`** alongside other filters when implementing.
- **Discovery:** Add a **signed-in-only** affordance in the **filter toolbar** (e.g. toggle chip or compact toggle) that sets/clears `follows=me` via URL or shared state; mirror how **`topic`** is initialized from [`bills/page.tsx`](./src/app/bills/page.tsx) `useSearchParams` — extend `BillsPageInner` with `follows=me` read/write so the filtered view is **deep-linkable** per spec.
- **Signed-out:** **Hide/disable** the Following filter entirely — spec requires an account.
- **Topic chips on browse:** There is **no on-page KY topic chip strip** today; topics enter browse via **`?topic=`** from home. “Alongside topic chips” for M3 means **alongside the existing topic active-filter chip** (when set) and/or home topic navigation — **no prerequisite** to add a full topic picker on `/bills` before the Following chip.

### Topic chip — followed vs unfollowed styling

- **Mechanism:** Standard MUI **`Chip`**: unfollowed **`variant="outlined"`** + **`color="primary"`** (current home “All topics” pattern); followed **`variant="filled"`** + **`color="primary"`** so shape (outline vs solid) differs, not color alone.
- **Contrast:** Primary main **`#1e40af`** with **`contrastText: #ffffff`** ([`theme.ts`](./src/lib/theme.ts)) satisfies **WCAG AA** for filled chips in light mode; verify **dark mode** tokens once implemented on each surface.
- **Surfaces to thread user topic-follow state:** Home [`page.tsx`](./src/app/page.tsx) `KY_TOPICS` chips; [`KYBillCard`](./src/components/bills/KYBillCard.tsx) topic chips in tooltip (and any future inline topic row); bill detail **LegiScan subject** chips ([`bills/[id]/page.tsx`](./src/app/bills/[id]/page.tsx)) — only treat as “followed topic” when the subject aligns with a followed **`KY_TOPICS`** slug (spec preferences grid is project topics; subjects are a related taxonomy — avoid false “following” unless mapped).

### Bill detail — Follow button placement and hierarchy

- **Primary action unchanged:** **Contained PDF** (latest bill text) in the **Bill Text** card remains the clearest **read the bill** primary CTA.
- **Follow placement:** Add a **single secondary row** **after the subject-tags block** (or after description when there are no subjects) and **before** the introduced/last-action meta row — horizontal flex, **`MuiButton variant="outlined"`**, **`size="medium"`**, aligned with content. Keeps Follow **below** identity (title/subjects) but **above** temporal meta; does not compete with sidebar **Official Sources** links.
- **Signed-out:** **`variant="text"` or `outlined`** button label **Sign in to follow** linking to **`/auth/login`** with return URL, per spec states.

### Profile shell vs spec

- **Current state:** [`profile/page.tsx`](./src/app/profile/page.tsx) is a **stub** (email + **Dashboard** + logout). Spec requires **Account, Notifications, Followed bills/topics, Security** on **`/profile`** only — no management dashboard in v1 (see **§ 2026-05-10** above).
- **M1 scope:** Treat **multi-section profile shell + navigation between sections** as **required** before M4 preferences UI; aligns with TASKS **M1**.
- **Product cleanup:** **`/dashboard`** is **ComingSoonPage** — remove or demote **Dashboard** as the primary post-login destination: **`auth/login`** currently **`router.push('/dashboard')`**; **repoint to `/profile`** (or `/bills`) during M1 so flows match the spec. Nav **`MenuItem` Dashboard** should become **Profile**-first or deferred until a real dashboard exists (see **§ 2026-05-10** scope boundary above).
- *(Superseded by § **M1 implementation** below — `/profile` and redirects were expanded in code.)*

### M1 implementation (landed in repo)

- Migration **`016_ky_user_profiles`** — table, RLS (`SELECT`/`UPDATE` own row), `updated_at` trigger, **`ky_sync_profile_from_auth_user`** on `auth.users` insert/update, backfill for existing users.
- **`DELETE /api/me/account`** — Bearer access token + **`SUPABASE_SERVICE_ROLE_KEY`** (`admin.deleteUser`).
- Auth UX — **`AuthPaperLayout`**; routes **`/auth/forgot`**, **`/auth/reset`**, **`/auth/verify`**; login/register restyled to MUI; **post-login → `/profile`**; desktop user menu **Profile** entry only (Dashboard shortcut removed).
- **`/profile`** — **Account** (display name persist to `ky_user_profiles`, verification banner + resend) and **Security** (password, email change, typed-email delete modal).

---

## 2026-05-12

- **`GET` / `PATCH /api/me/preferences`** — Bearer JWT (same pattern as `/api/me/follows`). Returns or updates `digest_frequency`, `event_types`, `topic_filters`, and `unsubscribed_all_at` (no `unsubscribe_token` in JSON). Validators live in `src/lib/ky-notification-preferences.ts`: event slugs match the follow-bills spec (including `hearing_scheduled`, `veto_override_attempt`, `amendment_filed`, `new_cosponsor`); topic filters must be subsets of `KY_TOPICS`. **`PATCH`** clears `unsubscribed_all_at` when the client sets `digest_frequency` to `daily` or `weekly`** so list-unsubscribe can be reversed from the profile flow later.
- **`ensureKyNotificationPreferencesRow`** — Shared helper: if no row exists, **`INSERT`** default preferences. **`POST /api/bills/[id]/follow`** calls this after a successful follow so first follow does not depend on the auth trigger alone.
- **Migration `020_ky_notification_preferences_insert_policy.sql`** — Adds authenticated **`INSERT`** RLS on `ky_notification_preferences` (`WITH CHECK (auth.uid() = user_id)`). Required for the ensure helper under the user JWT. **Ops:** apply after **019** on any database used by the app.
- **`/profile` — Notifications + followed bills (M4 partial)** — **`ProfileNotificationsSection`** uses **`GET`/`PATCH /api/me/preferences`** (Bearer token): digest frequency radios, Major milestones / Everything presets, per-event checkboxes with `KY_DIGEST_EVENT_LABELS`, topic grid + quick-remove list (topics persist via immediate **`PATCH topic_filters`**; frequency and event types use an explicit save + snackbar, including copy when turning digest **off**). **`ProfileFollowedBillsSection`** lists **`GET /api/me/follows`** with unfollow via **`DELETE /api/bills/[id]/follow`**. Shared labels/order helpers added to `ky-notification-preferences.ts`.
- **Follow UX — browse + cards (M3 partial)** — **`?follows=me`** on **`BillsBrowse`** (all / house / senate) with **Your bills** toggle, active **Following** chip, **Clear all** clearing the param, empty state + **`browseBaseHref`** CTA, signed-out note; **`useFollowedBillsAndTopics`** hook ( **`GET /api/me/follows`** ). **`KYBillCard`** optional **`followedBillIds`** / **`followedTopics`** (header **Bookmark**, tooltip topic chips **filled** when followed). **`BillsListTable`** bookmark in bill-number cell. **Home** topic chips + bill grids use the same hook; **search** bill grid passes follow state. **House/senate** bill pages wrapped in **`Suspense`** for **`useSearchParams`**.
- **`ky_bill_status_history` (M5)** — `classifyBillHistoryEvents` + `recordBillStatusHistoryForBuiltBatch` in `src/lib/ky-bill-status-history.ts`. Sync records **pre-upsert** snapshots via `fetchBillHistorySnapshots`, then upserts `ky_bills`, then writes history (dedupe via `legiscan_change_hash` + unique index). Wired for **hash-gated** (`useChangeHash`) and **legacy** master-list / quota paths in `ky-sync-pipeline.ts`. **Bugfix:** fetching “previous” state after upsert made `prev` match `next` and suppressed events; callers now snapshot before upsert.
- **Digest email + cron (M6–M7)** — React Email `src/lib/email/bill-digest-email.tsx`, `src/lib/digest/run-bill-digest-cron.tsx`, **`GET /api/cron/notify`** (Bearer `SYNC_API_KEY` / `CRON_SECRET`, `dryRun` / `DIGEST_DRY_RUN`), **`GET /api/unsubscribe/[token]`** turns digest off. Vercel cron `0 11 * * *` on `/api/cron/notify`; bills cron uses `useChangeHash=true`. Env: `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `APP_PUBLIC_URL` (`env-template.txt`).
- **Sentry — dev noise** — Server/edge init only reports in production unless `SENTRY_REPORT_DEV=true`; client uses `NEXT_PUBLIC_SENTRY_REPORT_DEV` when `NEXT_PUBLIC_SENTRY_DSN` is set. Cuts local ENOENT/chunk issues from polluting the project.
- **Canonical site URL — `kyvky.com`** — Default public origin for metadata, sitemap/robots, digest/unsubscribe links (`src/lib/site-canonical.ts`, **`DEFAULT_SITE_ORIGIN`**). Set **`NEXT_PUBLIC_APP_URL=https://kyvky.com`** (and **`APP_PUBLIC_URL`** if needed) on production. **`next.config.ts`** 308-redirects **`www.kyvky.com`** and legacy **`knowyourvotekentucky.*` / `knowyourvoteky.com`** hosts to **`https://kyvky.com`**. Resend: verify **`kyvky.com`** and send from an address on that domain (e.g. **`alerts@kyvky.com`**). **Supabase Auth** redirect URLs and SMTP sender should include **`https://kyvky.com`** (and preview URLs as needed).

---

## 2026-05-18

**Product scope — Kentucky General Assembly only (active).** Pause local-government automation to focus on Frankfort committee meetings, agendas, and interim activity. **Optimization:** engineering attention + cron budget on LRC calendar ingest and GA UX; avoids maintaining Legistar/school scrapers in production until there is a public product surface. **Cost:** LegiScan/Open States unchanged; zero new API spend for LRC HTML scrape in v1.

- **Vercel Cron:** Removed `ordinances`, `school-boards`, `county-actions` from `vercel.json`. **Scheduled:** `bills`, `legislators`, `votes`, `/api/cron/notify`, health-check.
- **`syncAll()` default:** `SYNC_SOURCES_DEFAULT` = `bills`, `legislators`, `votes` only. Paused sources remain on `SYNC_SOURCES` for manual `?source=` / operator runs.
- **Spec:** [docs/specs/committee-calendar.md](./docs/specs/committee-calendar.md) — data model, phases, Bill Watch UX benchmark, cost table, paused-cron restore snippet.
- **UX benchmark:** Official Kentucky [Bill Watch](https://www.kentucky.gov/services/pages/billwatch.aspx) — learn profiles + tracking alerts + “posted in committee”; KYVKY targets unified modern activity feed + first-class hearings (not legacy three-column dashboard).
- **Revisit local gov when:** GA committee calendar ships in UI, or explicit product decision to expand beyond Frankfort.

**GA display normalization & chamber vocabulary.**

- **Title case for LRC strings:** Committee names and agenda lines from the legislative calendar are normalized with `normalizeKyGaDisplayName` / `normalizeKyGaAgendaLine` when source text is mostly ALL CAPS. Applied at **sync** (`ky-lrc-calendar-sync`) and again at **render** so existing rows look correct without a one-off migration.
- **Joint (capital J):** Bicameral, interim, and statutory committees use the label **Joint** in chips, filters, and copy—not lowercase `joint`, and not **All** or **Both** when the meaning is House + Senate together. `ChamberChip` maps `chamber=joint` → **Joint**.
- **GA chamber filters:** `/committees` and `/meetings` use **House | Senate | Joint** toggles only (`GaChamberFilterBar`). No **All** chamber toggle; **no selection** shows every chamber. Active-filter chips + **Clear all** match bills/members browse.
- **Scope:** Bills browse **All** still means “all bills” (not Joint). Joint labeling applies to GA committee/meeting surfaces and committee search group headers.

**Performance — roster caching & committee detail batching (2026-05-19).**

- **Historical legislators stay in DB.** Profile pages load the full roster via `unstable_cache` (1h) for slug resolution; browse/search use **active-only** slim roster. No global `active=true` filter that would break bookmarked former members.
- **Shared roster:** `src/lib/ky-legislator-roster-server.ts` + `GET /api/roster/active` (CDN-cacheable). Client pages use `useKyActiveLegislatorRoster` with in-memory dedupe across mounts.
- **Committee detail:** Single agenda query (`meeting_id IN (...)`), cached active committee roster (no `external_links`), `revalidate = 300`, `React.cache` on committee slug (metadata + page).
- **Member profile:** `React.cache` on `getMemberProfilePageContext` so metadata + page share one roster fetch per request.
- **Bill detail API:** LegiScan roll-call enrichment capped at **12** votes; `Cache-Control` 5 min on JSON response.
- **Bills browse pagination:** `GET /api/bills/browse` returns one page (slim `KY_BILL_BROWSE_SELECT`) with exact SQL `count` + `range` when filters allow; status/follows/non-default sort use an in-memory cap of 2,000 rows. Client loads additional pages on demand (“Load more”).
- **Bill search:** `ky_bills_plain_search` runs first; ilike supplement legs (title, description, etc.) run only when FTS is unavailable or returns fewer than ~15 hits. Bill-number and LegiScan subject legs stay as targeted supplements.
- **Middleware:** `shouldRefreshSupabaseSession` skips `auth.getUser()` on public pages unless the request has a Supabase auth cookie or hits `/auth`, `/profile`, `/feed`, `/api/me`, or bill follow routes.
- **Homepage:** Mapbox bundle loaded via `next/dynamic` (`LandingDistrictMapPreview`, `ssr: false`).

**Committee calendar Phase 4 — LRC hearing digest events (2026-05-19).**

- **`hearing_scheduled` only (v1):** Spec mentioned `committee_scheduled` / `committee_agenda`; digest prefs already expose `hearing_scheduled`. Calendar sync records that type when a **new** `ky_bill_id` appears on a meeting agenda (agenda hash change + bill not on prior agenda). Dedupe: `UNIQUE (bill_id, event_type, legiscan_change_hash)` with hash `lrc-calendar|hearing_scheduled|{meetingId}|{billId}|{agendaHash}`.
- **Not in default preset:** “Major milestones only” omits `hearing_scheduled`; users opt in on `/profile` notifications.
- **Profile activity:** History rows show committee/time detail; agenda-derived hearing rows are skipped when the same bill+meeting_date already came from history (avoids duplicates).

---

## 2026-05-19

**Roadmap priority — Bill Watch parity, then launch polish.**

- **Wave 1:** Activity feed filters, notification grouping aligned with Kentucky Bill Watch checkboxes, saved searches (URL + profile), small bill-tracking polish. Reference pack: `docs/reference/bill-watch/`. **Non-goals:** Kentucky.gov login, rules wizard, per-bill alert overrides, premium new-bill email blast.
- **Wave 2:** GDPR export, welcome resend, snooze follows, About page, map autocomplete, email client QA.
- **Wave 3 (deferred):** Committee meeting materials sync, session record spike, interim/milestone copy — see committee-calendar spec Phase 5+.
- **Optimization:** Ship a unified activity surface and modern alert prefs before expanding LRC ingest surface area.

---

## 2026-05-21

**Verify-and-refine sweep — closing decisions after Wave 4 lands on `verify-and-refine-app`.** Reconciles the source-of-truth docs (`TASKS.md`, `README.md`, this file) with what actually shipped in PRs #23–#35 and the Wave 1.5 / 4a–4d follow-ups. Source code for each decision below already shipped; this entry only records the rationale.

- **GH Actions over Vercel Cron for LRC calendar.** The LRC legislative calendar sync needs ≥2 runs/day to catch same-day agenda changes, and the Vercel Hobby plan caps cron entries at once-daily granularity. Moved to `.github/workflows/sync-lrc-calendar.yml` (runs at 12:00 and 18:00 UTC). **Trade-off:** one more system to monitor (workflow run history + secrets in two places), but no schedule-drift on the data layer and no surprise quota throttling. The Vercel `lrc-calendar` cron entry was removed from `vercel.json` in Wave 4a to avoid double-fire — the composite uniques + `legiscan_change_hash` dedupe on `ky_committee_calendar_*` would absorb a second run, but redundant work wastes plan quota and Slack noise. **Revisit if:** Pro-tier upgrade lands, or if GH Actions free-minute budget becomes a constraint.
- **Tooltip taxonomy locked at three categories.** (1) **Educational** — plain-English definitions of civic / legislative terms (e.g. "committee", "Reported", "veto"), all sourced from `governmentTooltips` in `src/lib/tooltipContent.ts`, rendered by the custom `src/components/ui/Tooltip.tsx`, and gated by the global `tooltipsEnabled` toggle in `src/lib/TooltipContext.tsx`. (2) **UI affordance** — short icon-button labels (e.g. "Open in new tab"), inline MUI `<Tooltip title="…" />` at the call site, always on. (3) **Preview / detail** — bill-specific row data surfaced in a hover popover — **REMOVED** in Wave 4b (`KYBillCardTooltipTitle.tsx`, `BillTooltip.tsx`, `TooltipExamples.tsx` deleted; whole-card `<Tooltip>` wrapper stripped from `KYBillCard`). Going forward, "tooltip" in this codebase means category 1. Don't re-introduce category 3 — link to the detail page or surface the data on the card body instead.
- **Public glossary (`/glossary`).** Single page rendered from `governmentTooltips`, grouped + alphabetized by the new `category` field on `TooltipContent`, with stable per-term anchors (`/glossary#{key}`) and cross-references rendered as links. **Single source of truth:** the page reads the same record as the tooltip component — never duplicate copy between tooltip and glossary. Categories reuse the existing section comments in `tooltipContent.ts` plus a new `subject_topics` bucket carrying the 20-entry `KY_TOPICS` subject taxonomy (see decisions `2026-05-09` and `2026-05-13` topic-taxonomy entry). The educational `Tooltip` now exposes a small optional "Learn more" affordance (low-contrast `InfoOutlined`) that deep-links to `/glossary#{glossaryKey}`. **Discoverability choice:** footer link only — kept out of the primary nav because the glossary is a reference surface, not a destination page. **Revisit if:** support requests show users can't find civic-term definitions.
- **MemberCard → CivicCard shell (Wave 4c).** All member surfaces (`/members`, `/members/map` sidebar, `/members/[slug]` related cards) now use the same `CivicCard` shell (header / body / footer slots) as bill cards. Card hover shadow normalized via the `CARD.hoverBoxShadow` token introduced for PR #32 — eliminates the inconsistent raw-`Card` overrides that PR-train F3 flagged. Governor styling, stretch-link semantics, and `pointer-events` handling for nested controls were preserved via `sx` (no behavioral regression intended). **Trade-off:** one more layer of indirection between `MemberCard` and the underlying MUI primitives, paid for once when adding new card variants.
- **Wayback CDX retry policy.** `scripts/backfill-lrc-calendar-wayback.ts` now retries the CDX listing call **once** with a 5–10s backoff before propagating. **Why:** Wayback's CDX endpoint produces transient 5xx / timeout on first hit but recovers on retry roughly half the time in practice. Two consecutive failures still propagate — we don't want to silently mask a sustained outage. **Trade-off:** small added latency on the cold path of an already-manual backfill script; not applied to per-snapshot fetches (those are independent and the loop can resume).

---

## 2026-05-26

**TASKS.md backlog refresh + migrations 026–027 on primary.** Reconciles the task tracker with PR **#38** (committee follows), PR **#37** (meetings browse window), and home Lottie ship (`37c881a`). Migration **026** was already present on primary; **027** (interim committee seed) applied 2026-05-26; interim calendar backfill confirmed idempotent (214 meetings already present).

- **Follow committees v1 scope (PR #38).** Ship the minimum Bill Watch–analogous loop: per-user `ky_committee_follows`, append-only `ky_committee_events`, follow API + UI on committee detail and browse cards, profile list, digest block gated on **Committee meeting scheduled** preference. LRC calendar sync emits `meeting_scheduled` only when a meeting row is newly created (deduped by unique index on committee + event type + meeting). **Trade-off:** v1 does not cover agenda diffs, cancellations, activity-feed surfacing, or `/meetings?follows=me` — deferred to v1.5 so the core follow → notify path could ship with interim calendar data (migration **027** + PDF backfill script). **Revisit if:** users report missing agenda-change alerts before v1.5 lands.
- **Interim committee seed (027) + PDF backfill.** Standing committees come from LRC calendar sync; interim joint and statutory boards are seeded via migration **027** (RSN values from legislature.ky.gov) then populated with meeting dates from the LRC interim calendar PDF (`scripts/backfill-interim-calendar-2026.ts`). **Why separate seed:** interim bodies are not reliably discoverable from the same HTML calendar scrape path as in-session standing committees. **Trade-off:** manual maintenance when interim roster changes; script is idempotent and safe to re-run after PDF updates.
- **Notification preference reuse.** Committee meeting alerts reuse the existing `ky_notification_preferences` event-type toggles — new type `committee_meeting_scheduled` alongside bill/hearing presets — rather than a separate committee prefs table. Keeps `/profile` Notifications panel as single surface. **Revisit if:** committee-specific snooze or per-committee overrides are requested (currently follows committees inherit global digest frequency only).

---

## 2026-05-26 — UI design-system normalization pass

**Cross-surface design-pattern consolidation (members, committees, bills), staged on PR #40.** Records rationale; source already on the branch. First batch landed in `76f6e3c`; tooltip / member-profile / committee-detail follow-ups committed separately.

- **Shared layout + interaction tokens.** Added `CardGrid` / `CardGridItem` + `GRID` (one responsive card-grid config — 1/2/3 col, spacing 3), `FOCUS_RING` (single outline-based keyboard focus ring), and `INTERACTION` (row/tile hover with transitions) in `src/lib/ui-tokens.ts`. All browse/search/feed grids (bills, committees, meetings, search, feed, members) route through `CardGrid`; card/row/tile focus + hover route through the tokens. **Why:** audit found ~4 divergent hover treatments and 3 focus-ring spellings. **Trade-off:** one more indirection layer; deliberate exceptions still pass `spacing` / `sx`. `LandingFeatures`' intentional 3-up row was left alone.
- **Member identity normalized.** Single `legislatorAvatarDescriptor` + one `avatarInitialsFromName` replaced 5 duplicate initials helpers; `LegislatorIdentityBlock` gained an optional `meta` slot (contact info under the role line). Co-sponsor cards on bill detail reuse the same `SponsorCard` as primary sponsors.
- **Governor's office → standard grid.** Dropped the `md=8 / lg=6` featured-width override on `/members`; executive cards sit in the uniform grid. Green accent + Governor chip preserved (driven by governor detection, not the grid). **Why:** user asked for uniform columns; the bespoke width read as a layout bug.
- **Primary vs co-sponsor treated identically.** Bill-detail co-sponsors render with the same density, email, Ballotpedia/official-profile links, and chip tone as primary sponsors — only the label differs. **Decision (user choice):** maximize uniformity rather than give co-sponsors a lighter treatment.
- **Educational tooltip "Learn more" removed — reverses part of the 2026-05-21 glossary decision.** The `glossaryKey` "Learn more →" affordance made the custom tooltip surface interactive (`pointer-events: auto` + 150ms grace-period hide), which let multiple tooltips linger on screen at once. Removed the affordance and reverted the surface to non-interactive (`pointer-events: none`, immediate hide); `BillStatusMetaChip`'s MUI tooltip got `disableInteractive` and lost its inline "Learn more" link; dead `.ky-tooltip-learn-more*` CSS removed. **The `/glossary#{key}` page still exists** — it's just no longer linked from inside tooltips (footer link + glossary page remain). **Revisit if:** users can't discover civic-term definitions without the in-tooltip link.
- **Member profile redesign.** Two-col top (identity card left, district map right; stacks on mobile; container widened to `lg`); always-present **Official profile (KY Legislature)** link (`kyLegislaturePublicUrl`) in a "Profiles & links" block; sponsored bills now mirror `/bills` — 3-col `CardGrid` with client-side topic / status / sort filters + a **show/hide co-sponsored** toggle. Each sponsored bill is tagged primary vs co-sponsor in `fetchSponsoredBillsForLegislator` (via exported `classifySponsorRole`), which now selects `sponsors` + `topics` and returns `MemberSponsoredBill[]`.
- **Committee detail redesign.** Two-col top (identity left; quick-facts panel right with a Next-meeting callout + "View agenda", member/meeting counts as in-page jump links to `#committee-members` / `#committee-meetings`, official links, follow). Members rendered as a 3-col `MemberCompactCard` grid grouped Chair(s) / Members. **Trade-off (user choice):** the card-grid members view drops the inline copyable email (one click away on the member profile) in exchange for a more scannable, pattern-consistent layout. Browse-card enrichment (next-meeting / member-count on `/committees` cards) was considered and **declined** for now.

---

## 2026-05-27 — Returning-home hero fixes + personalized updates strip

**Design-critique follow-ups on the signed-in home (`/`).** Three changes from a critique of the logged-in landing page.

- **Returning hero subtitle unreadable — two compounding causes.** (1) **Real bug:** the `body1` typography variant bakes in a dark `color: slate[700]` (`theme.ts`), so the returning hero subtitle (`variant="body1"`) rendered *dark*, not the white it should have inherited from the hero — the bold headline (`h4`, no baked color) was fine, which masked the issue. The marketing hero subtitle uses `subtitle1` (no baked color) and was unaffected. Fix: force `color: 'common.white'` on the returning subtitle's `sx` (overrides the variant), plus `fontWeight: 500` and a moderate dark text-shadow. (2) **Scrim:** the capitol photo background (`37c881a`, 2026-05-25) reintroduced low contrast over the bright sky. `LANDING_HERO_SCRIM` (marketing) mid-band floor raised `0.15` → `0.42`; the *returning* hero is a short band (~py 6–8) cropping the brightest slice, so it got a dedicated darker `LANDING_HERO_SCRIM_RETURNING` (center ~0.72). Also fixed scrambled copy ("…the full legislature browse" → "…browse the full legislature"). **Lesson:** scrim/shadow tuning can't fix dark-on-dark — always check whether a `body*`/`caption` variant's baked color is fighting an inherited light color before adjusting overlays. **Why:** restores PR #28's WCAG-AA hero intent, which predated the photo background.
- **Hero CTAs unified into shared tokens.** The returning hero hardcoded three divergent button `sx` blocks (white contained / slate contained / low-contrast white outline) that bypassed the design system. Extracted `HERO_CTA_PRIMARY_SX` / `HERO_CTA_SECONDARY_SX` / `HERO_CTA_TERTIARY_SX` into `landingHeroStyles.ts`; both the marketing (`LandingHeroCtas`) and returning (`LandingHeroReturning`) heroes now consume them. Returning hierarchy is explicit: **Your feed** (primary) > **Browse bills** (secondary) > **District map** (tertiary). The tertiary uses a translucent slate fill instead of a bare outline so white text clears contrast regardless of the photo behind it. **Why:** the heroes were the one surface left out of the 2026-05-26 normalization pass.
- **Personalized updates strip — nudges, but does not cross, the 2026-05-10 "no dashboard" boundary.** New signed-in-only `LandingPersonalStrip` renders below the returning hero: up to 3 recent items from `GET /api/me/activity` (followed-bill status changes + upcoming hearings) with a "View your feed" link to `/feed`. **Decision:** this is *inline followed-state surfacing* (explicitly allowed by the 2026-05-10 scope boundary), framed as a launcher into `/feed` — **not** a new management/analytics surface, and there is still no forced redirect off `/` (preserves PR #28's choice). The strip renders **nothing** when signed out or when there is no activity, so the existing onboarding cards (`LandingFeatures`) remain the empty/first-run state. **Dedupe by bill:** `/api/me/activity` returns per-event rows, so a bill with several updates would otherwise fill the small teaser with repeats; the strip fetches extra and collapses to up to 3 *distinct* bills (most-recent event each), keeping it a glance at which followed bills moved while `/feed` remains the full event log. **Trade-off:** a returning user with activity now sees both the strip and the generic onboarding cards; conditionally hiding the onboarding cards once a user has follows was considered and **deferred** (larger change to `HomePageContent`, and the cards still aid discovery). **Revisit if:** the strip + cards read as redundant in use, or if product wants `/` to become a true personalized dashboard (which would reopen the 2026-05-10 boundary).

---

## 2026-06-01 — Session milestones + interim banner

**Wave 3 sub-item from [docs/specs/committee-calendar.md](./docs/specs/committee-calendar.md) Phase 5+.** Today is 2026-06-01: the 2026 RS adjourned April 15, so we are actually in interim — the existing banner showed "2026 Regular Session: Jan 6 – Apr 15" with a generic "Chambers can still post limited activity" caption, which read as a stale session label rather than naming the interim period.

- **Data shape: per-session optional `milestones`, not a parallel table.** Added `KYSessionMilestones` (`vetoRecessStart`, `vetoRecessEnd`, `sineDie`) as an optional field on each `KYSessionRecord` in `src/lib/ky-sessions.ts`. **Why a literal on each session entry instead of a separate config or DB table:** session calendars are a once-per-year operator edit (KY publishes the joint resolution dates), they don't change between deploys, and there are only one or two relevant sessions at a time. A separate config / migration would buy maintenance overhead with no upside. **Trade-off:** the values aren't queryable from outside the app process — fine, because no other surface consumes them.
- **2026 RS `milestones` intentionally left undefined.** The published 2026 KY veto-recess dates aren't confirmed in repo or my context, and the user-visible win (interim banner) doesn't depend on them — today's date is past `session.end`, so the interim path renders correctly regardless. The TODO comment in `KY_SESSIONS` points the next operator at the LRC-published session calendar. **Decision:** ship the data shape + helpers + glossary now, fill exact 2026 dates later in a one-line edit. **Trade-off:** if anyone backfills `asOf` to a date inside the actual 2026 veto recess (e.g. for screenshot or QA), the banner shows the in-session phase rather than `veto_recess`. Acceptable until the dates are confirmed.
- **`getInterimPeriod()` returns an open-ended window when no future session is in `KY_SESSIONS` yet.** Today: `{ name: "2026 Interim", start: "2026-04-16", end: null }` because 2027 RS isn't listed. Banner renders "April 16, 2026 – next session convenes" rather than fabricating an end date. **Why not hardcode the first-Tuesday-after-first-Monday-in-January rule:** Kentucky's session start day is set by joint resolution and can vary; better to make adding the next session entry the trigger for closing the interim.
- **`getSessionPhase()` is the source of truth for "which phase copy".** Returns `in_session` | `veto_recess` | `final_days` | `interim`. Falls back to `in_session` when the active session has no milestone data, so a session without populated milestones never lies about being in veto recess. Banner `phase` is exposed on `SessionBannerModel` for future consumers (e.g. home messaging, digest header) — not yet read elsewhere.
- **Banner copy: phase-driven `contextLine`, kept short.** Interim → interim-joint-committee explainer; `veto_recess` → 10-day governor-window explanation + recess dates; `final_days` → "chambers reconvene to consider veto overrides before sine die"; `in_session` (no milestones) → no second line at all. **Why no second line in plain in-session:** the previous version also had no caption mid-session, and adding one risked banner-blindness for the 60-day stretch when nothing has changed. The LRC link only appears with a caption (interim / recess / final days) since it's the destination users care about during those phases.
- **Glossary entries: `concurrence`, `veto_recess`, `interim_period`.** All under `procedures_and_voting` (not `bill_status_and_stages`) because they describe legislative-cycle procedure, not per-bill state. `adjourned_sine_die` already exists and stays in `bill_status_and_stages` because it's a bill-action vocabulary used on timelines.
- **Backwards compatibility:** `showAfterSessionNote` kept on `SessionBannerModel` (now `=== (phase === 'interim')`) and marked `@deprecated` so any external consumer doesn't break. The component already reads only the new fields.

**Revisit if:** users report the banner is confusing during the actual veto recess (which would require 2026 dates to be populated first); a per-page or per-section variant is needed (today's banner is sitewide on `/`).
## 2026-06-01 — Mobile design + a11y pass

**Combined `/design-critique` + `/accessibility-review` sweep of live `kyvky.com` at 375/390px.** Scope chosen with the user: five core read paths (`/`, `/bills`, `/bills/[id]`, `/members`, `/members/map`), live site (not local dev), one prioritized pass per surface (not deep per-component). Authenticated surfaces (profile, feed, follow flows) and committee/meetings surfaces deferred to a follow-up pass. Findings tracked as a 10-item checklist in **TASKS.md § In Progress → Mobile design + a11y pass (2026-06-01)**.

- **Strong baseline confirmed.** Skip-link, landmarks (1 main / 1 header / 1 footer / labeled nav), portrait alt text on `/members` (100/101 images carry descriptive alts), and body/nav contrast 8–18:1 all pass cleanly. The capitol-photo hero work from § 2026-05-27 (`LANDING_HERO_SCRIM_RETURNING`, baked-color override on `body1`) holds up — the one risk remaining is the 14px subtitle weight, flagged for spot-verification at the worst-case (brightest sky) pixel rather than assumed-fail.
- **Issues are localized to widgets, not architecture.** No layout reflow problems, no semantic landmark gaps, no color-only signaling failures detected. Everything found is at the control level (target sizes, form labels, heading order on two pages). **Implication:** a single theme-level mobile-target-size override in the MUI theme clears the majority of findings in one PR — the per-surface fixes are 1–2 lines each. **Trade-off:** the theme override scopes to `xs` breakpoint so desktop density is unchanged; explicit `size="small"` opt-outs remain available for genuine density needs (filter chip strips when a designer accepts the cost).
- **MUI `size="small"` overuse is the root cause** of items 2, 4, 7, 8, 9 on the fix list. The pattern is right at desktop density but wrong at mobile breakpoints. **Decision:** rather than rewrite every call site, override the MUI theme's `MuiIconButton` / `MuiButton` / `MuiChip` / `MuiInputBase` `minHeight` at `xs` to a 44px floor. Components keep their `small` API for desktop density compaction (e.g. inline filter chips), but never below the touch-target floor at mobile width. **Revisit if:** a designer needs deliberate sub-44 controls at mobile (e.g. data-dense table rows) — current call sites don't justify the exception.
- **Heading-order violations are real but small-scope.** `/bills` renders a duplicate `<h1>Bills</h1>` from a Suspense fallback (the fallback shell is parsed even when 0×0); fix is `aria-hidden` or `h2` on the fallback. `/bills/[id]` skips H1→H6 — section labels rendered as `h6` for visual size rather than structural level. Fix: promote to `h2`/`h3` and let typography variants size them via `sx`. **Lesson:** stop using `<Typography variant="h6">` as a size primitive; either use `component="h2" variant="h6"` to decouple level from size, or add a `SectionTitle` component that enforces correct level.
- **Form labels via placeholder are a hard a11y no.** Two inputs caught: address input on `/members/map` and the three filter comboboxes on `/bills`. Placeholders disappear on focus, so a screen-reader user who tabs in hears nothing. Fix: `aria-label` (when visible label would be visually redundant) or `<label htmlFor>` + `sx={{ srOnly: true }}` (when a visible label is appropriate). **Add an ESLint rule** — `jsx-a11y/label-has-associated-control` is already in `next/core-web-vitals` but not catching MUI's wrapped inputs. Custom rule or audit-script for `TextField` / `Select` / `Autocomplete` without `label` or `inputProps.aria-label` may be worth it post-fix.
- **Methodology caveat.** The audit agent's Chrome wouldn't shrink below ~1262px (macOS fullscreen on a 1512px display), so measurements came from `getBoundingClientRect()` at desktop width cross-referenced against MUI source — element heights are breakpoint-stable unless explicitly overridden, so the numbers are reliable mobile signals. **Real-device pass required before merge** to confirm (a) reflow at 320px, (b) Mapbox keyboard navigation, (c) the 14px hero subtitle over the worst-case capitol-photo pixel.

---

## 2026-06-02 — Follow committees v1.5

**Closes the four v1.5 gaps from PR #38 (committee follow v1):** `agenda_updated` + `meeting_cancelled` events in LRC sync, `/meetings?follows=me` filter, committee events in `GET /api/me/activity`, follow toggle on `/meetings` rows. Spec docs updated; see `docs/specs/follow-bills.md` § "Follow committees (v1 + v1.5)".

- **Dedupe index relaxed (migration 028).** v1's unique index on `(committee_id, event_type, meeting_id)` correctly prevents duplicate `meeting_scheduled` rows but blocks subsequent `agenda_updated` rows on the same meeting — and agendas can change several times during session. **Decision:** include `coalesce(event_payload->>'agenda_content_hash', '')` in the unique index. `meeting_scheduled` / `meeting_cancelled` omit the hash and behave the same as v1; `agenda_updated` rows dedupe by hash so each distinct version produces one digest-eligible event. **Rejected alternative:** `INSERT ... ON CONFLICT DO UPDATE` to refresh the same row's timestamp — the digest cron tracks last-sent by `observed_at` window so updates wouldn't reliably re-deliver, and an upsert silently swallows the "what changed" history we may want later.
- **Meeting cancellation is a *post-loop diff*, not a parser status.** The LRC HTML parser only knows `'scheduled'` / `'no_meeting'`; there is no "CANCELLED" badge to detect inline. **Decision:** after upserting all parsed meetings, compare the parse window (min/max `meeting_date` across this run's scheduled meetings) against DB rows with `status='scheduled'` in that window. Anything in DB but not in the current parse set is flipped to `status='cancelled'` and emits a `meeting_cancelled` event. **Two guards** prevent foot-guns: (1) the pass is skipped when `seenMeetingDates.length === 0` so a transient empty/error fetch never mass-cancels; (2) it is skipped during Wayback backfill (`skipHearingEvents=true`) since partial historical windows would false-positive. **Trade-off:** a "rescheduled" meeting (same committee, different date) shows up as `meeting_cancelled` on the old date + `meeting_scheduled` on the new date, two separate digest lines. Acceptable for v1.5; could be merged into a single "rescheduled" line later if user feedback warrants.
- **Three separate preference toggles (not one bucket).** v1 had a single `committee_meeting_scheduled` toggle. v1.5 adds `committee_agenda_updated` and `committee_meeting_cancelled` as *separate* slugs in `KY_DIGEST_EVENT_TYPES`, grouped under **Committee & interim** on `/profile`. **Why not a single "committee changes" toggle:** the three event types are operationally distinct (informational vs cancel-disruptive vs agenda-skim) and a single broader label would silently expand v1 opt-ins. **Trade-off:** three checkboxes is more UI density and means existing v1 users who had `committee_meeting_scheduled` on get the new types *off* by default and must opt in. Acceptable — the new types didn't exist when they configured prefs.
- **Activity feed gets a `committee_event` kind, not a separate endpoint.** `ProfileActivityItem.kind` now includes `'committee_event'` alongside `'bill_event'` / `'hearing'`. The route surfaces all three committee event types for the user's followed committees, sorted into the unified timeline. **Filter UI:** `ProfileActivitySection` chip group gains a fourth "Committees" option; `LandingPersonalStrip` renders the new kind with a primary-colored "Committee" chip and folds the detail into the secondary line ("Agenda updated — Committee on Education · 2026-06-04"). **Why one timeline, not a second list:** the personal strip is intentionally a *glance* surface (per the 2026-05-27 strip decision — launcher, not management); splitting into bill vs committee columns would re-open the "no dashboard" boundary. **Trade-off:** the strip dedupes by bill_id-or-href, so a committee with multiple events in the fetch window shows the most recent only — same per-target collapse pattern bills already use.
- **Follow toggle on /meetings rows reuses the bookmark IconButton pattern, not the full `FollowCommitteeButton`.** `CommitteeMeetingCard` got optional `following` + `onToggleFollow(committeeId)` props, rendered as a small bookmark glyph in the header row (matches `KYCommitteeCard`). **Why not the full button:** the full button is `Bearer`-token-aware and self-fetches state, which would re-load follow state per visible card on `/meetings` (~24 cards). Reusing `useFollowedCommittees` once at the browse level + passing state down is one fetch instead of N. **Trade-off:** the icon is less discoverable than the labeled button — accepted because the labeled button still lives on the committee detail page (one click away via the card link), and the row glyph is for the "I'm browsing meetings and want to quietly follow this committee" path.
- **`/meetings?follows=me` mirrors `/bills?follows=me` exactly.** Signed-in-only toolbar toggle, deletable active chip, signed-out alert with login redirect, follow-but-no-committees empty state. **Decision:** `EmptyState.message` prop widened from `string` to `React.ReactNode` so the empty-followed-committees card can embed a `/committees` link. **Trade-off:** the prop type widening is consumed everywhere the component renders, but the existing string callers are still valid (string is a ReactNode), so no migration required.

**Revisit if:** the per-event preference granularity is too noisy and users ask for a single "committee changes" bucket; cancellations of *rescheduled* meetings read as confusing in the digest (two-line vs one "rescheduled" line). *(Agenda-search follow toggle: shipped 2026-06-02 same day, see next entry.)*

---

## 2026-06-02 — Activity timeline visual treatment + v1.5 critique fixes

**Design-critique pass on the v1.5 ship plus a visual tightening of activity rows on both `LandingPersonalStrip` (home) and `ProfileActivitySection` (`/profile#activity`).** Records the four bug/decision fixes from the critique and the deliberate decision *not* to push activity rows into card form.

### Critique fixes

- **Duplicate label bug in `ProfileActivitySection` for committee_event rows.** The pre-fix render branched on `bill_number`: when null (committee_event), it rendered `item.label` as a `MuiLink` *and then* unconditionally rendered the same `item.label` as a `Typography body2` below. Bills hid the bug because `BillNumber` filled the link slot. Fix: guard the trailing `<Typography>` behind `item.bill_number` so committee rows show the label once. **Lesson:** any time a list-item render has a bill-vs-non-bill branch, audit each text node that follows for "did the branch already render this?"
- **`LandingPersonalStrip` CTA destination — moved from `/feed` to `/profile#activity`.** `/feed` is a bills-only view; with v1.5 the strip can include committee_event rows that `/feed` doesn't surface. **Decision (user-confirmed):** the strip is a launcher into the *unified* timeline (which is `/profile#activity`), not into `/feed`. Button label changed from "View your feed" → **"View all activity"**. **Trade-off:** divorces the strip's CTA from the navigation item it used to mirror; acceptable because the strip's content scope is also broader now (bills + committees + hearings).
- **Pre-existing lint error in `committees/[id]/follow/route.ts:22` cleared.** Inherited from PR #38: `// eslint-disable-next-line @typescript-eslint/no-explicit-any` on a `(data as any)?.id` cast was tripping the linter ("rule not found") in this repo's config. Replaced with `.maybeSingle<{ id: string }>()` + `data?.id ?? null` — cleaner typing, no rule reference, no disable comment. **Why include in v1.5 polish:** had been flagged as out-of-scope but the diff is two lines and the linter board was carrying it as noise.
- **Follow toggle on agenda search results.** v1.5 originally landed the toggle only on `CommitteeMeetingCard` (rendered when `agendaQuery` is empty); search results (rendered through `AgendaSearchResults`) had no follow affordance. Added optional `followedCommitteeIds: ReadonlySet<string>` + `onToggleFollow` props, threaded from `MeetingsBrowse` (same `useFollowedCommittees` browse-level fetch). Toggle uses the same bookmark IconButton pattern as the card. **Trade-off:** the row layout grew a flex wrapper so the bookmark sits to the right of the `ListItemText` — a minor structural change, but it preserves the existing primary/secondary text composition.

### Visual tightening — activity rows match bill-card pattern *without* becoming cards

**Constraint reaffirmed:** decisions.md § 2026-05-10, § 2026-05-27, and § 2026-06-02 (above) explicitly carve out activity surfaces as list timelines, not card grids. The user request to "more closely match the bill cards" was therefore implemented as *visual treatment* (status chips with icons, body1 title, clickable committee links), not as a structural rewrite to `CivicCard`. **Why this matters:** turning the strip and profile activity into card grids would re-open the 2026-05-10 "no dashboard" boundary and put the strip in direct visual competition with `LandingFeatures` below it.

- **New `event_type` field on `ProfileActivityItem`** so the UI can pick a tone without hard-coding label-substring matches. `event_type` carries the digest slug (`signed_or_vetoed`, `passed_chamber`, `meeting_scheduled`, etc.). `committee_name` + `committee_slug` also added so committee titles can render as links instead of being embedded inside the `detail` sentence.
- **`kyDigestEventChipTone(eventType, label)` helper in `ky-notification-preferences.ts`** maps event slugs to `'default' | 'primary' | 'success' | 'warning' | 'error' | 'info'`. **Why label-aware:** `signed_or_vetoed` covers both signing and vetoes; reading `label` (which is already disambiguated by `formatDigestEventLabel`) is cheaper than adding two more event slugs.
- **`ActivityStatusChip` shared component** in `src/components/civic/`. Wraps `MetaChip` with tone-mapped border + text color and a leading `Check` (success) / `Cancel` (error) icon. **Why a wrapper, not raw `MetaChip`:** the site's `theme.ts` has a global `MuiChip.styleOverrides.outlined` that hard-codes `borderColor: slate[200]` and `color: text.primary`, which silently neutralizes MUI's tone-specific border colors site-wide. `BillStatusMetaChip` on `/bills` cards works around this with the same trick (green `Check` icon + green text overrides). `ActivityStatusChip` is the same trick centralized so both activity surfaces stay aligned and any future tone tweak is one file. **Trade-off:** another small wrapper component in `civic/`. Acceptable because both `LandingPersonalStrip` and `ProfileActivitySection` would otherwise duplicate ~25 lines of color-override sx.
- **Bill title and committee name promoted to `body1` weight 500.** Previously `body2` color-secondary appended after a "—". Now anchors the row visually the way bill cards' title does, without becoming a card header.
- **Committee names are now `NextLink` to `/committees/[slug]`.** Hearing rows have a `committee_name` but route through the bill href (which they should — the user follows the bill, not the committee in that case), so the committee name is shown as plain text. Committee_event rows get the link.
- **Date moved to far right of the primary row via `ml: 'auto'`** on both surfaces. Makes the chip cluster left-aligned and the timestamp glanceable on the right — same scan order as bill-card meta rows (chamber+status left, timestamp/sponsor right).
- **Render fixed:** strip rows now show three distinct columns of information: kind chip → status chip → date (right). Committee rows: kind chip → status chip → date; below: committee name (link) and date/location caption.

### Decisions explicitly rejected
- **No next-step / previous-step status indicator.** Was proposed in the critique. Rejected because: (a) it duplicates state the bill-detail page owns, (b) committee events don't have a status state machine to derive a "next step" from, (c) it would nudge activity rows toward bill-detail-mini cards — back toward the dashboard boundary.
- **No converting activity rows into `CivicCard`-based cards.** Same reason — see boundary constraint above.

**Revisit if:** the green ✓ / red ✗ icon visual signal proves insufficient at typical scanning distance (the chip border stays slate per the theme override — only the icon and text are colored); the next-step indicator is requested again in user feedback after launch.

---

## 2026-06-03 — Accuracy-audit agent: seeded random sampling + scope boundaries

**The weekly content-accuracy agent (`audit:accuracy`, `.github/workflows/accuracy-audit.yml`) now samples a *different* slice of data each run, reproducibly.** Records the sampling design and the deliberate scope boundaries (what this deterministic agent checks vs. what is delegated to an LLM/data agent).

### Sampling design

- **Seeded random sampling, not "most recent."** `src/lib/accuracy-audit/sampling.ts` exposes `makeRng` (mulberry32), `seededShuffle`, and `sampleTable`. Bills, votes, and committee-materials checkers now pull a random window via one `COUNT` + one bounded `range()` fetch, then seed-shuffle and slice the per-domain limit. **Optimization:** rotating coverage across the *entire* corpus over many runs (old sessions included), not just whatever changed in the last N days. **Trade-off:** a single run no longer guarantees the freshest rows are checked; freshness is covered by the existing sync workflows, and full-corpus coverage accrues across weekly runs.
- **Seed is printed on every run and surfaced in the report** (console `[accuracy-audit] seed=…`, plus `seed=` in the console/Slack summary). Default = random per run (`Math.random`); pin with `--seed=N` or `ACCURACY_SEED`. **Why:** "different every time" for coverage, but any flagged run is reproducible for debugging/triage.
- **Per-domain seed streams** are derived by XOR-ing the base seed with fixed constants (e.g. bill-text link sample uses `seed ^ 0x9e3779b9`, topics uses `seed ^ 0x85ebca6b`, glossary uses `seed ^ 0xc2b2ae35`) so two samples in the same run don't pick correlated offsets while staying reproducible.
- **Legislators stay full-coverage (no sampling).** The Open States roster is a single fetch and the table is ~141 rows, so every active legislator is checked each run. Added lightweight `email` / `phone` (digit-normalized) / `photo` presence diffs vs. Open States — zero extra API calls since the roster is already fetched. **`ACCURACY_DAYS` is now effectively reserved** (committees use live calendar data; bills/votes seed-sample) rather than a hard lookback filter.

### Deterministic vs. LLM scope (boundary)

- **In scope for this agent (deterministic, source-of-truth diffs):** bill metadata + sponsor *identity* (people_id set, not just count) vs LegiScan `getBill`; roll-call tallies vs `getRollCall`; legislator roster/contact vs Open States; committee-material + agenda drift vs live LRC; static link-shape validation (live probing opt-in via `ACCURACY_PROBE_LINKS`).
- **Out of scope here — delegated (see `TASKS.md` → Backlog → "Accuracy-audit follow-ups"):** anything requiring semantic judgment or heavy fetches — `ai_summary` faithfulness, `topics[]` plausibility, and glossary correctness (the `--no-llm`-gated `llm-review.ts` pass), plus full bill-text/amendment body diffs and committee-membership deep reconciliation. **Why:** keep the always-on agent cheap, deterministic, and free of false positives from LLM variance; route fuzzy/expensive verification to a dedicated pass that a human or separate agent triages. LLM findings are advisory and must be cross-checked against primary sources before any content edit (cf. the 2026-06-03 glossary corrections, where the model's suggested veto/emergency-clause thresholds were themselves wrong).

### CI status policy — green = the agent ran, not "no content drift" (added 2026-06-03 after PR #67)

- **The GitHub Action fails ONLY on operational problems** — a checker crashed (`erroredDomains`) or LegiScan quota blocked the run. These also escalate the report to `#errors`. **Content findings — even deterministic `fail`s — are reported to the status digest but keep the job green** (`scripts/accuracy-audit.ts` exits `hasOperationalError ? 1 : 0`). **Why:** a weekly monitor over a large civic corpus will almost always surface *some* drift (topic tags, post-session interim-committee status nuances, cross-session `bill_number` ambiguity). Failing CI on every finding trains the team to ignore the red X. Separating "the agent broke" (red, fix the agent) from "content needs triage" (green job + Slack digest) keeps the signal meaningful. **Revisit if:** a class of deterministic finding proves urgent enough to warrant paging.
- **LLM verdicts are capped at `warn`** (`normalizeSeverity` in `llm-review.ts` maps the model's `fail` → `warn`). Consistent with the advisory/out-of-scope boundary above: the LLM never turns CI red and never pages `#errors`.
- **Context:** surfaced while troubleshooting the failing weekly run. `main` was running a stale squash-merged snapshot (deprecated `claude-3-5-sonnet-20241022` → 404; live link probing → reachability timeouts; `getBill`-has-no-`last_action` status false positives). PR #67 synced `main` to the validated version and added this policy.

### Topic classifier keyword precision (added 2026-06-03)

Acting on the LLM topic warnings, removed the three keywords in `src/lib/ky-topic-classifier.ts` responsible for most mis-tags, then backfilled existing rows:

- **`emergency` / `safety` → Public Safety:** bare `emergency` matched the "emergency clause" / "declares an emergency" boilerplate present in a large share of bills (and `safety` was generic), so unrelated bills got "Public Safety" — often as the *only* tag. Replaced with specific phrasing: `emergency management`, `emergency services`, `first responder`, `state of emergency`, `public safety`. Genuine signals (`police`, `crime`, `disaster`, `911`, `sheriff`, `ems`, `fire`, `flood`) still fire.
- **`commissioner` → Local Government:** matched state offices (Commissioner of Agriculture, Insurance/Workers'-Claims Commissioner), not local government. Replaced with `magistrate` and `county judge-executive`; `fiscal court` / `county` / `city council` etc. remain the KY local-gov signals.
- **`fiscal` → Taxation:** matched "fiscal court" (local gov) and "fiscal note/year/impact" boilerplate, not tax policy. Removed.
- **Backfill:** `scripts/reclassify-bill-topics.ts` (`npm run topics:reclassify[:dry]`) recomputes `ky_bills.topics` and updates changed rows — needed because the sync only reclassifies new/changed bills. First apply: **22,547 scanned, 2,536 changed (~2,548 bogus tags removed, 219 real topics promoted into the top-4).** Idempotent and re-runnable after future keyword edits.
- **Trade-off / limits:** keyword precision, not perfection — `agriculture` still matches incidental "Commissioner of Agriculture" mentions, and `HCR84` (Energy vs. Natural Resources/Mining) needs a taxonomy decision (no "Natural Resources" topic). Deeper semantic tagging stays delegated/advisory (LLM), per the scope boundary above.

---

## 2026-06-03 — Accuracy-audit LLM triage pass #2 (Voting Rights keyword precision; HCR84 taxonomy call)

**Second pass on the advisory `llm-review.ts` warnings.** Ran the LLM domain dry-run across seeds **1, 2, 3, 4, 7, 11, 99** at `ACCURACY_LLM_SAMPLE` 40–80 (`ACCURACY_LLM_SAMPLE=N npm run audit:accuracy -- --domain=llm --dry-run --json --seed=K`). **Every run returned 0 warnings** — the prior precision pass (above) plus the earlier glossary corrections already cleaned the surfaced content. The real fix this pass came from *direct* primary-source triage of the corpus, not from a model flag.

### Structural finding — the `ai_summary` faithfulness pass reviews 0 rows
- `ky_bills.ai_summary` is **null for all 22,547 bills**, so `reviewSummaries` always returns 0 items (the `checked` count is consistently exactly 2× the sample = topics + glossary only). The summary-faithfulness leg is effectively a no-op until summaries are generated and stored. **No DB edits** — there is no stored summary content to be unfaithful. Flagged here so the next operator knows the leg is dormant, not passing.

### Glossary — verified clean against primary sources, no edits
- At sample 80 the LLM pass reviews the **entire** `governmentTooltips` set (~76 entries) every run; clean across seeds. Independently verified the fact-bearing entries against KY primary sources: veto override 51 House / 20 Senate per **Ky. Const. § 88** (`vetoed`, `veto_override`); quorum 51/100 & 20/38 (`quorum`); 100 House / 38 Senate and term lengths (`house`, `senate`, `representative`, `senator`); and the `emergency_clause` citation to **Ky. Const. § 55** ("concurrence of a majority of the members elected to each House" by yea/nay vote, with the reasons "set out at length in the journal of each House" — confirmed verbatim at legislature.ky.gov). All accurate. **No glossary changes.**
- **Scope note (not changed):** the `topic_*` subject-topic definitions and the vote-count chip tooltips live in the `voteCountTooltips` export, which `llm-review.ts` does **not** import (it only audits `governmentTooltips`), so those entries are never LLM-reviewed. Left as-is — out of scope for a content-triage pass, and they read accurately on inspection.

### HCR84 — DECLINE adding a "Natural Resources" topic (resolves the open item from the pass above)
- Two rows carry `bill_number = HCR84`: the **2025 RS** "Automatic Expungement Task Force" → `Criminal Justice` (correct), and the flagged **2010 RS** "Establish the Kentucky Natural Resources Caucus to support the coal, oil, and natural gas industries." → `Energy`.
- **Decision: do not add "Natural Resources" to `KY_TOPICS`.** Rationale: (1) the flagged 2010 bill is about the **coal, oil, and natural gas industries**, which fall squarely under the site's *own* `Energy` topic definition ("Electricity, natural gas, coal, oil, renewables, utility regulation…"), so `Energy` is a defensible tag, not a confirmed error — the LLM's "really Natural Resources" framing keys off the caucus's *name*, not its subject. (2) A corpus scan of ~620 bills mentioning extractive/natural-resource terms (mining, mineral, reclamation, coal, forestry, fish & wildlife, state parks, oil & gas, timber) shows them **already distributed sensibly** across `Environment` (fish & wildlife, conservation, forestry), `Energy` (coal/oil/gas), and `Taxation` (severance tax) — there is **no coherent unmet cluster** that a "Natural Resources" topic would serve. (3) `KY_TOPICS` is a user-facing follow taxonomy (notification prefs grid, glossary `subject_topics`, LegiScan mapping); a 21st topic that overlaps ambiguously with `Energy`/`Environment` and forces a re-tag of every coal/mining/mineral/forestry bill is exactly the sweeping/speculative change the triage ground rules caution against. **Left HCR84/2010 as `Energy`.** Revisit only if a genuine high-volume mining/extraction cluster emerges that `Environment`/`Energy` demonstrably mis-serve.

### Real fix — Voting Rights classifier false positives (`registration`, `primary`)
Direct triage of the `Voting Rights` tag (surfaced while scanning the topic corpus, not by an LLM flag) found two bare keywords generating the bulk of its mis-tags — the same false-positive class the pass above removed:
- **`registration` → Voting Rights:** matched generic vehicle / business / professional / motorboat / firearm registration boilerplate — radon contractors, metal detectors in state parks (HB352), pharmacy technicians, optometrists, motor-vehicle titling. **311** of 1,258 VR-tagged bills triggered on it.
- **`primary` → Voting Rights:** matched `primary care`, `primary school`, `primary residence`, "heart attack response". **191** triggers.
- **Replaced with voter-specific phrasing** (`voter registration`, `primary election`) and, critically, **added the plural forms `elections` and `voters`.** The classifier matches on word boundaries, so singular `election`/`voter` silently miss the plurals that genuine "AN ACT relating to elections" bills use (KRS 116/118/120) — without the plurals, removing `registration`/`primary` left real election bills (HB688, HB287, SB79, SB232) with **no topic or only "Budget"**. `elections`/`voters` are unambiguous (they rarely appear outside an actual elections context), unlike the bare keywords they replace. `election` (the dominant 495-hit genuine signal) was kept.
- The LegiScan-subject mapping (`ky-topic-legiscan-mapping.ts`) was **already** correctly scoped (`/voter.*registration/`, `/election law|election integrity/`, no bare `primary`), confirming the classifier's bare keywords were the outlier; **mapping left unchanged.**
- **Backfill:** `npm run topics:reclassify` — **22,547 scanned, 648 changed (343 tags removed, 227 added).** Two-directional verification on the new keywords: **179** bills newly/again carry `Voting Rights`, **0** of them non-vote-related (no new false positives from the plurals); the 343 removals are non-voting bills (vehicles, firearms, radon, marijuana-program registration, etc.). `npx tsc --noEmit` clean.
- **Trade-off / limits:** still keyword precision, not perfection. The plural gap is patched only for the two highest-impact terms (`elections`/`voters`); other singular keywords across the taxonomy may have analogous plural blind spots, addressed when a specific finding warrants it. Deeper semantic tagging stays advisory/delegated per the scope boundary.

---

## 2026-06-04 — Accuracy-audit triage pass #3 (add `Transportation` topic; Infrastructure/Labor/Local-Gov precision)

**Third pass on the advisory `llm-review.ts` topic warnings** (the two runs in the launch terminal: seeds `1714552507` + `474419580`, 9 distinct `topics` warnings). Each flagged bill was traced to the exact keyword that fired (read-only DB diagnostic, since `bill_number` repeats across sessions). The warnings fell into three buckets and resolved as follows.

### ADD a 21st topic: `Transportation` (reverses the default-decline posture *for this cluster only*)
- **Why this clears the bar that "Natural Resources" (§ 2026-06-03 pass #2) failed.** Five of the nine warnings (`HB354` railroads, `SB14` school-bus lighting, `HB209` special license plates, `SB142` motor-vehicle recycling, plus the recurring "Infrastructure is a catch-all" theme) point at one coherent, high-volume cluster. The classifier *already had* `road / highway / bridge / transit / transportation` — they were just bucketed under `Infrastructure`, so transport bills either got the vague tag or matched it only incidentally ("private **road**" in a railroad bill; "**Transportation** Cabinet" agency name in a vehicle bill). Unlike Natural Resources, this is not a name-vs-subject misread and there *is* a clean unmet cluster.
- **Moved** transport keywords out of `Infrastructure` into a new `Transportation` topic: `road, highway, transit, transportation, motor vehicle, license plate, railroad, railway, vehicle registration, driver's license, school bus, toll road, public transit, mass transit`. `Infrastructure` now means water/sewer/wastewater/stormwater/sewage/broadband/internet/dams only.
- **Bare `bridge` deliberately NOT a classifier keyword** — it matched financial "bridge loans" (`HB284`). Genuine bridge bills are still surfaced to topic-followers via the LegiScan `/bridge/` **subject** mapping (structured subjects are reliable; free-text `bridge` is not). Same split rationale as the `registration`/`primary` pass.
- **Blast radius (no migration needed — `topic_filters` is a free `TEXT[]`, no DB CHECK):** `KY_TOPICS` + keywords (`ky-topic-classifier.ts`); `TOPIC_TO_SUBJECT_PATTERNS` gained a `Transportation` key and lost the transport patterns from `Infrastructure` (`ky-topic-legiscan-mapping.ts` — `Record<KYTopicTag>` so TS enforces completeness); new `topic_transportation` glossary entry + trimmed `topic_infrastructure` copy (`tooltipContent.ts`). The notification-prefs grid derives from `KY_TOPICS` automatically.

### Precision fixes (no taxonomy change)
- **`Infrastructure`: removed bare `construction`.** It matched finance/legal boilerplate ("construction loans", "construction contracts", "statutory construction") more than public works; genuine state construction still hits road/highway/water/sewer. Fixes `HB284` (high-cost home loans) → now correctly **untagged** (no `Finance`/`Banking` topic exists, so no tag is the honest outcome).
- **`Labor`: `worker` → `workers` (plural).** Singular matched incidental "health care **worker**"/"social worker" in non-labor bills (`SB9` born-alive-infant bill was tagged `Labor`). Plural is the genuine signal ("essential workers", "workers' rights/compensation"); real labor bills also hit employment/wage/labor/union. **Bonus:** because `\bworker\b` never matched the plural, this also *recovered* worker-focused resolutions the singular keyword had been silently missing (e.g. `SR45`, `SR152`) — same plural-gap mechanic as the `elections`/`voters` fix.
- **`Local Government`: added `area development district` + `area development districts`.** Fixes `HB431` (Joint Funding Administration → ADDs) → now `["Local Government","Budget"]`. The plural form was required separately because the text says "Area Development District**s**".

### Deliberately LEFT (core-signal limits, documented not fixed)
- **`SB146`** (coal-miner state-hiring preference) keeps `Energy` via `coal` — `coal` is a core Energy signal; the bill is a job-qualifier mention. Primary topic `Labor` is correct; the extra tag is the same accepted class as "agriculture matches incidental 'Commissioner of Agriculture'."
- **`SCR64`** (water/wastewater task force) keeps `Energy` via the agency name "**Energy** and Environment Cabinet." `energy` is a core signal with no clean word-boundary exclusion; the bill correctly keeps `Infrastructure` (water), which the LLM accepted. Removing bare `coal`/`energy` would gut the Energy topic — not worth it for two incidental tags.

### Verification
- `npx tsc --noEmit` clean (confirms every `Record<KYTopicTag>` map got the new key). `ReadLints` clean.
- **Backfill:** `npm run topics:reclassify` — **22,547 scanned, 2,227 changed** (Transportation un-conflation + precision), then a follow-up **15 changed** for the ADDs plural. Direct read-back confirmed the 9 flagged bills: `HB354 → [Transportation]`, `SB14 → [Education,Transportation]`, `HB209 → [Veterans Affairs,Transportation]`, `SB142 → [Transportation,Environment]`, `SB9 → [Healthcare]`, `HB284 → null`, `HB431 → [Local Government,Budget]` (7 resolved); `SB146`/`SCR64` as noted above.
- **Re-running the audit on the same two seeds samples *different* bills now** — changing `topics` on ~2.2k rows shifts the `topics is not null` population that `sampleTable` draws from, so exact reproduction isn't possible. `SB9` still surfaces but its complaint flipped from "`Labor` is clearly irrelevant" (fixed) to wanting `Abortion`/`Child Protection` topics that don't exist (non-actionable, Natural-Resources class).
- **Next-pass candidates surfaced by the rotated sample (NOT fixed here — out of scope for the referenced warnings):** `HB162` `Voting Rights` on a corporate-income-tax bill; `HB411` `Environment` on firearms disposal; `HB104` `Education` on art-therapist licensure; `HB167` `Voting Rights`/`Public Safety` on a pension bill. The persistent `Fiscal Note` glossary flag (KRS 6.350 makes it not solely request-driven) is a *glossary* item — pass #2 verified other entries but not this one; worth a dedicated glossary check.
- **Trade-off / limits:** keyword precision, not perfection (unchanged stance). `Transportation` is the first taxonomy expansion; future single-bill "missing topic X" flags still default to **decline** unless they show a comparable coherent cluster.

---

## 2026-06-04 — Accuracy-audit: reproducible sampling + keyword-precision floor + Fiscal Note glossary

**Follow-up to pass #3 the same day.** Two problems: (1) re-running the audit with the same `--seed` returned *different* bills after the pass-#3 backfill, making fixes hard to confirm; (2) the rotated re-run surfaced a fresh batch of `topics` warnings to triage.

### Sampling is now stable across data changes (`sampling.ts` rewrite)
- **Root cause:** the old `sampleTable` chose `offset = rng(seed) * (total - poolSize)` over the **filtered row COUNT**, then read a contiguous `range()` window. Any change to the filtered population — a `topics` backfill, a sync adding/removing rows, even a different `topics is not null` count — shifts `offset` and returns a completely different window for the *same* seed. That's why pass #3's reclassify (which changed ~2.2k `topics` values, moving the `topics is not null` count) made the same two seeds sample different bills.
- **Fix — bottom-k hash sampling.** Select rows by a deterministic `hashKey(seed, stableKey)` (FNV-1a + avalanche over the row's `id`) and keep the lowest-`limit` hashes. A row's membership depends only on its own key + the seed, **not** on how many other rows exist, so the same seed re-selects the same rows even after the table mutates — a previously-sampled row only drops out if *it* stops matching the filter, and the next-lowest hash takes its place. Mechanics: page the filtered table for just the key column (cheap, indexed), hash + bottom-k in process, then one `IN (...)` fetch for the full rows. Costs more requests than the old one-COUNT-one-window approach (a paged id scan), negligible for a weekly job and dwarfed by the LegiScan/Open States fetches.
- **Verified:** same seed → identical sample (`identical(A,B)=true`); different seed → different sample (rotation preserved, `differs(A,C)=true`); and the n=8 sample is exactly the lowest-hash subset of the n=16 sample (`A ⊆ sample(n=16)=true`), proving selection is population-size-independent. `npx tsc` + lint clean.
- **One-time effect:** because the seed→rows *mapping* changed with the algorithm, old seeds no longer reproduce their pre-rewrite bills. Reproducibility holds **going forward**; the glossary sampler (in-memory `seededShuffle` over `governmentTooltips`) was already stable and is unchanged.

### Topic warnings from the rotated re-run — the keyword-precision FLOOR (no classifier change)
Traced every newly-flagged bill to its keyword. Unlike pass #3's clean false positives (noise keywords like `construction`), these are **core-signal incidental matches** that keyword precision cannot fix without gutting the topic:
- **`election` / `elections` / `ballot` in the legal/financial sense** (a formal *choice*, not a vote): `HB162/2012` "files an **election** for a consolidated income tax return" → Voting Rights; `HB167/2017` retirement-system board "elections"/proxy "ballot" → Voting Rights; plus retirement-benefit and employment "elections" across the corpus.
- **Quantified before deciding:** **188 of 1,102** Voting-Rights-tagged bills (17%) are tagged *only* via singular `election` with no strong voting keyword. But a sample shows they split ~50/50 between **genuine** (campaign finance, "election of Justices of the Supreme Court", Registry of Election Finance confirmations) and **false** (retirement/employment/tax "election"). Removing singular `election` would drop roughly as many real voting bills as false ones — **not a net win**, which is exactly why pass #2 kept it. **Decision: leave `election`.**
- **Agency-name incidentals:** `HB411/2018` "destruction of firearms" → Environment via "**wildlife**" (Fish & Wildlife is the agency holding confiscated guns); same class as pass #3's "Energy and Environment Cabinet." `HB104/2013` art-therapy licensure → Education via "education" (continuing-ed boilerplate). Core signals, left as-is.
- **Conclusion:** the cleanly keyword-fixable false positives are now exhausted; what remains is the **semantic long tail** (distinguishing a vote from a legal "election", or a subject from an administering agency's name), which the scope boundary (§ 2026-06-03) delegates to the advisory LLM lane. This matches pass #2's finding of ~0 warnings at scale once noise keywords were removed. **Declined** adding `criminal history` → Criminal Justice for the `HB267` "ban-the-box-in-admissions" miss: it would mis-tag employment/childcare background-check bills (e.g. `HB267/2020`), a net negative.

### Fiscal Note glossary — corrected, and the LLM's flag was itself partly wrong
- The recurring LLM warning claimed "**KRS 6.350** requires a fiscal note on any bill with fiscal impact; it is not solely request-driven." **Cross-check against primary sources: KRS 6.350 is about actuarial analysis for public retirement systems, not fiscal notes** — the model cited the wrong statute (the same class of LLM error that produced the bad veto/emergency thresholds in § 2026-06-03). Kentucky's fiscal-note process is governed by **Legislative Rule 52** + KRS 6.950–6.970/13A, and Rule 52 says a "sponsor, committee or its chair, or a chamber **may request** a fiscal analysis" — so the existing "on request" framing was **accurate**, not the error the LLM asserted. (Correcting the note in pass #3's entry above, which repeated the model's wrong `KRS 6.350` citation.)
- **Real, smaller improvement made:** broadened "cost (or save) **the state**" → "**state or local government**" (KRS 6.965 covers local-mandate notes) and added that a fiscal statement "examining any provision with fiscal effects is typically attached to the measure before the chamber takes final action" (Rule 52), so readers don't think it's purely discretionary. Kept the accurate request-based language and the LRC nonpartisan-staff attribution; did **not** adopt the incorrect statutory-mandate framing.
- **Other persistent glossary flags left as-is** (verified borderline-phrasing, not errors, consistent with pass #2): `Passed a Chamber` ("committee review" in the second chamber), `Referred to Committee` ("will hold hearings"), `Engrossed` (clean-copy vs transmittal), `Kentucky Senate` (staggered 4-year terms). These read as the model preferring different emphasis, not factual corrections.

---

## 2026-06-04 — Status mapper: preserve furthest-progress milestone

**Closes the TASKS.md backlog item "Status mapper doesn't preserve furthest progress."** ~4% of sampled bills were affected (first surfaced on HB21 in the bills accuracy checker).

- **Root cause:** `mapLegiScanBillStatus` keyed off latest action text before checking the LegiScan status code. For post-session bills referred to interim committees the action reads "To: Interim Joint Committee on…", which contains the word "committee" and triggered the `'In Committee'` branch — even when the LegiScan status code was `2` (Engrossed), meaning the bill had already passed at least one chamber.
- **Fix:** Added a `CHAMBER_PASSED_CODES = {2, 3, 4}` guard in `src/lib/map-legiscan-bill-status.ts`. When the status code is Engrossed (2), Enrolled (3), or Passed (4), an action text containing "committee" or "referred to" no longer overrides it; the code's milestone label is returned instead. Terminal-state checks (veto, signing, chaptered, failure) still take full precedence. **Example:** HB21, statusCode=2 + action="To: Interim Joint Committee on Health and Welfare" → now correctly returns `Engrossed` instead of `In Committee`.
- **Effect on audit:** The `expectedStatus` computed in `checkers/bills.ts` uses the same mapper, so the false-positive `fail` findings for post-session bills disappear immediately. Rows still stored with the incorrect status in the DB will be corrected on the next scheduled sync run (bills workflow runs every 6 hours).
- **Effect on sync:** Future syncs write the correct milestone status; no separate backfill script needed.
- **No effect on terminal states:** Codes 5 (Vetoed), 6 (Failed), 7 (Veto Override), 8 (Chaptered) are all already caught by explicit action-text guards earlier in the function (veto/signed/failed/chaptered checks) and are unaffected by this change.

---

## 2026-06-07 — Accuracy-audit triage pass #4 (status mapper + bill data + glossary)

Resolved all hard failures and addressed glossary/topic advisory warnings from the seed-1189243192 audit report (`fail=2, warn=8`). Final state after this pass: **fail=0, warn=6** (all remaining warns are LLM advisory; no deterministic failures). Builds on the 2026-06-04 status-mapper guard (`CHAMBER_PASSED_CODES`) and Transportation/Labor precision from main.

### Status mapper — KY `(H)`/`(S)` committee-referral pattern (`src/lib/map-legiscan-bill-status.ts`)

The 2026-06-04 guard preserved Engrossed/Enrolled/Passed when action text contains "committee", but KY LRC action strings like `"to State & Local Government (S)"` or `"to Judiciary (H)"` never contain that word. Added `/\([hs]\)\s*$/` to `isCommitteeReferral` and wired it into the existing `CHAMBER_PASSED_CODES` check. Fixes SB17 (`Introduced` when last_action was a KY-style referral) and SB100 (`Engrossed` stored as `In Committee`).

### `sync:ky:bills:status` pipeline — two fixes (`src/lib/ky-sync-pipeline.ts`)

- **`getMasterListRaw` carries no title/status.** The status-sync path used `raw.title` and hit the DB NOT-NULL constraint, silently writing 0 rows. Root cause: `--skip-bill-sponsor-details` skipped the entire `getBillDetail` call. **Fix:** always fetch detail; `skipBillSponsorDetails` only controls whether sponsor data is written.
- **Last-action alignment.** Sync now derives `last_action` from `history[]` the same way the accuracy checker does.

- **Backfill:** `npm run sync:ky:bills:status` — **207/207 upserted** (was 0/207).

### Data correction — 8,288 stale `Introduced` rows (`scripts/remap-committee-referral-statuses.ts`)

One-time script for bills stored before the `(H)`/`(S)` mapper fix. Post-correction audit: **bills 40/40 ok, 0 fail**.

### Glossary corrections (`src/lib/tooltipContent.ts`)

- **`fiscal_note`:** Branch initially adopted GOPM/KRS 6.350 per an LLM audit flag; **retained main's § 2026-06-04 definition** (LRC staff + Legislative Rule 52) after primary-source cross-check showed KRS 6.350 is retirement actuarial, not fiscal notes.
- **`lrc`, `tabled`, `majority_leader`, `passed`, `timeline_passed`, `referred`, `committee_hearing`:** Wording tightened per audit flags (see branch diff).

### Topic classifier additions (`src/lib/ky-topic-classifier.ts`)

- **Labor:** merged main's `worker` → `workers` plural fix with branch's removal of bare `employment` (replaced with `employer`, `labor law`, `employment law`).
- **`law enforcement` added to Public Safety; `diabetes` added to Healthcare.**
- **Backfill:** `npm run topics:reclassify` — **22,547 scanned, 344 changed (14 tags removed, 280 added).**

---

## 2026-06-07 — Cron schedule audit + heartbeat retired (canvas knockout)

Closure pass on Slack-canvas review-queue rows #12, #13, #18, #21 (see prior session). Scheduled-job landscape was last documented piecemeal across workflow YAMLs and TASKS.md; consolidating here so future agents (and onboarding reviewers) can confirm coverage without re-deriving it.

### Cron landscape — current state

**Vercel Cron (`vercel.json`):**

| Path | Schedule (UTC) |
|---|---|
| `/api/sync?source=bills&useChangeHash=true&skipBillSponsorDetails=true&historicSessions=1` | `0 5 * * *` |
| `/api/sync?source=legislators` | `0 6 * * *` |
| `/api/sync?source=votes&limit=5` | `15 6 * * *` |
| `/api/cron/notify` | `0 11 * * *` |
| `/api/sync?source=lrc-committee-materials` | `30 13 * * *` |
| `/api/cron/health-check` | `0 14 * * *` |

**GitHub Actions (`.github/workflows/`):**

| Workflow | Schedule (UTC) | Command |
|---|---|---|
| `sync-ky-bills-status.yml` | `0 */6 * * *` | `npm run sync:ky:bills:status` (hash-gated; `getBill` only for changed/new bills) |
| `sync-lrc-calendar.yml` (live) | `0 12 * * *` + `0 18 * * *` | `npm run sync:ky:lrc-calendar` |
| `sync-lrc-calendar.yml` (backfill) | `0 6 * * 0` | `npm run backfill:lrc:calendar` + refresh |
| `legislator-links-weekly.yml` | `0 12 * * 1` | `sync:ky:legislators` → `verify:legislator-links` → `audit:legiscan-subjects` |
| `accuracy-audit.yml` | `0 7 * * 0` | `npm run audit:accuracy` |

### Removed as redundant

`.github/workflows/verify-outbound-links.yml` (Mondays 06:00 UTC) — deleted. `legislator-links-weekly.yml` already runs `verify:legislator-links --json` as a job step and is the source of truth for the weekly link-health report. The standalone workflow was a dry-run wrapper with no Slack notification.

### Intentionally distinct (not duplicates)

- **Vercel `/api/sync?source=lrc-committee-materials` (13:30 daily) vs. GH Actions `sync-lrc-calendar.yml` (12:00 + 18:00 daily).** Different LRC surfaces — `lrc-committee-materials` scrapes per-committee document pages into `ky_committee_materials`; `lrc-calendar` parses the LRC weekly-calendar HTML into `ky_committee_meetings` + agenda. Same data source (`apps.legislature.ky.gov`), different endpoints, different tables.
- **Vercel bills sync (05:00 daily, hash-gated with `--skip-bill-sponsor-details`) vs. GH Actions `sync-ky-bills-status.yml` (every 6h, same flags).** Both use `syncKyBillsByHash`: idle runs cost ~2 LegiScan calls; `getBill` runs only for changed/new bills (sponsor JSON omitted when `skipBillSponsorDetails`). The every-6h cadence is conservative intra-day refresh; Vercel's 05:00 run is the guaranteed daily baseline.
- **Vercel does NOT run `lrc-calendar`** (retired in Wave 4a; GH Actions is sole scheduler). Stale comment in `sync-lrc-calendar.yml` header reflecting the old setup was corrected in this pass.

### Heartbeat mode retired — `SLACK_SYNC_CLI_DIGEST_ALWAYS`

The temporary flag that made CLI sync jobs post a Slack digest on *every* run (regardless of activity) was removed from `sync-ky-bills-status.yml`, `legislator-links-weekly.yml`, and both `sync-lrc-calendar.yml` legs. **Trigger for retirement:** 2+ weeks of clean sync digests since the heartbeat went in (Katie's read 2026-06-07). Workflows now Slack on change/error only — the default behavior in `src/lib/slack-webhook.ts`. The flag itself remains supported in code; re-enable on a per-workflow basis if validation noise returns.

### 2026 RS milestones pending LRC publication

`KY_SESSIONS[0].milestones` (`src/lib/ky-sessions.ts`) is intentionally left undefined for the 2026 Regular Session pending LRC publication of the session-calendar joint resolution that sets veto-recess (start/end) and sine die dates. **Banner behavior under the gap:** `getSessionBannerModel()` falls back to the session date range when `milestones` is undefined — verified during the 2026-06-01 session milestones + interim banner work (§ 2026-06-01). **Refresh trigger:** when LRC publishes the 2026 RS joint resolution, populate `vetoRecessStart`, `vetoRecessEnd`, and `sineDie` on the 2026 RS record. Replaced a code-level `TODO` with a one-line pointer to this entry so future agents landing in `ky-sessions.ts` aren't tempted to fabricate dates.

### Status mapper — already closed, re-verified

Canvas row #18 ("Status mapper doesn't preserve furthest progress") was already resolved in PR #74 — see § 2026-06-04 — Status mapper: preserve furthest-progress milestone. Re-verified during this knockout pass: `CHAMBER_PASSED_CODES = {2, 3, 4}` guard is live at `src/lib/map-legiscan-bill-status.ts:95-98`; TASKS.md backlog entry updated to mark resolved. DB-level spot-check on HB21 deferred to Katie's next Supabase-connected session as belt-and-suspenders confirmation.

---

## 2026-06-08 — /api/intelligence LLM call security

**PR #80.** Two hardening changes to `src/app/api/intelligence/route.ts` and `src/lib/rate-limit.ts`.

### `getClientIp` — fix XFF spoofability (`src/lib/rate-limit.ts`)

**Bug:** the previous implementation took `x-forwarded-for.split(',')[0]` as the rate-limit key. Vercel's edge *appends* the real client IP to the XFF chain, so `[0]` is the first client-supplied value — a client can send `x-forwarded-for: 1.2.3.4` and the rate limiter keys on `1.2.3.4` regardless of the actual connecting IP, making per-IP limits trivially bypassable.

**Fix:** reversed priority.
1. `x-real-ip` — Vercel's edge sets this to the actual connecting IP; clients cannot forge it because the edge overwrites any incoming value.
2. Last entry of `x-forwarded-for` — Vercel appends the real client IP at the *end* of the chain. The last entry is trustworthy; first entries may be client-controlled.

**Effect:** the Supabase-backed token-bucket rate limiter now keys on the true connecting IP, restoring the 30 req/min-per-IP guarantee documented in the rate-limit module.

### Global daily LLM ceiling (`src/app/api/intelligence/route.ts`)

**Problem:** per-IP rate limiting alone does not bound Anthropic spend when many distinct IPs (or VPN rotators) hit the route simultaneously. `generateWhyItMatters` calls `claude-sonnet-4-6` with `max_tokens: 150`; up to 3 calls per request; no cross-IP ceiling existed.

**Decision: rolling 24h cap via the existing token-bucket rate limiter with a shared key.**
- Key: `anthropic:llm:daily` (single global bucket, not per-IP)
- Capacity: **200 individual LLM calls** per rolling 24h window
- Refill: `200 / 86400 ≈ 0.0023 tokens/sec` (one full refill every 24h)
- Worst-case cost at current Sonnet pricing (~$0.003/call): **~$0.60/day**

**Failure mode:** graceful degradation — when the ceiling is hit, items are returned without `whyItMatters` rather than a 429. The ceiling is only relevant when the in-memory cache is cold across many serverless instances simultaneously; under normal load the 15-min TTL cache absorbs most requests.

**Signed-in-only considered and declined for now.** Making the route require `Authorization: Bearer` (via `getAuthedUser`) would eliminate all anonymous abuse, but the intelligence panel is intended as a publicly accessible civic surface. The fixed IP key + global ceiling makes the exposure bounded and the cost manageable. **Revisit if:** Anthropic spend regularly approaches the daily ceiling, or if a product decision gates the intelligence panel behind login (at which point switching to `getAuthedUser` is a small diff).

**Revisit if:** the 200-call daily ceiling proves too tight under normal traffic. The `ky_sync_state` counter table already tracks `anthropic_cache_hits` and `anthropic_cache_misses` — query those by day to establish a baseline before adjusting capacity.

---

## 2026-06-08 — Sentry DSN: no hardcoded fallback

**PR #79.** Removed the DSN literal fallback from `sentry.server.config.ts` and `sentry.edge.config.ts`.

- **Problem:** a committed DSN is trivially available to anyone with repo access and allows fake event injection into the Sentry project.
- **Fix:** read `SENTRY_DSN || NEXT_PUBLIC_SENTRY_DSN` from env only; `enabled: !!dsn && (production || reportInDev)` so Sentry stays silent when neither var is set. Same pattern on server and edge configs.
- **Ops:** ensure `SENTRY_DSN` (or `NEXT_PUBLIC_SENTRY_DSN`) remains set in Vercel production — removing the fallback does not remove the need for the env var in deployed environments.

---

## 2026-06-08 — PostHog named user-action events

**PR #78.** Adds stable, client-side event names in `src/lib/analytics.ts` so PostHog Action subscriptions (Slack notifications, daily digests) survive UI refactors.

- **Events shipped:** `user_registered` (register page, both immediate-session and pending-verification paths, tagged `needs_verification`); `bill_followed` / `bill_unfollowed` (`FollowBillButton`, fired only after the API call succeeds — failures revert state without emit); `preferences_saved` (`ProfileNotificationsSection` digest + event-types save); `account_deleted` (profile delete flow, fired before `signOut` so the identity is still attached).
- **Intentionally not instrumented:** per-topic toggle clicks on `/profile` — would spam one event per checkbox click; the explicit save path for frequency/event-types is the stable signal.
- **Client-only:** all via `posthog-js`; no `posthog-node` dependency added.
- **Revisit if:** product wants committee-follow or saved-search events for the same Action-subscription use case — follow the same "named helper, fire after API success" pattern.

---

## 2026-06-08 — LLM glossary review: extend coverage to voteCountTooltips

**Change:** `src/lib/accuracy-audit/checkers/llm-review.ts` `reviewGlossary` previously built its entry pool from `governmentTooltips` only. Extended to merge both `governmentTooltips` (76 entries) and `voteCountTooltips` (25 entries — 4 vote-count labels + 21 `topic_*` subject descriptions) into a single 101-entry pool that is seed-shuffled and sampled each run.

**Why it was a gap:** `voteCountTooltips` is the same shape (`{title, content}`) as `governmentTooltips` and is user-visible on the vote-tally UI and the bill-detail topic chips, yet was silently excluded from all LLM review passes.

**First-run findings (seed=3525153774):** two `voteCountTooltips` entries flagged as `warn` — confirm against primary sources before editing:
- `yea`: "majority of members present" is accurate for some procedural votes but misleading for final passage, which Ky. Const. § 46 requires a majority of all members elected (51 House / 20 Senate).
- `nv`: conflates "present but not voting" and "absent" as a single status (KY roll calls record them separately); the claim they "don't count toward the total needed to pass" is misleading because passage requires a majority of members elected, making NV/absent votes effectively count against. See TASKS.md backlog § "NEEDS TRIAGE 2026-06-08."

**Scope of advisory cap:** LLM findings remain capped at `warn` and never hard-fail the run per the 2026-06-03 decision. Verify `yea`/`nv` wording against Ky. Const. §§ 46, 88 before making edits.

**Tooltip content fixes applied (2026-06-08):** six entries in `src/lib/tooltipContent.ts` were corrected based on the first-run findings and two additional seeds (3525153774, 42):

| Entry | Change |
|---|---|
| `yea` | "majority of members present" → "majority of all members elected (51/20), some procedural votes need only members present" (Ky. Const. § 46) |
| `nv` | Removed conflation with absent; "same effect as No" → "one fewer Yes available" |
| `absent` | Same framing fix as `nv` |
| `concurrence` | Fixed logic inversion (conference follows refusal, not agreement); added "bill may die" as an outcome |
| `floorVote` | "all 100 members / all 38 Senators" → "members present" |
| `lrc` | "a committee of legislative leaders" → "co-chaired by the Speaker of the House and the Senate President, along with other designated legislative leaders" |

**Residual LLM warnings after iteration:** `Concurrence` and `Introduced` continued to generate warns on seed=3525153774 after multiple rounds. The `Introduced` warn cited a phrase ("will be assigned") that does not appear in the entry — confirmed hallucination. The `Concurrence` warn became self-contradictory across iterations (the model alternately criticized and endorsed the same phrasing). Both are dismissed as advisory noise consistent with the 2026-06-03 decision; the remaining topic-classifier warns (HB426, HB546, HB739) are data issues for the classifier, not content edits.

**Full 8-seed triage pass (2026-06-08):** Extended the session to resolve all remaining glossary issues across seeds 1/2/3/7/11/99/1234/5678. Additional entries corrected beyond the first-run findings above:

| Entry | Change |
|---|---|
| `hjr` / `sjr` | Ky. Const. § 56: substantive JRs must go to Governor; purely procedural ones (adjournment) don't — blanket "no Governor signature" was wrong |
| `first_reading` | Removed "rapid succession" claim — Ky. Const. § 46 three-separate-days is a genuine constraint, not routinely collapsed |
| `third_reading` | "moves to the other chamber" is only true in first chamber; second-chamber passage goes to enrollment and Governor |
| `sponsor` | "wrote" → "introduced"; LRC staff typically draft the text |
| `cosponsor` | "wrote" → "introduced" |
| `speaker` / `senate_president` | "elected leader" → "chosen by [chamber] members from among themselves" (internal election, not public) |
| `unanimous_consent` | Removed "extending debate time" example — that's a US Congress / filibuster concept with no KY equivalent |
| `fiscal_note` | Removed attribution to specific preparer (LLM gave 3 contradictory answers across seeds); cite KRS 6.955–6.960; "when prepared" not "typically attached" |
| `chaptered` | "Kentucky Revised Statutes" → "Acts of the Kentucky General Assembly"; LRC codifies into KRS as a separate step |
| `signed_by_governor` | Same Acts-of-GA fix |
| `enacted` | Added veto override as a third enactment path (Governor's signature / inaction / override) |
| `floor_amendment` | "Any member" → "Any member of that chamber" |
| `motion_to_reconsider` | "winning side" → "prevailing side under chamber rules" (softened; KY-specific rule uncertain) |
| `timeline_introduced` | "will be assigned" → "typically referred … by the Speaker or Senate President" (leadership controls referral) |
| `engrossed` | Reframed as clean-copy preparation rather than post-passage confirmation |
| `ballotpedia` | Removed "nonprofit" (nonprofit status disputed) and "voting record" (KY leg profiles unreliable for that) |
| `concurrence` | Added recede option and "bill may die" as alternatives to conference committee |

**Deliberate non-fixes after iteration:**
- `chaptered` 90-day effective date: LLM gave contradictory verdicts across seeds; Ky. Const. § 55 is explicit that 90 days runs from adjournment; current text is correct.
- `fiscal_note` preparer: three distinct, contradictory attributions across seeds — stripped to statute citation only rather than risk introducing a new error.
- `topic_education` SEEK→SFCC: seed=99 hallucinated this claim twice (SFCC is the *School Facilities Construction Commission*, not a per-pupil formula); SEEK reverted.
- `passed`, `concurrence`, `senate_president`, `alcohol_cannabis`: remaining warns are marginal omissions or editorial hedging, not factual errors; all capped at advisory per the 2026-06-03 decision.

---

## 2026-06-09 — 2026 RS milestones populated

Closed the `TODO` in `src/lib/ky-sessions.ts` (§ 2026-06-07). Dates sourced from the LRC published session calendar (`legislature.ky.gov/Documents/RS_Calendar.pdf`, updated 2026-04-13) and confirmed by NKYTribune coverage of the session close.

- **vetoRecessStart:** 2026-04-02 — chambers adjourned after concurrence days (Mar 31–Apr 1); governor's 10-day window began.
- **vetoRecessEnd:** 2026-04-14 — chambers reconvened to consider veto overrides.
- **sineDie:** 2026-04-15 — final adjournment (already matched `session.end`; confirmed by LRC legislative-record fixture).

**Banner effect:** `getSessionPhase()` now correctly returns `'interim'` for today (we are past `session.end`), but `veto_recess` and `final_days` will render correctly if `asOf` is backfilled to an April date for QA or screenshot purposes. The `SessionBannerServer` copy for each phase was already implemented in the 2026-06-01 milestones work.

---

## 2026-06-08 — /committees data quality: empty-state copy, PDF staleness note, browse dedup

**Context:** `/design-critique` audit of `kyvky.com/committees` found three data-quality issues affecting user trust: (1) 27 of 69 committee cards (39%) showed no member data with operator-facing error text; (2) PDF document links from the LRC `CommitteeDocuments` server silently 404 in a new tab with a raw IIS error page; (3) some committee entries were duplicated — a seeded placeholder (migration 027 / calendar sync) and a synced entry with the same name but different `lrc_rsn` or `committee_type`, causing both to appear in the browse grid.

### Empty state copy (`src/components/committees/CommitteeMembersSection.tsx`)
Replaced the operator-facing strings ("No members synced yet. Check the LRC committee profile or run a calendar sync after the next listed meeting." / "…Run a legislative calendar sync…") with user-facing copy that links to the LRC committee profile when one is available, and a plain honest fallback otherwise. **Why:** the old strings exposed internal tooling vocabulary to constituents. **New pattern:** "Member roster not yet available. [View the official LRC committee profile →] for the current membership."

### PDF staleness note (`src/components/committees/CommitteeMaterialsSection.tsx`)
Extended the existing section description to include: "Links may become unavailable after a session ends — if a document can't be opened, try the [LRC committee profile ↗]." When no profile URL is available the fallback drops the link. **Why:** LRC rotates `CommitteeDocuments/{rsn}` file paths after each session; the quick-facts "8 meeting materials" count is accurate for what's stored but doesn't reflect whether those URLs are still live. **Trade-off:** a visible staleness note is less precise than per-link status badges; per-link status would require adding a `link_status` column to `ky_committee_materials` and a background probe job — deferred (see backlog below).

### Browse dedup (`src/lib/ky-committees-browse-enriched.ts`)
Added a post-fetch name-based dedup in `fetchKyCommitteesBrowseEnriched`: after building member counts, group by lowercase-trimmed name; if multiple entries share the same name and at least one has members, suppress all zero-member duplicates. **Why:** migration 027 seeds IJ/S-type committees that sometimes already exist under a different `lrc_rsn` or `committee_type` from the live calendar sync — the unique constraint is `(lrc_rsn, committee_type)` so both rows survive and both appear on the browse page. **Trade-off:** if the calendar-synced version is itself empty (no meetings yet), both would still show; the filter only suppresses the zero-member entry when a populated twin exists. This handles the Budget Review Subcommittee duplicate pairs and the `Administrative Regulation(s) Review Subcommittee` near-duplicates. **Intentionally not deduped at DB level:** the seeded rows carry correct `profile_url` values and are used by the detail page; deleting them would break follows + materials links. The JS-layer filter is the correct surface.

### Syncs run (2026-06-08)
- `npm run sync:ky:lrc-calendar` — refreshed 6 meetings, 21 agenda lines; `member_refs` updated for this week's calendar window.
- `npm run sync:ky:lrc-committee-materials` — 20 new docs inserted, 1,050 updated across 39 committees; 30 committees have no materials page on LRC yet (interim period committees awaiting first meeting).
- `npm run backfill:lrc:calendar` — Wayback backfill run to pull historical `member_refs` from prior calendar snapshots.

### Deferred / backlog items (not built this session)
- **Per-link 404 detection:** add `link_status TEXT` + `link_checked_at TIMESTAMPTZ` columns to `ky_committee_materials`; extend the weekly accuracy-audit `ACCURACY_PROBE_LINKS` pass to HEAD-check stored material URLs and mark broken ones. Render broken links with an `(unavailable)` suffix on the detail page. LRC rotates paths after each session, so this will keep recurring.
- **DB-level committee dedup:** identify the specific RSN pairs where migration 027 and the live sync created duplicate rows (same real-world committee, different `lrc_rsn` or `committee_type`); write a one-time migration to reassign child rows (`ky_committee_meetings`, `ky_committee_follows`, `ky_committee_materials`) from the lower-quality row to the higher-quality one and delete the stub. The JS-layer dedup is the interim solution.
- **Interim member roster population:** all 16 `interim-joint-*` committees still show 0 members because `member_refs` on meeting rows is empty — the LRC calendar HTML lists committees and times but not rosters. The authoritative source is the LRC committee-detail page per committee. A one-time scrape of each `profile_url` to parse the member table (Chair + Members list) and write to `member_refs` on the next scheduled meeting would close this gap. See `legislature.ky.gov/Committees/committee-detail?CommitteeRSN={rsn}&CommitteeType=IJ`.
- **"Meeting materials" count caveat:** the quick-facts panel shows "N meeting materials" counted from the DB, not from live LRC. Consider adding "(some may be unavailable)" or capping the display to reflect only recently-probed-live docs once the per-link probe job ships.

---

## 2026-06-09 — Health check: GitHub Actions + Vercel

Scheduled health check across connected monitoring services.

### GitHub Actions — all workflows nominal

| Workflow | Most recent run | Result |
|---|---|---|
| Sync KY bill statuses | `27198206457` 2026-06-09T09:52Z | ✅ success |
| Sync LRC committee calendar | `27164586628` 2026-06-08T20:21Z | ✅ success |
| Legislator links — weekly sync + verify | `27149284051` 2026-06-08T15:43Z | ✅ success |
| Content accuracy audit | `27089178669` 2026-06-07T09:53Z | ✅ success |
| Slack — commits & PRs | `27182555863` 2026-06-09T03:47Z | ✅ success |

**30/30 runs in the current page** returned `success` — no active failures.

### Resolved: 2026-06-01 legislator-links failure

Root cause confirmed from job logs: `ReferenceError: parseArgs is not defined` at `scripts/verify-legislator-external-links.ts:268` (step "Verify outbound links"). The sync step (141 legislators) and LegiScan-subjects audit both succeeded; only the link-verify script crashed. The 2026-06-08 run passed cleanly, confirming the fix was already in place. No data loss — the legislator sync step completed before the crash, and the artifact upload captured the partial JSON report.

### Fixed: Node.js 20 → 24 migration in `legislator-links-weekly.yml`

Three of four scheduled workflows (`accuracy-audit.yml`, `sync-ky-bills-status.yml`, `sync-lrc-calendar.yml`) had already migrated to `node-version: '24'` + `FORCE_JAVASCRIPT_ACTIONS_TO_NODE24: true`. `legislator-links-weekly.yml` was the outlier — still on Node 20. **GitHub Actions forces Node 24 by default from 2026-06-16** (7 days from this check). Fixed in this session: bumped to `node-version: '24'` and added the `FORCE_JAVASCRIPT_ACTIONS_TO_NODE24: 'true'` env var to match the other workflows.

**Secondary warning from June 1 logs:** `@react-email/*` packages (all sub-packages) show `npm warn deprecated` — "Package no longer supported." These are the React Email v1 sub-packages superseded by the monorepo `react-email` v2 package. Non-urgent (still functional), but should be addressed when email templates are next touched. Also: 1 moderate-severity `npm audit` finding — unknown severity/package from the log excerpt alone; check `npm audit` output when convenient.

### Vercel — limited visibility

The Vercel MCP `list_projects` call returned an empty array for team `team_gmP71OjnH1pcPVIH72YLmfMX` ("Katie's projects"). This is likely an API token scope issue rather than a real outage — PRs #78–#80 (2026-06-08) all reflect successful Vercel deployments via the normal push-to-main flow. Runtime logs and cron execution history are therefore not included in this check. **Action:** if Vercel monitoring is desired in future health checks, confirm the MCP token has `project:read` scope and that the project is linked to this team in the Vercel dashboard.

---

## 2026-06-09 — Committee membership reconciliation + recommittal mapper bug (PR #84)

Closes the long-deferred accuracy-audit backlog item "Committee membership deep reconciliation vs. Open States roles (normalization-heavy, false-positive-prone)." Addresses three classes of discrepancy plus a related mapper bug discovered during analysis.

### Recommittal mapper bug (`src/lib/map-legiscan-bill-status.ts`)

**Root cause:** the `CHAMBER_PASSED_CODES` guard added in PR #74 (2026-06-04) prevented bills with status code 2/3/4 from being regressed to `In Committee` when the latest action looked like a committee referral. This was correct for forward second-chamber referrals (e.g. `"to Senate Agriculture (S)"` after House engrossment), but it incorrectly blocked recommittals — e.g. `"recommitted to House Appropriations & Revenue (H)"`. A recommittal is a genuine backward step; the bill is back in the originating chamber's committee.

**Fix:** added `isRecommittal = /recommit/i.test(action)` and changed the guard to `CHAMBER_PASSED_CODES.has(statusCode) && isCommitteeReferral && !isRecommittal`. The intent of the original guard is preserved for forward referrals; only recommittals bypass it.

**One-time data correction:** `scripts/remap-recommittal-statuses.ts` (`npm run remap:recommittal-statuses`) — fetches bills in `Engrossed`/`Enrolled`/`Passed` whose `last_action` contains "recommit", re-applies the fixed mapper, and updates to `In Committee`. Idempotent. The existing `scripts/remap-committee-referral-statuses.ts` (PR #74) was the pattern.

### Slug normalization — canonical slugs at sync time (`src/lib/ky-sync-pipeline.ts`, `src/lib/ky-committee-utils.ts`)

**Problem:** `syncKyLegislators` wrote raw Open States-normalized slugs to `committee_memberships` (e.g. `"committee-on-transportation-h"` from a Popolo org name like `"Committee on Transportation (H)"`). `ky_committees.slug` for the same committee is `"transportation-h"` (from the LRC calendar sync). The gap was bridged by `committeeMembershipSlugMatchesFilter()` using fragile substring matching — works for most cases but fails when org names diverge in prepositions or word order.

**Fix:** `syncKyLegislators` now pre-fetches `ky_committees` (one query, ~45 rows) at the start of each sync and builds a canonical `committeeSlugFromName(name) → slug` map. New function `extractCanonicalCommitteeSlugsFromOpenStatesPerson(leg, canonicalMap)` in `ky-committee-utils.ts` resolves each OS Popolo org name to a canonical `ky_committees.slug` — trying exact match, then stripping the Popolo `"committee-on-"` prefix, then substring scan against canonical keys. Org names that don't resolve to any known committee are silently dropped. **This is the false-positive guard** that was the primary reason for deferral: transient bodies, subcommittees, and non-GA commissions only survive if they are already seeded in `ky_committees`.

**Fallback:** if `ky_committees` is empty (fresh DB before migrations 024/027), the old extractor is used — prevents wiping all memberships on a first-run environment.

**TODO left in code:** `committeeMembershipSlugMatchesFilter` can be simplified to exact equality once all DB rows carry canonical slugs (after the first full sync post-PR-merge). The function is kept as-is for backward compat with any rows that haven't been re-synced; the comment marks it for simplification.

### Member profile priority inversion (`src/lib/ky-member-committees.ts`)

**Problem:** `fetchCommitteeAssignmentsForLegislator` tried Open States slugs first and fell back to LRC calendar. But OS slugs produce `roleLabel: null` — no Chair/Vice Chair labels. LRC calendar produces real role labels from the `member_refs` display name format (`"Sen. Jane Doe (Chair)"`). So the member profile showed committees without role labels whenever OS had data, and showed them correctly only when OS was empty (which is most of the time currently, since `roles` may not be returned by the OS v3 bulk endpoint).

**Fix:** inverted to LRC-calendar-primary / OS-fallback. This matches what `buildCommitteeMemberDisplay` in `ky-committee-members.ts` already does for the committee detail page (unchanged). Role labels now appear on member profiles when LRC calendar data is available. OS path activates only when a legislator has not appeared in any meeting's `member_refs` — e.g. newly assigned before their first meeting of the session.

### Audit coverage (`src/lib/accuracy-audit/checkers/legislators.ts`)

Added `committee_memberships` comparison to `checkLegislators`. The checker already fetches the full OS roster; it now re-extracts raw OS slugs for each legislator and diffs against the stored array.

**Severity: `warn`** — per the CI policy established in § 2026-06-03, content findings never fail the build. Committee membership drift is normal between sessions and across OS data update cycles.

**Guard: `osSlugs.size > 0`** — the comparison is skipped entirely when OS returns no roles data. This is the key false-positive protection: if the OS v3 `/people` endpoint doesn't include `roles` in its response (which appears to be the current state), the checker produces zero committee membership findings rather than flagging every legislator as having "unexpected" DB memberships. The guard means the checker becomes useful precisely when OS starts returning roles — at which point drift becomes detectable.

**Format mismatch note:** the checker compares raw OS slugs against DB slugs. Before the first sync post-PR-merge, DB rows may have canonical slugs while the checker computes raw OS slugs — a transient mismatch that resolves automatically on the next scheduled sync. The finding message includes a reminder: `(run sync:ky:legislators to resolve format mismatches)`.

### Diagnostic script (`scripts/reconcile-committee-memberships.ts`)

`npm run reconcile:committee-memberships [--only-mismatches] [--legislator=Name]` — read-only; no DB writes. Fetches DB legislators, OS roster, and `ky_committees`; reports per-legislator slug state by category: OK, OS roles empty, missing from DB, extra in DB, format mismatch. Also prints all unresolvable OS org name slugs (the transient/subcommittee set) so future operators can decide if any standing committee needs to be added to the canonical map.

**Intended use:** run before and after `sync:ky:legislators` to confirm canonical slug writing is working correctly. `FORMAT_MISMATCH` count should drop to 0 after the first post-deploy sync.

---

## 2026-06-11 — Phase 5b enrollment-actions sync + accuracy backfill pass

Shipped the Phase 5b recommendation from [docs/specs/session-record-spike-report.md](./docs/specs/session-record-spike-report.md): parse LRC `enrollment_actions.html` and write date-stamped executive-action rows into `ky_bill_status_history`. Same session: topic/glossary precision fixes, committee-materials historical backfill on primary, and operator tooling for post-mapper bill-status drift.

### Phase 5b — `sync:lrc:enrollment-actions`

**Source:** `apps.legislature.ky.gov/record/{session}/enrollment_actions.html` (session slug from `kySessionToLrcRecordSlug`, e.g. `26rs`).

**Parser:** `src/lib/lrc-enrollment-actions-parser.ts` — walks `<h4>` date → `<h5>` action → `<p>` bill links. Fixture: `fixtures/lrc/legislative-record-enrollment-actions-26rs-live.html`.

**Sync:** `src/lib/ky-lrc-enrollment-actions-sync.ts` + `scripts/sync-lrc-enrollment-actions.ts`. Resolves bills via `(bill_number, session)`; dedupes via `legiscan_change_hash = sha256('lrc-record|{action}|{bill_id}|{action_date}')`.

**Event types (v1):** reuses existing digest slugs only — no new `KY_DIGEST_EVENT_TYPES` entries yet:
- `signed_or_vetoed` with `event_payload.kind`: `signed`, `vetoed`, `line_item_vetoed`, `signed_without_signature`
- `veto_override_attempt` for "Veto Overridden In House/Senate"
- Skipped in v1: `Delivered To Governor`, enrollment signing lines, per-status bill-list pages (redundant with LegiScan / `ky_bills.status`)

**`observed_at = action_date` (not `now()`).** Executive actions are stamped at noon UTC on the LRC action date so digest grouping and profile timelines reflect when the governor acted, not when our scrape ran. This is the main departure from LegiScan-driven history rows.

**Scheduler:** Vercel Cron — `/api/sync?source=lrc-enrollment-actions` at **`45 14 * * *` UTC** (after committee materials 13:30 and health-check 14:00). Wired through `SYNC_SOURCES['lrc-enrollment-actions']` in `ky-sync-pipeline.ts`. **Not** a GitHub Actions workflow — same split as committee materials (Vercel daily) vs calendar/agenda (GH Actions 2× daily + Wayback). Page is ~100 KB and changes only when the governor acts; daily is sufficient in interim.

**Primary backfill (2026-06-11):** 466 rows inserted (292 × 2026 RS, 174 × 2025 RS); 0 unresolved bill refs.

**Digest labels:** `formatDigestEventLabel` extended for `line_item_vetoed` and `signed_without_signature` kinds under `signed_or_vetoed`.

### Data-layer map — what this does *not* cover

| Surface | Table(s) | Scheduler |
|---|---|---|
| Meeting schedule + cancellations | `ky_committee_meetings` | GH Actions `sync-lrc-calendar.yml` (12:00 + 18:00 UTC live; Sun 06:00 Wayback backfill) |
| Agenda line items + bill refs | `ky_committee_agenda_items` | Same calendar sync |
| Committee PDFs / docs | `ky_committee_materials` | Vercel 13:30 UTC daily + one-time `backfill:lrc:committee-materials` |
| Governor sign/veto/override history | `ky_bill_status_history` | Vercel 14:45 UTC daily (**new**) |

Enrollment actions fill a **LegiScan gap** (date-stamped executive actions, line-item-veto distinction). They do not replace or backfill meeting/agenda rows.

### Committee materials historical backfill

`npm run backfill:lrc:committee-materials` — walks each committee's `Other Meeting Years` chain (same idempotent `(committee_id, url)` upsert as daily sync). Primary run 2026-06-11: **12 inserted, 1,002 updated** across 69 committees / 40 prior-year pages. Some LRC year-page URLs 404 (expected — LRC rotates paths); script skips and continues.

### Accuracy / topic pass

**Topic classifier (`src/lib/ky-topic-classifier.ts`):** removed bare `drug` from Healthcare; added `financial literacy`; Public Safety + Criminal Justice keywords for law-enforcement / warrant bills mis-tagged as Healthcare or Alcohol & Cannabis. Backfill: `npm run topics:reclassify` — **22,547 scanned, 2,392 changed**.

**Glossary NV/absent:** scoped 51/20 threshold language to **final passage (third reading)** with procedural-vote caveat — follow-up to § 2026-06-08 (LLM flagged conflation with veto-override framing on generic votes).

**Bill status drift tool:** `scripts/refresh-bill-status-from-legiscan.ts` (`npm run refresh:bill-status`) — re-fetches LegiScan `getBill` detail, derives `last_action` from `history[]`, re-applies `mapLegiScanBillStatus`. Use after mapper fixes when hash-gated sync skips unchanged bills (`change_hash` unchanged on LegiScan side). 2026 RS full pass: 1,737 scanned, 0 updates (DB already matched detail + current mapper).

**Recommittal remap fix:** `scripts/remap-recommittal-statuses.ts` referenced non-existent `ky_bills.status_code` — fixed to derive numeric code from stored status label via `LEGISCAN_STATUS_MAP`. Run on primary: 0 candidates (recommittal rows already correct or absent).

### Cron landscape update (supersedes § 2026-06-07 table for Vercel)

**Vercel Cron (`vercel.json`):**

| Path | Schedule (UTC) |
|---|---|
| `/api/sync?source=bills&useChangeHash=true&skipBillSponsorDetails=true&historicSessions=1` | `0 5 * * *` |
| `/api/sync?source=legislators` | `0 6 * * *` |
| `/api/sync?source=votes&limit=5` | `15 6 * * *` |
| `/api/cron/notify` | `0 11 * * *` |
| `/api/sync?source=lrc-committee-materials` | `30 13 * * *` |
| `/api/cron/health-check` | `0 14 * * *` |
| `/api/sync?source=lrc-enrollment-actions` | **`45 14 * * *`** |

**GitHub Actions:** unchanged from § 2026-06-07 (`sync-ky-bills-status.yml`, `sync-lrc-calendar.yml`, `legislator-links-weekly.yml`, `accuracy-audit.yml`). **Future agent note:** if enrollment-actions ever moves to GH Actions (e.g. for Slack CLI notify parity with calendar sync), add a workflow mirroring `sync-lrc-calendar.yml` secrets block — Vercel cron path has no `SLACK_SYNC_NOTIFY_CLI` hook today; failures surface via `ky_sources` + health-check only.

### Open follow-ups

- **`delivered_to_sos` event slug** — deferred; payload-only under `signed_or_vetoed` or future slug when bill-detail countdown ships.
- **Committee materials link 404 detection** — ✅ DONE 2026-06-13 (migration 031 `link_status`/`link_checked_at` + audit-probe writeback + `probe:committee-links` backfill + UI "Link unavailable" flag). See § 2026-06-13 — Committee material link-status.
- **Historical enrollment sessions** — extend `KY_SESSIONS` + one-time sync when older record slugs are needed beyond 2025/2026 RS.

---

## 2026-06-12 — Design + a11y pass: never-reviewed surfaces (committees, meetings, search, glossary, about, auth)

**Combined `/design-critique` + `/accessibility-review` (WCAG 2.1 AA) of live kyvky.com**, scoped with the user to the surfaces the 2026-06-01 pass never covered, at desktop (~1280px) and mobile (~500px CSS viewport — Chrome's minimum window width; xs breakpoint <600px active, so target-size measurements are valid mobile signals, same caveat class as 2026-06-01). Signed-out only: the deferred signed-in profile/feed/follow sweep stays deferred (no authenticated session available to the audit agent). Findings checklist: TASKS.md § In Progress → Design + a11y pass (2026-06-12).

- **The 2026-06-01 fixes did not propagate — that's the systemic lesson.** Every major finding on these surfaces is a recurrence of a failure class already fixed elsewhere on 2026-06-01: placeholder-as-label (fixed on `/members/map`, recurred on `/search` + `/meetings`), missing Select `labelId` (fixed on `/bills`, recurred on all four `/search` filters), sub-44px targets (theme floor only catches canonical MUI components — `ToggleButton` groups, bespoke `span[role=button]` bookmarks, and `size="small"` chips all bypass it), and `variant="h6"`-as-size-primitive (fixed on `/bills/[id]`, recurred in committee-detail meeting materials). **Implication:** per-call-site fixes don't stick as the surface area grows; prefer theme/component-level enforcement (the bookmark control and ToggleButton needed component fixes, not call-site patches) and put new surfaces through the checklist before ship.
- **Split committee records is the highest-priority finding and is NOT part of the UI fix PR.** `/committees` carries seed-vs-LRC duplicate records of the same body with data split across them — confirmed: `administrative-regulation-review-subcommittee` (8 members, 2 meetings, "No upcoming meetings") vs `admin-regs-review` (0 members, 7 meetings, **upcoming Jul 8 meeting**, 46 materials). A user on the canonical record is told there is no upcoming meeting when there is one; a follow on one record misses the other's events. Suspected same-class pairs among Budget Review subcommittees (short seed names vs long LRC names). **Decision:** handle as a dedicated data-reconciliation task (merge + slug redirect + near-dupe-name check in `audit:accuracy`), not squeezed into the UI PR — merging user-followable records touches `ky_committee_follows` and needs the same care as the 2026-06-09 membership reconciliation.
- **Mobile nav omitted Log in and Search entirely.** Header Log in was `display: { xs: 'none' }`, header Search `display: { xs: 'none', md: 'flex' }`, and the drawer rendered only the five section links + tooltip toggle — leaving 21px footer links as the only mobile path to login (the gateway to the follow/digest loop) and search. Fixed by adding both to the drawer. **Why it was missed:** the drawer predates the auth + search nav additions; nothing enforced parity between header and drawer link sets.
- **Bookmark on committee cards: fake affordance when signed out.** `KYCommitteeCard` rendered a decorative bookmark (`IconButton component="span"`, `aria-hidden`, `tabIndex={-1}`, `pointer-events: none`) on every card for signed-out users. The audit initially read the live `span[role="button"]` as an unnamed control; code review showed it was correctly `aria-hidden` — the real problems were (1) a visual affordance that does nothing and falls through to the card link, and (2) inconsistency with bill cards, where the bookmark is status-only and appears **only when followed** (§ 2026-05-11). **Fixed:** decorative variant removed entirely; the interactive signed-in toggle (already labeled + `aria-pressed`) gains a 44px floor at xs on both `KYCommitteeCard` and `CommitteeMeetingCard`. **Lesson for future audits:** check `aria-hidden` on the wrapper before filing a name/role/value failure from a live probe.
- **Strong baseline held:** skip link, landmarks, keyboard-verified 2px `:focus-visible` ring, `aria-pressed` chamber pills, exemplary glossary outline (H1 → 7 H2 → 76 H3), labeled auth forms with correct `autocomplete` + native empty-submit validation, honest empty states, voice consistency from the 2026-05-27 passes.
- **Not tested (carry-forward):** real screen reader (VoiceOver/NVDA), 200% zoom reflow, signed-in surfaces, real-device 390px (viewport floor was ~500px).

**Revisit if:** committee dedupe surfaces more pairs than the Budget Review cluster (then the seed itself needs renaming to LRC-canonical names); drawer link list drifts from header again (consider deriving both from one nav-config array).

---

## 2026-06-10 — Sine-die display override for pending bills (PR #85)

Bills still `In Committee` / `Introduced` / otherwise pending when a session adjourned sine die kept their pre-adjournment status on display, implying they were still live (accuracy finding: HB563 2026 RS reading "In Committee" as of 2026-06-10).

- **Pure display-layer fix — no DB sync.** `sessionHasEnded(sessionName, asOf?)` in `ky-sessions.ts` reads the existing `sineDie`/end milestone data and returns **false for unknown sessions** so nothing is ever silently mislabeled. `isActivePendingBillStatus(status)` in `bill-display.ts` identifies the non-terminal statuses that become misleading post-adjournment (In Committee, Introduced, Referred, Reported, Draft, Prefiled).
- **Override point: `BillStatusMetaChip`.** When both conditions hold, the chip shows **"Adjourned Sine Die"** routed to the existing `adjourned_sine_die` tooltip ("Any bills not yet passed are dead until the next session").
- **Untouched:** terminal statuses (Signed, Vetoed, Failed, Chaptered, Passed Chamber) and any bill from a session still active/future in `KY_SESSIONS`. **Depends on** the 2026 RS `sineDie` milestone populated 2026-06-09 (§ 2026-06-09).

---

## 2026-06-11 — District-map hover UX (PRs #86/#87)

Replaced the non-interactive full-card popup on `/members/map` with a lighter-weight hover model. (#86 shipped the change; #87 refined it — same title.)

- **Chromeless hover chip + sidebar preview.** Hovering a district shows a lightweight chip tooltip and previews that district's member(s) in the sidebar, rather than overlaying a full member card on the map that the pointer couldn't interact with.
- **Selected-fill tint + smoother transitions** for clearer "which district am I on" feedback. Continues the 2026-06-01 map-affordance line (real `<label>` on the address input, empty vs no-district states).

---

## 2026-06-12 — Committee record merge (seed-code vs LRC full-label duplicates) (PR #89)

> **✅ Re-landed on `main` 2026-06-13 (PR #90).** PR #89 was originally merged into the **`fix/design-a11y-pass-2026-06-12` branch (PR #88), not `main`** — and #88 had already squash-merged to main by then, so #89's code never reached `main`. Re-landed by lifting the seven code files (migration **030** `ky_committees.aliases`, `scripts/merge-duplicate-committees.ts`, `scripts/diagnose-committee-duplicates.ts`, the `audit:accuracy` checkCommittees near-dupe guard, `src/lib/ky-committee-data.ts` alias lookup + `/committees/[slug]` 308-redirect, `package.json` scripts) onto `main`; typecheck + eslint clean. The **data** change was already applied to primary 2026-06-12 (below) and migration 030 is idempotent (`ADD COLUMN/CREATE INDEX IF NOT EXISTS`), so the re-land needs no DB action.

**Fixes the top finding from the same-day design+a11y audit (§ 2026-06-12 above).** `ky_committees` upserts on `(lrc_rsn, committee_type)`, and the LRC changed the `CommitteeType` URL param on the legislative calendar from short codes (`IJ`, `S` — the values migration 027's seed also used) to full labels (`Interim Joint Committee`, `Statutory Committee`). Every interim/statutory committee then got a second row on the next sync: **14 confirmed pairs** (not the 2 suspected during the audit), each sharing an `lrc_rsn` with data split across the rows — old row held the PDF-backfilled future meetings and any follows; new row received current calendar scrapes and materials copies.

- **Survivor rule: the row current LRC syncs target** (full-label row) — merging the other direction would let the next sync recreate the duplicate.
- **Meeting collision matching is date-only, deliberately** — loser PDF-backfill time strings ("11:00 ET") vs survivor calendar form ("11:00 am ET / 10:00 am CT, Annex Room 154") are the same meeting; `(date, time_and_location)` equality would double-list and later fire false `meeting_cancelled` digests (one had already fired for the loser's 2026-06-02 education meeting).
- **Aliases over hard 404s (migration 030).** `ky_committees.aliases TEXT[]` + GIN; merge appends the loser slug; `/committees/[slug]` falls back to alias lookup + `permanentRedirect` (308) so old bookmarks keep working.
- **Idempotent + auditable.** `merge:duplicate-committees` is dry-run by default (`--live` to write, `--pair=loser:survivor` overrides; auto mode only merges clean same-rsn short/full splits); live runs write a JSON change report under `reports/`. Re-run: "No mergeable pairs found."
- **Applied to primary 2026-06-12:** 14 pairs, 244 actions; `ky_committees` **69 → 55 rows**; the one real follower's 3 follows moved with per-user dedupe; no loser-slug refs in `committee_memberships`. Verified: canonical admin-regs page shows members *and* the Jul 8 meeting; alias slug 308s to it.
- **Regression guard:** `audit:accuracy` checkCommittees warns when two rows share an `lrc_rsn` or normalized (depluralized) name, **before** the calendar fetch (fires even when LRC is down). *(Re-landed on main with PR #90.)*

**Revisit if:** LRC changes the `CommitteeType` param again (the weekly warn catches it); a committee genuinely meets twice on one date during a merge window (date-only matching would fold them — recheck before merging session-period standing committees); fresh-DB installs re-seed 027's short codes and immediately duplicate (consider updating the 027 seed to full labels for new environments).

---

## 2026-06-18 — LegiScan bill sync timeout resilience + quota hold

**Problem:** `sync-ky-bills-status.yml` failed ~17% of runs over the prior week — all on the first LegiScan call (`getSessionList`), with `timeout of 25000ms exceeded` across three retries. No bill data was fetched; the job exited 1 and posted to `#errors`.

**Root cause:** transient LegiScan API latency, not quota exhaustion or a logic bug. Each GH Actions run starts with a cold client (no in-process cache), so a slow `getSessionList` had no fallback.

### Fixes (`src/lib/ky-legiscan-client.ts`, `src/lib/legiscan-quota.ts`, `src/lib/ky-sync-pipeline.ts`, `.github/workflows/sync-ky-bills-status.yml`)

- **Longer timeout + more retries:** axios timeout **25s → 60s**; retries **3 → 5** with exponential backoff on timeouts (2s, 4s, 8s, 16s).
- **Session list cache:** successful `getSessionList` responses persist to `ky_sync_state` key `legiscan_ky_sessions` (7-day TTL). On API failure, `fetchSessions()` falls back to the cached list and logs a warning; hard-fails only when the API fails and no cache exists (fresh DB).
- **Sync quota hold:** `checkLegiscanQuotaForSync()` skips LegiScan calls when monthly usage ≥ `LEGISCAN_SYNC_QUOTA_STOP_PCT` (default **95**, falls back to `ACCURACY_LEGISCAN_QUOTA_STOP_PCT`). Returns `status: 'skipped'` (exit 0) — same threshold policy as the weekly accuracy audit.
- **Workflow retry:** one automatic retry after **120s** when the first sync step fails (operational failure only; successful no-op and quota-skip runs do not retry).

### Documentation corrections

- Hash-gated cron paths **do** call `getBill` for changed/new bills; `skipBillSponsorDetails` only omits sponsor JSON on upsert. Updated workflow header, `/api/sync` route comment, and § 2026-06-07 cron landscape above.

**Trade-off:** retry on timeout adds up to 5 extra `getSessionList` attempts per failed run before cache fallback; the session cache and quota hold prevent runaway usage. Monthly quota visibility remains via existing Slack digest lines (`LegiScan quota` in sync notifications).

## 2026-06-16

**Notification + analytics hygiene pass.**

- **Dead Slack lib removed.** Deleted `src/lib/slack.ts` (Block-Kit `sendErrorAlert`/`sendSyncNotification`/`sendDeploymentNotification`/`sendAlert`/`sendSlackMessage`) — zero importers; superseded by `src/lib/slack-webhook.ts`. It used a divergent env-var convention (`SLACK_WEBHOOK_ALERTS/SYNC`) that muddied the channel model. Active Slack plumbing is `slack-webhook.ts` only (channels: `SLACK_WEBHOOK_STATUS_REPORTS` / `ERRORS` / `SUPPORT`, legacy aliases `SYNC`/`ALERTS`/`URL` still honored as fallbacks — **kept** for now). **Legacy aliases not dropped this pass** (would require migrating Vercel + GitHub secrets to canonical names first).
- **CI failure double-post fixed.** GitHub Actions sync/verify/audit scripts post a rich `#errors` message and then `exit 1`, which tripped each workflow's generic "notify on workflow failure" step → a second `#errors` post. New shared helper `markSlackErrorNotified()` (`slack-webhook.ts`) drops a `.slack-notified` sentinel (only when `GITHUB_ACTIONS=true`); each workflow's failure step now `[ -f .slack-notified ]` → skip. The generic step is now a true last-resort net for failures *outside* the script's notify path (setup/`npm ci`/OOM/pre-flight `exit 1`). Wired in `manual-sync.ts` (errors + crash), `verify-legislator-external-links.ts` (failed>0), `accuracy-audit.ts` (operational error only — content findings exit 0). `.slack-notified` gitignored.
- **PostHog preview-deploy exclusion.** `vercel.json` forces `NODE_ENV=production` for *all* deploys, so preview/branch builds were sending events into the production PostHog project. `next.config.ts` now exposes `NEXT_PUBLIC_VERCEL_ENV` (from Vercel's build-time `VERCEL_ENV`); `instrumentation-client.ts` skips PostHog init when it's `"preview"`. No dashboard change needed. **Internal-user / bot / IP filtering is PostHog-UI-only** — documented in [docs/analytics-internal-traffic.md](./docs/analytics-internal-traffic.md) (relies on `identifyUser` passing `email`; signed-out internal browsing needs host/IP filters). PostHog→Slack Action subscriptions live in the PostHog UI, not the repo.

**Revisit if:** migrating Slack secrets to canonical names (then strip `SLACK_WEBHOOK_SYNC/ALERTS/URL` fallbacks from `slack-webhook.ts`, the 4 workflows, and `env-template.txt`); a script that posts its own `#errors` message is added without calling `markSlackErrorNotified()` (it will double-post in CI).

### 2026-06-16 (cont.) — new-user alert + PostHog Slack consolidation

- **New-user Slack alert moved server-side.** Added `notifyNewUserSlack()` (`src/lib/slack-webhook.ts`, masks email) called from `src/app/api/me/welcome-email/route.tsx` on the committed-stamp success path → fires exactly once per *verified* user to `#status-reports`. Reliable vs the client-side `user_registered` PostHog event (ad-blockable).
- **PostHog Slack wiring consolidated (done in PostHog UI, project #450281, channel #subscriptions / C094NBMCU3U).** Signups were pinging `#subscriptions` twice (two destinations both matched `user_registered`). Resolution: removed the `user_registered` matcher from destination "Slack #subscriptions — user actions" (kept `preferences_saved` + `account_deleted`), and disabled the generic "Slack" destination (its sole matcher was `user_registered`; removing it would have made it fire on all events, so the whole destination was paused). Net: PostHog no longer pages Slack on signup; the server-side alert is the single source.
- **Bill follow/unfollow notification disabled.** It was a *scheduled daily Slack digest* — subscription "Bill Follows/Unfollows Daily Slack Report" on insight `Tcdx6K8J` (09:00 ET → #subscriptions), NOT a per-event ping. Disabled (not deleted); `bill_followed`/`bill_unfollowed` events still collected for analytics.
- **Internal/test filter left OFF** on the Slack destinations per owner. Stale name on the "user actions" destination still reads "(registered/preferences/deleted)" — cosmetic.

**Revisit if:** wanting signup alerts on *registration* (not just verification) — the server-side alert fires post-verification; re-enabling a PostHog `user_registered` destination would cover unverified signups too (accept the duplicate or move both to one channel). PostHog event→Slack topology is documented in memory `project_posthog_notifications`.
## 2026-06-13 — Committee material link-status (404 detection persisted)

Open follow-up from § 2026-06-09 / § 2026-06-11 (committee materials notes). LRC document URLs go dead after a session ends; we link out (no file hosting), so a stored link that now 404s shows the user a broken link. The accuracy audit *already* probed a rotating sample and flagged 404s — but the result was ephemeral (a weekly finding), never surfaced to users. This persists it.

- **Schema (migration 031, idempotent).** `ky_committee_materials.link_status TEXT CHECK (link_status IN ('ok','dead'))` + `link_checked_at TIMESTAMPTZ`. NULL = never probed.
- **Only definitive outcomes are recorded.** `classifyLinkStatus`: 404 → `dead`, 2xx/3xx → `ok`, everything else (timeout, 403/5xx, status 0) → `null` = leave the stored value untouched. A transient blip or a bot-block never flips a good link to dead. The probe persists; the audit *findings* still warn on any non-2xx (unchanged).
- **Shared probe lib.** `src/lib/ky-committee-material-link-probe.ts` extracts `probeUrl` (HEAD→Range-GET fallback, one retry) + `mapWithConcurrency` from the audit checker so both the audit and the backfill script use one implementation.
- **Two writers.** (1) The accuracy-audit materials checker persists `link_status` for the ~`ACCURACY_LINK_SAMPLE/2` material rows it probes when `ACCURACY_PROBE_LINKS=true` — keeps it fresh weekly. (2) `npm run probe:committee-links` (`:dry` to probe-without-writing) is the full-coverage / backfill tool and a cron candidate — `--only-unchecked`, `--limit=N`, `--committee=<slug>`, `--concurrency=N`; orders by `link_checked_at` nulls-first so capped runs rotate coverage.
- **UI.** Committee detail flags a `dead` material as line-through title + a non-interactive "Link unavailable" chip (pointing at the LRC profile via the existing section caveat) instead of rendering a link to a 404. `ok`/unchecked links render normally.
- **⚠️ Deploy ordering.** The materials read query now selects `link_status`, so **migration 031 must be applied to primary before this code deploys** — otherwise the select errors and the materials section renders empty. After applying, run `npm run probe:committee-links` once to backfill `link_status`.

**Revisit if:** LRC starts returning 403/anti-bot on document HEADs at scale (then `dead` coverage stalls — consider treating a stable 403 streak as dead); or if we want a Vercel cron for `probe:committee-links` rather than relying on audit-sample rotation + manual backfill.

---

## 2026-06-21 — SEO + GEO discoverability pass (branch `seo-geo-optimization`)

First pass at making `kyvky.com` indexable by search engines and citable by generative engines. Audit surfaced: sitemap covered only ~9 static paths (no bills/members/committees); zero schema.org JSON-LD anywhere; `og-image.jpg` referenced from the root layout but absent from `/public` (every social share rendered a broken card); a literal `"your-google-verification-code"` placeholder was shipping as the Google Search Console verification meta tag; no `llms.txt`. **Not merged yet** — sitting on `seo-geo-optimization` for review.

- **Dynamic sitemap, capped at 5,000 bills.** `src/lib/sitemap-data.ts` selects `id, updated_at` from `ky_bills` (filtered to the active session via `getCivicDataSessionName()`), all committees (`slug, updated_at`), and active legislators (slug derived via `memberSlug(leg.name)` from the existing slim roster helper). `src/app/sitemap.ts` is now `async` with `revalidate = 3600`. Total URLs jumped **9 → 1,218** on first hit against primary (1,002 bills, 142 members, 63 committees, 11 static). **Why the bill cap:** Google's per-sitemap limit is 50k URLs / 50 MB and we have headroom, but a single uncapped query against `ky_bills` would also pull prior-session rows the active session has already replaced — current-session filter + `order by updated_at desc` + `.limit(5000)` is enough to cover any realistic active session without forcing a multi-sitemap index. **Trade-off:** prior-session bills (e.g. 2025 RS) drop out of the sitemap once the session changes; they remain reachable by URL and crawlable from the bills browse page, but Google has to re-discover them. **Revisit if:** an active session ever exceeds ~3,000 bills (no KY session ever has), or stakeholders want indexing of multi-session archives (then split into per-session sitemap children behind a sitemap-index file).

- **Static paths expanded.** `/about`, `/glossary`, `/privacy`, `/terms` were missing from the sitemap. Added — all four return 200 in dev. `/dashboard`, `/browse`, `/admin`, `/dev/*` stay out (they're already covered by `noIndexMetadata` or robots.ts disallows).

- **Schema.org JSON-LD, built via a tiny `<JsonLd>` server component.** Choosing JSON-LD over Microdata/RDFa because Google's docs explicitly recommend it and it's the only format the major generative engines reliably parse without DOM context. Per-page strategy:
  - **Root layout** (one block, emitted in `<head>`): `Organization` + `WebSite` joined via `@graph` so they cross-reference by `@id`. `WebSite` carries a `SearchAction` that points at `/search?q={search_term_string}` — eligible for the Sitelinks Search Box treatment if Google decides to render it.
  - **Bill detail:** `Legislation` + `BreadcrumbList`. `Legislation` is the most specific schema.org type for a US state bill; populated `legislationIdentifier` (canonicalized to `SJR68`/`HB1` form), `legislationJurisdiction` = AdministrativeArea/Kentucky, `legislationDate` from `introduced_date`, `dateModified` from `last_action_date`, `creator[]` from the bill's sponsors array (mapped to `Person` nodes — handles both string sponsors and `{name}` objects). **Why `legislationLegalForm: "Bill"` for joint resolutions too:** schema.org doesn't enumerate "Joint Resolution" and the simpler bucket reads correctly in SERP previews; the bill_number prefix (`SJR`) already conveys the resolution distinction.
  - **Member detail:** `Person` + `BreadcrumbList`. Includes `jobTitle` from `kyMemberTitleShort()`, `worksFor: GovernmentOrganization { Kentucky General Assembly }`, `memberOf: PoliticalParty` mapped `D → Democratic Party / R → Republican Party / other passthrough`, `sameAs: [ballotpedia]` when present, `image` from the normalized photo URL. **Why Ballotpedia in `sameAs`:** it's the highest-authority cross-reference we have per legislator; Google uses `sameAs` for Knowledge Panel disambiguation.
  - **Committee detail:** `GovernmentOrganization` + `BreadcrumbList`, with `parentOrganization` = KY General Assembly. Standing committees are organizations, not events; meetings are events but live elsewhere on the page and aren't worth schema-ing individually (no Event JSON-LD this pass).
  - **No Event schema this pass.** `/meetings` could host `Event` JSON-LD per meeting, but the Event shape requires `startDate` + `location` + a name, and the meeting time strings are currently free-form (`"11:00 am ET / 10:00 am CT, Annex Room 154"`) without parsed ISO timestamps. Deferred until time parsing lands.
  - **No FAQPage schema on `/glossary` this pass.** Worth doing but Google has narrowed FAQ rich results visibility since 2023 (now mostly limited to authoritative gov/health sites); the structured-data engineering exists in `structured-data.ts` to add it later, and the glossary's 76 terms already form a clean H2/H3 outline that LLM crawlers can read directly. **Revisit if:** Google reopens FAQ surface area, or LLM citation patterns show the glossary being under-cited.

- **OG image: dynamic via Next.js file-based `app/opengraph-image.tsx`, runtime = edge.** Chose this over (a) checking in a static 1200×630 JPG or (b) reusing `ky-capitol-hero.jpg` (only 1024×457 — wrong aspect ratio for social cards). Edge `ImageResponse` renders a branded card (gold KY badge, kyvky.com URL, headline, tagline, sections line) at the canonical 1200×630 PNG; Next auto-injects it into OpenGraph + Twitter metadata, so the explicit `images:` blocks were removed from `layout.tsx`. **Trade-off:** every uncached social-card fetch executes an edge function (cheap, but not zero); a static asset would be one disk read. Worth it because the dynamic path means the card updates automatically with copy/brand changes — no separate Figma → export → check-in dance. **Revisit if:** OG fetches show up as a meaningful share of edge invocations on the Vercel bill, or we want per-page card variants (different cards for bills vs members).

- **GSC verification placeholder removed.** `verification: { google: "your-google-verification-code" }` was shipping a literal `<meta name="google-site-verification" content="your-google-verification-code" />` to production — harmless (verification just fails) but embarrassing. Removed entirely; re-add to `layout.tsx` once we have a real code from Search Console.

- **Per-page `alternates.canonical`.** Added on `/bills/[id]`, `/members/[slug]`, `/committees/[slug]` as a defensive measure against parameter URLs (sort/filter combos, tracking params, future A/B tests). The root layout sets a site-wide canonical via `metadataBase`; detail pages now override with their own absolute path. `openGraph.type` also set per page (`article` for bills/committees, `profile` for members).

- **`llms.txt` for generative engines.** New route handler at `src/app/llms.txt/route.ts` (1-hour `revalidate`, 24-hour SWR cache header). Follows the `llms.txt` proposal: short summary, primary sections with links, data-source attribution (LegiScan / Open States / LRC), citation guidance (link bill numbers to `/bills/{id}`, legislator names to `/members/{slug}`), and crawl policy. **Why dynamic and not a static `/public/llms.txt`:** the body interpolates `publicSiteOrigin()` so preview branches don't claim to be `kyvky.com`. **Trade-off:** the spec is unratified and crawler adoption is inconsistent (Anthropic and a few others honor it; Google does not). Cheap to maintain; large upside if/when adoption broadens.

- **What this PR does *not* touch.** `next/image` adoption is still minimal (4 alt-text sites total across the codebase) — not blocking for indexing, but a follow-up for LCP. No internal-link audit. No `BlogPosting`/`NewsArticle` (we don't have an editorial surface). No GSC verification (waiting on a real code).

**Verification (dev server, against primary data):** `curl http://localhost:3000/sitemap.xml` → 1,218 URLs (200, 223 KB). `/llms.txt` → 200, 2.5 KB text/plain. `/opengraph-image` → 200, 1200×630 PNG, 127 KB. Detail pages parse out the expected JSON-LD types (`['Organization', 'WebSite']` site-wide block + page-specific block). Real SJR68 bill yielded `Legislation` with full sponsor `Person[]` and KY jurisdiction; Senator Julie Raque Adams page yielded `Person` with Senator/Senate District 36/Ballotpedia/Republican Party/KY GA. `tsc --noEmit` and `eslint` clean.

**Revisit if:** GSC arrives (re-add `verification.google` in `layout.tsx`); bill cardinality ever forces a sitemap-index file (split per session); we want meeting `Event` schema (requires ISO time parsing for `time_and_location`); LLM citation traffic shows up in PostHog (signal that `llms.txt` is working and worth expanding).

---

## 2026-06-23 — Audience lens as a distinct axis from subject-area topics

Framing decision, no code changes yet. Driven by two adjacent pieces of user feedback ([FEEDBACK.md #1](./FEEDBACK.md), [#3](./FEEDBACK.md)): Iva Markicevic asked for plain-language per-bill summaries ("what the bill means for Kentuckians"); Katie Greene asked for a "Women & Families" entry point on `/bills` to drive her group to relevant legislation. Both are the same question — *"what does this bill mean for me / the people I care about?"* — from opposite ends (per-bill prose vs cross-bill aggregation).

- **Audience lens is a separate facet from subject area, not a new entry in the existing taxonomy.** The current `KY_TOPICS` (Education, Healthcare, Labor, Transportation, …) are subject areas — what the bill is *about*. An audience lens (Women & Families, Workers, Seniors, Parents, Veterans, Renters, Rural, Disabled, LGBTQ+, Immigrants, Students, Small Business) is *who is affected*. They're orthogonal: a paid-family-leave bill is Labor *and* affects Women & Families *and* affects Workers. Cramming both into the single `ky_bills.topics TEXT[]` would work mechanically (it's just an array) but conflates two ideas and erodes the meaning of "topic." **Trade-off:** the current taxonomy already has audience lenses smuggled in inconsistently (Veterans Affairs is an audience; Higher Education straddles); this decision means accepting that inconsistency for now rather than reclassifying. **Revisit if:** we ever do a taxonomy cleanup pass — Veterans Affairs / Higher Education should probably move to the audience axis at that point.

- **This reverses the "defer topic expansion" stance from [§ 2026-05-10](#2026-05-10).** That call was about adding more *subject areas*; the audience axis didn't exist as a concept yet. Adding "Women & Families" as a topic was the obvious move when Katie Greene asked, but it would have baked the conflation in. Better to recognize the axis now.

- **Three candidate architectures considered:**
  - **(A) Two-axis taxonomy** — add an `audiences TEXT[]` column on `ky_bills`, mirror the classifier (keyword + LegiScan-subject + AI fallback), add a second facet to `/bills`, extend the follow/digest plumbing. Clean and consistent but a real lift (schema + classifier + UI + follow plumbing), and we'd be building it on a hunch.
  - **(B) Curated landing pages** — `/lenses/women-and-families` is hand-built: saved query over existing topics + manually-pinned bills + editorial copy. Zero schema change. Doesn't scale beyond a handful of lenses; no follow/digest integration; quality is editorial, not algorithmic.
  - **(C) Structured "impact" field per bill** — each bill gets a plain-English summary plus structured fields (`affects: []`, `key_change`, `cost_to_kentuckians`). Audience lenses become automatic queries over `affects`. Same investment unlocks Iva's per-bill summaries, lens pages, better digest copy, social-share cards, and search. Large build — LLM generation + editorial review pipeline + UI surfaces.

- **Sequencing: B → C, with A deferred indefinitely.** Ship one curated lens (Women & Families) first to validate that audience entry points actually drive traffic and sharing; this is the cheapest way to answer "do users want this?" If it sticks, expand to 2–3 more curated lenses, then invest in C (structured impact field) as the durable architecture. C subsumes A — once `affects` is a structured field, audience lenses are queries, no separate column needed. **Why not jump straight to A:** we don't yet know that audience lenses are a sustained user need vs. a one-time ask from one group chat; B costs ~1 day of editorial work per lens and is reversible; A costs weeks and is forward-only. **Why not jump straight to C:** scope and risk — LLM-generated civic content needs an editorial review loop we haven't designed (mis-summaries in a legislative context erode the trust the digest decisions in [§ 2026-05-10](#2026-05-10) were built to protect).

- **Interaction with [§ 2026-05-10](#2026-05-10) "no AI summaries in v1":** that decision was scoped to *email digests* — the trust argument doesn't automatically transfer to on-site bill view, where users can read the source bill alongside the summary and corrections are easy. C will need its own decision entry on AI vs. human authorship, review cadence, and how to surface uncertainty (e.g. "auto-generated, verify against bill text" label). Not deciding that today.

- **What this means for the open feedback items:**
  - [#3] (Women & Families) is now a curated-lens build, not a taxonomy edit. Smaller and faster than the original plan.
  - [#1] (plain-English summaries) stays open as the destination; pre-work is the lens-page experiment.
  - The `KY_TOPICS` constant is **not** edited as a result of #3 — that was the immediate-but-wrong move.

**Revisit if:** the first curated lens fails to drive traffic / sharing (pull back from the audience-lens direction entirely); we get audience-lens asks from 3+ unrelated user groups (accelerate to C); or we decide to do a taxonomy cleanup that moves Veterans Affairs / Higher Education out of `KY_TOPICS` (then re-evaluate whether A becomes worth it as a forcing function).

---

## 2026-06-23 — Health check findings

Routine automated health check against GitHub Actions and Vercel.

**GitHub Actions status (all workflows, trailing 7 days):**
- Sync KY bill statuses: ✅ 14/14 runs success — last run 2026-06-23 09:49 UTC
- Sync LRC committee calendar: ✅ All recent runs success — last run 2026-06-22 20:48 UTC
- Legislator links weekly: ✅ Success — 2026-06-22 16:50 UTC (correct Monday cadence)
- Slack repo events: ✅ Success — 2026-06-22 01:17 UTC
- Content accuracy audit: ⚠️ **Cancelled** — 2026-06-21 10:23 UTC (run #27901338397)

**Accuracy audit timeout — root cause and fix:**
The Sunday audit (`accuracy-audit.yml`) has `timeout-minutes: 30`. The job started at 10:23:48 UTC and was killed at 10:53:26 UTC — exactly 30 minutes. Step 5 "Run content accuracy audit" was the step that timed out; steps 1–4 (checkout, setup-node, npm ci) all succeeded. The Slack notify step uses `if: failure()`, which evaluates to `false` when a job is cancelled (timeout kills produce conclusion=`cancelled`, not `failure`) — so **no Slack alert fired**. The audit ran 3 hours after the scheduled 07:00 UTC cron time, which is consistent with GitHub Actions queuing delay on a busy Sunday morning; the delay itself is not the issue.

**Decision: fix the Slack notify condition.** Change `if: failure()` → `if: cancelled() || failure()` in `.github/workflows/accuracy-audit.yml` so both hard failures and timeout-cancellations post to `#errors`. This is a one-line change, low risk.

**Decision: audit timeout budget.** The 30-minute cap was originally conservative. If the audit regularly takes >25 minutes (LegiScan + OpenStates API calls + LLM pass are the slowest steps), consider bumping to `timeout-minutes: 45`. Do not raise blindly — check the next two successful runs' actual durations first. If the audit consistently finishes in <20 min the timeout is fine and the 2026-06-21 run was an outlier (slow external API day).

**Vercel observability gap:**
`mcp__Vercel__list_projects` returned an empty array for team `katies-projects-4f5ab601`. Direct project-slug lookups (`know-your-vote-kentucky`, `kyvky`) returned 404. This means Vercel runtime logs and cron invocation records for the four daily Vercel crons (digest 11:00, committee materials 13:30, enrollment actions 14:45, health-check 14:00 UTC) could not be pulled programmatically this session. **Not a production issue** — a monitoring access issue. Check the Vercel dashboard at vercel.com/katies-projects-4f5ab601 directly; verify the MCP token scope if automated Vercel observability is needed in future health checks.

**Revisit if:** the accuracy audit times out again next Sunday — that would suggest a structural slowness (e.g. LegiScan rate-limit backoff loop, LLM pass consuming most of the budget) and should be diagnosed via `--no-llm` dry run locally. Vercel MCP access should be confirmed before the next health check.

---

## 2026-06-25 — Spot-check conventions: member display-name truncation

**Known and accepted:** kyvky.com omits middle names from legislator display names (e.g. "Julie Adams" for the official "Julie Raque Adams", "Cassie Armstrong" for "Cassie Chambers Armstrong"). This is intentional display simplification, not a data error. District numbers, chamber assignments, and party affiliations are the authoritative identity fields. **Do not flag middle-name omissions as discrepancies in future spot-checks or accuracy audits.**

**Spot-check output format:** Report results as a single concise table — one row per check, columns: Check | Result | Notes/Action. Result is PASS / FAIL / UNABLE TO VERIFY. Notes should be one line; flag any required action inline. No prose sections unless a finding is complex enough to warrant it.

---

## 2026-07-17 — Bill status mapper: became-law detection grounded in KY law (line-item vetoes + chapter-citation variants)

**Bug:** `mapLegiScanBillStatus` treated the literal substring `"acts ch"` as the only became-law
signal. Two consequences, both surfacing bills that became law as `Vetoed`:
- KY records the chapter number on an earlier history action ("line items vetoed (Acts Ch. 202)")
  while the final `last_action` is a bare "delivered to Secretary of State" — the chapter number
  was invisible, so the `statusCode === 5` fallback (LegiScan codes line-item AND full vetoes as 5)
  returned `Vetoed`. Spotted in the 2026-07-17 accuracy spot-check: SB197 2026RS showed "Vetoed"
  despite being enacted as Acts Ch. 202.
- The `"acts ch"` substring does not match KY's older comma citation `"Acts, ch. 194"` nor the
  chapter-less form `"line items vetoed"`, so the *same class* of bug persisted on 7 more bills.

**KY law (Ky. Const. §88):** a line-item veto applies only to appropriations bills and strikes only
the disapproved items — **the rest of the bill becomes law** and is published in the Kentucky Acts
with a chapter number. A veto is overridden by a **simple majority** of each chamber (KY is unusual)
and the bill then becomes law. So the *only* outcome that does NOT become law is a **full veto that
is never overridden**; everything else (signed, unsigned-after-10-days, overridden, line-item
vetoed) is enacted. The mapper must key off these legal facts, not chapter-string formatting.

**Fix (`map-legiscan-bill-status.ts`):**
- `ACTS_CHAPTER_RE = /acts\s*,?\s*ch/` matches every KY punctuation variant ("Acts Ch. 202",
  "Acts, ch. 194", "Acts Chapter 1"), checked on `last_action` AND every history entry.
- New `legiscanActionIndicatesLineItemVeto` — a line-item veto is itself a became-law → `Chaptered`
  signal, even when no chapter number is recorded anywhere. Precedence unchanged: override → signed →
  became-law (chapter or line-item) → SoS-disambiguation → full-veto/`Vetoed`.
- 22 regression cases pass (`npm run verify:bill-status`), incl. comma-form and chapter-less
  line-item cases and a full-veto guard.

**Sync call-site hardening:** the mapper is only as good as the history handed to it. Patched the two
paths that *had* history but dropped it — `ky-legiscan-dataset-import.ts` (full dataset re-import)
and `scripts/refresh-bill-status-from-legiscan.ts` (drift tool) — to pass it, so a re-import/drift
run no longer reverts history-only corrections (override, chapter-less line-item). The two
`getMasterList` summary paths in `ky-sync-pipeline.ts` have no history by construction and continue
to rely on the change-hash detail sync + backfill as the documented backstop.

**Accuracy audit:** no change needed — `accuracy-audit/checkers/bills.ts` imports the same mapper and
already passes history, so `expectedStatus` tracks the fix automatically once rows are backfilled.
(It samples rather than full-scans and needs LegiScan detail/history to see these signals.)

**Data backfill (applied 2026-07-17 via Supabase against `pmpadtydauuqysnxekno`):** 39 rows corrected
across all sessions — 10 mislabeled `Vetoed` bills that actually became law (9 → `Chaptered`:
HB1/HB3 2010SS, HB13 2017, HB10/HB129/HB303/HB304/HB306 2016, HB193 2021; 1 → `Veto Override`:
HB225 2016), plus 29 budget bills relabeled `Chaptered → Veto Override` (their vetoes were overridden;
override is the more precise became-law label). SB197 2026RS itself was already `Chaptered` in the DB
(a re-sync had updated its `last_action` to carry the chapter number before this work). The one-time
backfill is required because change-hash sync skips terminal bills whose hash never changes again.

---

## 2026-06-26 — LegiScan quota guard moved into the client + edge-triggered Slack alerts

Branch `feat/legiscan-quota-guard-and-slack-dedupe` (commit `e32133c`, not merged). Triggered by Slack flag triage: `#errors` was getting `*LegiScan quota threshold (90%+)*` every sync tick (19 posts in 48h drifting 94.3% → 97.1%) and `#status-reports` was re-posting `bills: skipped — LegiScan quota XX% (>= 95% sync hold)` every hourly bills cron — both level-triggered alerts with no edge dedupe. Underneath the noise, monthly quota was still climbing ~840 calls in 48h *while bills sync was on hold the entire window*, so something else was leaking.

### Why the level-triggered alerts existed

`maybeAlertLegiscanQuotaHigh()` in [slack-webhook.ts](src/lib/slack-webhook.ts) was called from `notifySyncSlack` with no state tracking — any tick where `quota.pct >= SLACK_LEGISCAN_QUOTA_ALERT_PCT` re-posted the same message. The `#status-reports` bills heartbeat had the same shape: `vercelBillsHeartbeat = true` for `source=bills` cron unless `SLACK_SYNC_BILLS_DIGEST_ALWAYS=false`, and the `worthDigest` clause counted *any* `r.status === 'skipped' && Boolean(r.error)` as interesting — but the "error" string was the unchanged hold reason, so it tripped on every tick.

### Where the quota leak came from

`checkLegiscanQuotaForSync` was wired *only* into [`syncKyBills`](src/lib/ky-sync-pipeline.ts:758). Every other LegiScan caller bypassed the hold: `syncKyVotes`, `syncKyLegislatorBios`, the accuracy audit, and — biggest in volume — [`getCachedLegiscanBillDetail`](src/lib/ky-bill-legiscan-cache.ts) which fires 1 `getBill` + up to 12 `getRollCall` on every bill-detail cache miss (300s TTL), driven by public traffic. Per-caller wiring is the wrong shape — there's no way to extend it to "all upstream API calls" without missing one. The right shape is a single chokepoint inside the API client.

### Architecture choice — guard at the client, soft-fail upstream

- **Quota check is now inside [`KyLegiScanClient.request()`](src/lib/ky-legiscan-client.ts).** Every method on the client — `fetchBillDetail`, `fetchRollCall`, `fetchVotes`, `fetchPerson`, `fetchSessions`, etc. — automatically respects the hold. Result is cached in-process for 60s (`QUOTA_GUARD_TTL_MS`) so the Supabase read doesn't double request volume.
- **`LegiscanQuotaHoldError` is the signaling channel** ([legiscan-quota.ts](src/lib/legiscan-quota.ts)). `isLegiscanQuotaHoldError(err)` is the public predicate so callers can distinguish quota-hold from real network failures.
- **Public traffic falls back, doesn't crash.** [`getCachedLegiscanBillDetail`](src/lib/ky-bill-legiscan-cache.ts) catches `QuotaHoldError` and returns `null`; bill detail page renders the DB-only payload (`fallbackSubjects` already in place at [ky-bill-detail-server.ts:88](src/lib/ky-bill-detail-server.ts:88)). `unstable_cache` stores the null for the TTL window, so the next ~5 minutes of cache misses don't re-trigger the check.
- **Mid-run quota crossings still record as `status: 'error'`** on `ky_sources`. Acceptable for now; the cleaner shape would be per-sync top-level catches that classify QuotaHoldError as `skipped`. Tagged as a follow-up rather than blocking this PR — the more common case (start-of-run check) already returns `skipped`.

### Why not split the budget (e.g. routine 85% / hard stop 98%)

Originally proposed two thresholds. Single threshold turned out to be enough: every caller now respects the same `LEGISCAN_SYNC_QUOTA_STOP_PCT`, and operators can raise it temporarily via env for one-off runs. Adding a second threshold would mean a second env var and second alert band with no incremental safety. **Revisit if:** we hit a scenario where the accuracy audit needs its own budget independent of routine syncs (today they intentionally share via the `ACCURACY_LEGISCAN_QUOTA_STOP_PCT` fallback in [legiscan-quota.ts:46](src/lib/legiscan-quota.ts:46)).

### Interim gate — `syncKyVotes` + `syncKyLegislatorBios`

Both LegiScan-touching daily crons now short-circuit when `getSessionPhase() === 'interim'` ([ky-sessions.ts:129](src/lib/ky-sessions.ts:129)). KY 2026 RS adjourned sine die 2026-04-15; there are no new roll calls until 2027 RS convenes, and legislator bio fields (Ballotpedia, headshot) don't change session-to-session. **Why a phase check instead of a date range:** the phase API already exists and handles the special cases (veto recess, final days). **Override paths:** per-request `?force=true` on `/api/sync`, or process-wide `KY_SYNC_FORCE_INTERIM=true`. **Note:** `syncKyLegislators` is **not** gated — it uses Open States, not LegiScan, and OS data (committee assignments, contact info) does drift during interim.

### Edge-triggered Slack — band state in `ky_sync_state`

`maybeAlertLegiscanQuotaHigh()` now persists `{ month, band }` under `slack_legiscan_quota_alert_state` and only posts when the band crosses up (90 → 95 → 98 → 100) within a month, or when the month rolls over. Worst case: 4 posts/month. The minimum-band gate (`SLACK_LEGISCAN_QUOTA_ALERT_PCT`, default 90) determines which crossings count as alert-worthy; below that band is always silent. The `#status-reports` bills digest got the same treatment from the opposite direction: `SLACK_SYNC_BILLS_DIGEST_ALWAYS` default flipped to `false`, and skip rows whose error matches `/LegiScan quota/i` no longer count toward `hasNewOrInteresting`.

### Env vars

- `SLACK_LEGISCAN_QUOTA_ALERT_PCT` (default `90`) — minimum band before `#errors` will fire. Existing var; semantics changed from "fire every tick above this" to "fire when crossing into this band or higher."
- `LEGISCAN_SYNC_QUOTA_STOP_PCT` (default `95`) — existing var, now applies to every LegiScan caller via the client.
- `SLACK_SYNC_BILLS_DIGEST_ALWAYS` — **default flipped from `true` to `false`**. Set to `true` on Vercel to restore the previous hourly heartbeat.
- `KY_SYNC_FORCE_INTERIM` (new, optional) — set to `true` to bypass the interim gate process-wide. Leave unset on Vercel.

### Reset step (one-time)

To unstick the band state from the pre-PR firing pattern:
```sql
delete from ky_sync_state where key = 'slack_legiscan_quota_alert_state';
```
Next sync will post one fresh banded alert at the current band, then go quiet until the band increases.

### Deliberate non-goals (deferred follow-ups — handed off via TASKS.md)

- **Persist roll-call data to DB during sync; strip LegiScan from bill-detail render path entirely.** Once shipped, public traffic stops touching LegiScan at all (the guard becomes belt-and-suspenders).
- **Classify mid-run `QuotaHoldError` as `skipped` not `error`** on `ky_sources`. Cosmetic until it actually causes a misleading alert.
- **Dataset Pull API (`getDatasetList` + `getDataset`) as the weekly full-reconcile.** ~2 quota points for the whole session; would replace selective `getBill` calls in the weekly accuracy audit. Worth doing when interim ends and we want a belt-and-suspenders catch-up.

**Revisit if:** we see another quota-leak window where the hold is engaged but quota keeps climbing — the most likely cause is a new code path that imports `getKyLegiScanClient` directly and circumvents the per-method API (unlikely, the client is the chokepoint), or a Vercel cron added after this PR that doesn't pass through the sync API route.

---

## 2026-06-26 — AI plain-language bill descriptions (with embedded impact audiences)

Implements [FEEDBACK #1](./FEEDBACK.md) (Iva Markicevic — plain-language summaries of "what the bill means for Kentuckians") and partially serves [FEEDBACK #3](./FEEDBACK.md) (Katie Greene — audience entry point). Supersedes the standalone **audience-axis classifier** sketched in [§ 2026-06-23](#2026-06-23--audience-lens-as-a-distinct-axis-from-subject-area-topics): per user direction, a separate queryable "who's affected" axis is too hard to get right, so audiences are surfaced as **grounded prose inside the AI summary** instead of a structured `affects[]` field or lens pages. Call this **"C-lite"** — it answers "what does this mean for me?" per-bill without committing to the full structured-impact architecture.

- **Reuse over rebuild — the feature was ~80% scaffolded but dormant.** `ky_bills.ai_summary` (migration 001), `generateBillSummary()` (`src/lib/ky-content-generation.ts`), the `AiGeneratedBlock` render component with its built-in "AI-generated — always verify" disclaimer (`src/components/civic/AiAttribution.tsx`), the bill-detail render path, **and** the weekly faithfulness audit (`reviewSummaries` in `src/lib/accuracy-audit/checkers/llm-review.ts`) all already existed. Nothing populated `ai_summary`, so all of it sat idle. This change wires them together; net-new code is small.

- **Grounding inputs: title + description + topics + LegiScan subjects only. No full-text fetch.** Deliberate — full bill text isn't stored, and fetching it costs LegiScan quota (the thing the rest of this branch guards). Deterministic topic/subject classification runs first and is fed into the prompt as grounding (the prompt now also passes official `legiscan_subjects`). **Trade-off:** summaries of bills with terse descriptions are thinner; accepted, because consistency with the quota-guard stance matters more and the disclaimer + feedback loop catch misses.

- **Audiences are the highest hallucination risk, so they're guarded on three sides.** "Who is affected" is inferential, unlike restating a title. (1) **Prompt guardrails:** name audiences only when clearly inferable from the provided fields, hedge with "may affect," **omit** the clause when unclear, no outside knowledge. (2) **Accuracy check:** `reviewSummaries` now also flags fabricated/overbroad audience claims (still severity-capped to `warn` — advisory, never fails CI, posts to Slack weekly Sundays 07:00 UTC). (3) **Human backstop:** the disclaimer + a frictionless feedback CTA on every summary.

- **Feedback CTA closes the loop into FEEDBACK.md.** `AiGeneratedBlock` gained a `billNumber` prop that renders "See a problem? Tell us" → `mailto:katie@kyvky.com` prefilled with `Feedback on {billNumber} summary`. Reports land in Katie's inbox → triaged into FEEDBACK.md per the workflow established earlier this session. (Email for now; a PostHog survey path can feed the same file later.)

- **Staleness tracking via input hash (migration 034).** Bills get amended, so a summary can go stale. Added `ai_summary_generated_at`, `ai_summary_model`, `ai_summary_input_hash` to `ky_bills`. The hash covers title + description + sorted topics + sorted subject names; the backfill regenerates **only** when that changes — the summary analog of the topics-reclassify change-detection. Also records which model wrote each summary (provenance + future model migrations).

- **Generation is a decoupled backfill, not part of sync.** `scripts/backfill-bill-summaries.ts` (`npm run backfill:bill-summaries[:dry]`) mirrors `reclassify-bill-topics.ts`: paginate the **active session** by default (flags to widen / `--only-missing` / `--limit` / `--session=`), bounded concurrency (4), skip-unchanged, idempotent. **Why not in the LegiScan sync path:** keeps AI latency/cost out of the quota- and timeout-sensitive sync (this branch's whole theme). Cost is Anthropic tokens only (~256 output tok/bill), zero LegiScan quota. A cron to auto-summarize new/changed bills is a deliberate **follow-up**, not shipped here.

- **Preserves [§ 2026-05-10](#2026-05-10) "no AI summaries in v1" — which was digest-scoped.** That trust argument was about *email digests*; it doesn't transfer to the on-site bill page where the user reads the source alongside the summary and can report problems. `ai_summary` stays **on-site only** and must NOT be added to digest emails — the `/about` page still correctly promises "no AI-generated summaries in digest emails."

**Revisit if:** the weekly audit starts surfacing a cluster of audience-overclaim `warn`s (tighten the prompt or drop the audience clause); feedback volume justifies promoting audiences to a structured `affects[]` field + cross-bill lens pages (the deferred FEEDBACK #3 proper); or summary backfill cost/latency warrants a scheduled cron instead of manual runs.

---

## 2026-06-26 — Bill detail rendered entirely from the DB (no live LegiScan on the read path)

Production incident + durable fix. The LegiScan quota guard ([§ 2026-06-26 — LegiScan quota guard](#2026-06-26--legiscan-quota-guard-moved-into-the-client--edge-triggered-slack-alerts)) makes `getCachedLegiscanBillDetail` return null once monthly usage crosses the 95% hold threshold. Usage hit ~97%, the hold engaged, and **every bill-detail page rendered with empty sponsors, roll calls, and steps** — because those were built only from the live `getBill` + `getRollCall` calls, and the null-fallback hardcoded empty arrays. Hotfix [PR #104](https://github.com/ktoepp/know-your-vote-kentucky/pull/104) restored sponsors + a synthesized step timeline from the DB; this entry covers the full follow-up (the [§ 2026-06-26 quota-guard](#2026-06-26--legiscan-quota-guard-moved-into-the-client--edge-triggered-slack-alerts) deferred item #1): make the read path 100% DB-sourced so it never spends LegiScan quota again.

- **The read path now makes zero LegiScan calls.** Everything the bill page renders is persisted during sync and read from the DB: subjects (`ky_bills.legiscan_subjects`), sponsors (`ky_bills.sponsors`), roll calls (`ky_votes`), action history + bill-text versions (`ky_bills.legiscan_history` / `legiscan_texts`). `committee` isn't rendered, so it's dropped. `getCachedLegiscanBillDetail` and `enrichVotes` are deleted; `ky-bill-legiscan-cache.ts` is gone. **Verified:** a clean dev server renders HB2/HB314 roll calls + sponsors + history with no `Fetching bill detail` log, under the live 97% hold.

- **Roll calls from `ky_votes`, not `getRollCall` (Phase 1).** This was the biggest sink — the read path issued up to 12 `getRollCall` calls per bill on each cache miss (`MAX_BILL_ROLL_CALL_ENRICH = 12`), scaling quota with page traffic. `ky_votes` already stored the tallies the UI shows (yea/nay, roll_call_id, date) for 463 bills, so this was a pure read-side switch. **Accuracy gap closed:** `ky_votes` never stored LegiScan's `nv` (not-voting) — only `absent` — so migration **035** adds `ky_votes.nv_count` and `syncKyVotes` now persists `vote.nv`. Existing rows stay NULL; the UI hides the NV chip until a re-sync fills it, so Yea/Nay stay correct meanwhile. **Trade-off:** for the (currently rare, quota-held) case where a live call would have succeeded, we drop the live NV until the row is re-synced — acceptable vs. the alternative of an empty votes section.

- **History + texts persisted as JSONB on `ky_bills` (Phase 2), mirroring `sponsors`.** Migration **036** adds `legiscan_history` + `legiscan_texts`; `syncKyBills` writes them via `legiscanHistoryTextColumnsFromDetail()` at all three detail-fetch sites — same cadence as sponsors, only when present so a detail-less sync never clobbers them. **Why JSONB columns, not new tables:** the bill page renders these as opaque ordered lists (no per-row querying — digest events already live in `ky_bill_status_history`), so a column matches the existing `sponsors` pattern with no joins, seq management, or dedupe indexes.

- **Graceful, self-healing degradation while the new columns populate.** `legiscan_history` / `legiscan_texts` are NULL for every existing row until its next detail sync — and sync is itself quota-held until the **2026-07-01** reset (a backfill would need `getBill` per bill, which is exactly the quota we're protecting). Until then the page falls back to the synthesized two-anchor timeline (Introduced + latest action) and the stored `bill_text_url`. This is identical to the page's current behavior under the hold, so nothing regresses; full history/texts return as bills re-sync. **Backfill timing:** running one *during* the June hold would defeat the quota protection, so it's deferred to **after** the 2026-07-01 reset, when there's fresh headroom. A quota-aware `scripts/backfill-bill-history-texts.ts` (`npm run backfill:bill-history`, added in PR #106) populates the columns via one `getBill` per missing bill and stops cleanly if the hold re-engages; a one-time scheduled task fires it on **2026-07-02** to verify + run it.

- **`fetchRollCall` is kept on the client** — the weekly accuracy audit (`checkers/votes.ts`) still uses it to diff stored tallies against LegiScan. Only the bill-page enrichment was removed.

**Deploy ordering:** migrations **035** + **036** are applied to primary (2026-06-26) and are additive/idempotent, so they can land before or after the code. The code is safe against NULL columns (fallbacks), so there is no strict ordering requirement.

**Revisit if:** post-reset syncs don't populate `legiscan_history` for a meaningful share of bills (then a one-time, quota-budgeted `getBill` backfill is warranted once headroom exists); or we want richer roll-call detail (per-member breakdown is already stored in `ky_votes.roll_call` JSONB but not yet rendered).

---

## 2026-06-27 — Mid-run LegiScan quota-hold classified as `skipped`; accuracy-audit timeout raised

Two small reliability fixes from the [§ 2026-06-26 quota-guard](#2026-06-26--legiscan-quota-guard-moved-into-the-client--edge-triggered-slack-alerts) deferred item #2 and the [§ 2026-06-23 health-check](#2026-06-23--health-check-findings) ops note.

- **Mid-run `LegiscanQuotaHoldError` now records `skipped`, not `error`.** The start-of-run `checkLegiscanQuotaForSync` in `syncKyBills` already returns `skipped`, but if monthly quota crosses the hold threshold *mid-sync* (long hash-gated runs, catch-up syncs) the `LegiscanQuotaHoldError` thrown by `KyLegiScanClient.request()` surfaced as a `status: 'error'` on `ky_sources` — a misleading red on `/admin/sync-status`. Fix: a shared `quotaHoldSkipResult()` helper, wired into the top-level catch of the three LegiScan-primary syncs (`syncKyBills`, `syncKyVotes`, `syncKyLegislatorBios`); it records `success` + the hold reason on `ky_sources` (mirroring the start-of-run guard) and returns `skipped`. Since `hasErrors` keys off `status === 'error'`, a quota-hold skip no longer trips the `#errors` Slack path either.
  - **Subtlety — inner per-item catches were swallowing the hold.** In the hash-gated bill path and the per-bill/per-legislator loops, the detail-fetch `try/catch` logged-and-continued on *any* error, so the quota hold never reached the top-level catch — the run would spin through every remaining item (each a cheap pre-HTTP throw, since the client short-circuits a hold before fetching) and finish as a misleading partial `success`. Each such inner catch now re-throws `LegiscanQuotaHoldError` (`if (isLegiscanQuotaHoldError(err)) throw err;`) so it propagates.
  - **`syncKyLegislators` deliberately untouched.** Its data is Open States; LegiScan is only a non-fatal `people_id` reconcile already wrapped in its own try/catch — a hold there should not flip the whole run.
  - **`ky_sources` status stays `success` (not a new `skipped` enum) for a hold.** `KYSource['status']` is `'success' | 'error' | 'running' | null`; the start-of-run guard already uses `success` + a descriptive `error_message` for skips, so the mid-run path matches that established pattern rather than widening the type.

- **Accuracy-audit `timeout-minutes` 30 → 45; Slack alert distinguishes a timeout from a failure.** The 2026-06-21 run was cancelled at the 30-min ceiling. The `if: cancelled() || failure()` notify condition was already fixed in `c39f1aa` (2026-06-23) — so the only remaining gaps were (1) the ceiling itself (raised to 45; the audit is weekly, headroom is cheap, a genuine hang still surfaces via the cancelled() notify) and (2) the alert text, which now branches on `job.status` so a `cancelled` (timeout) reads differently from a hard `failure`, pointing the operator at the right cause.

---

## 2026-06-27 — Auth-page a11y: titles, password rules, reveal toggle

First slice of the open "Minor a11y polish" item from the [§ 2026-06-12 design + a11y pass](#2026-06-12--design--a11y-pass-never-reviewed-surfaces). Auth surfaces (signed-out) were never given a dedicated a11y pass; three WCAG gaps closed.

- **Distinct document `<title>` per auth route (2.4.2 Page Titled).** Every auth page inherited the root `'Know Your Vote Kentucky'` title because the forms are `'use client'` components, which cannot export `metadata`. Rather than refactor each form into a server wrapper (moving live session logic), each route gets a tiny **server `layout.tsx` that exports only `metadata.title`** and renders `{children}` — Log in / Create account / Forgot password / Reset password / Email verification / Log out. **Why a layout, not a server page wrapper:** zero churn to the working client forms, uniform across all six routes, and metadata from a nested layout merges/overrides the parent title cleanly.
- **Password rules stated up front (3.3.2 Labels or Instructions).** Reset already enforced an 8-char minimum on submit but never told the user; register relied entirely on a post-submit Supabase error with vague helper copy. Both now show "At least 8 characters. Use one you do not reuse elsewhere." before submit, and register gained a matching **client-side length check** so the rule is enforced consistently with reset (8 is the canonical minimum already used by reset).
- **Show/hide reveal toggle via a shared `PasswordField` (2.5.5 + 4.1.2).** New `src/components/auth/PasswordField.tsx` wraps MUI `TextField`, manages `type` internally, and renders a reveal `IconButton` in the end adornment — a real focusable button with a state-describing `aria-label` (Show/Hide password) + `aria-pressed`, sized 44×44 by the theme's existing `MuiIconButton` floor (from the 2026-06-01 pass). Wired into login, register, and both reset fields. **Why a component, not per-call-site markup:** the [§ 2026-06-12 systemic lesson](#2026-06-12--design--a11y-pass-never-reviewed-surfaces) — per-call-site a11y fixes don't stick; a shared component is the enforcement point.

**Verified in-browser** on the dev server: titles render per route, the up-front helper copy shows, and the toggle flips the input `type` + swaps its label/`aria-pressed`. tsc + eslint clean.

**Deliberately out of scope (still open under "Minor a11y polish"):** `/search` fallback-chip/jargon/loading copy, committee-detail new-tab announcements, glossary in-page filter + back-to-top, and search relevance — different surfaces, separate PR.

---

## 2026-06-27 — Search/glossary/committee a11y polish

Continuation of the "Minor a11y polish" item ([§ 2026-06-12 design + a11y pass](#2026-06-12--design--a11y-pass-never-reviewed-surfaces)); copy kept deliberately minimal to avoid adding UI noise.

- **`/search` suggestion heading: drop jargon, fix the contradiction.** "Popular LegiScan subjects this session" exposed the internal data-source name (LegiScan) and was inaccurate — the chip row always also includes bill-number examples ("Bill number: 23", "HB 1"), and falls back to generic "Try: …" chips when no subjects load, none of which are "popular subjects." Renamed to **"Suggested searches"** — honest for the full mixed set, no jargon. One-word-level change, no new prose.
- **`/search` result count no longer reads as a hard cap.** The client fetches up to `SEARCH_FETCH_LIMIT = 500` merged hits then slices to it, so a broad query (e.g. "education") rendered a flat "500 results" that looked like a ceiling. Now shows **"500+"** when `totalResults >= SEARCH_FETCH_LIMIT`. Display-only; the fetch cap is unchanged.
- **Committee detail external link announces the new tab.** The inline "official LRC committee profile" link opens with `target="_blank"` but lacked the new-tab announcement that `OfficialSourceLinks` already gives every other outbound link. Added `aria-label="… (opens in a new tab)"` to match (WCAG G201). Icon intentionally omitted — an `OpenInNew` glyph mid-sentence reads as noise; the aria-label is the actual a11y fix.
- **Glossary in-page filter + back-to-top via a new `GlossaryBrowser` client component.** The page stays a server component (keeps its `metadata`); the list moved into `src/components/glossary/GlossaryBrowser.tsx`, which adds a labeled "Filter terms" search over title + definition (live `role="status"` "N of 76 terms" count + a no-match line), hides the section jump-nav while a filter is active (anchors are meaningless mid-filter), and renders a "Back to top" link per section (the page `<h1>` gained `id="glossary-top"`). Verified in-browser: filter narrows correctly, jump-nav toggles, counts update.

**Deliberately deferred:** the `/search` **relevance reorder** (appointment/confirmation resolutions outranking substantive bills) — a behavior-changing ranking tweak to `relevanceScoreForKyBillSearch` that needs real query-data validation, so it's not a low-risk polish item. The loading skeleton's literal "…" chip is left as-is — it's `aria-hidden` and decorative, so not an a11y defect.

---

## 2026-06-27 — /search relevance: demote low-substance resolutions

Closes the deferred `/search` relevance reorder. **Decision framework set by the request: accuracy first, efficiency second**, within the project's transparency value (a civic-records tool should not hide records).

**Problem (reproduced against live data).** On topical queries, appointment/confirmation and ceremonial resolutions outranked substantive bills, because `relevanceScoreForKyBillSearch` rewards title / LegiScan-subject keyword presence with no prior for legislative substance — a "confirming the appointment of … to the Kentucky Council on Postsecondary Education" resolution matches "education" as strongly as an education ACT. Repro: "education" → top results were `SR213`, `SR265`, `SR214` (confirmations) above `HB5`/`HB253`/`SB263`/`HB1`/`SB1`; "agriculture" similar (`SR273`/`SR263`).

**Options weighed.** (A) guarded in-memory demotion; (B) boost substantive bills; (C) hard-filter the resolutions out; (D) persisted `bill_class` column + classifier at sync. Picked **A**. (C) was rejected as it hides real legislative records (transparency). (D) was rejected as overkill — a migration + sync change + backfill for a ranking polish; revisit only if browse/digest need the same class. (B) is less precise than (A) — blanket-boosting bills risks burying genuinely relevant substantive resolutions (task forces, policy JRs).

**Chosen design.** A ranking-policy step in `fetchKyBillsMatchingSearch` (not inside the scorer, which stays a pure relevance measure): subtract `LOW_SUBSTANCE_RESOLUTION_PENALTY` (5000) from rows flagged by `isLowSubstanceResolutionForSearch` — a resolution-type designation (`HR/SR/HJR/SJR/HCR/SCR`) whose title matches `confirming the (re)appointment` or `^A … RESOLUTION (honoring|recognizing|congratulating|commemorating|celebrating|mourning|designating|adjourning|in memory of)`. **Guards** (`shouldPenalizeLowSubstanceResolutions`) suppress the penalty for bill-number (`numericOnlyQuery`) / designation (`HB23`) queries and for queries whose own words signal intent (`appoint|confirm|nominat|honor|recogniz|commemorat|memorial|resolution`), so explicit lookups still surface them.

- **Why demote, not exclude.** Preserves discoverability — searching `SR213`, "confirm appointment", or the board name still returns the resolution; only the topical ordering changes. Accuracy without hiding records.
- **Detection precision.** Validated on all 444 resolutions of the 2026 RS: 66 appointment + 218 ceremonial flagged, 160 substantive (task forces, policy/urging/affirming resolutions) left untouched. LRC title drafting is regular enough that anchored regexes don't catch substantive resolutions.
- **Efficiency.** Pure in-memory, O(n) over rows already fetched — zero schema / sync / LegiScan-quota cost. Same change also precomputes per-row scores into a `Map` once instead of re-scoring inside the O(n log n) sort comparator.

**Verified against live data:** "education"/"agriculture" now lead with substantive bills; the intent guard ("education appointment") still shows confirmations; the designation guard ("SR213") still returns the resolution; "health" keeps its substantive task-force resolutions (`SJR116`, `HCR113/103`) — i.e. not over-demoted. tsc + eslint clean.

**Revisit if:** browse / digest / member-profile surfaces want the same substance prior (then promote the heuristic to a persisted `bill_class` per option D); or the penalty magnitude needs tuning once we have query analytics. **Adjacent, out of scope:** the `ky_bills_plain_search` FTS RPC hit a statement timeout in repro and fell back to `ilike` legs — a separate search-performance item.

---

## 2026-06-28 — Accuracy audit: a LegiScan quota stop is a skip, not an operational error

**Trigger.** The first scheduled accuracy audit after the § 2026-06-27 timeout fix (run [#28318388587](https://github.com/ktoepp/know-your-vote-kentucky/actions/runs/28318388587)) confirmed the timeout is gone — it finished in **2m**, not 30m+ — but it still failed CI (exit 1) and paged `#errors`. The content was clean: `checked=208 ok=188 fail=0 warn=20`. The only "problem" was a start-of-run **LegiScan quota stop** (`bills` / `votes` skipped at 97.2% ≥ the 95% stop), which `scripts/accuracy-audit.ts` folded into `hasOperationalError`.

**Decision.** A quota stop is **not** an operational error. It's the same expected, self-protective skip that § 2026-06-27 reclassified for the sync pipeline (`syncKyBills` / `syncKyVotes` / `syncKyLegislatorBios`) — the audit just hadn't been brought in line. `hasOperationalError` is now `summary.hasOperationalError` alone (a checker actually **crashing** — `result.error` set). The `|| legiscanBlockedReason != null` clause was removed. A quota stop already surfaces in the status digest as a `skipped` domain line ("• bills: skipped — LegiScan quota 97.2% …"), so it loses no visibility; it simply no longer escalates to `#errors` (`escalateToAlerts: false`) and the script exits 0.

- **Why this matters now.** During interim there are no new bills, so the monthly LegiScan quota sits high all month — meaning the audit's start-of-run guard trips **every Sunday**. Under the old logic that was a guaranteed weekly false-red on `#errors` for a non-event. The whole thrust of § 2026-06-26 / § 2026-06-27 was that quota holds are expected and should be quiet, not alarming.
- **What still pages.** A genuine operational error — a checker throwing (network, schema drift, an unhandled bug) — still sets `summary.hasOperationalError`, still escalates to `#errors`, and still exits 1. Content `fail` findings continue to report to the status digest without failing CI (unchanged).
- **Scope.** One file (`scripts/accuracy-audit.ts`): the `hasOperationalError` expression, plus the explanatory comment and the header `Exit:` line. No change to the checkers, the report formatter, the Slack helper, or the workflow YAML. tsc + eslint clean.

**Revisit if:** we want a *distinct* low-severity signal for "audit couldn't fully run this week" (e.g. a one-line note to the status digest when LegiScan-backed domains were all skipped) — currently that's inferable from the `skipped` lines. The cleaner long-term fix is task #28 (LegiScan Dataset Pull weekly reconcile), which removes the audit's per-bill `getBill` quota pressure entirely.

---

## 2026-06-28 — AI model-id consolidation + dead `summarize` module removal

**Trigger.** While scoping the deferred "AI-model-id cleanup" follow-up, a grep showed the Anthropic model id hardcoded in six places with **three different values**: `claude-sonnet-4-6` (content-gen, intelligence, accuracy-audit), `claude-sonnet-4-20250514` (topic classifier — an older Sonnet 4 snapshot), and `claude-3-5-sonnet-20241022` (two `summarize.ts` files). The drift meant the topic classifier was silently running a different, older model than every other LLM surface.

**Decision — one canonical constant.** Added `src/lib/anthropic-model.ts`:

```ts
export const KY_DEFAULT_ANTHROPIC_MODEL =
  process.env.ANTHROPIC_MODEL?.trim() || 'claude-sonnet-4-6';
```

All four live call sites now import it: `ky-content-generation` (`KY_CONTENT_MODEL` re-exports it, preserving the value persisted to `ky_bills.ai_summary_model` for provenance), `ky-intelligence`, `ky-topic-classifier`, and the accuracy audit's `buildAuditConfig` (`ACCURACY_LLM_MODEL` still overrides per-run; it now falls back to the shared default instead of its own literal). A model migration is now a one-line edit, or a no-deploy `ANTHROPIC_MODEL` env flip.

- **Topic classifier aligned to 4.6 — a deliberate behavior change.** It was the lone holdout on `claude-sonnet-4-20250514`. Bringing it onto `claude-sonnet-4-6` matches every other surface and is a newer model; topic classification has a keyword fast-path with the LLM only as an ambiguous-item fallback, and outputs are constrained to the fixed `KY_TOPICS` set, so the blast radius is small. Re-running `npm run topics:reclassify` would pick up any shifts, but isn't required — existing tags stand until the next classify pass.
- **Why env-overridable.** The repo has flagged model migration as a recurring concern; a single `ANTHROPIC_MODEL` knob lets an operator test a new model in one environment without a code change. Per-surface knobs (`ACCURACY_LLM_MODEL`) still layer on top for targeted experiments.

**Decision — delete two dead modules.** `src/lib/summarize.ts` and `src/app/lib/summarize.ts` were confirmed **fully unused** (no imports of either module; no references to any of their exported functions — `analyzeCongressionalContent`, `summarizeForYoungVoters`, `summarizeDecisions`, etc.). They're leftovers from the retired generic event-summarizer product (congressional / "young voters" framing, not the KY civic tool) and were the only remaining holders of the stale `claude-3-5-sonnet-20241022` id. Removed both. tsc + eslint clean.

**Revisit if:** a future surface needs a genuinely different model (e.g. a cheaper Haiku tier for high-volume classification) — at that point add a second named constant rather than re-scattering literals.

---

## 2026-06-28 — Auto-summarize new/changed bills, paired with the 6h bills sync

**Trigger.** With active-session summary coverage verified at 100% (1,737/1,737), the remaining gap was *keeping* it at 100% as bills move during session — the deferred "cron to auto-summarize new/changed bills" follow-up. Without it, a new or amended bill would sit with a stale/missing `ai_summary` until the next manual backfill.

**Decision — a step on the existing bills-sync workflow, not a new cron.** Added a `Summarize new/changed bills` step to `.github/workflows/sync-ky-bills-status.yml` (the every-6h hash-gated sync), running `npm run backfill:bill-summaries -- --limit=300` after a clean primary sync.

- **Why pair it with the sync instead of a standalone schedule.** The summary input hash is over title / description / topics / `legiscan_subjects` — exactly the fields the bills sync updates. Running the backfill immediately after the sync means summaries refresh in the same window a bill changes, with no separate schedule to reason about and a shared checkout / `npm ci`. The backfill is hash-gated and idempotent, so when nothing changed it just scans and generates zero (the steady state during interim).
- **Gated on `steps.bills_sync.outcome == 'success'`.** If the primary sync failed (even if the retry step later rescued the job), summaries are skipped this round and picked up on the next 6h run. Keeps the dependency explicit and avoids summarizing against a half-synced state.
- **Advisory, never reds the sync.** `continue-on-error: true` — bill summaries are beta and their faithfulness is already monitored by the weekly accuracy audit's LLM pass; a transient Anthropic hiccup must not fail the bill-status sync or page `#errors`. A missing `ANTHROPIC_API_KEY` cleanly skips the step (the secret is optional on this workflow, unlike the audit).
- **`--limit=300` as the per-run cost cap.** Bounds generations per run so a burst of changes (e.g. a busy session day, or a sitewide `topics:reclassify`) can't fire an unbounded Anthropic batch; overflow is absorbed by the next 6h run. Zero LegiScan quota either way — this path is Anthropic-only, decoupled from the quota-sensitive sync (see § 2026-06-26). New-DB bootstrap or a large catch-up is still an operator's manual `npm run backfill:bill-summaries` (no limit).

**Revisit if:** during a heavy session the 6h cadence lags bill changes noticeably (raise the limit or cadence), or if Anthropic spend needs a hard ceiling (wire the backfill through the existing `anthropic:llm:daily` token bucket the way `/api/intelligence` does — currently the `--limit` cap is the only guard).

---

## 2026-07-03 — Performance pass 1: image pipeline + home-hero SSR (PR pending)

**Trigger.** First dedicated speed pass (branch `perf/speed-optimization`). Baseline Lighthouse on a local production build found two dominant problems the 2026-05-19 server-side caching pass couldn't touch: (1) the SSR HTML for `/` was a `CircularProgress` — `HomePageContent` gated everything behind `useUser().loading`, so the hero (the LCP element) waited for hydrate → Supabase auth → CSS background-image fetch (home mobile: perf 30, LCP 11.4s, TBT 2.3s); (2) `/members` transferred **~31MB**, almost all of it images served at original resolution into small slots.

**Decision — serve every legislator image through `next/image`; server-render the marketing hero.**

- **Portraits were the real 28MB, not district thumbs.** The committed district thumbnails (53MB in `public/geo/district-thumbs`, 2x Mapbox renders at 1200×560 / 1440×840 shown at ~200px / ~480px) were the *suspected* offender, but lazy-loading had capped their per-page cost; the actual weight was hot-linked state portraits — Governor Beshear's official photo is **18.3MB**, one senate headshot 4MB, ~100 more at 100–175KB. Both now go through `next/image`: thumbnails via `fill` + `sizes` in `LegislatorDistrictThumbnail` (a ~78–190KB card thumb now serves ~9KB), portraits via an `Image` child inside MUI `Avatar` in `LegislatorAvatar` (`sizes="88px"` ceiling — the largest avatar token; the 18.3MB portrait serves ~8KB at 256w).
- **Portrait hosts are allowlisted, the tail is not.** `images.remotePatterns` covers `legislature.ky.gov` (577 of ~595 DB photo URLs), `governor.ky.gov`, `www.ag.ky.gov`, and Ballotpedia's S3 bucket; `isOptimizedPortraitUrl` (`ky-member-utils.ts`, kept in sync by comment on both sides) routes only those through the optimizer. The long tail of one-off campaign/news hosts keeps the previous plain `<img>` behavior rather than 400-ing the optimizer. Failure chain: optimizer error → plain `<img>` → MUI initials fallback. The `/api/geo/district-thumbnail` fallback branch also stays a raw `<img>` — it redirects to Mapbox Static Images, which `/_next/image` must not proxy.
- **Hero un-gated from auth (user-approved trade).** `LandingHero` is passed as a server-rendered `marketingHero` prop through the client boundary and renders during auth loading and signed-out; only `LandingHeroReturning` + `LandingPersonalStrip` remain auth-gated. A signed-in visitor sees a brief marketing→returning hero swap (~100–300ms, same background photo). The full-page spinner is gone; below-the-fold sections render immediately for everyone.
- **Quick wins in the same PR:** explicit `revalidate = 60` on `/` (was already implicitly 60s via the `unstable_cache`d bill count — now survives refactors); `Cache-Control: public, s-maxage=60, stale-while-revalidate=300` on `/api/search` success responses (anon client, public data — same policy as `/api/bills/browse`); hero re-encoded 91KB JPG → 28KB webp q75 and preloaded from the head with `fetchPriority=high` (CSS backgrounds are invisible to the preload scanner); unused `dayjs` uninstalled.
- **Investigated and dropped:** `experimental.optimizePackageImports` for MUI/lucide (already in Next 15's default list — adding it is a no-op; don't re-suggest); Tailwind removal (load-bearing — layout shell + form utilities); further `next/dynamic` splits on `BillDetailView` (no heavy imports left).

**Measured (local prod build, Lighthouse 12.8.2):** home desktop 68→**97** (LCP 2.2s→1.1s, TBT 404→13ms); home mobile 30→**53** (TBT 2345→263ms); members desktop transfer **31.2MB→1.2MB**, members mobile LCP 122s→8.1s; bills desktop 89→97 (sponsor avatars were on the browse cards too — transfer 2.8MB→1.2MB).

**Known remainders (deliberate, → perf pass 2):** home/browse mobile scores are now bundle- and render-blocking-bound, not image-bound — Typekit CSS blocks ~870ms on throttled mobile; the landing map preview eagerly pulls the 462KB mapbox chunk + ~590KB GeoJSON + tiles on `/` after hydration. Planned: defer the landing map until in-viewport, async Typekit (drop if the Georgia→aesthet-nova FOUT reads badly), `mapshaper`-simplified GeoJSON, `loading.tsx` skeletons, roster `select('*')` narrowing.

**Revisit if:** Vercel Hobby image-transformation quota becomes a constraint (276 thumb sources + ~600 portraits × few breakpoints, all cacheable — well within limits today), or a portrait host changes domains (add to both allowlists).

---

## 2026-07-03 — Performance pass 2: render-blocking fonts, eager map, GeoJSON, skeletons

**Trigger.** Pass-1 measurement (§ above) showed the remaining mobile cost was bundle/render-blocking-bound: Typekit CSS blocked ~870ms of first paint, and the landing map preview eagerly fetched the 462KB mapbox chunk + ~1.9MB district GeoJSON + tiles on every home visit. Branch `perf/speed-optimization-2`, stacked on pass 1.

**Decisions.**

- **Landing map preview mounts only near-viewport.** An `IntersectionObserver` (400px rootMargin) in `LandingMapSection` gates mounting the `next/dynamic` preview; the placeholder box keeps the slot size (no CLS); environments without IO load immediately. The dynamic import alone never prevented the *fetch* — only the bundle split.
- **District GeoJSON simplified 64% (1.9MB → 672KB).** `mapshaper -simplify visvalingam weighted 40% keep-shapes`, coordinates 14 → 5 decimals (~1m). All 100+38 features preserved. **Accuracy gate:** point-in-polygon district assignment (`findDistrictFeatureAtPoint` drives "find my legislators") validated against the originals on a ~2,600-point in-state grid per chamber — 0.076% of points flip, all boundary-adjacent, none to-null; within geocoding error. Re-run that check if these files are ever regenerated.
- **Typekit non-blocking + metric-adjusted fallback face (the hard-won one).** The stylesheet moved to preload-as-style + inline-script attach (+`<noscript>`). First attempt shipped without font-metric compensation and **CLS exploded 0.02 → 0.65+ on detail pages** — aesthet-nova bold is ~16% narrower than Georgia, so long bill-title headings re-wrapped on swap and pushed the footer. Fix: `aesthet-nova-fallback` `@font-face` pair (local Georgia, `size-adjust` 83.1% bold / 92.8% regular, canvas-measured against the live kit; post-adjust widths match <0.1%) slotted into `FONT_HEADING` + `--font-display`. **Lesson: never ship an async font swap without a size-adjusted fallback face — measure, don't eyeball.**
- **Browse `loading.tsx` scoped via `(browse)` route groups.** First attempt put fallbacks on detail segments too; detail routes are dynamic, so every visit streamed spinner → content (CLS 0.67). Browse index pages (+ house/senate) moved into `(browse)` groups so their `BrowseLoadingSkeleton` (Container-lg + CardGrid mirror) no longer wraps `[id]`/`[slug]`; detail fallbacks removed — detail pages measure best with none. URLs unchanged.
- **Roster `select('*')` narrowing — investigated, dropped.** `ky_legislators` has only 22 columns, ~1KB/row, one cached fetch per hour — the "70-column over-fetch" from exploration was wrong; narrowing saves nothing measurable. `IN_MEMORY_FILTER_CAP=1000` reviewed and kept — already documented as deliberately aligned with PostgREST's 1000-row response cap, with an honest `capped` flag and UI caveat; raising it means SQL-side filtering (feature work, not a perf tweak).
- **Fuller home server-split (pass-1 "D5") — not needed.** Post-fix home mobile LCP is ~5.2s (from 11.4s baseline), bound by the hero image racing ~1.9MB of JS on throttled 4G. The lever left is bundle size (MUI/emotion/shared chunks ~250KB gz), a separate project — not a hero-rendering problem anymore.

**Measured (local prod build, Lighthouse 12.8.2, vs pre-pass-1 baseline → after pass 2):** home 68→98 desktop / 30→74 mobile; bills 89→95 / 60→76; members 97→98 / 59→74; bill detail 98→99 / 73→81; member profile 93→97 / 73→76. FCP ~250–300ms desktop and ~0.9–1.2s mobile sitewide (baseline: ~800ms / 2.6–6.4s). CLS ≤0.031 everywhere.

**Revisit if:** the Typekit kit's font files change (re-measure the size-adjust ratios), district GeoJSON is regenerated (re-run the PIP parity check), or a future pass targets shared-bundle size (the remaining mobile LCP lever).

---

## 2026-07-04 — Meetings + committees UX pass (browse scannability, next-meeting orientation)

**Trigger.** First dedicated UX pass on `/meetings` and `/committees` since the 2026-06-12 a11y-focused audit. In-browser review (desktop + 375px) found the surfaces structurally sound but weak at the two questions civic users actually bring: *"what's happening, and when?"* (meetings) and *"is this committee active?"* (committees). Branch `feat/meetings-committees-uiux`.

**Findings → decisions.**

- **/meetings list gets day-group headers; cards drop their date row there.** The grid repeated "Mon, Jul 6, 2026" on every card with no visual chronology. Meetings now group under `Today · Monday, July 6, 2026`-style `h2` headers (weekday + Today/Tomorrow prefixes); `CommitteeMeetingCard` gains `hideDate` so the heading carries the date (also applied in the calendar's selected-day panel, which had the same redundancy). Cards' aria-labels keep the full date for screen readers.
- **Cancelled meetings de-emphasized, not hidden.** 5 of the first 8 "Upcoming" cards were full-weight red-chip Cancelled cards — cancellations visually outranked meetings actually happening. Cancelled cards render at `opacity 0.68` (full opacity on hover) with "(cancelled)" appended to the aria-label. Kept in the list: a cancellation is real information during interim.
- **"Recent" now sorts newest-first.** The list fetch is date-ascending (right for Upcoming); Recent was showing the oldest past meeting first. Reversed for the recent range only.
- **Committee detail: meetings split Upcoming (soonest first) / Past (newest first); the next meeting leads, chipped, agenda pre-expanded.** The server hands meetings newest-first, which buried the *next* meeting (2 days out, 13 agenda items) at position 5 under Nov/Oct/Sep interim dates. The next non-cancelled upcoming meeting also gets a "Next meeting" `info` chip and its agenda opens expanded — it's the page's headline question.
- **Meeting deep links.** Every meeting card on the detail page gets `id="meeting-<id>"` + scroll margin; `CommitteeMeetingCard` (meetings browse + calendar) now links to `/committees/<slug>#meeting-<id>` (footer copy "View committee" → "View meeting details"), and quick-facts "View agenda →" targets the specific next meeting. A mount-time hash effect expands the linked meeting's agenda. Previously, a meeting card dropped users at the top of the committee page to hunt for the meeting themselves.
- **/committees cards get a next-meeting signal; subcommittees sort after full committees.** Cards showed only kind tags + leadership — no way to tell an active committee from a dormant one. Card footers now show `Next meeting · <date>` (from data the enriched browse fetch already loaded — zero new queries) or "No upcoming meetings scheduled." Default sort demotes names containing "subcommittee" below full committees (alpha within each group) — the alphabetical wall of Budget Review subcommittees was burying every major committee below the fold.
- **Committee detail header decluttered.** Removed: the "← All committees" button (breadcrumbs already provide the path), the duplicate "Meeting materials" official link (same URL as the LRC profile link two lines up), and the `height: '100%'` stretch on the overview card (two lines of text stretched to match the quick-facts column — pure dead space).

**Data finding (not in this PR):** `/committees` shows near-duplicate rows "Commission on Race **&** Access to Opportunity" / "Commission on Race **and** Access to Opportunity" with meeting data split across them — the § 2026-06-12 merge failure class, but the &/and variant evades the audit's depluralized-name near-dupe guard. Spawned as a dedicated data-reconciliation task (merge via existing tooling + teach the guard `&`≡`and`), per the § 2026-06-12 rule that follow-bearing record merges don't ride UI PRs.

**Deferred:** agenda previews on browse meeting cards (needs an agenda fetch the browse path doesn't do; calendar day-panel + detail deep links cover the need for now); real portraits on committee-card leadership avatars (initials-only today, and two "SR" co-chairs on one card demonstrate the ambiguity).

**Revisit if:** LRC posts intra-day meeting times in a parseable form (day groups could then order by time); the subcommittee-last sort confuses anyone looking for Budget Review subs specifically (a name-filter input would be the fix, not a sort revert).

---

## 2026-07-04 — Committee record merge, round 2: the 10 seed rows the June merge couldn't see

**Trigger:** the § 2026-07-04 UX pass data finding — `/committees` listed both "Commission on Race **&** Access to Opportunity" (calendar-synced row, no upcoming meetings shown) and "Commission on Race **and** Access to Opportunity" (seed row holding the future interim meetings).

**Diagnosis — same failure class as § 2026-06-12, new instances, and *not* a guard evasion.** `diagnose:committee-duplicates` found **10 high-confidence pairs** (not 1), every one a migration-027 seed row (short type code `IJ`/`S`, seed-style slug, `created_at` 2026-05-22, future meetings from the Interim Calendar **PDF backfill**) paired with a full-label row the live calendar sync minted on 2026-06-13/20/27. These committees simply hadn't appeared on the live legislative calendar by the 2026-06-12 merge — they were single rows then, and became pairs one by one as interim season progressed. Two corrections to the finding as originally recorded:

- **The &/and variant does not evade the audit guard.** `normalizeCommitteeNameForDupes` already folds `&` → "and" (both Race names normalize identically), and the same-`lrc_rsn` check flags the pair regardless of name. **No guard change needed; none made.**
- **The weekly audit had been warning all along** — 10 `[WARN] near-duplicate committee rows share lrc_rsn …` lines in every completed run since 2026-06-14 (see run 28318388587's log). The warnings reached the status digest but weren't acted on; the two most recent runs also didn't complete cleanly (6/21 timeout-cancel → fixed § 2026-06-27; 6/28 quota-stop false-red → fixed § 2026-06-28), which muffled the signal exactly when the pair count peaked.

**Merge applied to primary 2026-07-04** (`merge:duplicate-committees --live`, auto mode — all 10 pairs were clean same-rsn short/full splits, no `--pair` overrides needed): 166 actions, `ky_committees` **66 → 56 rows**, report `reports/committee-merge-2026-07-05T00-28-38-669Z.json`.

- **Survivor = the full-label row**, same rule as June — verified against live behavior before merging, not assumed: current calendar syncs upsert full-label rows (`updated_at` 2026-07-04 on state/local-government survivors; survivor meetings carry `source_url=…/legislativecalendar` vs the losers' PDF-backfill URL). The Race survivor keeps the "**&**" name because that is what LRC's calendar emits.
- Losers' PDF-backfilled future meetings moved to survivors (Race: Jul 20 → Nov 18 now on the canonical row); collided same-date meetings merged per the June date-only rule; loser slugs appended to `aliases` (alias 308-redirect verified on `/committees/commission-race-access-opportunity`).
- The 3 diagnose **SUSPECT** pairs (House Budget Review subs vs joint Budget Review subs) are genuinely distinct committees (different `lrc_rsn` + chamber) — left alone.
- Verified on a local dev server against primary: `/committees` renders one Race commission card with "Next meeting · Mon, Jul 20, 2026"; 56 committees total. (kyvky.com may serve the cached list briefly until revalidation.)
- Script quirk noted, not fixed: dry-run "plans" over-count vs live (188 vs 166) because dry-run's collided-meeting event repoints don't persist, so step 3 re-lists the same events. Cosmetic; live counts are correct.

**Revisit if:** a short-type row reappears (only two sources: a fresh-DB 027 re-seed — the § 2026-06-12 suggestion to re-cut the seed with full-label types is now the *known* fix for the last latent instance of this class — or LRC flipping the `CommitteeType` param back; the weekly same-rsn warn catches both); audit `warn` findings again age for weeks unactioned (the digest carries them, but nothing escalates a warning that repeats N weeks running).

---

## 2026-07-04 — Supabase security advisor: search_path pinning + definer RPC revokes (migration 037)

**Trigger:** the Supabase security advisor showed 12 warnings — 5 × `function_search_path_mutable`, 6 × anon/authenticated can execute a `SECURITY DEFINER` function, 1 × leaked-password protection disabled.

**Migration `037_ky_advisor_function_hardening.sql` (applied to primary 2026-07-04):**

- **Pinned `search_path = public`** (via `ALTER FUNCTION`, no body changes) on the five functions created before the pinning convention: `ky_rate_limit_consume` (008), `ky_increment_counter` (009), `ky_top_legiscan_subject_names` (017), `ky_user_profiles_touch_updated_at` (016), `ky_notification_preferences_touch_updated_at` (019). `public` rather than `''` because the bodies reference tables unqualified — matches the already-pinned `ky_increment_bill_view` / `ky_sync_profile_from_auth_user`.
- **Revoked EXECUTE from `PUBLIC`/`anon`/`authenticated`** on two definer functions that are not public API: `ky_sync_profile_from_auth_user` (fired only by triggers on `auth.users`; Postgres checks EXECUTE at trigger *creation*, not fire time, so triggers are unaffected) and `rls_auto_enable` (**dashboard-created event-trigger function `ensure_rls`, not in the repo** — auto-enables RLS on new `public` tables; returns `event_trigger` so PostgREST couldn't genuinely run it, revoked to clear the finding. Definition recorded here since 037 only alters grants: loops `pg_event_trigger_ddl_commands()` on `CREATE TABLE` in `public` and runs `ALTER TABLE … ENABLE ROW LEVEL SECURITY`).
- **`ky_increment_bill_view` anon EXECUTE kept by design** — the bill detail page increments `view_count` from the browser (`BillDetailView`), and the definer wrapper exists to avoid granting anon `UPDATE` on `ky_bills`. The two advisor warnings on it (0028/0029) are **accepted**, not misses.

**Verified on primary:** `pg_proc.proconfig` + `has_function_privilege` confirm all eight functions pinned and the two revokes in place; anon-facing RPCs smoke-tested (`ky_top_legiscan_subject_names` returns subjects, `ky_rate_limit_consume` allows + bucket cleaned up); **signup path re-proven end-to-end** — Auth admin `createUser` → profile trigger inserted the `ky_user_profiles` row → `deleteUser` cascaded cleanup (a rolled-back `SET ROLE supabase_auth_admin` test wasn't possible; `postgres` can't assume that role on hosted).

**Leaked-password protection (HIBP) — enabled 2026-07-04, all 12 warnings now addressed.** An Auth config toggle, not SQL (Dashboard → Authentication → Sign In / Providers → Email → "Prevent use of leaked passwords", `PASSWORD_HIBP_ENABLED`; the local `supabase` CLI token belongs to a different org, so the Management API path was unavailable — flipped via the dashboard UI in Chrome instead). **Verified against GoTrue directly**, not just the UI (the dashboard SPA went down mid-session — status-page incident): a signup attempt with `password123` now returns `422 weak_password` ("Password is known to be weak and easy to guess"), rejected before any user is created. **User-facing consequence:** sign-ups and password changes with breached/guessable passwords now fail with that GoTrue message; the auth forms surface API error text, so no copy change needed unless users report confusion.

**Revisit if:** a future migration adds a function without `SET search_path` (advisor will re-warn — pin at creation instead of a follow-up 037-style pass), or Supabase's advisor starts flagging the accepted `ky_increment_bill_view` grants at a higher severity.

---

## 2026-07-05 — Accuracy-audit triage (run seed=1288069341): 7 LLM warnings resolved; audit clip was hiding grounding

**Trigger:** the 2026-07-05 weekly run came back `checked=258 ok=251 fail=0 warn=7` — all deterministic domains clean, 7 advisory LLM warnings (1 ai_summary, 3 topics, 3 glossary). Every finding was cross-checked against primary sources before any edit, per the standing advisory rule.

**Triage outcomes:**

- **HB257 (2026 RS) ai_summary "school climate" — FALSE POSITIVE, root cause fixed in the checker.** The summary's claim ("removes … school climate as a state indicator") is stated verbatim in the bill description ("remove quality of school climate and safety as state indicator") — at char ~1,050 of a 1,275-char description, past `llm-review.ts`'s 800-char `clip()`. The auditing model literally couldn't see the grounding the generator saw. **Fix:** description clip raised 800→2,000 in `reviewSummaries` and 500→2,000 in `reviewTopics` (the keyword classifier also runs on the full description, so the shorter topics clip could make keyword-matched tags look unsupported). Weekly sample is ~24 bills, so the token cost is negligible. **Principle: the auditor must see at least the input the system under audit saw.**
- **HB534 (2025 RS) topics — CONFIRMED, keyword gap.** KRS 383 eviction bills use the statutory term "forcible entry and detainer", never "eviction", so Housing scored 0 while `expungement` fired Criminal Justice. Added `forcible entry and detainer` / `forcible detainer` → Housing (full phrases only — bare `detainer` would match criminal jail-detainer bills, bare `forcible entry` burglary bills). Criminal Justice stays on the bill (it *is* about expungement/sealing of records) but Housing now leads: `["Housing","Criminal Justice"]`.
- **SB98 (2016 RS) topics — CONFIRMED, keyword gap.** Healthcare had no `physician` keyword (preceptor/licensure bills say "physician", not "doctor"/"health"). Added `physician` + `physicians` (word-boundary regex misses plurals, cf. the 2026-06-03 `elections`/`voters` lesson). Now `["Healthcare","Taxation"]`.
- **Backfill applied to primary:** `npm run topics:reclassify` — 22,547 scanned, **153 changed** (132 tags added — overwhelmingly Healthcare on physician bills — 1 removed by the max-4 cap). Dry-run reviewed before apply.
- **HB44 (2018 RS) "Voting Rights too narrow; Judiciary missing" — DECLINED (taxonomy limitation, not a tagging bug).** The taxonomy has no Judiciary or Constitutional Amendment topic; "Voting Rights" is a defensible (if thin) tag since the amendment converts judicial elections to appointments with retention elections. Follows the HCR84 precedent (§ 2026-06-03): a 22nd topic is a product decision requiring a corpus-wide re-tag, not a triage edit. Logged in TASKS.md backlog for a deliberate call.
- **Glossary `hb`/`sb` — CONFIRMED (omission).** "then go to the Governor" implied a binary outcome. Both entries now name the three §88 outcomes (sign / veto / become law unsigned) + override by majority of all members in each chamber — phrasing mirrors the existing `timeline_signed` and `enacted` entries.
- **Glossary `timeline_markup` ("Committee Amendments") — MARGINAL, lightly improved.** The rendered copy never said "markup" (the *internal key* is `timeline_markup`, which is likely what the model sniffed); substance was already correct. Reworded to name the KY instruments (committee amendments / committee substitute).
- **Glossary `senate_district` — MODEL PARTLY WRONG, partly right.** Its claim that "you have both a House rep and a Senate rep" holds "only for incorporated areas" is **false** — both district types tile the whole state; the sentence stays. Its second point was right: the entry never said each district elects exactly one Senator. Added, mirroring `house_district`'s "every Kentuckian lives in one" framing.
- **Bonus (same class, previously adjudicated):** `timeline_vote` still said "all 100 House members or all 38 Senators" — the exact framing the 2026-06-08 pass corrected in `floorVote` but missed in the timeline twin. Aligned to "members present".

**Revisit if:** the LLM pass re-flags any of these entries next run (would indicate contradictory-across-seeds, cf. chaptered/fiscal-note residuals), or a Judiciary-shaped cluster of bills grows large enough to justify the taxonomy expansion.

**Round 2 (same session) — pinned-seed re-runs surfaced variance findings; three more fixed, three dismissed:**

- Re-running `--domain=llm --seed=1288069341` confirmed all seven original findings resolved (HB44 excepted by design), but the model — now seeing fuller descriptions — produced new advisory warns each run. Fixed the substantive ones: **HB294 (2019 RS)** Agriculture keyword gap (`\bagriculture\b` misses the adjectival "agricultural program trust fund"; added `agricultural`/`cattle`/`cattlemen`, second backfill: 22,547 scanned, **138 changed**); **HB877 (2026 RS)** summary regenerated — it said "combat-related service injury" where §170's term is "service-connected combat-related disability" (illness qualifies, not just injury); **`timeline_markup` key renamed** `timeline_committee_amendments` (tooltipContent + LegislativeStageTooltip icon map; nothing else references it) — the *internal key* leaked into the audit prompt and drew a repeat "markup is federal terminology" flag against rendered copy that never said markup.
- **`--bill=` flag added to `backfill-bill-summaries.ts`** for this workflow: targets one bill within the session scope and forces regeneration even when the input hash is unchanged.
- **Dismissed per the advisory cap:** SB168 "cannabis businesses" audience (defensible — the amendment guarantees a right to *sell* and grants the GA control over commercial activity; a trial regen kept the clause and added a worse "county governments" inference, so the stored summary stands); "Tabled" glossary (model concedes the entry is "accurate in practice"; its formalist rewrite would mislead more); HB860 (model's own words: "minor overreach").
- **Lesson:** with richer input the LLM pass finds different marginal nits each run rather than converging to zero — triage to substantive fixes, dismiss the long tail, don't chase a clean board.

---

## 2026-07-05 — `Judiciary` added as the 22nd topic (+ boilerplate pre-strip in the classifier)

**Trigger:** the 2026-07-05 audit triage (§ above) backlogged HB44's "Judiciary topic missing" flag as a product decision. Decision made same day: **add it.** The dry-run count settled the "coherent unmet cluster" question the HCR84 precedent asks — **370 bills** (~1.6% of the 22,547-bill corpus) classify as Judiciary under deliberately narrow keywords, and they previously had no home (court-structure bills were tagged Voting Rights via 'election of judges', Criminal Justice via procedure overlap, or nothing).

- **Taxonomy:** `Judiciary` added to `KY_TOPICS`. All consumer surfaces derive from the constant (prefs checkbox grid, browse Topic filter, activity API validation, `Record<KYTopicTag,…>` maps enforced by tsc), so no per-surface wiring; `LANDING_TOPICS` home tiles stay curated as-is. New `topic_judiciary` tooltip entry (subject_topics category, covered by the audit's glossary leg).
- **Keywords (narrow by design):** `judiciary`, `judicial`, `supreme court`, `court of appeals`, `court of justice`, `appellate`, `chief justice`, `family court`, `circuit judge`, `district judge`, `judgeship(s)`. **Excluded:** bare `judge`/`judges` (`\b` matches inside "county judge-executive" — local gov), bare `court(s)` ("fiscal court", "court costs"), and `circuit court`/`district court` ("may appeal to the Circuit Court" is boilerplate in occupational-licensing bills).
- **Boilerplate pre-strip — new classifier mechanism.** Spot-checking the first dry run (396 changed) caught three measured misfire classes: committee-referral clauses ("report to the Interim Joint Committee on Judiciary" — 11 of 39 'judiciary' hits), interstate-compact separation-of-powers language ("executive, judicial, and legislative branches" — 11 of 241 'judicial' hits), and federal-court contingency clauses ("United States Supreme Court" — 3 of 105 'supreme court' hits). Rather than delete the keywords (right only when *most* hits are noise, cf. bare 'emergency'), `classifyTopics` now strips `BOILERPLATE_PATTERNS` from the text before matching. Re-run: 396 → **370 changed** and the spot-checked false positives (HCR20 nurse-examiner study, HB43 EMS compact, SB22 sports wagering) all cleared while HB44/SB190-class bills kept the tag.
- **LegiScan subject bridge:** `TOPIC_TO_SUBJECT_PATTERNS.Judiciary` uses anchored `/^courts?\b/` and `/^judges?\b/` so LRC subjects like "Courts, Circuit" and "Judges" map while "Fiscal Courts" / "County Judge/Executive" don't; plus judicial/judiciary/appellate and the named courts.
- **Backfill applied to primary:** 22,547 scanned, **370 changed** (41 tag displacements from the max-4 cap). HB44 (2018 RS) now `["Judiciary","Voting Rights"]`. Verified in the browser: `/bills?topic=Judiciary` returns exactly 370 bills.
- **Known follow-on:** `topics[]` feeds `summaryInputHash`, so the next `backfill:bill-summaries` run without `--only-missing` will regenerate summaries for re-tagged bills that have one — expected, bounded (only active-session bills carry summaries), not urgent.

**Revisit if:** the weekly audit's topic leg flags Judiciary over/under-reach, or the boilerplate list grows past a handful (at that point consider a smarter referral-clause stripper instead of enumerated phrases).

---

## 2026-07-05 — Scheduled health check (GitHub Actions + Vercel MCP)

**Scope:** no Sentry/Datadog connector is attached to this session; the only monitoring-capable connectors are GitHub (Actions run history) and Vercel MCP. Reviewed all 5 workflows' run history back to the 2026-06-23 health check.

- **No active incidents.** Nothing red at the time of this check; all workflows' most recent runs are green.
- **accuracy-audit.yml confirmed stable post-fix** — run #9 (2026-07-05) succeeded, holding the § 2026-06-28 quota-stop-is-a-skip fix.
- **New, self-healed:** `sync-ky-bills-status.yml` failed 4 times between 2026-07-01 and 2026-07-03 (runs #174/#177/#180/#181), each on a `60000ms` LegiScan API timeout (`getSessionList` and `masterlistraw`, both exhausted 5/5 retries plus the workflow's own one retry). Each failure was followed by a clean run within hours on the next 6h cron tick — treated as transient upstream LegiScan slowness, not a code regression, since nothing shipped to the sync path in that window. Worth re-checking if the timeout rate keeps climbing; 4 failures in 3 days is new (none in the two weeks prior).
- **New, unresolved:** `legislator-links-weekly.yml` run #14 (2026-06-29) failed — not on the LegiScan quota hold (that was a non-fatal skip within a sync that otherwise succeeded 141/141), but because `verify:legislator-links` itself exited 1, meaning it found a genuinely broken outbound legislator link. No fix has landed; the specific URL lives in that run's `reports/legislator-links.json` artifact. Next scheduled run is 2026-07-06.
- **Persisting gap:** the Vercel MCP connector still returns zero projects for this team/org (same as 2026-06-23), so Vercel cron health (digest, committee materials, enrollment actions, health-check) and Sentry-surfaced runtime errors remain unverifiable from a Claude session. Two health-check cycles now with no remediation — either the MCP connector needs to be pointed at the right Vercel project, or this class of check should move to a manual dashboard review cadence instead of relying on the MCP.

Full detail and run links: [TASKS.md § Ops notes (2026-07-05 health check)](./TASKS.md#ops-notes-2026-07-05-health-check).

---

## 2026-07-06

**Voting record UI — split vote types to match the official roll call.** LegiScan distinguishes four positions (Yea / Nay / Not voting / Absent) and the DB has stored them separately since migration 035, but the UI collapsed them: member profiles merged NV + Absent into one amber "Not voting / absent" chip, and bill roll calls showed only Yea/Nay (NV when > 0, Absent never).

- **Shared display mapping** in `src/lib/vote-display.ts` — one label + MUI chip color per `VoteBucket`, used by both member profile and bill roll calls, so vote types can't drift between surfaces. Colors: Yea green, Nay red, **Not voting amber** (present but declined — behaviorally notable), **Absent gray** (not present — neutral). **Trade-off:** Absent shares gray with the rare "Other" bucket; labels disambiguate.
- **Member profile:** separate "Not voting: N" and "Absent: N" filter chips (each rendered only when its count > 0), replacing the combined toggle; `VoteFilter` is now `'all' | VoteBucket`. Per-vote chips keep the official roll-call text (e.g. "Excused") but expand the bare "NV" abbreviation to "Not voting" for readability.
- **Bill roll calls:** added the Absent count chip (with the existing civic tooltip); NV chip label changed "NV: n" → "Not voting: n". Yea/Nay stay filled, non-vote types outlined so decisive counts read as primary. `fetchDbVotes` now selects `absent_count`. NV chip still hides on pre-migration-035 rows (`nv_count` NULL → 0) until a votes re-sync fills it — as of this change production has **no rows with `nv_count` populated**, so bill-page NV chips appear only after the next full votes sync. Per-member "NV" entries in `roll_call` JSONB are unaffected (member profiles show them today).
- **Not done:** `src/components/ui/VotingRecord.tsx` is dead code from a pre-MUI design (federal-style positions, Tailwind classes) — flagged for separate deletion rather than updated.

---

## 2026-07-06 — Apex DNS/IPv6 incident (resolved same day)

**Found during live verification of PR #136:** `https://kyvky.com` (apex, no www) failed with a TLS handshake error (alert 40) for all IPv6-capable clients — most mobile carriers. `www.kyvky.com` was unaffected, which is why it went unnoticed.

- **Root cause:** an `ALIAS @ → 560cb0e1fc1c9ae0c4c1.cf-prod-us-proxy.proxyhog.com` record in the Hostinger DNS zone — a PostHog managed reverse proxy hostname fronted by Cloudflare, added to the **apex** (zone serial dated 2026-07-02, same edit that repointed the A record to Vercel). Hostinger flattens ALIAS records at the nameserver, so the zone editor showed **no AAAA rows** while the nameservers served Cloudflare AAAA answers for the apex. The explicit `A @ 216.198.79.1` (Vercel) shadowed the ALIAS for IPv4, so only IPv6 broke: those visitors reached Cloudflare, which has no cert for kyvky.com.
- **Why deleting it was safe:** production sends PostHog events directly to `us.i.posthog.com` (confirmed by watching live network traffic — `NEXT_PUBLIC_POSTHOG_HOST` is unset, `instrumentation-client.ts` default applies). Nothing referenced a proxy on the domain, and an apex proxy could never coexist with the site anyway.
- **Fix:** deleted the ALIAS row in Hostinger hPanel (Katie, 2026-07-06). AAAA answers cleared from both authoritative nameservers (~4 min, ALIAS-flattening cache TTL 300), verified `curl -6 https://kyvky.com` → 307 → `https://www.kyvky.com/` and full page load in Chrome.
- **If a PostHog reverse proxy is ever wanted:** put it on a subdomain (e.g. `e.kyvky.com` CNAME → the proxyhog target), set `NEXT_PUBLIC_POSTHOG_HOST` in Vercel, and configure the custom domain in the PostHog UI — never on `@`.
- **Lesson for future DNS checks:** Hostinger's zone editor does not show the records ALIAS flattening publishes; diagnose with `dig @athena.dns-parking.com <name> <type>` against the authoritative nameservers, and compare the SOA serial to confirm whether an edit has actually landed.

**Revisit if:** apex TLS errors recur (check for re-added ALIAS/AAAA), or analytics setup changes to a first-party proxy.

---

## 2026-07-06 — Redirect-domain DNS cleanup (Vercel "Invalid Configuration" cleared)

**Follow-up to the same-day apex incident:** the Vercel Domains page flagged `knowyourvoteky.com` and `knowyourvotekentucky.com` as **Invalid Configuration** and `kyvky.com` as **DNS Change Recommended**. All three fixes were DNS edits in Hostinger hPanel; nothing changed in Vercel or the repo.

- **Root cause (redirect domains):** both apex zones carried a leftover Hostinger `AAAA @ 2a02:4780:84::32` alongside the correct Vercel `A @ 216.150.1.1` — the same IPv6-goes-to-Hostinger failure mode as the apex ALIAS incident, just via a plain AAAA record this time. Vercel's error panel named that exact record as the conflict. Deleted it from both zones.
- **216.150.1.1 is Vercel, not parking.** whois: `VERCEL-09 / Vercel, Inc`. An earlier session misread these zones as "Hostinger parking/redirect service" because of this IP — they were already pointed at Vercel, with Vercel handling the 308 → `www.kyvky.com` redirect.
- **kyvky.com recommendation:** Vercel's IP range expansion now recommends `A @ 216.150.1.1` over the older `216.198.79.1` / `76.76.21.21` (which keep working). Updated the apex A record to match; badge cleared.
- **Verified:** authoritative `dig` on all three zones (apexes → `216.150.1.1`, no AAAA); Vercel re-validated all domains to **Valid Configuration** without a manual refresh; curl confirms `kyvky.com` → 307 and all four `knowyourvote*` hosts → 308, all landing on `https://www.kyvky.com/` (200).

**Revisit if:** Vercel flags these domains again (check for re-added AAAA/ALIAS rows in the three separate Hostinger zones — each domain has its own zone editor and nameserver pair).

---

## 2026-07-06 — Vercel MCP connector gap: root cause found (connector lacks "The Eighth Dimension" team grant)

**The 13-day observability gap (first flagged 2026-06-23, re-flagged in three sessions since) is not a token or project-scoping bug — the Claude Vercel connector was never granted the team that hosts the production project.** No repo change fixes this; the record exists so no future session re-diagnoses it from scratch.

- **Evidence chain (all firsthand, 2026-07-06):** `list_teams` through the connector returns exactly one team — `Katie's projects` (Hobby, `team_gmP71OjnH1pcPVIH72YLmfMX`); `list_projects` for that team returns `[]`; Katie confirmed via the Vercel dashboard (driven through Chrome, since the connector can't see it) that the production project lives under **The Eighth Dimension** team. The connector's OAuth grant covers only the Hobby team, so the team hosting `kyvky.com` is entirely invisible — the token "works" but can never find the project.
- **This resolves the 07-05 puzzle** ("the token/connector works, it just can't see the project — re-link the connector to the project"): re-linking within the granted team could never have worked, because the project isn't in that team at all. The project was evidently created under or transferred to The Eighth Dimension at some point, while the connector grant stayed Hobby-only.
- **Misleading breadcrumb — stale `.vercel/project.json`:** the local (gitignored) link file still records `orgId: team_gmP71OjnH1pcPVIH72YLmfMX` with `projectId prj_lZwB7WdEGRqlK27YiVj0zQ5JkE7M`. Vercel MCP tool docs explicitly tell agents to read this file to discover the team ID, so it actively steers every session toward querying the wrong (empty) team. Re-run `vercel link` after the grant lands so the file points at The Eighth Dimension.
- **The fix is operator-only:** claude.ai → Settings → Connectors → Vercel → re-authorize, and include The Eighth Dimension in the team grant. No session can perform this (OAuth flows can't run non-interactively), which is why the gap survived three flags — each session could only re-confirm and recommend.
- **Post-fix verification (any session):** `list_teams` shows The Eighth Dimension → `list_projects` for its team ID surfaces the kyvky project → spot-check `get_project` / `list_deployments` → close the open TASKS.md checkbox and resume Vercel cron/deploy health in the daily checks (digest 11:00, committee materials 13:30, health-check 14:00, enrollment actions 14:45).

**Revisit if:** the grant lands but `list_projects` is still empty (then it's a per-project access restriction inside the team, a different problem than this one).

**✅ RESOLVED same day (2026-07-06):** Katie re-authorized the connector and granted The Eighth Dimension. Verified end-to-end in the same session, exactly per the plan above: `list_teams` now returns The Eighth Dimension (`team_xthrGK3NQ3gA0f3mBKQ4PFmN`; the Hobby team no longer appears — the new grant replaced it, which is fine since nothing lives there); `list_projects` surfaces `know-your-vote-kentucky` (`prj_lZwB7WdEGRqlK27YiVj0zQ5JkE7M` — **same project ID as the stale link file**, confirming the project kept its ID through a team transfer and only the `orgId` went stale); `list_deployments` returns full history — latest production deploy (PR #139 merge, `ce86f45`) READY, 20/20 recent deployments READY. The local `.vercel/project.json` `orgId` was updated to the new team ID in the same pass (equivalent to re-running `vercel link`). TASKS.md checkbox closed; daily health checks can resume Vercel cron/deploy verification via MCP.

---

## 2026-07-06 — Editor-verified notes channel for AI bill summaries (extends § 2026-06-26) + bill-text-versions UI

**Trigger:** first reader-impact feedback (FEEDBACK.md **#4** — an Amvets post trustee on HB904's charitable-gaming device-placement rule). The provision is real (verified against 2026 Ky. Acts ch. 184, Section 29, reenacting KRS 238.538(11)) but invisible to the summary pipeline: generation grounds ONLY in title/description/topics/subjects, never full bill text, so HB904's summary omitted it and "Who it may affect:" couldn't name veterans service organizations.

- **Mechanism — `editor_notes` on `ky_bills` (migration 038):** human-verified facts fed into BOTH the generation prompt (as authoritative grounding, "NOT license to speculate") AND `ai_summary_input_hash`. **Rejected alternative:** manual `ai_summary` edit — the 6h sync cron regenerates on input change (silently reverting it), `ai_summary_model` provenance would lie, and the weekly accuracy audit would flag the unsourced claim as a hallucination.
- **Hash rule (load-bearing):** `editor_notes` joins the hash payload **only when non-empty**. Adding the key unconditionally would change every bill's hash and mass-regenerate the whole session in 300-bill cron waves. Conditional inclusion keeps note-less hashes byte-identical; setting/editing a note auto-regenerates that bill on the next backfill pass.
- **Content rules:** verified facts ONLY, checked against the official bill/act text, section cited. Never analysis, speculation, or advocacy (the reader's "small posts can't comply" stays out; naming VSOs in the audience clause is the grounded version of that concern). Set via `scripts/set-bill-editor-note.ts`; provenance narrative in FEEDBACK.md.
- **Honesty surfaces:** `AiGeneratedBlock` gains `editorVerified` — overline becomes "AI-generated from bill data and editor-verified notes — always verify with primary sources". The accuracy audit's `reviewSummaries` now receives `editorNotes` and is told to treat them as valid grounding (same lesson as the description-clip fix of 2026-07-05).
- **Bill-text-versions UI (same feedback, second gap):** the placement rule entered HB904 via substitute/amendment, and the page showed no document versions. Sync + schema were already done (migration 036 `legiscan_texts`, zero extra LegiScan quota — texts[] rides the existing getBill call); added a "Bill Text Versions" card on the bill page listing every version newest-first (date, then Chaptered>Enrolled>Engrossed finality tie-break) with a "Most current" chip and official `state_link` links. Rows synced before migration 036 stay empty until their next detail sync — the card hides itself.

**Revisit if:** notes accumulate to where a history/audit trail matters (then a table), or readers report confusion between "editor-verified" and "AI-generated" wording.

---

## 2026-07-06 — Editor-verified UI disclosure removed; summary un-nested from grey block

Two same-day reversals of the § 2026-07-06 editor-notes UI (the *mechanism* is unchanged — `editor_notes` still feeds the prompt and input hash, and the accuracy audit still receives it):

- **No "editor-verified" surface on the frontend** — neither the long overline (first pass) nor the chip (second pass). Katie's call: don't market verification until there are subject-matter experts behind the word. The attribution stays the plain "AI-generated — always verify with primary sources", which remains truthful (notes are inputs; the text is model-written). **Revisit when:** SMEs join and verification has a person/process worth naming.
- **`AiGeneratedBlock` grey box removed** — it rendered a bordered/tinted box inside the page's `MuiCard`, double-containing the summary. The block is now plain content; the card provides the single container. Both call sites (bill detail, `/dev/bill-summary-preview`) wrap it in a card, so nothing loses containment.

---

## 2026-07-08 — Bill-status mapper is history-aware for veto outcomes (PRs #153 + #155)

Kentucky files bills with the Secretary of State after **three** different outcomes — signature, override, and full veto — and LegiScan reports every SoS filing as an identical `last_action` string. The mapper had `"delivered to secretary of state" → Chaptered` **before** the veto check, so SB70 (2026 RS; vetoed 04-23, never overridden — **not law**) rendered as **Chaptered**.

- **PR #153 (2026-07-08) — SoS branch is now history-aware.** `mapLegiScanBillStatus` takes an optional `history` param; the SoS branch disambiguates via status code `5 = Vetoed` and, when history is available, `legiscanHistoryIndicatesFullVeto()`. Line-item vetoes (e.g. SB197) and successful overrides (e.g. SB251) are explicitly excluded so they correctly keep `Chaptered` / `Veto Override`. The accuracy checker was passing the **same** buggy mapper as its "expected" value, silently masking the class — now threaded `bill.history` in as well.
  - **Why not upstream:** LegiScan is doing the right thing; the ambiguity is Kentucky's SoS wording, and only history-plus-status-code can disambiguate.
  - **Rollout:** `scripts/backfill-veto-status.ts` re-maps already-stored rows using their persisted `legiscan_history` — **zero LegiScan quota by default**; `--fetch` only for rows whose history is NULL. The daily `change_hash` sync will not self-heal these (a long-vetoed bill's hash never changes again), so the backfill is required.
  - **Regression guard:** `npm run verify:bill-status` covers SB70, override-still-law, line-item-still-chaptered, signed-still-chaptered, forward-referral preserved.

- **PR #155 (2026-07-12) — `Acts Ch.` beats the SoS branch entirely.** Follow-up: KY sometimes never records a separate SoS filing — the veto action itself is the final recorded action (e.g. `line items vetoed (Acts Ch. 239)`). Line-item vetoes without a subsequent SoS action fell through to the status-code-5 fallback and mapped to `Vetoed` — but the bill actually became law minus the line-item strikes. The `action.includes('acts ch')` check now runs ahead of the SoS branch and wins regardless: chapter designation = became law, in every reachable code path. `backfill-veto-status` was widened to also re-check rows currently stored as `Vetoed` so it fixes pre-fix mislabels in both directions. The verifier is up to **13/13 cases** covering both regression sets. Full context is captured in the [Veto/override status mapping memory](https://github.com/ktoepp/know-your-vote-kentucky/) and TASKS.md history.

**Revisit if:** LRC introduces a new became-law wording (unlikely — chapter number is the constitutional record), or a future veto still reads `Chaptered` after the backfill.

---

## 2026-07-11 — UX polish sweep + `MuiChip` outlined-color regression (PR #154)

Coordinated Track A / Track D / Track E slice from the "velvety-globe" plan. Findings worth remembering:

- **Theme regression uncovered while fixing the Vetoed chip:** `theme.ts` had an `MuiChip.styleOverrides.outlined` that unconditionally set `color: text.primary` and `borderColor: slate[200]` — silently wiping every `color="success"/"error"/"warning"/…` on outlined chips app-wide. That is why "Signed by Governor," "Passed," "Beta," "Not a current member," and search-filter chips all read as neutral gray. **Fix:** yield to MUI's built-in colored variants when a non-default `color` prop is set. Blast-radius audit run across bill detail, browse, search, members, committees, meetings, design-system — every color change was one where the code explicitly asked for a semantic tone.
- **Vetoed chip is now red (Block icon), Veto Override is green (Gavel).** Both were silently gray under the outlined-color regression.
- **Chamber chip color collision cleaned up** — Senate no longer clashes with `success` (bill-status green).
- **Dead code deleted** — `DarkModeToggle`, `useDarkMode`, `darkTheme` alias, layout force-strip script. `/browse` placeholder → 308 → `/bills`. Full Tailwind removal deferred (touches 14 files).
- **PostHog events added:** `topic_filter_used`, `committee_followed`/`_unfollowed`, `district_map_lookup`, plus a `search_result_clicked` stub for a future command palette.

**Revisit if:** another sitewide chip color shift is reported (audit whether a new `styleOverride` swallows a semantic color prop). **Lesson:** theme `styleOverrides.<variant>` blocks that set `color`/`borderColor` unconditionally are hostile to MUI's built-in color system — always conditional-on-`ownerState.color==='default'`.

---

## 2026-07-12 — Nested LRC committee-material URLs + probe `Accept` header (PR #156)

Two related fixes so committee **Meeting materials** links resolve. LRC moved every committee's file storage from `/CommitteeDocuments/{meeting_id}/…` to `/CommitteeDocuments/{committee_rsn}/{meeting_id}/…`, and every stored URL started 404-ing; simultaneously, the link probe was returning ambiguous for every PDF because LRC's IIS server rejected our `Accept: text/html` with **406 Not Acceptable**.

- **Parser:** `lrcCommitteeDocumentsUrl(rsn)` now returns `.../CommitteeDocuments/{rsn}/` **with trailing slash**. LRC page hrefs are relative `./{meeting_id}/…`; without the slash, `new URL()` treats `/{rsn}` as a filename and drops it, yielding the old flat path. Small fix, load-bearing.
- **Probe:** `MATERIAL_PROBE_HEADERS` now sends `Accept: */*` so probes can classify ok/dead against IIS.
- **Backfill applied to primary:** rewrote all **910 rows** in `ky_committee_materials` in place — inserted `{lrc_rsn}/` after `/CommitteeDocuments/`, cleared `link_status`/`link_checked_at`, re-ran `npm run probe:committee-links`. **Before: 0 ok / 732 dead / 178 unknown. After: 905 ok / 5 dead / 0 unknown.** The 5 remaining `dead` are legitimate 404s (LRC removed 3 tentative agendas, renamed one file, one is a stray `Thumbs.db`).

**Revisit if:** committees' Meeting-materials sections start showing "Link unavailable" chips on recent meetings again (LRC could restructure a third time; investigate the parser first).

---

## 2026-07-12 — PostHog captures uncaught exceptions (PR #157)

Added `capture_exceptions: true` to the PostHog SDK init. Enables the crash signal PostHog Error Tracking / self-driving analytics needs to tie exceptions to sessions/users. **Sentry remains authoritative for triage and source maps**; PostHog just gets the signal — this is deliberately not a rerouting change, and Sentry issue counts should be unaffected. Operator step (one-time): PostHog project → Settings → Error Tracking → Enable.

**Revisit if:** PostHog error volume diverges materially from Sentry's (may indicate a category Sentry filters that PostHog doesn't, or a source-map mismatch).

---

## 2026-07-12 — Home mobile PSI regression recovery: two-slice P0 / P1 split (PRs #160 + #161)

Home-page mobile PSI regressed **74 → 50** since the 2026-07-03 perf pass. LCP 7.2s (1.85s render delay), TBT 700ms, 467 KiB unused JS. Split into two review-sized PRs — the P0 slice is low-risk and covers most of the loss; the P1 slice restructures the boundary and defers a safety-critical SDK.

**PR #160 — P0, low-risk fixes:**

- **`<Link prefetch={false}>` on `/members/map`** everywhere it appears in nav (desktop + mobile) and the hero CTA. Kills the mapbox-gl chunk from every home visit — the real reason cold home loads pulled Mapbox tiles.
- **`LandingMapSection` `IntersectionObserver` `rootMargin` tightened 400px → 100px.** At 400px the observer fired on initial render because the map slot sits ~900px down a ~640px viewport — which is why PSI saw 394 KiB of Mapbox tile traffic on home even without scrolling.
- **`next/dynamic` for `lottie-react`** in `HoverLottie` — splits the ~150 KB player into its own async chunk.
- **`experimental.optimizePackageImports` for `@mui/material`, `@mui/icons-material`, `lottie-react`** — deep-import tree-shaking attacking the 467 KiB unused-JS bucket.
- **Preconnect `us-assets.i.posthog.com` + `us.i.posthog.com`** — PSI-estimated 360 ms LCP savings.
- **Numbers:** `/` route JS 94.8 kB → **15.3 kB (−84%)**; First Load JS 515 kB → 436 kB (−15%).

**PR #161 — P1, structural:**

- **`HomePageContent` is now a server component.** The auth-branching hero moved into a small `HomeAuthHero` client island that receives both pre-rendered hero variants as props. `LandingTopics` / `LandingHeroReturning` / `LandingPersonalStrip` no longer import from any client component, so they stop shipping JS at all. `LandingFeatures` / `LandingMapSection` stay client (they own local state) but hydrate as independent islands instead of one blocking wave.
- **Deferred `Sentry.init` off the critical path.** On main it ran at module eval and produced a ~1.17s `sentry-tracing-init` user-timing mark — the single biggest contributor to the 3.2s main-thread total. Prod uses `requestIdleCallback` (5s timeout); Safari falls back to `setTimeout(2s)` after `load`. Dev stays synchronous so errors surface immediately. `captureRouterTransitionStart` stays exported at module load; it's a no-op until init completes.
- **Tradeoff (accepted, still holds under PR #167):** errors thrown between module eval and idle-init aren't sent to Sentry — browser default handling still logs them, and first-second failures are rare.
- **Bundle delta is small here** (`/` route −0.7 kB); the real win is TBT / main-thread time.

**Revisit if:** home PSI drops back into the 60s or Sentry event volume drops materially in the first seconds of a session. **Follow-ups already noted (some now shipped):** modern browserslist (46 KiB legacy polyfill), tighter nav-logo `sizes`, defer PostHog init (~21ms MT).

---

## 2026-07-13 — Committee-card leadership portraits (PR #159)

Closes the deferred "portraits for committee-card leadership avatars" item from the 2026-07-04 UX pass. `KYCommitteeCard` previously rendered chair/vice-chair as initials-only MUI Avatars because the browse enricher discarded every field of the matched `KYLegislator` except the display name.

- **Data plumbing** — `KYCommitteeBrowseCard.leadershipNames: string[]` → `.leadership: KYCommitteeLeaderCardEntry[]`; entries built via `legislatorAvatarDescriptor()` — the **canonical helper** in `ky-member-utils.ts` — so portraits + alt text + party badge match `/members`, bill sponsors, and map tooltips. Only two files consumed the field; both changed in the same PR.
- **Render** — swapped MUI `<Avatar>` for the shared `<LegislatorAvatar>` at 36×36 (up from 32; the D/R/I party rim badge needs a hair more room).
- **Deliberate non-goals:** `CommitteeMeetingCard` unchanged (the 2026-07-04 UX pass decluttered meeting cards to time/place/agenda on purpose; a browse-card click already carries chair-face context forward). No `images.remotePatterns` change either — state portrait hosts (`legislature.ky.gov`) are already allowlisted and `LegislatorAvatar` handles optimizer failure with initials per the PR #120 pattern.

**Revisit if:** a new portrait host appears that isn't allowlisted (optimizer will fail closed to initials — visible via missing photos on `/committees`).

---

## 2026-07-15 — SEO/GEO deferreds cleared: agenda previews on browse cards + Event/FAQPage JSON-LD (PR #162)

Cleared three deferred items from prior passes in one sweep:

- **Agenda previews on `/committees` browse cards** — `fetchKyCommitteesBrowseEnriched` now batches **one** `IN (nextMeetingIds)` query against `ky_committee_agenda_items` (no N+1) and attaches up to 3 normalized preview lines per card; `KYCommitteeCard` renders them as a tight disc list under the "Next meeting" footer, one-line truncated. Closes the "agenda previews on browse cards" half of the 2026-07-04 UX pass (portraits half shipped in PR #159 above).
- **`Event` JSON-LD on `/meetings`** — new `buildMeetingEventJsonLd()`. Parses the leading `"H:MM am|pm"` from `time_and_location` and resolves the `America/New_York` offset with `Intl.DateTimeFormat` — so summer/winter DST is correct on future dates (`-04:00` in EDT, `-05:00` in EST); no manual month-boundary math. Emits one `Event` per non-cancelled upcoming meeting (`eventStatus`, `eventAttendanceMode: OfflineEventAttendanceMode`, `organizer` GovernmentOrganization, `location` Place when parseable), capped at 40 nodes. Cancelled meetings and rows without parseable times degrade cleanly to bare `meeting_date`. Emitted alongside a `BreadcrumbList`.
- **`FAQPage` JSON-LD on `/glossary`** — each glossary term becomes a `Question` (name = term title as **displayed**, matching Google's "match visible content" guidance) with the plain-text definition as `acceptedAnswer.text`. All 76 questions verified in the SSR HTML.

**Tradeoff:** Google's rich-result surface for `FAQPage` is narrow post-2023 (limited to authoritative government/health sources by default), but the markup remains valid for generative engines — the point is GEO, not a rich-snippet play.

**Revisit if:** GSC starts flagging structured-data errors for `/meetings` or `/glossary` (offset math is the most likely regression risk).

---

## 2026-07-15 — Shell-bundle-trim investigation: 259 kB "shared by all" reattributed (PR #164)

Investigated the "~250 KB gz MUI/emotion" shared-bundle lever from the PR #121 deferred list. **First Load JS is unchanged on every route** — the attribution was wrong. The 259 kB "shared by all" chunk is `5857` (~130 kB gz), which is **Sentry SDK + Next.js router runtime**, not MUI/emotion. MUI already sits in per-route vendor chunks (`9426`, `2362`, `2013`) that `experimental.optimizePackageImports` tree-shakes.

Kept the two changes that ARE net-positive code hygiene:

- **Deleted dead `GlobalSearchBar` in `Navigation.tsx`** — 130-line client component that imported `TextField` + `InputAdornment` but was never rendered anywhere (grep confirmed one match — its own definition). Tree-shaking already removed it from the bundle, but the source noise made Navigation harder to audit.
- **`MuiTooltip` → native `title` on 2 desktop nav icons** (Search + tooltip-toggle). Both icons already carry `aria-label` (screen-reader coverage unchanged); Popper/Grow overhead is gone. The tooltip-toggle still exposes `aria-pressed` so on/off state is announced.
- **Numbers:** `app/layout-*.js` chunk 40 kB → 26 kB uncompressed; net FirstLoadJS = **0 kB** — the removed components live in shared vendor chunks that other routes were already pulling.

**Real lever, verified in the same session:** Sentry SDK deferral. `instrumentation-client.ts` already put `Sentry.init()` on `requestIdleCallback`, but the SDK **module** bundled upfront because `import * as Sentry from '@sentry/nextjs'` ran at module load AND `Sentry.captureRouterTransitionStart` was re-exported synchronously for Next's router hook. Both required a proxy pattern — see § 2026-07-15 — Sentry SDK dynamic import (PR #167) below.

**Lesson:** "shared by all" chunk attribution can be wrong. `next build`'s per-route table shows the shape; `webpack-bundle-analyzer` on a prod build shows what's actually inside. Don't defer a lever on unverified attribution — measure the chunk first.

---

## 2026-07-15 — Weekly LegiScan dataset reconcile (PR #165)

Closes the "Use LegiScan Dataset Pull API for a weekly full-reconcile" engineering follow-up from PR #102 (LegiScan quota guard). **Belt-and-suspenders against a missed `change_hash` update** in the every-6h `sync-ky-bills-status` job — one `getDataset` pull ships an entire session's bills / history / texts / roll-calls as a ZIP for ~2 quota points.

- **Cadence:** Sundays **08:00 UTC**, one hour after `accuracy-audit.yml`, well after LegiScan's Sunday 04–05 ET dataset regeneration window.
- **Hash-gate is load-bearing:** `getDatasetList` (1 quota point regardless) → diff each session's `dataset_hash` against `ky_legiscan_datasets` → only `getDataset` for sessions whose hash changed. Zero downloads when nothing changed — matches the existing dataset-hash-gating memo, which is what avoided the earlier LegiScan pushback about repeated unchanged pulls.
- **Shared code path:** parse/upsert helpers extracted from `scripts/ky-legiscan-bulk-seed.ts` into `src/lib/ky-legiscan-dataset-import.ts` so the operator backfill and the cron cannot drift.
- **Quota-hold behaviour mirrors `syncKyBills`** (per § 2026-06-27): start-of-run guard skips cleanly and records `success` with the hold reason on `ky_sources` (`/admin/sync-status` stays green, `#errors` doesn't page); mid-run `LegiscanQuotaHoldError` defers remaining sessions to next week and reports `success` in the Slack digest.
- **Slack digest via `notifySyncSlack`** — change/error only, matching every other sync workflow.
- **Verified locally against primary:** 24 historic sessions correctly hash-skipped at zero downloads; only `2026 Regular Session` reported as changed.

**Deliberate non-goals:** not a replacement for the 6h status sync — this reconciles what the status sync's hash-gate might have skipped. If both agree, this run does nothing.

**Revisit if:** we start seeing weekly `#status-reports` posts for sessions other than the active one (would suggest the 6h sync is genuinely missing updates rather than the reconcile being a no-op).

---

## 2026-07-15 — Hierarchical committee agendas + 2025 backfill (PR #166)

Two orthogonal items that were both cheapest to ship together (both touched the LRC calendar parser + sync):

**Agenda hierarchy — depth signal was thrown away at scrape time.** LRC agendas use leading `\t` indentation to nest sub-items under their section (e.g. `Budget Review: Justice → Louisville Metro grant → Boone County grant`). The parser was collapsing whitespace before counting depth, so every row rendered as a sibling and grandchildren looked like top-level items.

- **Scraper:** `lrcLegislativeCalendarParser` now counts leading `\t`s **before** whitespace collapse; new `LrcCalendarAgendaItem.depth`.
- **Schema:** migration **039** — `ky_committee_agenda_items.depth SMALLINT NOT NULL DEFAULT 0`. Sync writes it on insert.
- **Render:** shared `AgendaLine` + recursive `AgendaNodeList` used by `MeetingAgendaBlock` / `AgendaSearchResults` / `BillHearingsSection` — numbered `ol` at the top, disc/circle `ul`s beneath. Only the bill designation inline-links (drops the whole-line underline + the redundant `BillNumber` chip that duplicated it). Pre-depth meetings still fall back to the legacy `•`-fold grouping.

**Bill resolution — interim agendas were dropping bill links.** Interim meetings reference bills in LRC shorthand (`25RS SB 15`, `24SS HB 2`, `22EX HB 1`) and often as bare mentions (`SB 58: …`) whose session is implied by the meeting date. Both failed to resolve.

- `lrc-bill-reference-parser` now recognizes the LRC shorthand.
- `inferSessionLabelFromMeetingDate()` fills bare mentions with `"{YYYY} Regular Session"`, at both pair-collection **and** insert-lookup so keys match.

**2025 backfill via existing `backfill-lrc-calendar-wayback`.** Ran across 2025 — **95 meetings, 66 committees, 935 agenda rows, 94 with `member_refs`, 70% with depth, 93/93 non-BR bill mentions resolved**. The 5 unlinked rows are BR pre-file drafts (`ky_bills` doesn't track BRs — data-source ceiling, not a parser bug). Also filled the 2026 gap outside the Apr 15 – Jul 8 Wayback window: 46 of 87 meetings got full hierarchy; the 38 inside that gap keep the legacy bullet grouping (still cleaner than before).

**Deliberate non-goals:** no BR support (LegiScan doesn't expose pre-file drafts as bill records); no re-parse of already-stored 2026 meetings outside the backfill window (the ongoing weekly sync captures depth + session automatically from here forward).

**Revisit if:** LRC changes the agenda HTML structure (`\t`-based depth is fragile against an editorial pass — the parser guards with `depth ≤ 8`, but material breakage would show up as everything landing at depth 0 again).

---

## 2026-07-15 — Sentry SDK dynamic import (~82 kB off every route's First Load JS) (PR #167)

Real lever surfaced by the PR #164 investigation. `Sentry.init()` was already on `requestIdleCallback` (per PR #161), but the SDK **module** still bundled upfront for two reasons: `import * as Sentry from '@sentry/nextjs'` ran at module load in `instrumentation-client.ts`, and `Sentry.captureRouterTransitionStart` was re-exported **synchronously** for Next's App Router hook, forcing the SDK into the shared chunk.

- **Fix:** switch to a dynamic `import("@sentry/nextjs")` inside the existing idle callback so the SDK moves to a lazy chunk that loads after LCP. Export `onRouterTransitionStart` as a **proxy** that buffers `(href, navigationType)` tuples in a **bounded ring (cap 32)** until the real handler resolves, then flushes and swaps to a direct delegate. The bound is deliberate — an unbounded queue is a memory-leak footgun if the SDK never resolves (Safari fallback path notwithstanding).
- **Numbers (measured via `next build`):** shared-by-all **259 kB → 175 kB (−84 kB, −32%)**; every route drops ~82 kB (`/` 435→353, `/bills` 484→402, `/feed` 489→412, `/search` 469→387, `/members` 450→368, `/committees` 434→352; API routes 259→176). Sentry SDK now on lazy `chunks/2367.js` (131 kB gz); `next start` waterfall shows it initiated at ms=137 by webpack dynamic import, not preloaded.
- **Smoke-tested:** SDK v10.63.0 loads post-idle; multiple client navigations succeed with no proxy-shim console errors.

**Tradeoff (carried over from PR #161, unchanged):** errors thrown in the first ~1–2 s before idle fires aren't captured by Sentry. Browser default error handling still logs them. First-second failures are rare in practice, and we accepted this cost during the PR #161 idle-init deferral.

**Revisit if:** Sentry ingest volume drops noticeably per-session (would suggest the buffer is dropping events after cap), or if a user reports a first-second reproducible error we can't see in Sentry.

---

## 2026-07-18 — Daily "System health check" Routine: orphan-branch pileup

**Symptom (operator: "too many open instances, sessions never finishing").** The scheduled **"System health check"** Routine (Claude Code trigger, daily 12:00 UTC) had left **11 orphaned `claude/funny-brahmagupta-*` branches** on GitHub (07-07 → 07-17), one per daily run, each a single `docs(tasks): … health check …` commit, **none opened as a PR**, **0 reaching `main`**. This is the same pattern cleaned up manually on 07-05 and (per the branches' own notes) 06-29→07-04 — it recurs because nothing in the automation closes the loop.

**Root cause.** Each firing spawns a fresh session, the harness auto-assigns it a new per-session branch (`funny-brahmagupta-<suffix>`), the session commits its health-check note there, and — because a spawned session's standing instruction is "commit/push to your branch, do **not** open a PR unless explicitly asked" — it never opens a PR. So every run's output is stranded on a dead branch, the checked-in `TASKS.md` history freezes at the last human-merged date, and each new session re-derives the same "all systems nominal" note from scratch. The pile grows one branch/day forever.

**What landed here (2026-07-18).**
- **Salvage:** the only two unresolved findings across all 11 days (empty-message `/bills*` error; `unstable_cache` revalidation-logging pattern on `getCachedKyBillsBrowsePage`, `src/lib/ky-bills-browse-query.ts:216`) were consolidated into one `TASKS.md` ops note; the 11 nominal daily notes were dropped as noise. The 11 branches are now safe to delete.
- **Branch deletion is blocked from the automated session** — this environment's egress policy 403s a git ref-deletion push (normal pushes succeed), and the GitHub MCP exposes no delete-ref tool. The 11 branches must be pruned manually (GitHub UI, or `git push origin --delete <branch>` from an unrestricted client).

**The corrective change is a Routine-prompt edit, applied via the Claude Code web UI.** The scheduling API can update a trigger's name/cron/enabled/model but **not** its prompt; recreating the trigger via the API would silently drop the Vercel MCP grant (hard-won — see § 2026-07-06) and autofix-on-PR, so recreation was rejected. The health-check prompt gains an **Output-handling** section:

> **Output handling (added 2026-07-18 — stop the orphan-branch pileup):**
> - Do **not** create a new branch per run. If you have a finding to record, use the single rolling branch `chore/daily-health-check` (create it from `main` if absent, else fetch and reuse), commit there, and open a pull request against `main` titled "Daily health check — ops notes" if none is open, or push to the existing open PR if one is. **At most one open health-check PR at any time.**
> - Only commit when there is a **new or still-open actionable finding** (an incident, a new error pattern, a regression, an escalation). On an all-systems-nominal day with nothing new, do **not** commit or push — just report the nominal result in-session.
> - When you do write to `TASKS.md`, **consolidate**: update the latest ops-notes entry instead of appending a near-duplicate "all systems nominal" block.

**Optimization:** the automation's git output becomes a single reviewable, mergeable PR that stays quiet unless a human needs to act — no manual salvage step, no per-day branch graveyard. **Cost:** all-nominal days leave no checked-in trail (accepted — the value is the exceptions, and the in-session report still exists). **Revisit if:** the rolling branch drifts far behind `main` and needs a periodic reset, or if a persistent-session trigger (one long-lived session reusing one branch) becomes preferable to per-run sessions.

**The "kyvky.com accuracy spot check" Routine (13:05 UTC) was left as-is** — it produces real bill-status fixes and has not exhibited the pileup.

---

## 2026-07-18 — SEO pass 3: canonical bug, query-matching titles, district/topic/guide landing pages

**Goal (owner request):** be found for four intents — (a) "my Kentucky legislator", (b) Kentucky bill queries, (c) "track Kentucky bills", (d) "how bills affect me". Branch `claude/kyvky-seo-optimization-9uypx0`, six commits.

**Deindexing-class bug fixed.** The root layout's `alternates: { canonical: siteOrigin }` was inherited by every page that didn't set its own `alternates` — `/bills`, `/members`, `/search`, `/meetings`, `/glossary`, and every other browse/static page declared **the homepage** as its canonical (only the three detail routes overrode it). The root layout now sets no `alternates`; every indexable route sets a self-referencing canonical through the new `buildPageMetadata()` helper (`src/lib/seo.ts`). Same pass removed the inherited `openGraph.url` and the dead `keywords` meta. Filter URLs (`/bills?topic=X`) intentionally canonicalize to `/bills`.

**Also fixed while in there:**
- `/bills` and `/search` served an **empty body to crawlers** — `useSearchParams()` inside `<Suspense fallback={null}>` bailed the whole view (H1 included) out of the static HTML. H1 + intro + section links now render in the server shell outside the boundary.
- **Bill sitemap silently truncated at ~1,000 rows** (single select vs. PostgREST's response cap; the 5,000 limit was never reached). Now paginates with `.range()`, includes the previous session so bills don't vanish on rollover, adds `/legislature/resources`, and stops stamping `lastModified: now` on every regeneration.
- Titles rewritten to match real query phrasing (`Kentucky HB 208 (2026) — {catchline}` via `kyBillSeoCatchline`; `{Name} — Kentucky State Senator, District 12`; `Kentucky bills — {session}`); root layout now uses a title template.
- Member alias slugs 308 to the stored canonical slug (mirrors bills); sponsor links resolve through the roster to canonical profile paths.
- `generateStaticParams` for members/committees/top-100 bills; noindex on `/profile`, `/admin`, `/dev`.

**New landing pages (the long tail where a small civic site can win):**
- **`/districts` + 138 `/districts/{chamber}-{n}` pages** — current member, committed map thumbnail (doubles as per-district OG image), sponsored bills, committee assignments; `AdministrativeArea` JSON-LD (schema.org has no legislative-district type). Targets "kentucky house district 19" queries. All data existed; the pages didn't.
- **`/bills/topics` + 22 topic pages** — hand-written neutral scope intro per topic, the mandated automated-tagging disclosure, 25 most recently active bills server-rendered via the existing browse fetch, follow-topic card. Home topic chips repointed here from `?topic=` filter URLs. Targets "kentucky education bills".
- **`/guides` + 4 evergreen guides** (find-your-legislator, track-a-bill, how-a-bill-becomes-a-law, session dates) — static TSX like `/about`, no CMS; `Article` JSON-LD (no `HowTo` — Google retired it 2023; `FAQPage` stays glossary-only). Session dates and the §55 acts-effective date render live from `ky-sessions.ts` so they never go stale.
- `/members/map` converted to a server shell (Mapbox explorer stays a `ssr:false` client island) so the "find my legislator" page has crawlable content and links.

**Thin-content guardrails:** every new page is built from page-unique real data plus a unique hand-written sentence; vacant seats degrade to an honest roster-lag note; every page reachable via ≥2 internal link paths (indexes, member profiles, footer, home chips) — not sitemap-only.

**Verified** against a local prod build: self-referencing canonical on every route type, H1/links present in raw HTML on the previously-empty pages, sitemap carries districts/topics/guides and no fabricated lastmod, invalid slugs 404, JSON-LD types present, `/profile` noindex. Bill/member data checks need env (not present in the build sandbox) — production build on Vercel will also pre-render the DB-backed static params.

**Owner actions (no code):** GSC — export the Pages/Indexing baseline before this deploys, then "Validate fix" on the duplicate-canonical buckets (expect drain over 2–6 weeks) and watch three page filters (`^/districts/`, `^/bills/topics/`, `^/guides/`); register Bing Webmaster Tools; supply real social profile URLs if any exist for `Organization.sameAs` (left empty — never fabricate); earned local backlinks (Kentucky public libraries' civic pages, League of Women Voters of Kentucky, county clerk resource pages, civics teachers) — no directories or paid links.

**Deferred (phase 4):** per-bill OG images; sharded 2010–2024 bill archive sitemaps via `generateSitemaps()`; RSC-first `/bills` list (server-rendered page 1 driven by the `searchParams` prop); audience-lens pages. **Revisit if:** GSC flags "Crawled — currently not indexed" persistently on districts/topics (enrich before adding page types), or build time balloons (drop the top-100 bill prerender first).

---

## 2026-07-19 — /members drops the Governor's office section; session selector anchored in the Sponsored bills filter bar

Re-landing of two changes from an unpushed 2026-07-18 working session (the session-selector commits survived on `claude/member-session-selector-fix`; the governor-section removal was reconstructed).

- **`/members` lists the General Assembly only.** The Governor's office section (Governor, Lt. Governor, other statewide executives) is gone from the browse page, and executive rows are excluded from the page's counts, search, and `#hash` matching so no invisible members are counted. **Why:** the page's promise is "members of the Kentucky General Assembly", and the three executive photo cards pushed both chambers below the fold; per the TASKS.md backlog note (2026-07-18), House/Senate search tiles will take that spot in a later pass. Executive officials keep their profile pages and remain in the shared roster feeding `/members/map`, districts, and the API.
- **Member profile: the legislative-session dropdown lives in the Sponsored bills filter bar** (beside the co-sponsored toggle) instead of floating above the section heading, and keeps working when the selected session has no sponsored bills. **Why:** the selector reads as one of the filters it actually drives; the Voting record subtitle already names the selected session.

---

## 2026-07-19 — /members polish + profile district locator map (owner feedback)

Same-day owner notes on the members surfaces, landed on `claude/members-page-layout-p4s4vc`:

- **Member cards: hover feedback now fires from the whole card surface.** Root cause: the card element carries `pointer-events: none` so clicks fall through to the stretch link, which also meant the card's own `:hover` styles only triggered while the pointer was over the re-enabled email/phone/footer children. The hover styles (and the keyboard focus ring) moved to the wrapper that actually receives the pointer. Bonus fix: the old focus ring used `&:has(.member-card-stretch-link:focus-visible)` **on the card**, but the stretch link is the card's *sibling* — the selector could never match, so keyboard focus showed no ring at all. On the wrapper the `:has()` matches and the ring renders.
- **`/members` drops the "N members" count row** (icon + count above the sections). Redundant: each section header already carries a count chip. **Trade-off:** in single-chamber or searched views there's no aggregate count; revisit if the tiles/search pass (backlog) wants a results count in the filter bar.
- **Member profile: statewide district locator replaces the district-zoom thumbnail** for current members. New `KentuckyDistrictLocatorMap` renders all of Kentucky from the committed district GeoJSON (`/geo/ky-sldl|sldu.geojson` — same files the explorer loads, so no Mapbox request and no new payload class) with the member's district highlighted; clicking opens `/members/map?chamber=…&district=…`, and the explorer now honours those params (selects the district + chamber immediately from boundary data; camera fit waits for Mapbox readiness so the panel works even if tiles fail). Owner offered either this or a plain static image — chose interactive since the boundary data was already committed; the static thumbnail remains as the runtime fallback when boundaries fail to load, and former-member profiles keep it outright (the interactive map would spotlight the seat's current holder, not them).
- **Backlog:** member search by city/town/county recorded in TASKS.md under the `/members` redesign section.

---

## 2026-07-19 — member profile: links fold into the name card; district line + heading icon dropped; social sourcing

Second round of same-day owner notes, landed on `claude/members-page-layout-p4s4vc`:

- **"Profiles & links" moved inside the member card** (new `footerContent` slot on `MemberCard`, rendered as the card footer under the divider), so the name, contact rows, and outbound profiles read as one container. The card's default footer buttons stay for roster surfaces; the profile passes its richer consolidated list.
- **District link line under the map removed** ("House District N →") — redundant with the card subtitle and the locator-map caption. The `/districts/[slug]` landing page keeps a member-profile inbound path via a new **District page** entry in Profiles & links (preserves the SEO rule that every district page is reachable from ≥2 in-app paths).
- **Sponsored bills heading icon removed** (owner note; Voting record and Committee assignments keep theirs until told otherwise).
- **Social links (X/Twitter etc.) sourced at sync.** Production audit 2026-07-19: 141/141 active rows have `external_links`, **0** social entries — KY's Open States `links[]` carries no socials, so the UI's existing social rendering had nothing to show. The legislator sync now also harvests handles from Open States `ids` / `extras` / `other_identifiers` (`collectOpenStatesSocialLinks`, merged + deduped with the links[] pass; handles validated to a conservative charset before URL-building, `include=other_identifiers` added to the fetch). **Needs an operator resync to take effect** — TASKS.md carries the action; if coverage stays 0 after resync, Open States has no KY social data and an alternative source is an owner decision. We render only sourced URLs — no hand-guessed handles (misattributing a legislator's account is worse than showing none).

## 2026-07-20 — legislator link verify: treat legislature.ky.gov 503 / status-0 as transient, not a failure

The weekly `legislator-links-weekly` verify failed with **79/421 "failures," every one an `lrc_profile_url` on `legislature.ky.gov` returning HTTP 503 or status 0** — no 404s. Run history shows the same identical `…/Legislator-Profile.aspx?DistrictNumber=N` URLs pass most weeks and fail ~1 in 4–5 (07-20 ❌, 07-18 ✅, 07-13 ✅, 07-06 ✅, 06-29 ❌, 06-01 ❌). That signature — intermittent, host-wide, 503/0 never 404 — is the IIS host **throttling the probe's concurrent burst**, not broken links. The verifier was paging `#errors` on a transient blip.

- **Root cause in code.** `verify-legislator-external-links.ts` `probeUrl` only fell back to GET on `405/501`/network-throw — a `503` was recorded as a hard fail with **no retry, no backoff, no jitter** at `CONCURRENCY = 6`, which also *provoked* the throttle. Any non-2xx/3xx outside the three existing exemptions (LegiScan-403, social bot-block, quota-hold) counted toward `failed` → exit 1 → Slack `#errors`.
- **Fix = the principle the sibling probe already codified.** `classifyLinkStatus` (`ky-committee-material-link-probe.ts`, § 2026-06-13) records **404 → dead, 2xx/3xx → ok, everything else (5xx/timeout/status-0) → inconclusive** so "a transient blip or bot-block never flips a good link to dead." The legislator verifier predated that lesson; it now matches it: (1) **retry** transient results (`isTransientStatus` = status 0 or 5xx) up to `MAX_PROBE_ATTEMPTS = 3` with exponential backoff (`RETRY_BASE_MS = 800` ×2^n) + jitter, plus a small pre-probe jitter to spread the burst; (2) any transient result **surviving** retries is recorded as a new **`skip` (transient/server-unavailable)** category — `exemptTransient` — counted and surfaced in the summary/JSON (`skippedTransient`, `verifierNote: transient_server_unavailable_exempt`) and Slack stats, but **not** counted as `failed` and **not** paged. Only a definitive **404** (dead link) still fails the job.
- **Trade-off / revisit.** A genuine host-wide outage now turns the job **green with a large `skippedTransient` count** rather than red — the count is in the Slack summary so it stays visible, matching the committee-probe's stance. If we later want a real outage to page, gate on a threshold (e.g. `skippedTransient` > X% of probes) rather than reverting to per-probe failure. Verified end-to-end against a local mock (503→503→200 recovers on attempt 3; always-503 gives up after exactly 3 tries and classifies as skip; 200/404 return on the first request with no retry; 404 still classifies as a real failure).

---

## 2026-07-22 — Adopted simple resolutions coded "Introduced" read as "Adjourned Sine Die" (SR252)

The progress meter + status chip at the top of a bill page/card showed **"Adjourned Sine Die"** for Senate resolutions whose detailed timeline / voting record clearly showed them **adopted** (accuracy finding: SR252 2026 RS — meter "Adjourned", history "adopted 38-0", a `ky_votes` roll call 38-0 `passed=true`).

- **Root cause: a LegiScan data gap, not a rendering bug.** KY disposes of a simple resolution with a single adoption vote. LegiScan tags that adoption action with **`importance: 0`** and — for **roll-call** adoptions ("adopted 38-0") — leaves the bill coded as **status 1 (Introduced)**, whereas **voice-vote** adoptions of the same resolution are stored as **"Passed"**. So `bill.status` understated the roll-call form. Once the session ended, the § 2026-06-10 sine-die override (`sessionHasEnded && isActivePendingBillStatus`) then flipped the stale "Introduced" to "Adjourned Sine Die". The detailed **HistoryTimeline** reads the raw history/votes, so it showed the adoption — hence the top-vs-detail disagreement. Scope: **922** simple-resolution rows had a pending status with an adoption-shaped last action.
- **Pure display-layer fix — no DB sync, durable across resyncs.** New `effectiveKyBillDisplayStatus(bill)` in `bill-display.ts` reports **"Passed"** (matching the voice-vote form already stored) when a **simple resolution** (SR/HR) has a last action that records adoption **and** its stored status still understates it (blank or pending). Adoption is detected by `actionIndicatesResolutionAdopted` — deliberately narrow: it requires an explicit vote outcome (a `<yea>-<nay>` tally or "by voice vote") and rejects procedural text ("committee substitute adopted", "floor amendment adopted", "passed over…"), which **preserves the SR231 regression guard** (a resolution truly pending at sine die must not read as adopted). Every other bill returns its stored status unchanged.
- **Applied at the two derivation points** so the meter, the chip, cards, the detail page, and the digest all agree: `getBillProgress` (`ky-bill-progress.ts`) derives its bucket/adjourned/label/adopted checks from the corrected status; `BillStatusMetaChip` corrects `rawStatus` the same way (it also composes with the detail page's history-derived `statusOverride`). Joint/concurrent resolutions and regular bills are **untouched** — a one-chamber adoption is not final for a two-chamber measure, and regular bills already get correct passage status from LegiScan.
- **Verified** against representative cases: SR252 roll-call → "Passed" / fully adopted; voice-vote SR → "Passed" (unchanged); "committee substitute adopted" & "passed over" & truly-in-committee SRs → still "Adjourned Sine Die"; regular introduced bill at sine die → still "Adjourned Sine Die"; adopted SR mid-live-session → "Passed".

---

## 2026-07-22 — Accuracy audit: transient upstream outage is a skip, not an operational error; last_action false-flag fixed

The weekly audit run **2026-07-19 went red on `#errors`** for a non-event: the `legislators` checker threw `OpenStates API 504: … Gateway Time-out …` after the client's own 3 retries, and a checker that throws sets `hasOperationalError` → exit 1 → page. Open States 504s are a known intermittent condition on the cold, heavy `/people` endpoint (the client comment already says so, `timeout: 90_000`) — an upstream we can't control, not our bug. This is the same lesson as the LegiScan quota stop (§ 2026-06-28) and the legislator-link verifier's 503/status-0 handling (§ 2026-07-20): **expected/transient upstream conditions skip quietly; only a genuine bug pages.**

- **`isTransientUpstreamError(e)`** (`accuracy-audit/types.ts`) is the shared predicate: HTTP **5xx / 429**, a request **timeout**, or a low-level **network** code (`ECONNRESET/ETIMEDOUT/ENOTFOUND/…`) → transient. It reads the structured axios shape (`response.status`, `code`) first, then falls back to the message text for errors that wrap the status as a string (the Open States client throws `Error("OpenStates API 504: …")`). Auth **4xx** (401/403/422), a **404** (URL moved), and ordinary logic/schema errors are **not** transient and still page. Unit-checked against the real 07-19 strings plus genuine-error counterexamples.
- **Two whole-run-on-one-fetch checkers now skip instead of erroring** when that single upstream fetch fails transiently: `legislators` (Open States roster) and `committees` (LRC live calendar). Both return `{ skipped: true, skipReason }` — a quiet `skipped` domain line in the digest, no `#errors`, exit 0. The `committees` near-duplicate-row findings gathered *before* the calendar fetch still report. `bills`/`votes` (per-item LegiScan failures → `warn`) and `materials` (per-committee LRC failures → `warn`, outer `try/catch`) were already resilient — unchanged.
- **`bills` last_action false-flag removed.** The checker reconstructs last_action from `getBill`'s `history[]`, but the sync stores it from `getMasterList`/`getSearch`, which phrases the **same** action differently ("To: Interim Joint Committee on Appropriations and Revenue" vs "to Appropriations & Revenue (H)" — HB48, 07-19 run). A raw string diff false-flags on phrasing alone. `status` (a `fail`, via the tolerant status mapper) is the reliable staleness signal; the last_action `warn` now fires **only when status also diverged**, as supporting context. tsc + eslint clean.
- **Not touched here (genuine findings, need data ops — carried as follow-ups):** the 07-19 warns for near-duplicate committee rows (`lrc_rsn=26`, `lrc_rsn=9` → `npm run merge:duplicate-committees`), topic false-positives (HB84 guardianship→Healthcare, HB142 tax→Agriculture/Education/Environment, SR35 honorary→Voting Rights → classifier tuning + `topics:reclassify`), and glossary copy ("Kentucky General Assembly" annual-session wording, "Governor's Action" title/status mismatch). These are correct catches, not audit noise.

**Revisit if:** a genuine sustained upstream outage should page — gate on a threshold (e.g. N consecutive weeks skipped) rather than reverting to per-fetch error, matching the § 2026-07-20 stance.

---

## 2026-07-22 — New "Honors & Memorials" topic for ceremonial resolutions (accuracy-audit follow-up)

The weekly LLM topic review flagged **SR35 2023** ("A RESOLUTION honoring Congressman Morgan McGarvey upon his election to the United States House of Representatives") as **Voting Rights** — the keyword classifier hit `election` in a congratulatory phrase. Rather than suppress the tag, we route ceremonial resolutions to a dedicated, browsable category so honorariums and in-memoriams are searchable as a group.

- **New tag `Honors & Memorials`** (23rd entry in `KY_TOPICS`). Assigned **structurally from the title**, never from body keywords — `classifyTopics` short-circuits to `['Honors & Memorials']` when `isCeremonialResolution(title)` matches, skipping keyword matching entirely (the honoree's district / profession / "election" describe the person, not a policy area). `TOPIC_KEYWORDS['Honors & Memorials']` is intentionally empty for the same reason.
- **Detection** (`isCeremonialResolution`, `ky-topic-classifier.ts`): a lead-verb pattern (`honoring/recognizing/congratulating/commemorating/celebrating/mourning/memorializing`, with or without the `A RESOLUTION` prefix) **or** an `in (loving) honor|memory` phrase. This mirrors the ceremonial half of the search demotion (`SEARCH_CEREMONIAL_RESOLUTION_RE`, `ky-search-bills.ts`) but is widened to the short LRC title forms the classifier also sees ("Adjourn in honor and loving memory of …", "Honor …", "Memorialize …"). `designating`/appointment resolutions are **excluded** — demoted in search but not honors/memorials, so they fall through to normal classification. Substantive resolutions ("urging Congress …", "directing the LRC to study …") do not match and keep their policy topics.
- **Fully wired as a category:** the tag flows into the topic index / landing pages (`KY_TOPIC_INTROS`, `kyTopicSlug` → `/bills/topics/honors-memorials`), notification follows (`ky-notification-preferences` validates against `KY_TOPICS`), and the sitemap — all enumerate `KY_TOPICS`, so no per-surface wiring was needed beyond the three exhaustive `Record<KYTopicTag, …>` maps (keywords, intros, LegiScan-subject bridge — the last intentionally empty, as LegiScan does not subject-code ceremonial resolutions).
- **Backfill required** (like every prior classifier change): the sync only reclassifies new/changed bills, so existing ceremonial rows keep their old tags until `npm run topics:reclassify` runs (dry-run first). This both drops the stale mislabels (SR35 → Voting Rights) and populates the new category across historical resolutions.
- **Audit traceability fix (same branch):** the LLM summary/topics passes now key findings by `<bill_number> · <session>` instead of bare `bill_number` — 17 different "HB142" rows span 2010-2026, so the old key was neither actionable nor collision-free within a sample.

**Revisit if:** we want ceremonial resolutions to also retain a genuine secondary policy topic (currently they get only the structural tag), or want `designating`/awareness-day resolutions folded in.

## 2026-07-24 — Bill popular / colloquial names (PR #200)

Users recognize bills by their common names ("Safer Kentucky Act," "Marsy's Law," "the bathroom bill") far more than by `HB 5`, but `ky_bills` only stored the formal `title`, so search, digests, and bill pages couldn't match or show the names people actually use. This feature captures popular names and threads them through sync → search → display. Full spec + built steps: [docs/specs/bill-popular-names.md](./docs/specs/bill-popular-names.md).

- **Governing constraint is voice-and-tone (non-partisan, honest sourcing): attribute, never adopt.** We show a name and, for official ones, where it comes from — we never let a loaded media nickname read as KYVKY's own characterization of a bill.
- **Two classes, stored and displayed separately by provenance / neutrality risk.** `official_short_titles TEXT[]` from the Kentucky LRC "Short Titles and Popular Names" list (neutral, official, sourceable); `editorial_popular_names TEXT[]` — media/advocacy names in no official list, **human-curated by Katie** (the editorial gate *is* the neutrality control; no automated harvesting). Bill page labels media names **"Also called"** with no disclaimer text.
- **Zero LegiScan quota.** LegiScan has no popular-name field (verified), so official names come from an LRC scrape (`src/lib/lrc-popular-names-parser.ts` + `npm run sync:ky:lrc-popular-names`), reusing the enrollment-actions scraper pattern.
- **Search matches both classes, normalization-tolerant** (punctuation, apostrophes, casing, spacing, leading "the") with light spelling tolerance; both arrays join the `search_vector` generated column at weight B (same tier as `topics` / `ai_summary`). Migrations **043/044** applied + verified on primary; 2025 RS bootstrapped from the fixture (a live LRC sync run is egress-blocked from the build env — Katie to run it).
- **Digest: media names now included, attributed.** Initially deferred to official-only; **resolved (Katie, 2026-07-24) to include them** — the digest shows an attributed "Also called:" line from `editorial_popular_names` alongside the official short title.

**Revisit if:** editorial curation volume outgrows manual entry (would need a review workflow, not automated harvest), or the LRC changes its short-titles page structure.

## 2026-07-24 — Dictated UI-fixes batch: favicon circle, /districts tile grid, three-column footer (PR #201)

A dictated round of UI refinements shipped alongside the design-system v1.1 work. Record kept in TASKS.md → Recently completed; the notable "why" calls:

- **Favicon refined from a rounded square to a circle, in a darker blue `#184D8F` — reverses the v1.1 white-on-blue rounded-square favicon (§ design-system v1.1).** The circle reads more distinctly at tab scale, and `#184D8F` is the logo blue `#1C5BAA` a few points darker in lightness so white-on-fill clears ≈8.9:1. Generated reproducibly by the committed, idempotent `scripts/generate-favicons.py` from `public/branding/mark-color-512.png` (single input-of-record) → `public/favicon.ico` + the `public/branding/*` set + the `src/app/{icon,apple-icon}.png` file-convention fallbacks. `apple-touch-icon`/`apple-icon` stay **full-bleed squares** (iOS applies its own squircle mask). **Fixed in passing:** removed the stock `src/app/favicon.ico` (present since the first commit) that collided with the branded `public/favicon.ico` — the dev server 500s on `/favicon.ico` and the stale default won in prod.
- **`/districts` index → responsive tile grid, every tile deep-links to the map.** The two-column text list became a House/Senate tile grid; all 138 tiles link to `/members/map?chamber=…&district=…` via a new `kyDistrictMapPath()` helper so a click lands on the interactive map with that district preselected. `/districts/[slug]` detail pages are **not** orphaned — member profiles still link to them and they stay in the sitemap.
- **Footer → three labeled `nav` columns** (Explore / Account / Learn more), each an `aria-label`led landmark with an overline heading (two-up on xs, three-up from sm).
- **Masthead + footer wordmark made non-selectable / non-draggable** (`user-select:none` + `draggable={false}`) so drag-select across the header no longer highlights it and the mark can't be dragged out as a file.

## 2026-07-24 — Design system v1.1 code migration complete (PR #202)

Milestone marker for the append-only timeline; the authoritative record is [design-system/audit.md](./design-system/audit.md) + [design-system/cleanup.md](./design-system/cleanup.md). The v1.1 code migration is fully applied: AA contrast promotions (`--success #15803D` / `--warning #B45309`), the `text.tertiary` metadata role + read-metadata migration, distinct party colors (indigo/rose/slate, unified with `bill-display.ts`), back-compat CSS alias retirement (Phase 4), and the radius reconciliation (Phase 3 — kept the 24px CivicCard look, named it `--radius-lg` / `rounded-card`, zero visual change). `tsc` + `lint` clean. **Only remaining open items:** font self-hosting (Aesthet Nova licensing — audit open decision #1, deferred) and the v1.2 dense-table archetype (open decision #4, deferred to v1.2). The white-knockout logo + favicon (open decision #3) is delivered and wired.

## 2026-07-27 — Cleared the residual dev/tooling `npm audit` advisories (9 → 0)

Same-day follow-on to the prod-bundle security pass (PR #206, which took audit 18 → 9 and deferred the rest). The residual 9 high advisories were all dev/tooling-only and each carried a real reason for deferral; both are now resolved with surgical, reversible changes. `tsc --noEmit` / `next lint` / `next build` clean throughout; `npm audit` ends at **0**.

- **`adm-zip ^0.5.17 → ^0.6.0`** (GHSA-xcpc-8h2w-3j85, crafted-ZIP 4 GB-allocation DoS). **Deferral note corrected:** adm-zip is *not* confined to gitignored scripts — it's imported by the tracked `src/lib/ky-legiscan-dataset-import.ts`, reached by `sync:ky:dataset` (weekly `legiscan-dataset-weekly.yml` Action) and `bulk-seed:ky`. But it is only the **fallback** ZIP parser (the primary path is the native-zlib `iterateZipEntries`, which handles LegiScan's store/deflate datasets), and it never enters the Next.js prod bundle — no `app/` or API route imports that module. The 0.5→0.6 breaking changes are limited to `extractEntryTo()` sub-directory preservation and best-effort utimes; the surface this repo uses (`new AdmZip(buf)` / `.getEntries()` / `.entryName` / `.isDirectory` / `.getData()`) is unchanged, verified with an isolated round-trip smoke test. So the fix is a clean bump, not a code-migration.
- **`overrides` brace-expansion pin `1.1.13` → `5.0.8` (blanket), replacing the scoped `minimatch@3.1.5 → brace-expansion` form.** Root cause of the whole eslint-devtree cluster (8 of the 9 advisories chained through `minimatch`): a newly-disclosed advisory **GHSA-mh99-v99m-4gvg / CVE-2026-14257** (unbounded-expansion OOM) publishes its affected range as a **flat `<= 5.0.7`**, so npm audit flags *every* brace-expansion below 5.0.8 regardless of major line — the prior scoped `1.1.13` pin, and even the `1.1.16`/`2.1.2` maintenance backports, can no longer satisfy it. **Why a blanket pin is safe here where it normally wouldn't be:** brace-expansion's single-function API is stable across majors, 5.0.8 ships a CJS `require` export, and the only consumers are `minimatch` 3.x/9.x/10.x used by dev-only lint tooling — `next lint` passing is the runtime proof. A single `"brace-expansion": "5.0.8"` dedupes the three tree copies (1.1.13 via `@eslint/eslintrc`, 2.1.0 via `@typescript-eslint`, 5.0.7 via `react-email`→`glob`) into one node. This **deliberately avoids** the alternative — letting `npm audit fix` drag the whole `eslint`/`@typescript-eslint` devtree, which historically **nets +1** advisory. Net lockfile effect is a **reduction** (−35 lines: the orphaned `balanced-match@1.0.2` / `concat-map` copies drop out); no `eslint`/`typescript-eslint`/`react-email` version drift.
- **`@types/adm-zip@^0.5.8` left in place.** adm-zip 0.6.0 bundles its own types, making the `@types` package redundant, but the two coexist without conflict (`tsc` clean). Removing it is a valid future cleanup, kept out of this pass to keep the diff minimal.

**Revisit if:** an `eslint` major upgrade eventually pulls a `minimatch`/`brace-expansion` that satisfies the advisory natively — at that point the blanket `brace-expansion` override can be dropped. Until then a targeted override is the correct, minimal lever.

---

## 2026-07-28 — New-verified-user Slack alerts made server-authoritative + moved off #status-reports

Fixes a real "lack of visibility" bug: verified signups were being silently missed and, when they did fire, were buried in the sync-digest firehose.

- **Root cause #1 (under-counting).** The `notifyNewUserSlack` alert fired only from `POST /api/me/ack-email-verification`, which runs only if the browser completes the fire-and-forget POST on `/auth/verify`. When that POST never lands (tab closed, JS error, mail-app link preview), Supabase still sets `auth.users.email_confirmed_at` but the app never learns it, so no alert fires. Production snapshot on 2026-07-28: **11 confirmed users, only 5 app-stamped, 6 confirmed-but-never-announced (55%).**
- **Root cause #2 (burial).** Even when it fired, the notice went through `webhookUrlForSyncDigest()` → **#status-reports**, drowned by hourly bills-sync digests, quota lines, `ky_sources` snapshots, accuracy audits, and link verifies.
- **Root cause #3 (silent).** `notifyNewUserSlack` no-op'd when no digest webhook was set, and the caller swallowed errors — a misconfig produced zero signal.

**Resolution.**
- **Server-authoritative off `email_confirmed_at`.** New reconciliation path keyed on the auth column, not the browser-driven `email_verified_at` (which stays app-controlled per migration 032). Migration **045**: adds `ky_user_profiles.signup_notified_at` (idempotency stamp) + SECURITY DEFINER RPC `ky_pending_signup_notifications(p_limit)` (service_role only) that returns confirmed-but-un-announced users via a join on `auth.users`. Backfill marks all currently-confirmed users as already-announced so no historical burst hits #user-signups (clear `signup_notified_at` to replay history).
- **Dedicated channel.** `notifyNewUserSlack` now posts to **`SLACK_WEBHOOK_SIGNUPS` (#user-signups)** with **no fallback** to the digest webhook — that fallback was the burial bug.
- **New pipeline.** `src/lib/new-signup-notifications.ts::runNewSignupNotifications()` claims each row (conditional null→timestamp update, so the cron and the ack fast-path never double-post), posts, and rolls the stamp back on post failure so the next run retries. Driven by cron `GET /api/cron/notify-signups` (`0 */6 * * *`, Bearer CRON_SECRET/SYNC_API_KEY) as the guarantee, and fired inline (fast path) from `ack-email-verification`.
- **Fails loud, to #errors.** Missing `SLACK_WEBHOOK_SIGNUPS`, a failed Slack post, or a cron exception escalate to `SLACK_WEBHOOK_ERRORS` via `notifySignupPipelineFailureSlack()`.

**Operator action required:** set `SLACK_WEBHOOK_SIGNUPS` (Incoming Webhook for #user-signups) in Vercel prod. Until then, the pipeline escalates a single "not configured — N pending" notice to #errors rather than dropping signups.

**Corrects stale note:** the 2026-06-16 entry says the alert is called from `welcome-email/route.tsx`; it had since moved to `ack-email-verification`, and as of this entry the trigger is the `signup_notified_at`-keyed pipeline above (cron + ack fast path), no longer gated on `email_verified_at`.

**Revisit if:** wanting alerts on *registration* (pre-verification) too — this pipeline is post-confirmation by design.

## 2026-07-31 — Health check: Vercel MCP gap recurs; bills-browse timeout hypothesis narrowed to a candidate index

Scheduled health check across connected monitoring services (GitHub Actions + Vercel MCP, per the daily "System health check" Routine).

- **Vercel MCP tools didn't load this session** despite `ListConnectors` showing the connector installed and `enabledInChat: true` — no `mcp__Vercel__*` tools were reachable via targeted `ToolSearch` queries (deployments, projects, logs, observability). Same class of gap as § 2026-06-09, § 2026-06-23, and the self-healed 2026-07-20 occurrence; § 2026-07-06 traced one prior instance to a missing team grant on the connector. Net effect: no Vercel deployment status or Sentry-surfaced runtime-error counts for the `ky_bills browse query failed` watch item could be pulled this check. GitHub Actions access was unaffected — all 6 workflows confirmed green on their latest runs, 0 open issues, 1 open PR (the rolling health-check PR).
- **`ky_bills browse query failed [count]` watch (open since 07-28, escalated 07-30)** — with no fresh telemetry available, used the gap to read the actual query instead. `fetchKyBillsBrowsePageUncached` (`src/lib/ky-bills-browse-server.ts`) — on the default no-filter path that `/bills`, `/members/[slug]`, and `/meetings` all hit — runs `ORDER BY session DESC, last_action_date DESC NULLS LAST` plus an exact `count()` over the full `ky_bills` table. `supabase/migrations/002_indexes_and_rls.sql` only indexes `session` and `last_action_date` separately (`idx_bills_session`, `idx_bills_last_action_date`); there is no composite index covering both sort keys together, so Postgres can't satisfy the two-column ORDER BY from an index scan and likely falls back to sorting the matching rows directly — a cost that grows every sync cycle as the current session's row count grows, structurally identical to the `ky_votes.roll_call` JSONB-scan bug PR #212 fixed via `045_get_votes_for_legislator_perf.sql`.
- **Not shipping a migration on this alone.** No `EXPLAIN ANALYZE` access this session (no Supabase/DB connector available) to confirm the planner is actually doing a full sort rather than something else (lock contention, pool exhaustion, etc.). Recorded as a concrete candidate rather than another "re-check tomorrow": if profiling confirms it, add `CREATE INDEX ky_bills_session_last_action_idx ON ky_bills (session DESC, last_action_date DESC NULLS LAST);`.

**Revisit if:** the Vercel MCP gap recurs again on the next scheduled check — three prior self-healed occurrences plus this one is enough to stop assuming it'll fix itself; worth checking whether the daily Routine's env (`env_011CUP9uJd4u7xGxxR4Sw2EE`) has a stabler grant than ad hoc sessions, or moving Vercel/Sentry checks to a manual dashboard cadence as floated 2026-06-23. Also revisit once the bills-browse query has actually been profiled — either confirming the composite-index fix or ruling it out.

---

## 2026-07-31 — Accuracy + health-check gap pass: verify stored data, alert on stalled pipelines

**Trigger.** A sweep of the accuracy-audit and health-check routines for missing checks, prompted by a standing inability to verify committees, meetings, and agenda contents. Branch `claude/accuracy-health-check-routines-vcervi`. Findings were confirmed against live primary data, not only by reading code.

### The committee/meeting/agenda blind spot — root cause

**The only agenda assertion was a hash that could not observe our own data.** `agendaContentHash` is computed from LRC's `rawText` *before* `normalizeKyGaAgendaLine`, while the stored `raw_text` is normalized. The checker recomputed that same upstream hash and compared, so it answered "has LRC edited this agenda since we synced?" and never compared a stored field. `raw_text`, `depth`, `item_kind`, `bill_number`, `bill_session_label`, `ky_bill_id`, and `sort_order` were all unverified — including the two most user-visible defects, a bill that fails to link and a flattened agenda hierarchy.

**That enabled a silent data-loss path.** The sync deletes a meeting's agenda rows before re-inserting; a failed insert was only `logError`'d — no counter, no status change. The meeting kept a valid hash over zero agenda rows, the hash comparison passed, and the committee page rendered a blank agenda. **Checked on primary: 0 meetings were in this state**, so the gap was undetectable rather than active. (Of 215 meetings with no agenda rows, 192 have a null hash — PDF/Wayback backfills that never had a parsed agenda — and 23 legitimately hash the empty payload.)

**Decision:** keep the upstream hash for what it is actually good for (change detection driving `agenda_updated` events) and document that limit in code, then verify stored agendas field-by-field against `deriveAgendaItems` — a new export that is now the single derivation used by *both* the sync and the checker. The checker previously carried its own copy of the hash; a checker that re-implements the sync can only ever agree with itself. Added the invariant "hash records agenda text but zero rows stored → fail", and an independent cross-check that a stored `ky_bill_id` points at the bill the line actually names (this one does not re-run the sync's lookup, so it catches genuine mis-resolution). **Trade-off:** field-level comparison mostly proves "stored matches what today's code would derive" — it catches stale rows, partial writes, and upstream edits, but a bug in the derivation itself would be agreed on by both sides. The bill-id cross-check is the one genuinely independent assertion.

**Meetings now match on `(committee_id, meeting_date)` with `time_and_location` diffed as a field.** Keying on it meant an upstream room or time edit read as "meeting missing" — a `fail` pointing at the wrong problem — while the stale row stayed live and still marked `scheduled`. When exactly one stored row exists for that date, it is treated as the same meeting with a changed time.

**Sync write failures now count.** `LrcCalendarUpsertStats` gains `errors`; committee/meeting/agenda/cancellation write failures increment it and the run reports `error` to `ky_sources` instead of `success`.

### Health check was a liveness probe

`/api/cron/health-check` ran `select('source_name').limit(1)` and **discarded the row**. At the time of this pass, primary had `lrc-enrollment-actions` in `error` (3h), `ordinances` stuck in `running` since 2026-05-20 (72 days), and `executive-orders` erroring for 105 days — all returning `{ok:true}`. Nothing anywhere read `ky_sources` for staleness or errors; the only 48h threshold in the codebase is `DataFreshnessNote`, a client component that warns *visitors*.

**Decision:** new `src/lib/source-health.ts` with a per-source freshness SLO registry mirroring the real `vercel.json` + GitHub Actions schedules (~1.5× the nominal interval, so one missed run is tolerated and a stopped pipeline is not), plus breach kinds `missing` / `error` / `stuck_running` / `stale`. Sources with no scheduled job are listed **explicitly** as unmonitored rather than ignored by omission, so an unrecognized source name surfaces as unknown instead of passing silently.

**Two verdicts, deliberately different consequences.** Infrastructure failures (env missing, Supabase unreachable) keep `503 {ok:false}`. Pipeline breaches return `200 {degraded:true}` plus an **edge-triggered** Slack alert (fingerprint in `ky_sync_state`, mirroring the LegiScan quota bands). **Why:** a late weekly sync is not the site being down and must not flip an uptime monitor red, but it is exactly the class of failure that went unnoticed — so it pages once per distinct breach set, not once per daily run. `HEALTH_CHECK_FAIL_ON_DEGRADED=true` opts into 503 for pipeline breaches.

**Also fixed:** `/admin/sync-status` selected `id, last_synced_at, last_status` — none of which exist on `ky_sources` (real columns are `source_name`, `last_sync_at`, `status`). PostgREST errored, `if (error || !data) return []` swallowed it, and the one human view of source health rendered permanently empty. It now shares the health evaluator, so the page and the Slack alert cannot disagree.

### "Did the pipeline actually produce data" — closed

`ky_sources` recorded `success` with `items_synced: 0` indefinitely, so a job running on schedule that had silently stopped yielding was indistinguishable from a healthy one. `lrc-calendar` reported success 4h before this pass while no `ky_committee_meetings` row had been written since 2026-07-26, and no live-calendar meeting exists after 2026-07-20 (every August meeting in the DB comes from the interim-PDF backfill, `scraped_at` 2026-05-22).

**The naive check would be wrong.** Zero output is legitimate for change-hash-gated syncs (bills, votes sync 0 for weeks during interim) and for interim weeks with no committee meetings at all. Treating any zero as a failure would alarm constantly. Two complementary assertions instead:

- **Structural parse assertion (`lrc-calendar`).** The parser already distinguishes *"LRC published day headings that say No meetings scheduled"* (`dayCount > 0`, a real empty week) from *"we parsed no day headings at all"* (`dayCount === 0`, we can no longer read the page) — and the sync **discarded that distinction**, collapsing both into `success` with `itemsSynced: 0`. The second case now reports `error`. **Why this matters:** the fetch still returns HTTP 200, so a page restructure or a 200-served maintenance page trips nothing else. Verified: the live fixture parses 5 day headings; a restructured page and a 200 error page both parse 0 and are caught.
- **Zero-yield tracking (all sources).** Migration **047** adds `last_nonzero_sync_at` + `consecutive_zero_syncs` to `ky_sources`, maintained in `updateSourceStatus`. New `stalled` breach kind driven by a per-source `maxZeroYieldHours` — **opt-in by design**, declared only where a prolonged zero is genuinely suspicious: `lrc-calendar` 21d (longer than any interim gap between meeting clusters), `lrc-committee-materials` 14d, `legislators` 7d. `bills` / `votes` / `dataset` / `lrc-popular-names` carry **no** budget precisely because their zeros are normal.

**Deploy ordering:** `fetchSourceRows` falls back to the pre-047 column set when the yield columns are absent, so this ships safely ahead of the migration — without it a missing column surfaces as "Supabase query failed", a false infrastructure alarm and the same class of bug that left `/admin/sync-status` silently empty.

**Verified** against the real `ky_sources` snapshot: today's 11-day calendar gap sits inside the 21-day budget and does not fire; the same state 12 days on does; rows lacking the yield columns produce no breaches.

**Open question this surfaced (not resolved):** whether the current live-calendar zero yield is a genuine interim gap or an upstream/parser break could not be confirmed — this environment's network policy blocks `apps.legislature.ky.gov`. The 21-day budget will answer it by ~2026-08-10 if the yield does not resume.

### Sampling: the efficiency problem and the coverage problem were the same problem

**`lookbackDays` / `ACCURACY_DAYS` was dead config** — defined, documented as a lookback, read by zero checkers. So the bills sample was uniform over all 22,547 rows, ~92% of which belong to closed sessions whose upstream record is frozen. Most of each run's LegiScan budget re-verified bills that cannot drift, while the 1,737 current-session rows were sampled at their population share.

**Decision:** replace it with a real `activeDays` (`ACCURACY_ACTIVE_DAYS`, default 365; `ACCURACY_DAYS` still honoured as an alias) and `activeShare` (default 0.75), and add `sampleTableSplit` — most of the draw from bills with recent `last_action_date`, the remainder still rotating across history so old rows accrue coverage. **Why 365 and not 14:** during interim no bill has action inside a short window, so a 14-day window would select nothing; a year keeps the current session in scope year-round. **Side benefit:** shrinks the dominant key scan from ~23 pages to ~2.

**Key scans are now memoized per run** by an explicit `cacheKey`. `sampleTable` paged the entire filtered key set on every call — ~22k UUIDs to choose 40 rows, and `ky_bills` was scanned three times per run — using the same deep-`range()` shape already implicated in production statement timeouts.

**`reviewSummaries` sampled `ky_bills` with the bare `cfg.seed`**, the same stream `checkBills` uses, unlike every other co-sample in the file. Because bottom-k over the ~4.9k rows carrying an `ai_summary` lands at nearly the same hash quantile as bottom-k over the full corpus, the two samples overlapped almost entirely — the LLM pass was re-reviewing bills that had just been checked deterministically. Given its own stream. (An earlier note that `ai_summary` was null corpus-wide is out of date: 4,936 rows carry one.)

**Not changed:** bottom-k consistent sampling itself. Coverage is still memoryless — ~0.18%/run — and a stateful `last_audited_at` rotation would give real coverage guarantees. Deferred rather than dropped; `ky_accuracy_findings` is the substrate for it.

### Triage and reporting

- **Grouped by root cause.** One status-mapper regression across 30 bills used to render as eight near-identical lines plus "…and 22 more". Findings now group by `(domain, field-or-message, severity)` with an affected count and one worked example. `Finding.url` — collected by checkers, never rendered — is now shown.
- **History (migration 046).** `ky_accuracy_runs` + `ky_accuracy_findings`, fingerprinted over `(domain, entity, field, message)` — deliberately **not** `expected`/`actual`, so a value drifting to a new wrong value still reads as the same open issue. The digest now splits "new" from "recurring for <age>". Recurrence is read **before** the run is written, or every finding matches itself. Persistence is best-effort and never fails a run, so the code ships safely ahead of the migration. **Migration 046 is not yet applied to primary.**
- **Upstream outages no longer read as drift.** Per-item fetch failures degrade to `warn`, so a total LegiScan outage produced 40 warnings, `checked: 0`, exit 0, and a header saying "warnings". Checkers now count `upstreamFailures`; a domain failing ≥50% of ≥5 attempted items is reported as an upstream outage, escalated as an operational error, and named in the status line. **This is a deliberate narrowing of the 2026-06-03 "green = the agent ran" policy:** content findings still keep CI green, but "the agent ran and verified nothing" is now operational, which is what that policy always intended.
- **Slack cap raised 3,500 → 38,000** (Slack's limit is ~40k). The old cap truncated whole trailing sections, so `materials` and `llm` were the first to vanish on a noisy run — precisely when they mattered.
- **Per-domain deadline** (`ACCURACY_DOMAIN_TIMEOUT_MS`, default 10m). The LegiScan client retries 5× on a 60s timeout with backoff, so one hung bill can burn ~5.5 minutes and eight can exhaust the 45-minute workflow ceiling, killing the run with no report (the 2026-06-21 cancellation). A breach is reported as `skipped`, not `error` — usually upstream slowness rather than a bug — and the outage escalation above covers a domain that keeps producing nothing.

### Verification

Agenda logic exercised against `fixtures/lrc/legislative-calendar-live.html` (80 agenda lines): a faithful agenda yields zero findings, while a dropped line, an unresolved bill link, a flattened `depth`, a mis-resolved `ky_bill_id`, and a fully lost agenda are each caught. Source-health evaluator run against the real `ky_sources` snapshot: flags `lrc-enrollment-actions`, stays quiet on the paused sources, recovers cleanly. Report grouping and outage escalation verified on synthetic summaries.

### Not addressed (backlog)

- Stateful `last_audited_at` sampling rotation for real coverage guarantees.
- Verification beyond the live calendar's ~5-day window — 146 upcoming and all backfilled historical meetings are still unverified.
- `member_refs` (drives the committee Members section), `ky_committees.chamber` (a regex guess that drives the chamber filters), and `profile_url` are displayed and unverified.
- `ky_votes.nv_count` is stored, rendered on bill detail, and never compared.
- Dead-man's switches: 6 of 9 Vercel crons have no Sentry monitor, including the health check itself; the `lrc-calendar` monitor in `sentry-sync-cron.ts` still points at a job that moved to GitHub Actions.
- `verify:recent-ship` is a dangling npm script (`scripts/verify-recent-ship.ts` does not exist).

---

## 2026-07-31 — Addendum: the stalled-pipeline check shipped inert

**Caught while verifying migration 047 against the real `ky_sources` rows after merging PR #214.** The seed only backfilled `last_nonzero_sync_at` for sources whose *last* run yielded (`items_synced > 0`), leaving it NULL for exactly the sources the check exists to watch — `lrc-calendar` among them.

**Why that broke the check.** With the column NULL the evaluator fell back to `last_sync_at`, which advances on **every run**. The measured "hours without yield" therefore reset each time the job ran, so a genuinely stalled source could never breach its budget. The check would have stayed silent forever on the one source that motivated it.

**Fix, two parts:**
- **Data/migration:** seed a baseline for *every* existing source, not just recently-yielding ones. History we never recorded cannot be reconstructed, so the clock honestly starts from the last observed run — `lrc-calendar`'s 21-day budget now runs from 2026-07-31.
- **Code:** the NULL fallback is now `created_at`, a fixed anchor, never `last_sync_at`. A moving fallback is the bug; the comment in `source-health.ts` says so explicitly so it does not get "simplified" back.

**Lesson worth keeping:** the original fallback was written to avoid false alarms on history we never recorded, and it did — by disabling the check entirely. A guard that suppresses noise by making a detector unfalsifiable is worse than the noise. Verifying against the real post-migration rows, rather than the synthetic fixtures used pre-merge, is what surfaced it.

---

## 2026-07-31 — Hardening pass: corpus verification, false-alarm removal, triage agent

**Trigger.** Follow-up to § 2026-07-31 (accuracy + health-check gap pass), closing the operational items and coverage gaps that entry left open. The three verification checkpoints were run manually first (GitHub Actions `workflow_dispatch`) rather than waiting for schedule; two of them changed what got built.

### The live-calendar question, closed

Manual run of `sync-lrc-calendar.yml` logged **`Parsed 5 days, 0 scheduled meetings`**. `dayCount > 0` means the page parses fine and the new day-heading assertion correctly stayed quiet — the zero yield since 2026-07-20 is a **genuine interim gap, not a parser break**. The open question from the previous entry is resolved, and the assertion is validated on its healthy-empty-week path. (The earlier entry could not settle this because the sandbox's network policy blocks `apps.legislature.ky.gov`; dispatching the workflow runs it from GitHub's network instead. Worth remembering as the general escape hatch for upstream checks.)

### Two false alarms removed — the same bug shape, twice

**`lrc-enrollment-actions` was permanently red for an expected condition.** The sync walks every session in `KY_SESSIONS` (22), and LRC publishes an enrollment-actions page only for recent ones, so the rest 404. `fetchEnrollmentActionsHtml` returned `null` for a 404 and for a genuine network failure alike, and the caller counted both as errors — hence "11 session fetch error(s)" and a red `ky_sources` row on **every run since the source shipped**. Now a discriminated `ok | absent | failed`; only `failed` counts, `absent` is tracked and logged.

**This is the identical shape to the calendar bug fixed in the previous entry** ("LRC says no meetings" vs "we can't read the page", collapsed into one `success` with 0 items). Two independent instances of the same anti-pattern — *distinct outcomes flattened into one sentinel value, then interpreted as the wrong one* — suggests it is worth watching for elsewhere. **The tell:** a function returning `null`/`false` from more than one `return` for materially different reasons.

**Lesson recorded:** a check that is always red is worse than no check, because it costs the same attention and carries none. Both fixes are about restoring signal, not about suppressing errors.

### Committees: the domain verified nothing during interim

Every check in `checkers/committees.ts` depended on the live calendar, which lists only the current week — so an empty week (most of the interim) returned `skipped` with **none** of the ~390 stored meetings or ~2,000 agenda rows examined, most of which arrived via Wayback/PDF backfills that no upstream diff will ever revisit.

**Decision:** add a `checkStoredCorpusInvariants` pass that runs **first and unconditionally**, so the domain always does real work and the live diff becomes an addition rather than the whole thing. Every early return now carries the invariant count, so the digest no longer reports "0 checked" on a quiet week.

**Every invariant was sized against production before being written** — the discipline that mattered most here:

| invariant | violations at time of writing |
|---|---|
| hash records agenda text but zero rows stored | 0 |
| agenda `sort_order` not a contiguous 0..n-1 run | 0 |
| `ky_bill_id` points at a different bill than the line names | 0 |
| a named bill that never resolved (renders as plain text) | **12** |
| agenda present but `member_refs` empty | **1** |
| material linked to another committee's meeting | 0 |

**`BR nn` excluded deliberately.** Of 17 unresolved agenda bill refs, 5 are bill-request numbers — pre-filed drafts an interim committee discusses before a bill gets an HB/SB number, which have no `ky_bills` row *by design*. The remaining 12 are real: the bill exists but `bill_session_label` is NULL, so the lookup key missed — stale rows from before session inference landed, fixable by re-syncing those meetings. Flagging the BRs would have been permanent noise; not splitting them would have made the whole check untrustworthy.

### Real defect surfaced: 45% of committee materials are duplicates with a dead URL

**802 of 1,773 `ky_committee_materials` rows carry the superseded flat `/CommitteeDocuments/{meeting_id}/…` URL shape, and all 802 have an exact nested twin** (same `committee_id`, `title`, `meeting_date`). Each document therefore renders **twice** in the materials section, and the superseded copy 404s. **263 are dated this year** — documents users would actually click.

**Decision: report, do not delete.** Deleting 802 production rows is a destructive, irreversible action and belongs to the operator, not to a verification change. The checker reports it **once** as a systemic finding naming the cleanup, and excludes those URLs from the new reverse diff — which would otherwise have put a double-digit count on ~10 of 12 sampled committees on every run. **Same principle as the `photo_url` systemic-difference guard:** one data defect with one fix is one finding, not N.

**Backlog:** a cleanup migration deleting the superseded rows (the nested twins carry identical content), then a `probe:committee-links` pass to confirm no live links were lost.

### Triage agent on the check workflows

Both `accuracy-audit.yml` and the new `source-health.yml` now run `scripts/triage-findings.ts` after a successful check. It reads what the checks **recorded** (`ky_accuracy_runs` / `ky_accuracy_findings` + live source health), including how many days each fingerprint has been recurring — the one signal that materially changes triage and that the model cannot infer from finding text — and posts an operator-facing summary to the status channel.

**Boundaries, extending the § 2026-06-03 advisory/deterministic split:**
- Given **only recorded findings**; it never re-derives or fetches primary sources, so it cannot invent drift.
- Never changes a severity, never closes a finding, never fails a workflow (`continue-on-error`).
- Posts to **#status-reports, never #errors** — interpretation of already-reported findings is not a new alert, and escalating it would undo the "green = the agent ran" separation.
- **Silent on a clean run.** A daily "all clear" is precisely the noise that makes a channel unreadable.

**Not yet exercised end-to-end:** the model call needs `ANTHROPIC_API_KEY` in a workflow, so it runs for the first time post-merge.

### Monitoring

- **`source-health.yml`** (new, 02:00 UTC) runs the same evaluator as the Vercel cron from a second scheduler, deliberately ~12h out of phase. The health check was itself unmonitored: if the Vercel cron stops firing or `CRON_SECRET` rotates, the thing that would have complained *is* the thing that stopped. Both paths share one evaluator and one edge-trigger fingerprint, so they cannot disagree or double-page.
- **`markSlackErrorNotified(delivered)`** — a failed Slack post no longer drops the `.slack-notified` sentinel. It previously stood the workflow fallback down too, leaving the failure reported nowhere; `postToAlertsAndSupport` and the `notify*` functions now return delivery status.
- **Sentry cron monitors** — removed the stale `lrc-calendar` entry (that job moved to GH Actions and the monitor would fire perpetual missed check-ins); added the three uncovered Vercel sync crons.
- `sync-ky-bills-status.yml` gained `timeout-minutes`; dangling `verify:recent-ship` removed from `package.json` and `.intent/config.json`.

### Data gap found, not fixable here

**`ky_votes.nv_count` is NULL on all 6,944 rows** while `absent_count` is 100% populated. The sync writes it and migration 035 added it, but no vote has synced since (interim, `items_synced: 0`), so the NV chip renders 0 for every vote. The new `nv_count` check skips NULL as not-yet-backfilled — it can only reveal this once votes re-sync. **Needs a backfill**, not a checker change.

### Still open

- Cleanup migration for the 802 duplicate material rows (above).
- Re-sync the 12 meetings whose agenda bill refs have a NULL `bill_session_label`.
- `ky_votes.nv_count` backfill.
- Corpus invariants prove internal consistency, not agreement with LRC. The live-calendar diff is still the only upstream comparison for meetings and still covers only the current week; verifying backfilled history needs a different source (committee profile pages or the interim PDF).
- Stateful `last_audited_at` sampling rotation (from the previous entry) — `ky_accuracy_findings` is the substrate but it is not built.
- `/api/cron/notify` Sentry alert rules remain unconfigured (`TASKS.md`).

---

## 2026-07-31 — `ky_bills` browse timeout profiled: the composite-index hypothesis is wrong

**Closes the open watch item** from § 2026-07-31 (health check), which recorded a candidate index and explicitly could not confirm it: *"No `EXPLAIN ANALYZE` access this session (no Supabase/DB connector available)."* This session had Supabase MCP access, so the hypothesis could finally be tested rather than carried forward.

**The proposed fix would not have worked.** The hypothesis was that `ORDER BY session DESC, last_action_date DESC NULLS LAST` cannot be satisfied from the two single-column indexes and falls back to a full sort, and that `CREATE INDEX ky_bills_session_last_action_idx` would fix it. The plan shows otherwise:

```
Limit  (actual time=3.602..3.607 rows=24)
  -> Incremental Sort  (actual time=3.600..3.602 rows=24)
       Sort Key: session DESC, last_action_date DESC NULLS LAST
       Presorted Key: session
       -> Index Scan Backward using idx_bills_session  (actual time=0.026..2.811 rows=1738)
```

Postgres already walks `idx_bills_session` backwards and uses an **incremental sort**, top-N heapsorting only within the leading session group (1,738 rows, not 22,547). A composite index would eliminate that small sort and nothing else. **Decision: do not ship it** — it would add write cost on every sync for no measurable gain. This is a plan-shape fact, not a timing artifact, so it holds regardless of load.

**The actual cost is the exact `count()`.** `fetchKyBillsBrowsePageUncached` issues `select('id', { count: 'exact', head: true })` alongside the row query. That is a **`Seq Scan` over the whole 84 MB heap** (22,547 rows / 5,785 buffer pages):

| run | count(*) | browse rows |
|---|---|---|
| cold / contended | **4,254 ms** | 247 ms |
| warm | 11–25 ms | 3.7 ms |

Warm it is trivial; cold or under contention it blows past the 3 s anon `statement_timeout`. **That variance is the tell** — it explains why the error appears ~11×/day rather than on every request, which a uniformly-slow query would produce. The cost also grows with every sync cycle, matching the observed climb.

**Recommended fix (not shipped here):** use PostgREST `count: 'planned'` for the **unfiltered** browse path only — the planner estimate is 23,426 against an actual 22,547, 3.9% off, which is fine for pagination — or cache the unfiltered total. Filtered paths keep exact counts; they are selective and cheap. Left unshipped deliberately: it changes a number users see, so it wants a product call rather than being folded into a verification pass.

**Incidental:** `pg_stat_user_tables.last_analyze` is **null** for `ky_bills` (last autovacuum 2026-07-22, 1,525 dead tuples). Planner estimates are running off autovacuum-only stats; a manual `ANALYZE` is worth doing regardless of the above.

**Method note worth keeping:** the first measurement of each query was 20-400× slower than steady state. A single `EXPLAIN ANALYZE` would have supported almost any conclusion — the plan *shape* is what actually refuted the hypothesis, and the timings only mattered once repeated.

---

## 2026-08-11 — Daily health check: the 2026-08-10 "blank-agenda backlog cleared on its own" retraction

**What the 08-10 entry claimed:** a re-verification query found 0 meetings in the (non-empty `agenda_content_hash` AND zero `ky_committee_agenda_items` rows) state, and attributed the historical 84-meeting backlog to the weekly LRC sync re-deriving items over time as hashes changed — no code fix, no repair script.

**What actually happened, same evening.** ktoepp manually triggered `accuracy-audit.yml` (run `31427099436`, `seed=1072134505`) at 20:02 UTC, a few hours after that entry was written. It found the identical defect signature — `agenda_content_hash records agenda text but no ky_committee_agenda_items rows are stored (agenda lost on write)` — on **81 of 408** committees checked (plus 9 `sort_order`-gap warns, the same underlying symptom). The dates span 2024-12 through 2026-08-06, i.e. both the "already-resolved" historical backlog and current-week meetings. The 08-10 verification query was real but scoped wrong, or ran against a state that had already regressed by evening — either way, "cleared on its own" was false, and the backlog was never self-healing.

**Root cause, found and fixed same day (PR #238):** `ky-lrc-calendar-sync.ts` replaced a meeting's agenda by issuing a `DELETE` and then an `INSERT` as two independent PostgREST calls. Any insert failure — a network blip, a bad row — left the delete committed and the meeting silently empty, while `agenda_content_hash` (written separately, unconditionally) kept recording the correct source text. This is exactly the shape of bug the "cleared on its own" theory couldn't distinguish from a genuinely-fixed backlog: a query for "current state" can't tell a permanently-resolved row from one that will drop its agenda again on the next sync that happens to hit a transient insert failure.

**Fix:** migration **050** (`supabase/migrations/050_ky_replace_agenda_items_rpc.sql`) adds `ky_replace_committee_agenda_items(p_meeting_id uuid, p_rows jsonb)`, a `SECURITY DEFINER` plpgsql function that performs the delete and insert inside one Postgres transaction — a failed insert now rolls the delete back, so the previous agenda survives instead of being silently emptied. The sync (`src/lib/ky-lrc-calendar-sync.ts:421`) now calls this RPC instead of two raw calls. Same-day PR #239 separately cleared the run's 8 remaining LLM-review warns (audience-hedge overreach in three `ai_summary`s, four bill `topics` misclassifications, and two glossary citation/precision fixes). Both merged; production (`dpl_HRo62vVMEjy2kUoFXmWqvhF9s5ua`, 2026-08-10 23:41 UTC) has the fix.

**Open verification gap, carried to the next check.** Migration 050 is a schema change and this repo's migrations are applied manually (`npm run db:apply-sql` / SQL editor) — a Vercel code deploy does not apply it. As of this check (2026-08-11 ~12:20 UTC) no `sync-lrc-calendar` run has executed since the fix deployed (last run 08-10 18:57 UTC predates the 20:55 UTC deploy; the 08-11 12:00 UTC scheduled run was ~20 min late, not yet alarming). **If migration 050 was not applied, every sync will now hard-error** on `db.rpc('ky_replace_committee_agenda_items', …)` with a "could not find function" PostgREST error — worse than the old silent-partial-failure behavior, since it fails every meeting rather than occasionally one. Next check: read the next `sync-lrc-calendar` run's logs for that specific error, and/or re-run `accuracy-audit.yml`'s committees checker to confirm the fail count actually dropped from 81.

**Method note for this routine, going forward:** a "0 rows in this bad state" query is not sufficient evidence that a write-path bug is fixed — it only proves the *current* state is clean, which a still-broken write path will produce by coincidence whenever nothing has failed *yet*. Closing a defect like this needs either (a) a code-level fix to the write path itself, or (b) if genuinely believed self-healing, a repro across multiple sync cycles under conditions that previously triggered it (e.g. injected insert failures) — not a single point-in-time count.

### Also this check (not code issues, no action)

- **`Legislator links — weekly sync + verify` run #22 (2026-08-10, scheduled) failed** on `Sync legislators from Open States`: OpenStates `/people` returned 504, 504, then 502 across all 3 retries. Same intermittent-upstream pattern documented in § 2026-07-22 and the 2026-08-05 TASKS.md note (OpenStates cold-endpoint 502/504s, self-healing, no code fix warranted). Vercel's 24h `get_runtime_errors` shows only this same signature (2 occurrences) plus the downstream `[health-check] 1 of 8 monitored sync sources are unhealthy` message it produces — one blip, not two issues.
- **`accuracy-audit.yml` run #16's `bills` checker crashed** (`ERROR — TypeError: fetch failed`, 0 bills checked) — separate from the committees findings above, likely a network-level transient. Watching for recurrence on the next scheduled run (Sunday 08-16) before treating as more than a blip.

---

## 2026-08-11 — Accuracy checker: one error taxonomy, honest exit codes, dismissible findings

Three PRs merged today (#241, #242, #243) reshape the accuracy-audit system so its runtime behavior matches what its header comments have long claimed. Captured here so the taxonomy does not get relitigated on the next change.

### The taxonomy is now enforced in one place

`src/lib/accuracy-audit/types.ts` owns:

- `isTransientUpstreamError(e)` — HTTP 5xx / 429, gateway timeouts, common `ECONN*` codes, text-matched variants for clients that wrap the upstream status into a message.
- `classifyCheckerError(e) → 'upstream_outage' | 'crash'`.
- `outageResult` / `crashResult` / `terminalResultFrom` factories, used by every checker's terminal `catch` block.

**Before:** legislators + committees had ad-hoc `if (isTransientUpstreamError)` blocks; bills + votes decayed to per-item `warn` findings and relied on the report layer's outage ratio; materials never counted `upstreamFailures` at all (a full LRC outage read as content drift); llm-review's Anthropic `catch` produced three warns indistinguishable from real drift. Same event on the same wire read differently depending on which checker saw it.

**After:** every checker routes through the same helpers. Materials and llm-review now increment `upstreamFailures`, so a full LRC outage or a full Anthropic outage lands in the `upstream outage` header state instead of confusing the digest.

### Exit-code contract, matched to the header comment

`hasOperationalError` is **crashes only** (`erroredDomains.length > 0`). Upstream outages exit 0 with a visible outage banner; they are not our bug to page on, and paging on every hiccup trained us to skim past `#errors`. The header state machine now goes:

`operational error` (crash) → `upstream outage` → `under-coverage` → `content failures` → `content warnings` → `all clear`

Content `fail` findings still surface but do not fail CI, per § 2026-06-03.

### Under-coverage as a first-class state (#243)

A checker returning `checked = 0` with no error or outage used to headline `all clear` — exactly what a Supabase auth token silently returning an empty set would produce. `DEFAULT_COVERAGE_FLOORS` sizes a per-domain minimum against production totals (legislators 100 / 138 seats, bills 5 / 40, and so on); `applyCoverageFloors` annotates the result and the digest headlines `under-coverage (bills, votes)` between outage and content states. Overridable per domain via `ACCURACY_<DOMAIN>_MIN_CHECKED=0` to opt out.

### Session-scoped fingerprint (#242)

`findingFingerprint` hashes `(domain, entity, field, message, session)`. Bill numbers repeat every session — 17 different `HB142`s exist across 2010–2026 — so the old payload collided across sessions and labeled a fresh 2026 defect as "recurring for 300+ days." Only bills-domain findings populate `session` today; other domains have globally-unique entity keys (`roll_call_id`, `openstates_id`, committee slug) and hash on an empty session component, keeping their fingerprints stable across the change.

Existing `ky_accuracy_findings` rows are not re-keyed. Bills-domain recurrence reads "new" for one cycle after the migration lands and then behaves correctly.

### Deferred rotation stamps (#242)

`sampling.ts` accepts `rotation.stamp: 'defer'`. Chosen keys buffer in a per-run map; the orchestrator calls `finalizeRotation(scope, 'commit' | 'discard')` after the checker's disposition is known. Commit on real success (`!error && !outage && !skipped`), discard on anything else, and **always discard in `--dry-run`**. An outage week no longer pushes unverified rows to the back of the queue, and repeated `npm run audit:accuracy:dry` no longer silently shifts stateful rotation.

### Dismissed findings (#242)

Migration 052 adds `ky_accuracy_dismissed_findings(fingerprint PK, reason, note, added_by, dismissed_at, expires_at)`. Filtered out at the aggregation boundary in the orchestrator, so the digest, the `ky_accuracy_findings` write, and the LLM triage payload all see the same view. `npm run audit:dismiss list | add | remove` from `scripts/dismiss-finding.ts` manages the table. Every finding now prints its fingerprint as `[fp=…]` in the console output so an operator can copy-paste.

Expiry is filtered in code, not by the index — Postgres refuses `now()` in an index predicate (`42P17: functions in index predicate must be marked IMMUTABLE`) because `now()` is `STABLE`, not `IMMUTABLE`. Frozen anchor dates in the predicate would have been worse than the runtime filter at this cardinality.

### Concurrency + dry-run hardening (#243)

- `accuracy-audit.yml` gains `concurrency: accuracy-audit` with `cancel-in-progress: false`. Two overlapping runs used to interleave writes to `ky_accuracy_findings`, and each run's `fetchRecurrence` saw the other's fresh rows and mislabeled new findings as recurring.
- `--dry-run` now forces `skipLlm = true` (so a preview does not spend Anthropic tokens) and forces rotation `discard`. Explicit CLI `--skip-llm` still wins if an operator specifically wants to debug the LLM pass in dry mode.

### Triage boundary is enforced mechanically, not by norm (#241)

`scripts/triage-findings.ts` reads `outage`, `outageSource`, `underCoverage`, `coverageFloor` from `domain_summary` and passes them to the model separately from findings. Findings belonging to outaged domains are filtered before the payload is built, so the model cannot advise on "drift" for a source that was down. Finding fields are whitespace-normalized and clipped to 240 chars before landing in the prompt — raw upstream HTML in `expected` / `actual` was reaching the model unfiltered. System prompt teaches the crash / outage / drift / advisory taxonomy and instructs the model to ignore imperative-looking finding text.

### Notification wording is uniform

`KY Vote — <thing>` header across the accuracy digest, triage follow-up, source-health, health-check failure, and the workflow fallback. Small change, but a scanner can spot the source at a glance.

### Docs

`docs/accuracy-audit.md` is the reference for the taxonomy, exit codes, sampling / rotation, fingerprinting, dismissed findings, notifications, triage boundary, how to add a new checker, and the `ACCURACY_*` env vars. Header comments in code remain authoritative for anything not covered there.

### Still open

- **Materials `checked` unit split** — the field currently sums committees-diffed and link-targets-probed; `passed/checked` reads uninterpretable. Addressed in the same PR that added this entry.
- **LLM cost cap + glossary cache.** `activeDays` widening balloons cost silently. Glossary entries are re-sent every run.
- **Retention on `ky_accuracy_findings`.** Fingerprint scans are already per-fingerprint full-history sorts. Fine now, slow at a year.
- **Trend view.** `ky_accuracy_runs` is written weekly and read by nothing.
- **Vercel monitoring digest routine** (formerly "System health check") narrowed to read-only Vercel MCP output; first exercise pending.
- **Retired the daily kyvky.com spot-check routine** — the weekly audit covers all five of its domains with better fidelity, rotation, and history.

---

## 2026-08-21 — LegiScan Push vs Pull: stay on Pull; the "97% ceiling" was a pre-fix read-path artifact

Triggered by LegiScan's 2026-08-18 reply to the nonprofit-pricing email (Notion → Strategic Hub → Drafts to Send, draft 1). Their answer moved four things: no NPO discount on the API line; published Pull pricing (2-state 100k = $1,100/yr, 5-state = $1,400/yr); overage is a hard reset, not billing; and **Push exists** — full replication of the subscribed states refreshed every 4h, which in their words makes "the Pull interface largely irrelevant." They also reframed the free cap: the Public limit is set at *3x a typical single-state use case*, so maxing it out off-peak on one state means "query spend is not optimized," not that the state has outgrown the tier. Push pricing was not quoted; that is the standing follow-up.

**Decision: do not re-establish a push/pull workflow, and do not price Push yet.** The premise the whole question rests on is stale.

### The number that drove this was already fixed two months before the email went out

`ky_sync_state.legiscan_query_counter` holds the real monthly series:

| Month | Queries | % of 30,000 |
|---|---:|---:|
| 2026-04 | 917 | 3.1% |
| 2026-05 | 17,265 | 57.6% |
| 2026-06 | **29,164** | **97.2%** |
| 2026-07 | 5,443 | 18.1% |
| 2026-08 (through 08-21) | 750 | 2.5% |

June's 29,164 is the number quoted in the funder budget, in the pricing email, and on three Notion strategy pages. It is not a baseline — it is the last month before [§ 2026-06-26 — Bill detail rendered entirely from the DB](#2026-06-26--bill-detail-rendered-entirely-from-the-db-no-live-legiscan-on-the-read-path) shipped. Until that fix, the bill-detail **read path** issued up to 12 `getRollCall` calls per bill on every cache miss, so quota scaled with **page traffic**, not with legislative activity. That is why May and June — both interim months, when the General Assembly was producing almost nothing — were the two most expensive months on record.

Post-fix the read path makes zero LegiScan calls. July ran 5,443 and August is tracking ~1,100/month. **Steady-state pull spend is 2–18% of the free cap, not 97%.**

This also means the pricing email's framing was accurate about the *mechanism* ("usage is driven by a sync job polling for status changes rather than by visitor traffic") but had it backwards for the month it cited: June's spend was overwhelmingly visitor-traffic-driven. LegiScan diagnosed an optimization problem from the outside; we had already found and fixed it from the inside, seven weeks earlier.

### The Pull loop already implements what their Crash Course prescribes

Checked line by line against `docs/reference/legiscan/LegiScan-API-Crash-Course.txt`:

- **Work Loop** — `syncKyBillsByHash` polls `getMasterListRaw`, compares `change_hash` against the stored value, and spends a `getBill` only on changed/new bills. Idle runs cost ~2 calls.
- **Hashes** — used on both axes: `change_hash`/`bill_id` for bills, `dataset_hash`/`session_id` for archives (`legiscan-dataset-weekly.yml` skips unchanged sessions at zero download cost).
- **Datasets** — `sync-ky-dataset.ts` already pulls whole-session ZIPs at ~1 call per session; [§ 2026-07-31](#) established the cost lesson (re-importing a session from the dataset is ~13 calls vs ~6,944 for the equivalent per-bill backfill).
- **Local caching** — in-process response cache plus a 7d `getSessionList` cache in `ky_sync_state`.
- **Quota guard** — `checkLegiscanQuotaForSync` holds all callers at 95%, and the client is the single chokepoint.

There is no obvious optimization left on the table that Push would buy us. What Push buys is *replication*, and we do not want a replica: we want a small, purpose-shaped subset (KY bills, votes, people, committees) upserted into a schema built for this product's read patterns. Adopting Push means standing up and maintaining their full SQL schema plus the turnkey client, for a corpus we deliberately do not store.

### Where Push would actually earn its price

Not on Kentucky. The case to re-open is **two states at session peak**, which is the one load we have never observed post-fix:

- Every month in the counter is either pre-fix or interim. The 2027 Regular Session (Jan–mid-Apr) is the first honest test of the current architecture under session load.
- Rough sizing for one state at session peak: ~150 `getMasterListRaw` + one `getBill` per bill-change event (a few hundred a day on busy days) + votes + the weekly audit ≈ **8,000–15,000/month**. Comfortable alone; **16,000–30,000 for two states**, which is the first number in this whole exercise that actually approaches the cap.
- So the sequence is: instrument → observe one real session → *then* decide, with the WV decision as the trigger rather than a stale percentage.

### Trade-offs accepted

- **Freshness stays at ~4.8h** (4× 6-hourly GH Actions + the 05:00 UTC Vercel cron), versus Push's 4h. Effectively a wash, and neither is same-hour.
- **We stay exposed to a per-bill `getBill` fan-out** during a high-activity session. Mitigated, not eliminated, by moving the weekly reconcile onto the Dataset path (below) — the deferred idea from [§ 2026-06-26 quota-guard](#2026-06-26--legiscan-quota-guard-moved-into-the-client--edge-triggered-slack-alerts), now worth doing on its merits rather than as insurance.
- **We defer a vendor conversation** that is already open and warm. Accepted: asking for Push pricing now would be asking against a number we have just disproved.

### Loose end worth closing regardless

LegiScan said they hold **no API keys registered to `kyvky.com`** and cannot see our usage. Whatever key `LEGISCAN_API_KEY` carries sits under some other account or domain. That is worth resolving before any paid tier is discussed — and their Housekeeping rules make it sharper than a billing nicety: *"Creating multiple Public API service keys is prohibited and will result in suspended access."* Identify the account the key belongs to before registering anything new.

**Revisit if:** the 2027 session pushes a single Kentucky month past ~20,000 queries; or the second state is committed and instrumented session data projects two states over ~25,000; or LegiScan changes the Public tier. Not before.

---

## 2026-08-22 — First-person copy on `/about` and in the welcome email

Katie asked to "open up a bit" about the project — how it was made and who made it — on the two surfaces where a newcomer first meets it. Source material came from the Notion strategic hub (Master Narrative, Messaging & Descriptions, Partnership & Distribution Targets, the LinkedIn positioning doc); every claim was re-verified against the repo before it shipped.

**Two surfaces, deliberately different lengths.** `/about` carries the full account in three new sections — **Why this exists**, **Who builds it**, **How bill summaries are written** — placed above the existing Data sources card so the human context arrives before the plumbing. The welcome email gets only a short signed note between the last card and the footer, with **More about the project →** carrying readers to `/about`. Rationale: the email is transactional and its job is orientation; a founder essay in a setup email is the kind of thing that trains people to skim the next one. Short there, complete on the site.

**Why first person at all.** The voice guide's **Honest sourcing** principle already says our willingness to state limitations is a trust asset. "A solo, unfunded person built this and here is what it costs" is the same move applied to provenance rather than data. A stranger evaluating a non-partisan civic tool asks *who is behind this and what do they want* before they trust a bill summary; answering plainly is cheaper than being asked. The personal register is now documented in `docs/voice-and-tone.md` under **First person: when the project speaks as a person**, scoped to exactly these two blocks — everywhere else the project still says "we" or nothing at all.

**Claims verified in the repo, not copied from Notion.**
- *"It never characterizes a legislator"* — checked against `SYSTEM_PROMPT` in `src/lib/ky-content-generation.ts` and the generator's export surface: every target is a bill, ordinance, executive order, or school-board action. No member-summary path exists. This is the one accuracy claim that holds today because it is structural rather than promised, so it is stated flatly with no hedge.
- *"Replies to this email reach me"* — `replyTo: 'katie@kyvky.com'` is set on all three send paths (`src/app/api/me/welcome-email/route.tsx`, `src/lib/digest/run-bill-digest-cron.tsx`, `scripts/preview-welcome-email.tsx`). If a future send ever drops reply-to, this line has to come out with it.
- *"the code is open source"* — `ktoepp/know-your-vote-kentucky` is public, MIT, and already surfaced on `/licenses`.
- *"Summaries cover every bill from the 2024 session forward"* — the sanctioned phrasing from the Notion wording rules; 2024/2025/2026 are each at 100%, 2023 and earlier are indexed without summaries. Never state the raw all-sessions percentage without the session split.

**Wording rules carried over from the funder-facing docs**, because they are the same claims and must not diverge between a grant application and the public site: infrastructure cost is stated as *"about $1,000 a year to run; the work behind it has been contributed rather than paid"* (never "the project runs on $1,000 a year," which prices the labor at zero); coverage is stated as an *aim* ("a whole session rather than a curated selection"), never as achieved; "live since February 2026," never "a full session."

**The AI-build disclosure is soft on purpose.** "Directing AI tools along the way" — a subordinate clause inside a sentence about building the thing, not a headline. Notion's tone note keeps "vibe-coding" for journalists, where it reads as authentic, and softens it for advocacy and public audiences. Disclosing it at all is consistent with the page already disclosing that summaries are model-written; hiding it while disclosing the other would be the odd choice.

**Deliberately excluded.** No funding status, grant ask, or fiscal-sponsorship language — that belongs in outreach, never in product copy. No named former employers: the Notion material names specific institutions, but those are funder-facing credentials and the exact names could not be verified from the repo, so the background is described by kind ("museum interpretation first, then brand and product work for organizations in democracy and media literacy") and left for Katie to make specific if she wants. No claim about effect on turnout or participation.

**Voice tension accepted.** The page mixes institutional "we" (intro, Data sources, Email alerts) with "I" inside **Who builds it**. The section opens by naming the project as one person's, which makes the switch self-explaining. Converting the whole page to first person is the alternative if the mix ever reads as sloppy rather than as an aside.

`docs/voice-and-tone.md` gains the welcome-email note spec and the personal-register section; `src/app/design-system/page.tsx` gains the note in the welcome-email specimen so the pattern gallery does not drift from the shipped email.

**Punctuation revision, same day.** Katie asked for no em dashes. Applied to `/about` and the welcome email in full, including the eight instances that predated this change, since leaving them would have made the new sections visibly inconsistent with the stated preference. Replacements are a colon where the second half explains the first, a comma for a light aside, and a full stop where the clause stands alone; no meaning changed. The guide's quoted welcome-email card specs and the design-system specimen were updated in the same pass so canon does not drift from what ships. **Not swept sitewide** — the digest email, glossary, session banners, and browse surfaces still use em dashes, as do the digest specs in `docs/voice-and-tone.md`. Recorded as a convention there with that gap named explicitly.

**Founder note replaced with Katie's own copy, same day.** She rewrote the welcome-email note herself and it ships close to verbatim. Only typo-level fixes were applied: `undersatnding` → `understanding`; `wall-` → `wall:` (the hyphen was standing in for a dash, which the new punctuation rule bars); `confusing/outdated ux` → `confusing and outdated interface` (the guide bars jargon in user-facing copy, and the slash reads as a note-to-self); `as easy as it was to follow` → `as easily as`; `Currently seeking` → `I am currently seeking` (sentence fragment); terminal period added. Sentence order, word choice, and rhythm are hers and were left alone. The guide now marks this block as **authored text** so a later copy pass does not quietly normalize it toward the house register.

**Reversal: funding language is allowed in product copy.** The entry above recorded "no fundraising in product copy" as a rule; Katie overruled it the same day and the guide has been corrected rather than left contradicting what ships. Her reasoning stands on the existing Honest-sourcing principle: a solo unfunded project saying so plainly is the same move as admitting the topic tags mislabel bills. The constraint that survives is tense, not topic. "I am currently seeking sponsorship for grant funding" is checkable today; naming a sponsor or implying one is secured stays barred by the Notion wording rules until an agreement is signed, at which point the line changes in three places together (email, `/about`, design-system specimen).

**`/about` realigned to the same story.** Her note supplied the real origin (knowledge is power; the paywall-or-bad-interface wall; wanting legislation to be as followable as a feed), which replaced the placeholder background sentence the earlier pass had invented from the Notion positioning doc and flagged as unverified. "Designer and developer" became "designer and self-taught developer" per her own description, and the funding sentence was added so the two surfaces do not tell different stories. The unverified employer history is now gone entirely rather than sitting on the page awaiting confirmation.

**Brand stylization corrected.** `src/lib/structured-data.ts` (`alternateName: 'KYvKY'`) and `llms.txt` already declared the lowercase-v form, but four user-facing strings still rendered all-caps "KYVKY" — two on `/about`, two on `/legislature/resources`. Katie's own copy uses KYvKY, so the public site was rendering the brand two ways. Fixed in all four and recorded as a convention. Remaining all-caps instances are code comments, internal audit output, and the design-system reference page, none of which a visitor sees.

**Third pass, same day: greeting, funding tense, brand sweep.**

*Greeting.* "Thank you for using KYvKY" was inaccurate in an email that fires at verification, before the reader has used anything. Now "Thank you for signing up!" on its own line above the body, with the exclamation point Katie asked for. This is the one sanctioned exception to **Warmth through anticipation, not enthusiasm** and the guide says so explicitly, scoped to this greeting alone. The sign-off still reads "Thanks again for using KYvKY," which is correct in that position: it is a send-off, not a claim about what the reader has already done.

*Funding narrowed from ask to note.* The previous pass allowed funding language in the "seeking" tense. Katie narrowed it further: note the situation, do not solicit. "I am currently seeking sponsorship for grant funding that will add expertise and make the project scalable and sustainable" was true but reads as a pitch, so it is out. In its place, "Right now it is a passion project, and I am working to fund and grow it" — her own phrasing, lifted from the outreach drafts in Notion. The operative test recorded in the guide is whether the sentence asks the reader for something. Same change on `/about` so the surfaces match.

*Rhythm.* One structural edit beyond the greeting: the long first sentence of the wall paragraph is split at "But I kept hitting a wall," which lets the paywall/interface pair land on its own. Word choice was left alone by request; suggestions were raised separately for Katie to accept or decline rather than applied.

*Brand swept.* 37 further all-caps "KYVKY" converted to **KYvKY** across `src/`, `scripts/`, and living docs (code comments, accuracy-audit output, the design-system reference page, the bill-watch reference set). Deliberately untouched: the `KYVKY_POSTAL_ADDRESS` constant, which is an identifier rather than prose, and the historical entries in `decisions.md` and `TASKS.md`, which are append-only records; the sentences in this file that quote the all-caps string as the defect being described are quotations and stay verbatim. One self-inflicted bug caught in review: the first sweep rewrote the guide's own quotation of the bad string, turning "still rendered all-caps KYVKY" into a sentence that said nothing. Restored, and the sweep re-run with the constant guarded.

**Fourth pass: copy edits accepted, `/about` warmed further.** Katie accepted all five word-choice suggestions raised in review, so they were applied to the email note, `/about`, the guide's quoted spec, and the design-system specimen together: contractions throughout ("I'm," "it's," "I'd"), `difficult to use and understand` → `hard to use` (the next paragraph proves the point, so the doubling was padding), `a confusing and outdated interface that required a subject-matter understanding of` → `an outdated interface that assumed I already understood` (shorter and more concrete), `a way to understand my state's legislation as easily as it was to follow friends on a feed` → `following my state's legislation to be as easy as following friends on a feed` (the following/following parallel is what makes the analogy work), and `In my personal life` cut as redundant.

The contraction rule is now recorded in the guide as specific to this register: the rest of the product keeps its uncontracted reference voice, and this block does not, because it is a person talking.

She then asked for `/about` to go further than mirroring the email, so **Who builds it** gained an opening "Hi," the line "KYvKY is a one-person project, and I'm the person," "I keep it running" in place of "I maintain it," a closing beat on the origin story ("So I built the thing I was looking for"), and a sign-off ("It comes straight to me, and I'd like to know. Thanks for being here."). The register on that one card is now warmer than the email note. That is intentional: the email is a one-time transactional send where brevity is a courtesy, while `/about` is a page someone chose to open. Everything else on `/about` keeps the reference voice, and every factual claim in the section is unchanged from the verified set.

## 2026-08-22 — Email branding: shared header, and two dark-mode defects found in the process

Katie asked for branding on all emails, especially the welcome email, which had none. The digest already carried a logo; the welcome email opened cold on a text heading.

**Shared module rather than a second copy.** `src/lib/email/brand.tsx` now owns `EmailBrandHeader`, `emailLogoSrc(origin)`, and `EMAIL_DARK_MODE_CSS`. Both templates render the same header, and `run-bill-digest-cron.tsx` builds its logo URL through the helper instead of hardcoding the path a second time. A third template should import, not copy.

**PNG, not the newer SVGs.** `/branding/Logo-03.png` is the only logo asset email can use. `logo-white.svg` and `logo-wordmark-white.svg` are newer and would suit dark backgrounds, but Gmail strips SVG, so an SVG logo means no logo for most recipients.

**White plate behind the mark.** The wordmark is blue artwork on transparency and there is no dark-mode variant in an email-safe format. Swapping assets by media query does not work in Gmail either. So the logo sits on an explicit white background that stays white in both themes: a quiet card in light mode, and the thing that keeps the brand legible in dark. This also changes the digest's header, which previously placed the mark directly on the body.

**Two real defects surfaced by actually rendering the result.** Both were caught by looking at the output in a dark-mode browser rather than by reading the diff.

1. **`<Body style={...} className="...">` splits across two elements.** react-email puts the class on `<body>` and the inline background on an inner `<td>`. The dark override was therefore repainting an invisible layer while the visible surface stayed `#f8fafc`, and the text overrides turned it into light-on-light. **This was already live in the digest email** — every recipient reading it in a dark-mode client has been getting washed-out text. Fixed in both prefixes by extending the selector to `.kv-bg > table > tbody > tr > td`. The extra limb is load-bearing and must not be tidied away.
2. **React escapes `>` inside `<style>`.** The fix above initially did nothing because the child combinators rendered as `&gt;`, which invalidates the whole selector list — including the valid `.kv-bg` grouped with them, so the first attempt was *worse* than no fix. Both templates now emit their CSS with `<style dangerouslySetInnerHTML={{ __html: ... }} />`.

**A third, smaller miss:** the founder-note heading shipped without a `kv-` class and was invisible in dark mode. Found by screenshot, then confirmed by an audit script over every style constant that hardcodes a colour. That audit is the check worth repeating whenever copy is added to a template.

The welcome email had no dark-mode support at all before this; it now themes background, headings, body, muted text, links, and card borders. Verified in both schemes at the rendered-HTML level, plus the plain-text fallback, which carries the logo's alt text rather than a broken image reference.

**Follow-up resolved: one prefix.** The two dark-mode rule sets are now one. All 26 `dg-` class sites in the digest became `kv-`, the base rules come from `EMAIL_DARK_MODE_CSS` in `brand.tsx`, and the five progress-meter tokens (`kv-seg`, `kv-seg-done`, `kv-done-text`, `kv-track`, `kv-seg-veto`) stay in the digest file — nothing else renders a meter — and are concatenated onto the base. A template now has exactly one prefix to reason about, and a new one gets the whole base set by importing the constant. `kv-body` is defined but unused in the digest, which is harmless: it uses `kv-ink` for body text.

Verification for this pass, since the digest is a live send and the previous two defects were both invisible in the diff:
- **Static:** every `kv-` class referenced in the rendered markup has a matching rule (scripted comparison of markup classes against the emitted stylesheet, run on both emails); zero `dg-` left in the output; zero escaped `&gt;` combinators and four verbatim ones.
- **Source:** an audit over all 12 digest style constants that hardcode a colour confirmed every usage site carries a `kv-` class. This is the check that would have caught the invisible founder-note heading, and it is the one worth repeating whenever copy is added.
- **Rendered:** a fixture exercising every themed path — a completed bill with a green meter and specific milestone, a vetoed bill with the red terminal segment, a topic-matched bill with an early meter and topic links, a committee block, the overflow line with topic links, and the full footer — screenshotted in light and dark. Light is unchanged from before the refactor; dark is correct for the first time.
- **Computed:** asserted in-browser that the visible `<td>` surface resolves to `#0f172a`, that ink/body/muted/link resolve to their dark values, that the logo plate stays `#ffffff`, and that the founder-note heading is no longer painted with the light-mode ink.
- **Build:** `next build` clean. A first run failed on `Cannot find module for page: /_error` after successfully compiling and generating all 544 pages; this was a stale `.next` from an earlier branch (the same staleness behind the phantom `src/app/browse` type errors seen all session). `rm -rf .next` and rebuild passes, and `tsc --noEmit` is now clean with no residual validator noise.

## 2026-08-24 — LegiScan quota instrumented by operation and caller

`legiscan_query_counter` has only ever bucketed by month, so a month's usage was a single integer. That is what made the June 2026 diagnosis expensive: 29,164 queries (97% of the free cap) with no breakdown, and the actual cause — the bill-detail read path calling `getBill` on every render ([§ 2026-06-26](#2026-06-26--bill-detail-rendered-entirely-from-the-db-no-live-legiscan-on-the-read-path)) — had to be reconstructed from this file rather than read off the data. Every quota question since has been answered by modelling. This makes the next one answerable by looking.

**Three buckets per call, not one.** Each billable request now writes `YYYY-MM`, `YYYY-MM:op`, and `YYYY-MM:op@caller`. The month total stays its own bucket rather than becoming a sum over the breakdown: the quota guard, the admin card and the Slack alert all read it, months recorded before today have nothing else, and a summed total would drift the moment an op slipped through untagged. `summarizeLegiscanMonthUsage` reports that gap explicitly as `unattributed` instead of hiding it.

**`ky_increment_counter_multi` (migration 054), because three buckets should not be three round trips.** It locks the counter row once via `INSERT … ON CONFLICT DO UPDATE … RETURNING`, folds the buckets into the payload in memory, and writes it back. `ky_increment_counter` is untouched — the Anthropic cache and rate-limit counters only ever touch one bucket. Verified on a scratch Postgres 16: repeated and empty/NULL bucket keys behave, a pre-existing NULL payload seeds correctly, and 300 increments across 6 concurrent clients land as exactly 300 (the row lock is what makes read-modify-write safe here).

**Caller tagging is ambient, because the client is a process-wide singleton.** `getKyLegiScanClient()` hands the same instance to the sync pipeline, the accuracy audit and every backfill script, so the caller cannot be a constructor argument. `src/lib/legiscan-caller.ts` uses `AsyncLocalStorage`: `withLegiscanCaller(tag, fn)` scopes a tag to one call tree, and `LEGISCAN_CALLER` sets one for a whole process. Tagged so far: `sync-bills`, `sync-legislators`, `sync-legislator-bios`, `sync-votes` (thin wrappers around the four pipeline functions that reach LegiScan), `accuracy-audit`, `dataset-sync`. Anything else records as `untagged`, which is a finding, not a failure — it names a call path nobody has attributed yet.

**Tags are a permanent vocabulary.** Every distinct tag is a forever key in that JSON payload, so both the op and the caller are normalized and length-capped, and `:`/`@` are stripped so a bucket key can always be parsed back apart. Adding a tag per ad-hoc script would be a slow leak; the env var exists so a one-off run can borrow an existing name.

**Readouts, since instrumentation nobody reads is not instrumentation.** `npm run check:legiscan-quota` prints the per-op breakdown with caller splits (and takes an optional month argument), and `/admin/sync-status` shows the same under the quota bar. Both say "no breakdown for this month" rather than "0" when the month predates today.

What this does not do: it is not retroactive. June, July and August-to-date stay single integers, so the first month with a full breakdown is September 2026, and the first genuinely interesting one is the 2027 Regular Session — the load this architecture has never been observed under ([§ 2026-08-21](#2026-08-21--legiscan-push-vs-pull-stay-on-pull-the-97-ceiling-was-a-pre-fix-read-path-artifact)).

## 2026-08-24 — Accuracy audit reconciles against the bulk dataset, not per-bill calls

The `bills` and `votes` checkers each spent one LegiScan query per sampled row: 40 `getBill` + 15 `getRollCall` = 55 a week, to verify 0.18% of a 22,547-bill corpus. The bulk dataset ships a whole session's bills, history and roll calls for one query, so the same verification can cost a handful of queries regardless of sample size. TASKS.md had this filed as due on its own merits now that interim has ended.

**Why it is a swap and not a rewrite.** `fetchBillDetail` returns `d.bill` and `fetchRollCall` returns `vd.roll_call` — raw LegiScan objects. `parseDatasetZip` collects exactly those two shapes out of the ZIP. Field-level confirmation rather than assumption: every field the bills checker reads (`number`, `title`, `status`, `history`, `sponsors`, `last_action`, `last_action_date`, `url`) and every field the votes checker reads (`yea`, `nay`, `nv`, `absent`) is also read by `buildBillRow` / `buildVoteRow` from dataset payloads — code that has been writing correct production rows for months. `nv` is specifically the field the 2026-07-31 mapper bug was about, which is direct evidence dataset roll calls carry it.

**The cap, because the first cost estimate was wrong.** The initial claim was "2 or 3 queries". Checking the real distribution killed it: the 365-day active window is a single session (2026 RS, 1,737 bills), but the sample's historical half draws across all 25 sessions, so an uncapped 40-row sample could pull ~12 full-session ZIPs — a dozen downloads and a lot of memory to verify a handful of rows each. `ACCURACY_DATASET_SESSIONS` (default 4) bounds it, ranked by how many sampled rows each session covers, ties to the newer session. Measured on a representative sample: **5 queries covering 32/40 rows, against 40 queries covering 40/40.** Roughly 11x cheaper across both checkers for 80% per-run row coverage, with the oldest-first rotation returning the rest. The useful second-order effect is that sample size and quota cost are now independent variables, so `ACCURACY_BILLS_LIMIT` can be raised for free.

**Freshness is the real cost, and it is handled explicitly.** A dataset is a weekly snapshot; our sync is 6-hourly. Comparing a fresher row against a staler reference manufactures drift that does not exist. For bills, `isRowNewerThanSnapshot` skips any row whose `updated_from_legiscan_at` is past the snapshot's day-end. For votes there is no `updated_at` column, but a recorded roll call is immutable — the real failure mode is a roll call too *new* for the snapshot, so a miss is only a finding when the vote predates the snapshot date. Both are skips, not findings: no reference is not the same as a discrepancy.

**A bug this change introduced in the rotation, caught before merge.** `finalizeRotation` stamps every buffered row when a checker succeeds. That was correct while every sampled row was actually fetched. It is not correct now that rows can be sampled and then skipped — an unverified row stamped as audited goes to the back of the oldest-first queue and waits a full cycle, which is the exact failure `stamp: 'defer'` was built to prevent (see § 2026-07-31). `releaseRotationStamp(scope, key)` gives back a single row's turn, and the bills checker calls it on both skip paths. The votes checker does not use rotation at all, so it needs nothing.

**What is not covered.** This session had no `LEGISCAN_API_KEY` or Supabase service key, so the audit was never run end to end. The corpus loader is covered by 20 assertions against a real adm-zip round-trip — indexing, cross-checker caching, cost accounting, a session missing from the dataset list, a `getDataset` throw not sinking its neighbours, failed sessions not retried, and six freshness-guard cases — plus 12 on the session ranking. That is not the same as a live run. The first Sunday `accuracy-audit.yml` run after merge is the real verification, and the thing to watch is the per-checker log line reporting sessions loaded and queries spent.

## 2026-08-24 — The bills accuracy checker had been dead for three weeks

Found while checking whether the "stateful sampling rotation" task in TASKS.md
was stale. It was not stale, and it was not open either: rotation shipped
2026-08-10 in PR #237, and it broke the checker it shipped for.

**The evidence.** `ky_accuracy_audit_marks` was completely empty in production,
two weeks after the feature that writes it went live. `ky_accuracy_runs` says
why: the `bills` domain recorded `sample query failed: TypeError: fetch failed`
with `checked: 0` on every run since — 2026-08-10, 08-16 and 08-23. The run
before rotation shipped, 08-09, checked 40. Bills is the only checker with
`rotation` configured, and it was the only one failing; votes, materials,
committees and legislators were green throughout.

The 2026-08-11 health-check note saw the first failure and said to "watch the
next Sunday run (08-16) for recurrence before treating it as more than a blip."
It recurred on 08-16 and again on 08-23. Nobody closed the loop, and because
the audit reports per-domain rather than failing the run, three weeks of zero
bill verification looked like a normal week with one red domain.

**The cause.** `fetchAuditMarks` filtered by the candidate list:
`.in('key', chunk)` over the sampler's keys, 500 at a time. `ky_bills` offers
22,547 candidates, so a run issued 46 requests whose URLs were ~19.6 KB each
(measured on the real query builder, not estimated). That is past the
request-line limit in front of PostgREST, and undici reports the rejection as
the bare `TypeError: fetch failed` that made this look like a network blip
rather than a payload we were constructing.

**The fix inverts the query.** Read the marks *for the scope* and let the
caller intersect, instead of asking about every candidate. The request becomes
constant-size — 136 bytes, a 144x reduction — and the growth moves to the
response, bounded by rows actually audited (~40 a week) rather than by corpus
size. Paged at 500 so that stays bounded too.

**Why the sampling is unaffected.** The marks map is now a superset of the
candidates rather than an exact match, and the selection reads it as
`marks.get(k) ?? -Infinity` per candidate, so extra entries cannot change a
result. Verified behaviourally rather than by argument: driving the real
`sampleTable` through a stubbed transport, recently-audited rows still lose to
never-audited ones, and when only two rows are left unaudited those are exactly
the two returned.

**Two things worth keeping.** First, an empty table is a symptom: a feature that
writes state and has written none is broken until proven otherwise, and that
question is cheaper to ask than any log search. Second, "watch it next week" is
only a plan if something actually watches — this recurred twice under a note
that had already predicted it. A domain that reports `checked: 0` for two
consecutive runs should page rather than wait for someone to re-read
`domain_summary`.

Not verified live: this session had no Supabase service key, and the sandbox
proxy blocks `*.supabase.co`, so the HTTP round trip was never exercised
against the real gateway. The URL sizes come from the real supabase-js query
builder with a stubbed transport. The 2026-08-30 audit run is the confirmation
to watch — `bills` should report a non-zero `checked` and
`ky_accuracy_audit_marks` should stop being empty.

---

## 2026-08-25 — The dataset-path freshness guard skipped 100% of the bills sample; rotation credited rows nobody checked

Follow-up verification of [PR #261](https://github.com/ktoepp/know-your-vote-kentucky/pull/261), run against the live LegiScan dataset list and production `ky_bills` rather than against fixtures. #261's own "Not verified live" caveat was the right call — both defects below are ones the offline tests could not have caught, and the first would have reproduced the exact symptom #261 set out to fix.

### 1. `isRowNewerThanSnapshot` was fed a write timestamp, not an event date

The freshness guard exists for a real reason: a dataset is a weekly snapshot, our sync is 6-hourly, and judging a genuinely-fresher row against a staler reference invents drift. But the bills checker passed it **`updated_from_legiscan_at`**, which records when we last *wrote* the row — not when the bill last changed.

Those are not the same thing, because `ky-legiscan-dataset-import.ts` is hash-gated **per dataset, not per row**: when a session's `dataset_hash` moves, it upserts every bill in that session and stamps `updated_from_legiscan_at = now()` on all of them, changed or not. The 2026-08-01 `--force` re-import (the `nv_count` mapper fix) therefore stamped the entire corpus with one timestamp.

Measured, not modelled:

| | |
|---|---|
| Bills with `legiscan_id` | 22,547 |
| Stamped `2026-08-01`, all sessions | **22,547 (100%)** |
| Stamped since | 0 |
| Newest `dataset_date` LegiScan offers (2026 RS) | **2026-07-12** |
| Sessions where every row reads "fresher than snapshot" | **25 / 25** |

Every row's write timestamp postdates every available snapshot, so the guard would have skipped the entire sample and the 2026-08-30 run would again have reported `bills … checked: 0` — a *third* distinct cause for the same symptom, and one the per-domain reporting would again have rendered as a normal week with one red domain.

**Fix:** compare `last_action_date` — an event date — which is what the votes checker was already doing correctly with the roll-call date. On the current corpus this skips 0 of 22,547 while still firing for its actual purpose (action dated after the snapshot). The same-day boundary is preserved.

**The general rule this is an instance of:** a write timestamp on a row that gets rewritten unconditionally carries no information about whether its *content* changed. Any freshness comparison needs a field that moves only when the underlying fact moves. `updated_from_legiscan_at` is still correct for "when did we last touch this row"; it was never a content-change signal.

### 2. The split sampler stamped 30 rows a run it never handed to the checker

`sampleTableSplit` deliberately over-draws the corpus half (`+ active.length`) so that de-duplicating against the active half still fills `limit`. The surplus rows are discarded — but `sampleTable` had already buffered a rotation stamp for every *chosen* key, so the discards were committed as audited. At the shipped defaults (limit 40, `activeShare` 0.75) that is **70 stamps for 40 rows actually checked: 30 rows a run credited without being looked at**, each then waiting a full ~22.5k-row cycle for another turn.

This predates #261 — it arrived with rotation in PR #237 — but has never manifested, because the checker was dead for that entire window and `ky_accuracy_audit_marks` is still empty (verified: 0 rows). The first working run is when it would have started corrupting the rotation, which makes now the moment to fix it.

**Fix, two parts:** `sampleTable` stamps only keys it actually returned a row for (not every key it selected), and `sampleTableSplit` releases the stamps for surplus rows it drops. Verified end to end through the real sampler with a stubbed transport: 40 returned, 40 stamped, 0 stamped-but-unchecked.

**Why `releaseRotationStamp` didn't already cover this:** #261 added it for rows the *checker* skips, at row granularity. This leak is upstream of the checker — the rows never reach it — so nothing was there to call the release.

### Confirmed healthy

Migration 055 is applied (`ky_analyze_read_path_tables` present, `ky_bills` reloptions at `autovacuum_analyze_scale_factor=0.02`, `last_analyze` non-null). Migration **054** is *also* applied — `ky_increment_counter_multi` exists — which TASKS.md still listed as an outstanding operator step; corrected there. The votes checker's freshness guard needed no change: it compares the roll-call date, which is already an event date.

---

## 2026-09-14 — The "agenda lost on write" committee failures were a false positive: an unpaginated audit read

**Symptom.** Every weekly accuracy run reports ~100+ committee `fail`s, all one cause: `agenda_content_hash records agenda text but no ky_committee_agenda_items rows are stored (agenda lost on write)`. The count has climbed monotonically — 79 (08-09) → 84 → 103 → 112 → 109 → 119 → 111 (09-13) — and each run's flagged meetings appear to "repair themselves" by the next day, so a point-in-time SQL query for the bad state returns 0. This is the third distinct write-timestamp/point-in-time trap in this routine (cf. the 08-11 and 08-30 entries): "0 rows in the bad state right now" kept looking like the backlog had self-healed.

**Root cause — the checker, not the data.** `checkStoredCorpusInvariants` in `src/lib/accuracy-audit/checkers/committees.ts` read `ky_committee_agenda_items` (and the meetings / materials / committees corpus tables) with a **single unpaginated PostgREST select**. PostgREST caps a response at ~1,000 rows; the agenda table holds **~2,637 rows across 224 meetings**. So the checker only ever saw the first 1,000 rows, built its `byMeeting` map from that page, and flagged **every meeting whose rows sat past the cap** as having zero agenda rows. Because `agendaContentHash` is non-empty iff `deriveAgendaItems` is non-empty (both map over `meeting.agendaItems`), those meetings all satisfied the "non-empty hash + zero rows" invariant and failed. The `sort_order`-gap warns came from the same page boundary slicing a meeting's rows in half.

**Proof it was a false positive.** Two flagged historical meetings — Capital Projects and Bond Oversight Committee 2025-01-22 (56 rows) and 2025-04-28 (65 rows) — have agenda rows whose `created_at` is 2026-07-15 and were never modified since (min = max). They were fully populated at the 09-13 audit, yet were flagged. The count grows because the corpus grows: more agenda rows past the 1,000 cap ⇒ more meetings appear empty. The "next-day repair" was an illusion — nothing was ever lost; a properly-scoped query always sees all rows.

**Why migration 050 didn't move the number.** 050 was a real fix to a real (if rarely-firing) sync-side race, and it is applied in production (`ky_replace_committee_agenda_items` exists, `prosecdef=true`) and working (agenda rows are actively (re)inserted). But the failures it was expected to clear were never coming from the sync write path — they were coming from the checker's read path, which 050 does not touch. The 08-11 "open verification gap" (did 050 apply?) is hereby closed: it applied, and it was orthogonal to this symptom.

**Fix (this change).** Added a `fetchAllRows` pagination helper (1,000-row pages with a stable `.order()`, matching `sampling.ts` and the `sitemap-data.ts:25` precedent) and routed all corpus-wide reads in the committees checker through it: `ky_committee_agenda_items`, the two `ky_committee_meetings` scans, `ky_committee_materials`, and the near-duplicate `ky_committees` scan. The agenda read was the load-bearing one; the others were latent (each under 1,000 today, but the same silent-truncation bug as the corpus grows). No production data was wrong; no data migration or repair pass is needed. Expected effect: the ~111 committee `fail`s and the `sort_order`-gap warns drop to whatever genuine committee drift remains (expected ~0).

**Rule this is another instance of:** a corpus-wide invariant that reads its inputs with an unpaginated client silently degrades into "invariant holds for the first 1,000 rows" — and reports the truncation as content failures rather than a coverage gap. Any audit read over a table that can exceed the PostgREST cap must paginate; the coverage-floor machinery does not catch this because the checker still "succeeds" with a high `checked` count.

---

## 2026-09-16 — Find my legislators: lookup first, map second, and a signup prompt on the result

**Trigger.** The 2026-09-15 PostHog review: `/members/map` is the top traffic destination, Week-1 retention is 0–3%, and one registration in the surge window. Two levers on the same page: make the lookup faster, and give a visitor who just found their legislators a reason and a path to sign up.

**Findings.**

- The lookup did not need the map, but waited for it. `DistrictMapExplorer` imported `mapbox-gl` at module scope, so the island's `next/dynamic` chunk carried the ~450KB library; the boundary and roster fetches only started once that chunk had parsed and hydrated. The point-in-polygon step itself is turf on two GeoJSON files already in `public/geo/` — pure client work, no map required.
- `/geo/*.geojson` shipped with Vercel's static default (`max-age=0, must-revalidate`): a 304 round trip per file on every return visit, on the audience we most want returning.
- ZIP lookups went through `/api/geo/zip` → Nominatim, whose usage policy caps a deployment at one request per second. Fine at 140 WAU; not at a surge. The Next data-cache `revalidate` helped repeat ZIPs on one server instance only.
- `trackDistrictMapLookup` accepted `houseDistrict`/`senateDistrict` and the only call site never passed them, and address and map-click lookups fired nothing. The "which districts search themselves" read the helper's own comment promises was never possible.
- No signup prompt existed on the page or on member profiles. The nav's "Sign up" is the only path, and the returning-user hero only speaks to people already registered.

**Decisions.**

- **Split the canvas, keep the state.** `DistrictMapCanvas` holds the `<MapGL>` tree and every Mapbox import (including the CSS); `DistrictMapExplorer` keeps all state, handlers, and the lookup, and loads the canvas with `next/dynamic` (`ssr: false`). The explorer is now server-renderable, so the island no longer needs `ssr: false`. Readiness is two flags: `dataReady` (boundaries loaded; the form, ZIP search and `?address=` auto-search key off this) and `mapReady` (`dataReady` + token; gates the canvas). A camera move requested before the canvas mounts parks in `pendingCameraRef` and is applied in `onLoad`; with nothing pending, `onLoad` fits Kentucky.
- **Preload from the head.** `react-dom`'s `preload()` for the two boundary files and the roster, with `crossOrigin: 'anonymous'` so the preloaded responses match `fetch()`'s default credentials mode and are actually reused; `preconnect()` to api.mapbox.com. The URLs move to `district-map-sources.ts` so the page, the explorer and the canvas share one definition.
- **Cache the boundaries for a day.** `next.config.ts` header on `/geo/:path*.geojson`: `max-age=86400, stale-while-revalidate=604800`. The files change only through `geo:ky-districts`, which § 2026-07-03 already gates on a parity check; a mid-day regeneration would need a URL bump, noted in the config comment.
- **ZIP geocoding in the browser first.** New `mapboxGeocodeZip` (`types=postcode`, Kentucky bbox, rejects a fuzzy match on a different postcode). Falls back to `/api/geo/zip` when there is no token or Mapbox returns nothing in the bbox, so out-of-state ZIPs still get the "couldn't match a Kentucky district" state. The route's response now carries `s-maxage=604800` so the CDN absorbs repeat ZIPs.
- **One prompt component, two surfaces.** `SignupCta` renders nothing while `useUser()` is loading or when signed in (no flash for members). Copy follows the voice guide: auth verbs "Sign up" / "Log in", body says what an account does (follow bills and committees, email digest) and nothing it does not; the footnote reuses `/about`'s free / non-partisan / never sells data claims. On the map it appears only after a lookup resolved at least one district, below the member cards; on the profile it sits above Sponsored bills, the section whose follow buttons need an account. Both pass `next=`: `/auth/register` now honors it through `safeAuthRedirectPath` (default still `/bills`), and the map restores a lookup from `?address=` or, for map clicks, `?lat=&lng=`.
- **Events for the funnel.** `district_map_lookup` fires on every resolve with `lookup_type` (`zip` | `address` | `map_click`), `zip` (null off the ZIP path), `matched`, and the district numbers. New `signup_cta_clicked` with `surface`, `auth_action`, `member_id`. The read to build: `district_map_lookup` → `signup_cta_clicked` → `user_registered`, filtered per the Tier 1 ground rules.

**Deliberately not done.** No member-follow feature (the prompt promises only bill and committee follows, which exist); no change to link order or style on profiles (blocked on Tier 1 Task 2's data); no GeoJSON re-simplification (the § 2026-07-03 parity gate makes that its own task); no Lighthouse numbers, since this environment has no Mapbox token — measure on the preview deploy and record here.

**Revisit if:** the Mapbox postcode centroid disagrees with Nominatim's for a KY ZIP that straddles a district line (spot-check a few border ZIPs on the preview; the fallback path is one line to prefer); PostHog shows `signup_cta_clicked` high and `user_registered` flat, which points at the register form rather than the prompt; or the profile prompt above Sponsored bills reads as noise on profiles with no bills (then gate it on `sponsoredBills.length > 0`).


---

## 2026-09-22

**Analytics primary source — Vercel Web Analytics vs PostHog.** Both instruments have shipped in `src/app/layout.tsx:135-136` for ~30 days (Vercel `<Analytics/>` + `<SpeedInsights/>`; PostHog init in `instrumentation-client.ts:22-55`). Task: pick one as source of truth for engagement.

### Bottom line up front

- **Keep PostHog as primary.** It is the only side of the pair that currently produces retrievable data for KYV and it is the only side that carries the product events the Metrics Dashboard needs (`district_map_lookup` → `signup_cta_clicked` → `user_registered` funnel, plus `search_performed`, `bill_followed`, `committee_followed`, `topic_filter_used`, `search_result_clicked`, `preferences_saved`, `account_deleted` — 20 named helpers in [`src/lib/analytics.ts`](./src/lib/analytics.ts)).
- **Retiring `@vercel/analytics`** per Katie's ok in the follow-up (2026-09-22). `@vercel/speed-insights` stays — it's orthogonal (Core Web Vitals, not pageviews). Change lands in this PR: removes the `<Analytics/>` mount from `src/app/layout.tsx` and drops the `@vercel/analytics` dependency from `package.json` / `package-lock.json`.

### Counted numbers (Aug 23 – Sep 22, 2026 UTC, `filterTestAccounts: true`)

Pulled via PostHog `query-web-overview` and `query-trends` against project `kyvky.com` (id 450281):

| Metric | Value |
| --- | --- |
| Visitors (unique) | 909 |
| Pageviews | 1,377 |
| Sessions | 964 |
| Avg session duration | 141.7 s |
| Bounce rate | 48.76 % |

Top 5 pages by pageview: `/auth/login` 214 · `/members/map` 135 · `/members` 113 · `/` 88 · `/search` 48.
Top 5 referrers: `$direct` 458 · `www.bing.com` 478 · `www.google.com` 165 · `duckduckgo.com` 147 · `search.yahoo.com` 109.

Custom-event volume in the same window (via `posthog.capture` sites enumerated in `src/lib/analytics.ts` and 15 other files):
- `district_map_lookup`: 75 (the biggest product signal — ZIP/address/map-click district lookups, ~11/day peak on 2026-09-16 and 09-17)
- `search_performed`: 32
- `user_registered`: 3
- `bill_followed`: 1
- `signup_cta_clicked`: 0 (the funnel CTA landed 2026-09-12 per § 2026-09-15 handoff; zero clicks in the tail so far)

Total PostHog events ingested for the period ≈ pageviews + ~110 custom + `$pageleave`/`$autocapture`/`$exception` background. Order of magnitude ~5–10k events/mo — nowhere near the PostHog free-plan monthly ceiling.

### Reconciliation

**Cannot reconcile in the ±5 % band** — Vercel Web Analytics returned zero rows for KYV:

```
Vercel API count_pageviews / aggregate_pageviews / count_events (project prj_lZwB7…):
  → 404 Not Found — "Web Analytics not found."
```

The Notion "kyv-analytics" page records Vercel Web Analytics as **enabled dashboard-side on 2026-08-17** ("The source file recorded it as OFF (API returning 404 despite `<Analytics`)"). So the 404 is not a "never enabled" state; it is a Vercel-side artifact where Web Analytics runs and displays in the dashboard but does not expose data via the API — matching what the Notion source already logged over a month ago. Either way, the counted 30-day Vercel pageview total is not retrievable from this session, so the ±5 % reconciliation cannot be performed here.

Deferred: pull the Vercel dashboard's own 30-day total by hand and reconcile; if the gap is large, revisit ad-blocker coverage as the likely driver (PostHog's `us.i.posthog.com` gets blocked more than Vercel's first-party `/_vercel/insights`).

### Cost & quota

- **PostHog.** ~5–10k events/mo current volume. PostHog's free tier covers well over that for product analytics events; KYV has no meaningful risk of tipping into paid usage until traffic grows 10–100×. Session replay is not enabled in this project (verified via `get_session` on the PostHog project), so replay quota is not consumed. Cost today: $0.
- **Vercel.** No events being counted → no consumption of Vercel's Web Analytics quota. Speed Insights is a separate product and continues to run; it consumes a separate Web Vitals quota. Cost today: $0.
- **Conclusion.** Neither instrument is a cost or quota risk at KYV's current scale. Neither should be dropped for cost reasons.

### Feature fit against the Strategic Hub Metrics Dashboard

| Need | PostHog | Vercel Web Analytics |
| --- | --- | --- |
| Pageviews, unique visitors, top pages, referrers | ✓ (verified above) | ✓ **when enabled** — currently returns 404 |
| Sessions, session duration, bounce rate | ✓ (`query-web-overview`) | ✓ (limited) |
| Custom product events (`district_map_lookup`, `search_performed`, `bill_followed`, …) | ✓ 20+ named helpers in `src/lib/analytics.ts` | ✗ Vercel's custom-event API exists but nothing in the KYV codebase calls it — grep for `va.track`, `track(` from `@vercel/analytics` returns zero call sites |
| Funnels — `district_map_lookup → signup_cta_clicked → user_registered` (the funnel the § 2026-09-16 handoff added the events for) | ✓ native | ✗ not supported |
| Retention / stickiness | ✓ native (`query-retention`, `query-stickiness`) | ✗ not supported |
| Person profiles + identity stitching post-signup | ✓ `posthog.identify` in [`src/app/lib/UserContext.tsx`](./src/app/lib/UserContext.tsx) and `syncPostHogUser` | ✗ visitor-level only |
| Route upkeep as pages change | Auto (no per-route config — `PostHogPageviewTracker` fires on every route change) | Auto |
| PII posture | 5-digit ZIP is the coarsest PII captured (`src/lib/analytics.ts:199-214`); `person_profiles: "always"` creates anonymous profiles that identify() upgrades. Ad-blocker coverage is a known blind spot | No PII, no identity |

PostHog covers everything the Metrics Dashboard needs today. Vercel covers only the visitor-level top of that list, and only if it is enabled.

### Recommendation

**PostHog is primary. Vercel Web Analytics stays installed but is not the source of truth.**
- The custom-event taxonomy that answers "is the map lookup → signup funnel working?" only exists in PostHog. Duplicating it into `va.track()` doubles maintenance for no marginal insight.
- Vercel's 30-day pageview total is not currently retrievable, so it cannot serve as source of truth even for the top-of-funnel metrics it would otherwise cover.
- `@vercel/speed-insights` stays untouched — it's a different product (Core Web Vitals) that PostHog does not replace at the same fidelity.

**Revisit if:**
- The Vercel dashboard's manually pulled 30-day pageview total diverges from PostHog's 1,377 by more than ±5 % — then investigate ad-blocker coverage (PostHog's `us.i.posthog.com` domain is more commonly blocked than Vercel's first-party `/_vercel/insights`) or bot filtering differences.
- PostHog monthly event volume approaches the free-plan ceiling (roughly 10× today's ~10k/mo) — at that point revisit sampling, `before_send` filters, or moving to Vercel-only for anonymous pageviews and keeping PostHog for authenticated events.
- The Metrics Dashboard adds a metric PostHog cannot serve (e.g., raw log-level data not in the event stream), which none of the current v1 metrics need.

### What changed in the repo

- `src/app/layout.tsx`: removed `import { Analytics } from '@vercel/analytics/next'` and the `<Analytics />` mount below `<SpeedInsights />`.
- `package.json` / `package-lock.json`: dropped `@vercel/analytics ^2.0.1`. `@vercel/speed-insights ^2.0.0` and `posthog-js ^1.378.1` stay.
- Follow-up items:
  - [x] Notion Strategic Hub → Product → "Compare Vercel Analytics vs PostHog" checked off with a pointer to this entry.
  - [ ] Optional: turn off Web Analytics in the Vercel dashboard project settings so the disabled state matches the codebase (the API 404 confused the source file for a month; a dashboard-off state avoids the same confusion next time).
  - [ ] Pull the Vercel dashboard's own 30-day pageview total by hand before disabling, if the reconciliation datapoint is still wanted; otherwise skip.

---

## 2026-09-29 — PROPOSED: LegiScan Public API changes (Oct 1 quota cut, Nov 1 enforcement) — stay free, fix four things first

> **Status: ACCEPTED 2026-09-29 (Katie), option (d).** Research 2026-09-29; fixes on branch `fix/legiscan-oct1-compliance` the same day (TASKS.md tracks each item). No reply to LegiScan. The interim masterlist cut was dropped (see TASKS.md: `KY_SESSIONS` has no 2027 entry). Source: LegiScan's 2026-09-23 email to katietoepp@gmail.com ("LegiScan Public API Changes - October 1"). Supersedes nothing yet; builds on [§ 2026-08-21](#2026-08-21--legiscan-push-vs-pull-stay-on-pull-the-97-ceiling-was-a-pre-fix-read-path-artifact) and [§ 2026-08-24](#2026-08-24--legiscan-quota-instrumented-by-operation-and-caller).

**What changes.** From 2026-10-01: Public quota 30,000 → **10,000/month**; new sliding-window rate limit of **~2 req/s sustained**; self-service paid tiers ($1,000/yr = 30k, then +10k per $1,000, $6,000/yr = 100k National Pull; state-limited Pull "still the most cost effective route to 100k … also starting at $1,000/yr" — our 2026-08-18 quote was 2-state/100k at $1,100/yr). From **2026-11-01**: audited enforcement of CC BY 4.0 attribution and the one-key rule; violating keys are **permanently banned**. Overage is a hard stop until the 1st, not a bill.

### Measured usage (our counter, not LegiScan's)

Source: `ky_sync_state.legiscan_query_counter` (read-only `SELECT`, 2026-09-29 12:25 UTC). The client increments it on every successful HTTP response ([ky-legiscan-client.ts:155](src/lib/ky-legiscan-client.ts:155)); per-op/per-caller buckets exist only from 2026-08-24.

| Month | Queries | vs new 10k cap | Breakdown |
|---|---:|---:|---|
| 2026-06 | 29,164 | 292% | none — pre-fix read-path bug artifact ([Notion usage correction](https://app.notion.com/p/3c3f63e88157813c8930eb269527f2b6)); not a baseline |
| 2026-07 | 5,443 | 54% | none — includes July's one-off backfills (nv-count / dataset backfill incident) |
| 2026-08 | 1,165 | 12% | 211 attributed (08-24→31), 954 pre-instrumentation |
| 2026-09 (to 09-29 12:25 UTC) | **939** | **9.4%** | fully attributed, below |

September by op@caller: `getPerson@untagged` **552** (59%) · `getSessionList` 162 (135 sync-bills, 27 sync-legislators) · `getMasterListRaw@sync-bills` 135 · `getDataset@accuracy-audit` **43** · `getSessionPeople@sync-legislators` 33 · `getDatasetList` 14 (8 dataset-sync, 6 accuracy-audit). **Zero `getBill`/`getRollCall`** — interim; hash-gating and the interim guard are working.

**Cross-checks (GitHub Actions run history + logs):** 111 `sync-ky-bills-status` runs + ~29 daily Vercel bills crons ≈ 140 vs 135 `getMasterListRaw`. 4 `legislator-links-weekly` runs × 138 = 552 `getPerson` exactly — that untagged caller is `scripts/verify-legislator-external-links.ts`. 4 scheduled audit runs logged 28 `getDataset`; the other 15 (and 2 of the 6 lists) came from audit runs outside Actions against the production DB.

**What the counter misses:** failed attempts. Sept bills-status logs show **50** `timeout of 60000ms exceeded` attempts (5 of 111 runs) that never incremented; LegiScan may count them. Runs with no Supabase service key (local dev against another DB) also don't count. Upper bound on September as LegiScan sees it: ~1,000, not 939.

### Session-peak estimate (the load that matters)

No post-fix session month exists. Built from the 2026 RS in our DB instead of the 08-21 model: March 2026 (peak) had **2,970 bill-days with actions** (5,187 actions) and **420 roll calls**. Hash-gated sync spends one `getBill` per changed bill per run → ~3,000–5,200 `getBill`; plus ~310 masterlist/session-list, votes cron 450–775 (5 bills/day, re-fetches every roll call), link verifier ~600, audit ~60, dataset ~20, people ~35. **≈ 4,500–7,000/month for Kentucky at peak** — under 10k, but 45–70% of it, and one manual backfill (`refresh:bill-status` last spent 1,737 `getBill`; `backfill:vote-nv-counts` would spend ~6,944) exhausts the month with no recovery until the 1st. **Two states at peak ≈ 9,000–14,000 → over the cap.**

### Four things that are wrong today regardless of option

1. **The quota guard still thinks the cap is 30,000.** `LEGISCAN_MONTHLY_QUERY_LIMIT` defaults to 30,000 ([legiscan-quota.ts:103](src/lib/legiscan-quota.ts:103)) and is not set in Vercel or GitHub; the admin card hardcodes it ([sync-status/page.tsx:117](src/app/admin/sync-status/page.tsx:117)). After Oct 1 the 95% hold engages at 28,500 — i.e. never — and Slack bands (90/95/98%) never fire before LegiScan cuts us off.
2. **The accuracy audit re-downloads unchanged datasets — the exact behavior LegiScan warned us about on 2026-07-07**, after which we told them "all getDataset calls now gate on dataset_hash." That was true then; [legiscan-dataset-corpus.ts:155](src/lib/accuracy-audit/legiscan-dataset-corpus.ts:155) (added 08-24) fetches up to ~11 datasets per run with no `dataset_hash` check, including closed sessions that never change (sessions 2024 and 2247 were each pulled 4× in September while `sync-ky-dataset` logged "25 unchanged" every run). It also runs Sunday 07:00 UTC — before LegiScan regenerates datasets (4–5 AM ET). `scripts/backfill-session-votes.ts:144` is ungated too (manual). With audit enforcement starting Nov 1, this is the likeliest thing to get the key restricted.
3. **Attribution does not meet CC BY 4.0** (details in TASKS.md): LegiScan is credited on `/about` and `/licenses`, but nowhere is the **CC BY 4.0 license named or linked**, nothing **indicates changes** (status mapping, topic tags, AI summaries), the site-wide footer credits "Open States and official Kentucky sources" and **omits LegiScan**, the public CORS-open `/api/bills` JSON and digest emails redistribute LegiScan data with no credit, and the bill page's "LegiScan" button actually links to the LRC site.
4. **Rate limiting has zero margin.** The client spaces request starts 500 ms apart ([ky-legiscan-client.ts:90](src/lib/ky-legiscan-client.ts:90)) — exactly 2/s — per process, and the throttle isn't concurrency-safe (concurrent callers read the same `lastReq`). No current caller issues concurrent requests, but independent processes overlap: GH bills sync at 06:00/12:00 UTC with Vercel legislators (06:00) and votes (06:15) daily, and with the Monday 12:00 link verifier (138 sequential `getPerson`). In session that is ~4 req/s sustained for minutes.

### Options

**(a) Stay under 10k — caching + reduced polling.** Fix 1–4, plus cut the avoidable volume: link verifier checks people_ids against one `getSessionPeople` response instead of 138 `getPerson` (−~550/mo); read the 7-day persisted session list before calling `getSessionList` (−~160/mo); votes cron skips `roll_call_id`s already stored — roll calls are static (−most of 450–775 in session); one masterlist poll/day in interim (−~110/mo). Interim → ~200–300/mo; KY session peak → ~3,500–6,000. Effort ~2–3 dev-days. $0.
**(b) Pay $1,000/yr for 30k.** Restores today's headroom. Doesn't fix 2–4, which are ban risks, not quota risks. If we ever pay, the state-limited Pull (100k for ~$1,000–1,100/yr on KY+1) dominates the national 30k tier for this product.
**(c) Push API for committee schedules.** Committee schedules come from the LRC calendar scrape (`ky-lrc-calendar-sync.ts`, zero LegiScan calls), not LegiScan, so Push buys nothing there; Push is unpriced for us and is full-database replication we'd have to host ([§ 2026-08-21](#2026-08-21--legiscan-push-vs-pull-stay-on-pull-the-97-ceiling-was-a-pre-fix-read-path-artifact)).
**(d) Combination.** (a) now; (b) as a pre-agreed trigger, not a purchase.

### Recommendation — (d), which is (a) now with (b) held as a trigger

- **Chosen:** Stay on the free Public key. Before 10-01: set `LEGISCAN_MONTHLY_QUERY_LIMIT=10000` (Vercel + GH secret) and fix the admin hardcode. Before 11-01: hash-gate every `getDataset` path (audit + `backfill-session-votes`), move the audit after 10:00 UTC Sunday, fix attribution (footer, `/licenses` with license link + changes notice, bill-page credit, API `attribution` field, digest footer), add rate margin (650 ms spacing, serialized throttle, staggered cron minutes). Then the volume cuts in (a). Reply to LegiScan's 09-23 email confirming one key on account `ktoepp` and describing our attribution, before 11-01.
- **Optimization:** Removes both ban vectors (dataset re-pulls, attribution) and the silent-cutoff risk (guard at 30k) at $0, and leaves Kentucky's session peak at roughly a third to a half of the new cap.
- **Cost / trade-off:** ~2–3 dev-days in October, competing with Tier 1 analytics work. The link verifier stops proving each LegiScan profile URL individually (it proves the people_id is in the current session roster instead — same guarantee for active members, weaker for former ones). Interim masterlist freshness drops from ~4.8h to ~24h.
- **Non-goals:** No second key, ever (one-key rule; also blocks any "dev key"). No Push. No paid tier until the trigger fires. No change to the read path (already zero LegiScan calls).
- **Revisit if:** a 2027 RS month passes 5,000 queries by the 15th (projects over ~8,000) → buy before month-end, state-limited Pull first; a second state is committed; LegiScan replies with a concern about our key; or any single-run script is about to spend >1,000 queries (price it against the month first).

**Key ownership, for the record:** the 03-09 "LegiScan Account Details" email (OneVote account `ktoepp`), the 03-13 key-registration email, the 07-07 dataset warning about *our* traffic, and the 09-23 announcement all went to katietoepp@gmail.com; Vercel's `LEGISCAN_API_KEY` was created 83 minutes after that account registration, by Katie's Vercel user. LegiScan's "no keys registered to kyvky.com" (08-18) answered a question sent from katie@kyvky.com — the key is on the gmail account, not missing. Inferred, high confidence; confirm by comparing the key on the OneVote API Status page against Vercel's.

---

## 2026-09-30 — 2027 Regular Session: scheduled in `KY_SESSIONS`, discovered from LegiScan by name, never by id

**Trigger.** PR #286's follow-up: the newest `KY_SESSIONS` entry was the 2026 RS, so `getSessionPhase()` would have read `interim` through all of 2027 and the phase-gated LegiScan syncs (`votes`, `legislator-bios`) would have stayed off for the whole session.

**Findings.**

- The bills sync never needed a session id. It sorts `getSessionList` newest-first and takes the first session whose master list has bills ([ky-sync-pipeline.ts](src/lib/ky-sync-pipeline.ts) `syncKyBillsByHash`); the dataset reconcile walks all of `getDatasetList`. The only hard-coded session knowledge is the calendar in `src/lib/ky-sessions.ts`, plus one stray `'2026 RS'` default in `external-legislative-links.ts`.
- LRC's [2027 Regular Session Calendar](https://legislature.ky.gov/Documents/27RS_Calendar.pdf) (posted 2026-09-10, linked from [Schedules & Calendars](https://legislature.ky.gov/Schedules-Calendars/Pages/default.aspx)): Part I convenes Tue Jan 5 (legislative days 1–4, Jan 5–8); break Jan 9–Feb 1; Part II convenes Feb 2; last day for Senate bills Feb 16, House bills Feb 17; concurrence Mar 11–12; veto days Mar 13–24; day 29 Mar 25; sine die Tue Mar 30 (day 30). Matches Ky. Const. §36/§42 (30 legislative days, adjourn by March 30).
- LegiScan had not listed the session on 2026-09-30: live `getSessionList` returned 26 KY sessions, newest `2247 2026 Regular Session`.
- Five places treated `KY_SESSIONS[0]` as "the session bills are in now" (`getCivicDataSessionName`, the banner fallback, two committee-meeting windows, the guide description). Adding a future session at index 0 would have pointed `/bills`, search, member profiles, the home highlights and the sitemap at a session with zero bills for three months.
- Two callers took the roster of `sorted[0]` (legislator `people_id` reconcile, link verifier). A freshly created LegiScan session has no people, so both would have silently matched nobody during the gap.

**Decisions.**

- **Add the session to the calendar now; resolve the LegiScan id at run time.** `KY_SESSIONS[0]` is the 2027 RS with LRC's dates and veto-recess milestones. No `session_id` constant exists. New `src/lib/ky-legiscan-session-discovery.ts` holds the one sort (`year_end`, then `session_id`), name → session matching, and the roster fallback.
- **"Current session" means most recently convened.** New `getMostRecentStartedSession()`; `getCivicDataSessionName()` and the four other `KY_SESSIONS[0]` readers use it. Pages flip to 2027 on Jan 5, not before. Filter dropdowns use `getKyBillSessionFilterOptions()`, which hides sessions that have not convened; `KY_BILL_SESSION_OPTIONS` still validates `?session=` URLs.
- **The pre-publication gap is a skip.** Not listed → the syncs never see it. Listed with an empty master list → logged `Skipping … expected until LegiScan publishes its bills`, previous session syncs, source status stays `success`. Master list errors on a brand-new session (no rows in `ky_bills` for it yet) are caught the same way; quota holds and errors on a session we already hold bills for still surface. Nothing in the gap writes `error` to `ky_sources` or posts to Slack.
- **Dry-run preview, off by default.** `npm run sync:ky:session-preview` asks live `getSessionList` for the next scheduled session and, once listed, diffs the master list against `ky_bills` to print the `getBill` count a sync would spend. `--apply` runs the hash-gated bills sync for that session. Dry run writes only the quota counter.

**Call budget (10,000/month).** Measured from `ky_sync_state.legiscan_query_counter`, September 2026: 945 total, of which bills sync 274 (136 `getSessionList` + 138 `getMasterListRaw` over ~140 runs ≈ 2 calls/run; since PR #286 the session list is read from the day-old persisted copy, so ≈ 1.2/run going forward). The preview dry run measured 1 call (`getSessionList@session-preview` = 1).

| State | Bills sync per run | Runs/month | Added by this change | Month total (all callers) |
|---|---:|---:|---:|---:|
| Interim, 2027 not listed (now) | 1 `getMasterListRaw` + ≤1 `getSessionList`/day | ~150 | 0 | ~300 (3%) |
| 2027 listed, no bills yet | 2 `getMasterListRaw` | ~150 | +150 masterlist, +~35 `getSessionPeople` | ~490 (5%) |
| In session | 1 `getMasterListRaw` + 1 `getBill` per new/changed bill | ~150 | votes cron on (was off for lack of a 2027 entry) | § 2026-09-29 peak estimate stands: 4,500–7,000 for a 60-day session; 2025 RS (the comparable 30-day session) had 1,441 bills vs 1,737 in 2026 |

- **Optimization:** The 2027 session turns on by date and by LegiScan's own list, with no deploy and no id to look up in January, and the three months before it cost nothing visible: no empty pages, no red source, no alert.
- **Cost / trade-off:** Up to ~185 extra LegiScan calls a month (1.9% of the cap) while the session is listed but empty. The first pickup spends one `getBill` per bill with no per-run cap other than the quota guard. `KY_SESSIONS[0]` no longer means "current", which every future reader has to know (the comment and a test say so). The Part I/II break (Jan 9–Feb 1) reads as `in_session`: the banner shows the session as active and the votes cron runs (5 `getBill` a day plus any new roll calls).
- **Non-goals:** No second LegiScan key and no key changes. No stored session id. No new `getDataset` path — 2027 data arrives through the existing hash-gated reconcile. No per-run `getBill` cap. No separate "recess" phase for the Part I/II break. No production writes from this branch (the `--apply` path was not run).
- **Revisit if:** LegiScan lists the session under a name other than "2027 Regular Session" (bills would be stored under a label the app does not know; the preview warns); LRC revises the calendar (re-check in March); the first-week pickup pushes January past 5,000 queries by the 15th (the § 2026-09-29 trigger); or a special session is called, which needs its own `KY_SESSIONS` entry and a check of the same-year sort order.

## 2026-10-01 — Stale-build module errors recover via the existing one-shot reload, including from `unhandledrejection`

Sentry KNOW-YOUR-VOTE-KENTUCKY-S was a stale-client error (old webpack runtime, missing module id), not a bug in `legislatorAvatarSx`. Decision: widen `isChunkLoadError` to the webpack missing-module TypeError **only when a frame is in `/_next/static/chunks/webpack-*.js`** (the bare message is too generic), and listen for `unhandledrejection` in `instrumentation-client.ts` to call `reloadOnChunkLoadError`. Reuses the sessionStorage one-shot guard, so a real failure can't loop and the second occurrence still reports. Rejected: a Sentry-only filter (would hide the error without recovering the visitor).

---

## 2026-10-06 — LegiScan post-cut health check; LRC calendar fetch retries; 10/5 runs never got a runner

**Status: done** (branch `claude/zen-wright-13casl`). Builds on [§ 2026-09-29](#2026-09-29--proposed-legiscan-public-api-changes-oct-1-quota-cut-nov-1-enforcement--stay-free-fix-four-things-first).

### Counted LegiScan queries

Command (read-only, Supabase SQL on the production project):

```sql
select k, v from ky_sync_state, jsonb_each_text(payload) e(k, v)
where key = 'legiscan_query_counter' and k ~ '^2026-(08|09|10)'
order by k;
```

| Month | Total | Breakdown (op@caller) |
|---|---:|---|
| 2026-08 | 1,165 | 211 attributed from 08-24; 954 pre-instrumentation |
| 2026-09 | **947** (final) | getPerson@untagged 552 · getSessionList 164 (136 sync-bills, 27 sync-legislators, 1 session-preview) · getMasterListRaw@sync-bills 139 · getDataset@accuracy-audit 43 · getSessionPeople 34 · getDatasetList 15 |
| 2026-10 (1st–6th) | **41** | getMasterListRaw 23 · getSessionPeople 6 · getSessionList 5 · getDataset@accuracy-audit 5 · getDatasetList 2 |

Zero `getBill`/`getRollCall` since instrumentation. The counter counts successful responses only; failed attempts are not counted (see 09-29 for the ~50/month upper bound). October's `getSessionList@sync-bills` dropped from ~4.5/day to <1/day (persisted list), and the 5 October `getDataset` calls are the hash store's first-use downloads: `storage.objects` in bucket `legiscan-datasets` holds exactly 5 ZIPs created 2026-10-04 17:12 UTC, one per session.

The only in-session month with a counter is **April 2026: 917** (sine die + veto period, hash-gated sync).

### Projection, Jan–Mar 2027

Measured inputs from our DB for the 2025 RS (1,441 bills): bills introduced Jan **295** · Feb **953** · Mar **193**; roll calls Jan 4 · Feb 169 · Mar 528. Change-driven re-fetch volume is scaled from March 2026's 2,970 bill-days with actions (§ 09-29) by 1,441/1,737. Fixed load after the 09-29 cuts ≈ 250/month (masterlist ~150, people/session lists ~40, link verifier ~20, dataset + audit ~20, votes cron getBill ~150 in session).

| Month | First pickup | Change re-fetch | Roll calls | Fixed | **Total** |
|---|---:|---:|---:|---:|---:|
| Jan 2027 | ~300 | 300–700 | ~5 | ~400 | **~1,000–1,500** |
| Feb 2027 | ~950 | 1,500–2,300 | ~170 | ~400 | **~3,000–4,000** |
| Mar 2027 | ~200 | 2,400–3,700 | ~530 | ~400 | **~3,500–5,500** |

The upper end allows a changed bill to be fetched by more than one run per day. Peak is ≤55% of 10k with one state. The 09-29 trigger stands: >5,000 by the 15th of a month → buy before month-end.

### Compliance checks

- **Rate:** every call goes through `KyLegiScanClient.request()`; 650 ms serialized throttle including retries. No other code calls `api.legiscan.com`. Residual risk is two processes overlapping (each ~1.5 req/s); GitHub's late scheduled starts (see below) make overlaps less predictable than the cron table suggests. Harmless in interim.
- **Gating:** bills sync `change_hash`-gated on both schedulers; all `getDataset` paths `dataset_hash`-gated with the Storage copy; reconcile Sun 11:00 UTC is after the Sunday 5 AM ET regen (09:00 UTC EDT / 10:00 UTC EST). The legacy non-hash bills path is manual-only and ungated (unchanged; price before running).
- **Attribution:** present on every surface that shows or serves LegiScan data (footer, `/licenses`, bill page, digest email, `/llms.txt`, `/api/bills*`, `/api/search`, `/api/intelligence`).
- **One key:** single env var, read by one client. Locations: Vercel env, GitHub Actions secret (6 workflows), local dev env files. No new key registered. Owning account still unconfirmed.

### LRC calendar sync failures (9/21, 9/27)

The live sync made one HTTP request. 9/21 (#266): `timeout of 30000ms exceeded`. 9/27 (#278, Wayback job's live refresh step): HTTP 200 with a **0-byte body**, which the 0-day-heading guard reported as "the page structure likely changed". The parser was fine; every run before and after parsed normally. Fix: `fetchCalendarHtml` retries up to 3 attempts (15 s, then 30 s) on timeouts, network errors, 5xx, 408, 429 and bodies under 1 KB, and an exhausted empty body is reported as an upstream LRC issue. Other 4xx still fail at once. The 0-day guard stays for real structure changes.

### 10/5 cancellations (LRC #296, legislator links #30)

Both jobs: `conclusion: cancelled`, `runner_id: 0`, empty runner name, 0 billable ms, logs 404, cancelled ~15 min after creation (20:02→20:17, 20:10→20:25). The legislator-links job's own timeout is 20 min, so this was not our timeout. No runner was ever assigned: a GitHub-side failure, not a code or concurrency fault. Both triggers had also fired late (18:00 cron → 20:02, 12:00 cron → 20:10). The next LRC run (#297, 23:48 UTC) succeeded on the same commit. No workflow change. If it recurs, add a retry.

**Verification (2026-10-06):** LRC live sync on this branch passed ([run 37472619217](https://github.com/ktoepp/know-your-vote-kentucky/actions/runs/37472619217)). The legislator-links re-run passed ([run 37368048514, attempt 2](https://github.com/ktoepp/know-your-vote-kentucky/actions/runs/37368048514)) and spent 2 LegiScan queries (two `getSessionPeople`, zero `getPerson`), which confirms the 09-29 roster change (previously ~138 `getPerson` per run).

---

## 2026-10-06 — WS2-01: dependency patch round

**Status: in review** (branch `wp/ws2-01-next-15-patch`). Patch round inside Next 15 before its end of support (~10-21) and the election window. `npm audit --omit=dev`: 16 (2 critical, 11 high, 3 moderate) → **0**. Full `npm audit`: 29 → 13, all dev/tooling.

- **`next` and `eslint-config-next` 15.5.22 → 15.5.27** (exact pins kept). **`axios` `^1.18.1` → `^1.20.0`.**
- **`sharp` override removed.** next 15.5.27 accepts `sharp ^0.34.3 || ^0.35.4` natively, so npm resolves the fixed 0.35.5 with no pin. One fewer override to track. Re-add `"sharp": "0.35.5"` only if `npm ls sharp` ever shows less than 0.35.5.
- **`brace-expansion` override 5.0.8 → 5.0.12.** Supersedes the value set in [§ 2026-07-27](#2026-07-27--cleared-the-residual-devtooling-npm-audit-advisories-9--0); the blanket override itself stays for the reason given there.
- Transitives refreshed in range with `npm update` (undici, socket.io-parser, engine.io, maplibre-gl, minimatch, nanoid, source-map-js, fast-uri, browserslist, dompurify, fflate, baseline-browser-mapping). `maplibre-gl` 5.23.0 → 6.13.0 is the only major move: every 5.x was in the vulnerable range, and the app imports only `react-map-gl/mapbox`, so it is not shipped.
- **Rejected:** blanket `npm audit fix` (churned the eslint devtree in earlier rounds), any `--force`, Next 16 / React 19 / MUI majors (WS2-11a, WS2-11c), replacing axios.
- **Contingency rule.** After 2026-10-21, new advisories are detected by Dependabot alerts (turned on by WS1-07). The owner triages any critical Next.js alert within 72 hours. If it has no 15.x patch, WS2-11c becomes P0 and is pulled forward. In W1 this needs an Owner go-ahead.

**Revisit if:** a critical Next.js advisory lands with no 15.x patch (rule above), or WS2-11c moves production to Next 16.

---

## 2026-11-09 — Canonical domain moves to kyvky.org

Plan, cutover order and rollback: [docs/specs/org-domain-migration.md](./docs/specs/org-domain-migration.md).

- **Full canonical flip, not just .org redirects.** Owner decision after SFG feedback that a `.com` reads as commercial for a nonpartisan civic resource. Canonical origin becomes `https://www.kyvky.org`; `www` stays canonical for the same reasons recorded in `src/lib/site-canonical.ts` (auth fragments, webhook POSTs).
- **Email moves with the domain.** `alerts@kyvky.org` (send-only) and `katie@kyvky.org` (the existing Hostinger mailbox moves there on switch day). A forwarder was ruled out: Hostinger's `.org` email becomes a paid plan, and a third-party forwarder (ImprovMX) was declined. After the move `katie@kyvky.com` stops receiving, which was accepted given the small user base; accounts that log in with it are moved off it first. Both addresses are now constants in `src/lib/kyvky-contact.ts`, so they change in one place. **Trade-off:** a new sending domain starts with no reputation. It gets a week of test sends before cutover, and `kyvky.com` stays verified in Resend for ~90 days as the rollback path.
- **`www.kyvky.com` redirects with a host rule in `next.config.ts`, not a Vercel domain redirect.** The rule leaves `/api/unsubscribe/*` and `/api/webhooks/*` alone, so one-click unsubscribe POSTs from digests already in inboxes and any webhook not yet repointed still land. Whether mail providers follow a redirect on a one-click POST is unverified, and CAN-SPAM requires those links to keep working. The other legacy hosts still redirect at the Vercel edge.
- **Scraper User-Agents change only their contact URL** (`+https://www.kyvky.org`). The bot names are unchanged, so LRC sees the same client.
- **Not a find-and-replace of history.** Earlier entries here, TASKS.md history and `docs/program-spec/**` keep `kyvky.com` as written.

---

## 2026-11-25 — WS5-08: build-only dependencies moved to dev; react-email CLI not shipped

**Status: in review.** Spec: `docs/program-spec/05-simplification.md` § WS5-08. No docs/adr/ folder exists yet (WS5-03a has not run), so this note lives here, as WS2-01 did.

- **Moved to `devDependencies`:** `dotenv`, `autoprefixer`, `postcss` (the `overrides.postcss` pin stays). Only scripts or the PostCSS build use them. Two never-imported files still import `dotenv` (`src/lib/transcribe.ts`, `src/app/lib/transcribe.ts`); nothing references them and WS5-02 deletes them. Production dependency tree: 499 → 495 packages.
- **S2, socket.io advisory: accepted as "installed, not reachable".** `npm ls socket.io --omit=dev` shows it only under `react-email@6.6.6`, which pulls it in for its preview CLI. Our code imports the package root only, and the root runtime entry does not load socket.io. After `npm run build` (Next 15.5.27): 0 of 84 `.nft.json` server traces mention socket.io, and no compiled server file does either.
- **Guard:** `repo-invariants.test.ts` fails if any file under `src/` or `scripts/` imports a `react-email/...` subpath.
- **Registry (2026-11-25):** `@react-email/components` is still deprecated ("Package no longer supported"), so the swap is not available; `@react-email/render` 2.3.1 is current.
- **Revisit if:** an advisory lands in `react-email`'s runtime entry; `react-email` drops its component exports; or a server trace ever includes socket.io.

---

## 2026-11-25 — WS2-11c: Next 15.5.27 → 16.4.6

**Status: in review.** Spec: `docs/program-spec/02-security-and-platform.md` § WS2-11c. Guide read from the package itself (`node_modules/next/dist/docs/.../version-16.md`), because nextjs.org is not reachable from the build container.

- **Why now.** `npm audit --omit=dev` on `main` flagged `next` as critical (5 advisories, including an unauthenticated image-optimization RCE; 15.5.29 patches them within 15.x). 16.4.6 clears all five. `main` showed 13 production advisories; this branch shows 12, none in `next`.
- **Pinned:** `next` and `eslint-config-next` 16.4.6 (exact); `@mui/material-nextjs` ^7.3.9 (7.3.10 installed, `v16-appRouter`).
- **Webpack stays.** Next 16 builds with Turbopack and fails on a custom `webpack()` hook (the `@mui/material/esm` alias), so `build`, `dev` and `dev:clean` pass `--webpack`. Moving to Turbopack is deferred.
- **`middleware` → `proxy`.** `src/proxy.ts`, function `proxy`, matcher unchanged, Node runtime (the admin check uses Web Crypto). The admin gate test imports it.
- **Server Components can no longer pass `next/link` as a prop.** In Next 16 the server layer resolves it to the plain `LinkComponent` function, which breaks MUI's `component={NextLink}`. Not in the guide; the build found it (17 files, 67 uses). Fix: `src/components/ClientNextLink.tsx`, a `'use client'` re-export, imported by those server files. Client Components keep `next/link`.
- **Lint rule set unchanged.** `eslint-config-next` 16 bundles `eslint-plugin-react-hooks` 7, whose React Compiler rules did not exist before; five are off in `eslint.config.mjs` (53 findings on 2026-11-25). One new Next rule is suppressed inline at the deliberate hard navigation in `src/app/error.tsx`.
- **`brace-expansion` override scoped.** The blanket 5.0.12 pin (2026-07-27, 2026-10-06) assumed a stable single-function API. In 5.x the CommonJS export is an object, so `minimatch@3` threw `expand is not a function` as soon as ESLint met a brace glob (Next 16's config has them). `minimatch@3.1.5` now gets `brace-expansion` 1.1.22; everything else stays on 5.0.12. Full `npm audit` total unchanged by this.
- **Not adopted:** Cache Components, `"use cache"`, the React Compiler, Turbopack, PPR.

**Revisit if:** Turbopack should replace the webpack hook; the five react-hooks rules are worth adopting; or `@sentry/nextjs` 10.x is patched (its tunnel-route advisory is separate, see the PR).

---

## 2026-11-25 — Sentry patch: `@sentry/nextjs` 10.63.0 → 10.78.0

**Status: in review.** `@sentry/nextjs` < 10.75.2 has a critical tunnel-route middleware bypass (GHSA-mchm-gjx6-7h55). The app uses a tunnel route (`monitoring`, excluded from the `middleware` matcher), so this was a live exposure.

- **Same major.** `^10.51.0` → `^10.78.0`; 11.x is a major and stays out. The critical clears; `@sentry/nextjs` still shows as moderate through a `glob` advisory in its bundler plugin, which only 11.x fixes.
- **`withSentryConfig` import** moves to `@sentry/nextjs/config`, as the 10.78 build warns it must before v11.
- **Rejected:** bundling `undici`, `follow-redirects` or `openai` advisories here; they are separate.

**Revisit if:** Sentry 11 is worth taking (it clears the remaining moderate); the `glob` advisory is backported to 10.x.

---

## 2026-11-25 — Advisory patch round (in-range only)

**Status: in review.** After the Next 16 (#336) and Sentry (#337) merges, `npm audit` (production and full) had no criticals. This round moves seven packages within their existing semver ranges; `package.json` is unchanged and only the lockfile moves.

- **Updated:** `undici` 7.30.0 → 7.30.2, `follow-redirects` 1.16.0 → 1.16.3, `fast-uri` 3.1.8 → 3.1.9, `dompurify` 3.4.16 → 3.5.0 (via `posthog-js`), and dev-only `adm-zip` 0.6.0 → 0.6.1, `js-yaml` 4.3.0 → 4.3.2, `@humanfs/node` 0.16.6 → 0.16.8. Full audit: 15 → 8 advisories, highs 6 → 2.
- **Left, with reasons.** `openai` and `zod` (high): only the two never-imported `transcribe.ts` files use `openai`; WS5-02 removes both, and it is Backlog. `@sentry/*`, `glob`, `minimatch` (moderate): the fix is Sentry 11, a major. `react-email` (moderate): the flag is its CLI's own `glob`, in the same "installed, not reachable" class as the WS5-08 socket.io finding; bumping it five minors could change email markup, so it needs a render comparison first.

**Revisit if:** WS5-02 is approved (clears `openai` and `zod`); Sentry 11 is taken; or a `react-email` bump is verified to render identically.

---

## 2026-11-25 — Drop `openai` and the two dead `transcribe.ts` files

**Status: in review.** A narrow slice of WS5-02 (`docs/program-spec/05-simplification.md`), approved by the owner on 2026-11-25. The rest of WS5-02 (39 never-imported files, about 8,800 lines, an orphan-guard test) is Backlog and still waiting for a go-ahead.

- **Deleted:** `src/lib/transcribe.ts` and `src/app/lib/transcribe.ts`. Nothing imported either, and no script, workflow or `package.json` entry referenced them.
- **Dropped:** the `openai` dependency, and its two lines in `env-template.txt`. `src/lib/env-validation.ts` still names `OPENAI_API_KEY`; it is itself never imported, so the full WS5-02 deletes it.
- **Audit:** full `npm audit` 8 → 6, highs 2 → 0. `zod` stayed in the tree through a dev-only ESLint plugin; `npm update zod` moved it 3.25.67 → 4.6.7 inside that plugin's declared range, and lint still passes.
- **Left:** the six moderates (the Sentry 11 family and the `react-email` CLI `glob`), as recorded in the advisory-round note above.

**Revisit if:** the rest of WS5-02 is approved; or code starts using an OpenAI model (it would then re-add the SDK deliberately).

---

## 2026-11-26 — WS5-02: delete the 37 never-imported files; add the orphan guard

**Status: in review.** Spec: `docs/program-spec/05-simplification.md` § WS5-02. The owner approved the list on 2026-11-26 after a per-file review (each file has a recommendation and reason in the PR).

- **Deleted 37 files, 8,293 lines** (`src/app/components`, `src/components`, `src/lib`, `src/utils`), found by following the import graph from the real entry points. The scan on `main` found 39 unreachable files: 37 imported by nothing, plus `graph-database.ts` and the district minimap, which only dead files imported. This corrects the spec's October snapshot (38 plus 2).
- **Kept on an allowlist, with reasons:** `src/components/bills/StatsGrid.tsx` (documented as the metric-tile component in `design-system/guidelines.md`; remove the entry when that doc row goes) and `src/app/lib/supabaseAdmin.ts` (S7, WS2-10 decides).
- **Orphan guard.** `src/lib/repo-invariants.test.ts` fails when a file under `src/` is unreachable from an entry point (Next special files, proxy, tests, scripts, root config). It follows the graph, so a cluster of dead files that import each other is caught. Before the deletion it reported exactly these 37 files and not the two allowlisted ones.
- **Minimap (option a).** `LegislatorDistrictMinimap` and its lazy wrapper are gone; `LegislatorDistrictThumbnail` (static Mapbox thumbnails) is the live replacement, and WS2-04's attribution guard no longer has an interactive map surface there to cover. Restore from git history if it ever comes back.
- **For WS5-06a:** `content-generation.ts` was the only caller of `generateOrdinanceSummary`, `generateEOSummary` and `generateSchoolBoardSummary` in `ky-content-generation.ts`; they now have no caller.
- **Not done here:** the `DEBUG_MODE` and `LOG_LEVEL` lines in `env-template.txt` (read nowhere) were outside the approved list.

**Revisit if:** the interactive minimap or the legacy graph feature is wanted again (restore from git history, and put the file on the allowlist with a reason).

---

## 2026-11-26 — WS5-02 merged; router-state errors after the Next 16 upgrade

**Status: done (WS5-02, #344, squash `6455ad8`); router-state errors watched, not fixed.**

- **WS5-02 shipped.** The owner approved the merge on 2026-11-26 after the checks passed. The production deploy (`dpl_7eyU649JXmij1gHPmYxVGDzfrRMN`) went READY and the key pages, the sitemap and the roster API returned 200; a browser run of 151 prefetch and navigation requests on `/bills` and `/members` returned only 200s. The entry above this one holds the design; its "in review" status is now "done".
- **`The router state header was sent but could not be parsed.`** First logged 2026-11-25 19:16 UTC, about an hour after the Next 16 merge; 104 hits across 43 users by 2026-11-26 16:27 UTC, on `/bills` and `/members/[slug]` RSC requests. `parseAndValidateFlightRouterState` in Next 16.4.6 throws for any header that fails its schema. Production returns 200 for a Next 16-shaped `Next-Router-State-Tree` and 500 for the Next 15 shapes (a `true` in slot 5, or a 3-part dynamic segment). So the senders are browsers still running pre-upgrade JavaScript, such as tabs left open across the deploy.
- **Visitors are not shown a failed page.** With non-prefetch RSC requests forced to 500, a client-side link click fell back to one full document load and ended on the right page. Fresh browsers send no state tree on prefetch and had no failures.
- **Decision: leave it and watch.** Next 16 is meant to reject the old format, and the fallback heals each browser. Recheck 2026-11-27 18:00 UTC. Skew Protection is the lever if the rate stays flat; the project setting could not be read from the tools available.
- **Not part of the 104:** six hits after 2026-11-26 16:38 UTC are the agent's own test requests (`_rsc=probe*`).

**Revisit if:** the hits do not fall within about two days (look for a bot or a client that is not a stale tab), or a visitor reports a full-page reload or a blank page after clicking a link.

---

## 2026-11-30 — Legislator link verifier: name what broke; throttling is a warning, a dead link is a failure

**Status: in review (PR #346, draft).** The weekly verifier had failed every run since 2026-10-19 on one real 404 (Governor Beshear's Open States "webform" link, `https://governor.ky.gov/contact/contact-us`), but the job log never named it.

- **Rules now live in `src/lib/legislator-link-verify.ts`, unit-tested.** Redirects are followed and the final status decides. Status 0, 408, 429 and 5xx are transient: retried with backoff that honours `Retry-After` (capped at 10 s), then recorded as warnings. A HEAD 4xx is re-asked with GET before it counts. 404/410 and other definitive 4xx fail the job. Social bot blocks and LegiScan HTML 403s stay warnings.
- **429 changed from failure to warning on every host.** A rate limit says nothing about whether the page exists; the previous rule failed the job on a 429 from any non-social host.
- **Per-host circuit breaker (5 transient results in a row).** A host that times out on every request cost ~1 min per URL and would have hit the job timeout with no report; its remaining URLs are now warnings without probing. A 404 or a success resets the count, so a host with real broken links keeps being probed.
- **Every mode prints each broken URL and status**, plus one `::error` annotation per link and a step-summary table under Actions.
- **Data fix: a sync-time replacement (owner's choice, 2026-11-30).** The sync rewrites `external_links` from Open States every run, so the dead URL is swapped in `buildLegislatorExternalLinks` via `DEAD_UPSTREAM_LINK_REPLACEMENTS` (`src/lib/legislator-link-normalize.ts`) for the governor site's current "Contact Us" target, `https://ppc.ky.gov/cservices/constituent-services`. The `note` ("webform") is kept. Remove the entry once Open States carries the new URL; the weekly verifier will still probe the replacement.

**Revisit if:** a host starts answering 429 on most runs (warnings would then hide its coverage; give it a `HOST_LIMITS` entry instead), or a real dead link is reported by a visitor that the verifier recorded as a warning.

---

## 2026-12-02 — Router-state errors after the Next 16 upgrade: watch closed

**Status: done. Nothing was changed in code or settings.** Follows § 2026-11-26 ("WS5-02 merged; router-state errors after the Next 16 upgrade"), which chose to leave the errors and watch them.

- **Result.** The last `The router state header was sent but could not be parsed.` entry was 2026-11-27 17:16:41 UTC, the end of the final burst. Runtime errors and logs show none from 2026-11-27 18:00 UTC to 2026-12-02 18:01 UTC (about 4.9 days) on `dpl_7eyU649J` (#344), `dpl_EpYXCUwn` (#345) and `dpl_2radtQmq` (#346). The log search was checked against the 11-27 burst, so the empty result is not a retention gap. The rate went from about 5 entries an hour (11-25 to 11-26) to about 3.8 (11-26 to 11-27) to zero.
- **Cause, as decided.** Browsers still running pre-Next 16 JavaScript sent the Next 15 `Next-Router-State-Tree` format, which the Next 16 server rejects. The senders aged out. Skew Protection was not needed, and the proxy was not changed to rewrite or drop the header.
- **Other error groups in the window.** Only two, both older `ky_bills browse query failed` errors during background cache revalidation (one statement timeout on `/districts/senate-5`, one empty PostgREST message on `/`), one occurrence each. Both groups predate the upgrade (first seen 2026-11-03 and 2026-11-15).

**Revisit if:** the error returns after a deploy that changes the Next major version or the router (old clients would hit it again; Skew Protection is the lever then), or a visitor reports a full-page reload or a blank page after clicking a link.

---

## 2026-12-31 — Bills sync: Vercel runs it four times a day; staleness alert at 12 h

**Status: in review.** Replaces the WS4-12 default (keep GitHub Actions, delete the Vercel run).

- **Why.** GitHub started 61 of about 120 scheduled bills runs in December. The median gap between runs was 10.7 h and the longest 28.7 h. The staleness limit was 36 h, so nothing reported it. The accepted target is a sync at least every 8 h on floor days.
- **Schedule.** The existing Vercel entry changes from 05:00 to 05:00, 10:00, 15:00 and 22:00 UTC, at most 7 h apart. 10:00 refreshes bills before the 11:00 digest. 22:00 follows a normal afternoon on the floor. No cron entry or vendor is added.
- **Alert.** The `bills` limit drops from 36 h to 12 h. The health checks run at 14:00 and about 02:00 UTC, so a stopped sync is reported at the next check, not at the 12-hour mark.
- **GitHub job kept as it is.** It writes the AI summaries and is a second path if Vercel fails. An unchanged run costs about 2 LegiScan queries.
- **Cost.** About 180 more LegiScan queries a month, plus extra re-fetches in session. December used 245 of 10,000.
- **Guard.** `src/lib/sync-schedules.test.ts` fails if `vercel.json`, `MONITORED_SOURCES` and the Sentry monitors disagree on a Vercel sync's schedule.

**Revisit if:** a floor-day run reaches the 240 s deadline on most runs, or a session month passes 5,000 LegiScan queries by the 15th.
