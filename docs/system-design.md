# System design and nonfunctional requirements

What KYvKY must be (fast, available, fresh, accurate, affordable), how the design delivers it, and where it falls short today.
Component and route maps are in [architecture.md](architecture.md). Work items are in the [tracker](program-spec/TRACKER.md). Vendor limits are in [data-budget.md](data-budget.md).

**Status:** targets accepted by the owner 2026-12-31. Measured 2026-12-31 (US Eastern) against `main` @ `e7d5551` and production, in the interim, with no session load.

**Result:** of 20 requirements, 4 are met, 10 are not met and 6 are not verified. The three that matter before the session convenes on 2027-01-05 are search errors (P4), bill freshness (F1) and outage detection (A2).

## 1. Scope and constraints

**Must do:** let Kentuckians find their legislators, read bills and roll calls, see committee meetings, and follow bills by email.

**Constraints:**

- One maintainer. Nothing may need round-the-clock attention.
- About $700–1,100 a year (estimate, data-budget.md). No new vendor or schedule unless it replaces one.
- LegiScan allows 10,000 queries a month on one key. LRC is scraped politely at 1 request a second or less.
- Release windows: fixes only until 2027-01-04, then small fixes only through 2027-03-30 ([release.md](ops/release.md)).

**Load assumptions:**

- September 2026 had 83–104 Kentucky visitors a week. Speed Insights recorded about 830 page loads in the last 30 days.
- `ky_bills` holds 22,547 bills (153 MB of a 199 MB database). The 2025 session added 1,441.
- Design target: 10 times today's traffic, with bursts when a bill makes the news.

## 2. Nonfunctional requirements

Status: **Met**, **Not met**, or **Not verified** (no evidence either way).

### Performance

| ID | Requirement | Measured | Status |
|---|---|---|---|
| P1 | Real-user LCP p75 ≤ 2.5 s on mobile and desktop | Mobile 1.74 s, desktop 2.46 s (30 days) | Met; desktop has almost no margin |
| P2 | Real-user INP p75 ≤ 200 ms; CLS p75 ≤ 0.1 | INP mobile 208 ms, desktop 64 ms; CLS ≤ 0.01 | **Not met** (mobile INP, by 8 ms) |
| P3 | Public page TTFB ≤ 0.8 s | 0.14–0.36 s on home, browse, map and bill pages. Member profiles: 0.85–3.1 s on all 8 sampled, repeat visits included | **Not met** (member profiles) |
| P4 | Uncached search: p95 ≤ 1.5 s and errors < 1% | 5 of 22 first-time queries returned HTTP 500, after 4.7–6.8 s | **Not met** |

### Availability and recovery

| ID | Requirement | Measured | Status |
|---|---|---|---|
| A1 | 99.5% monthly availability (≤ 3.6 h down) | One check a day, 29 of 29 passed; too sparse to compute uptime | Not verified |
| A2 | An outage pages the owner within 15 minutes | Up to about 24 h plus scheduler delay | **Not met** |
| A3 | A database outage still serves cached pages | Runbook marks it `[verify]` | Not verified |
| A4 | Lose ≤ 24 h of account data (RPO); restore in ≤ 4 h (RTO) | No restore has ever been run; backup retention unconfirmed | Not verified |

### Data freshness and accuracy

| ID | Requirement | Measured | Status |
|---|---|---|---|
| F1 | On floor days, bill status syncs at least every 8 h | 61 of about 120 scheduled GitHub runs fired in December; median gap 10.7 h, longest 28.7 h. One Vercel run a day is the only dependable one | **Not met** |
| F2 | Every other source inside its limit in `source-health.ts` | No open breach since 2026-12-11 | Met |
| F3 | 100 House and 38 Senate seats, one active member each | Not checked since new terms began; WS9-13 is due Jan 2–8 | Not verified |
| F4 | A confirmed vote or summary error is corrected within 5 business days | No record kept; `docs/corrections-procedure.md` is referenced but does not exist | Not verified |

### Capacity and cost

| ID | Requirement | Measured | Status |
|---|---|---|---|
| C1 | LegiScan ≤ 5,000 queries a month, never above the cap | 245 in December. Projected March peak 3,500–5,500 | Met; re-check weekly in session |
| C2 | Public pages come from the CDN cache, so a traffic spike does not reach the server one-to-one | `/`, `/members`, `/committees` and bill pages are cache hits. `/bills` and every member profile render per request | **Not met** (member profiles) |

### Security and privacy

| ID | Requirement | Measured | Status |
|---|---|---|---|
| S1 | No critical advisories in production dependencies; high ones patched within 14 days | 0 critical, 11 high on 2027-01-01 (two root packages, `domutils` and `parse5`). Triaged: none takes input from visitors. Every fix needs a major upgrade | **Not met**; upgrades wait for April (W4) |
| S2 | Row-level security on every public table | On for all tables; no error-level Supabase findings | Met |
| S3 | New advisories reach the owner automatically | GitHub reports vulnerability alerts as off | **Not met** |

### Accessibility and maintainability

| ID | Requirement | Measured | Status |
|---|---|---|---|
| X1 | WCAG 2.1 AA, with no automated failures on core pages | Lighthouse 96, 95 and 91; an invalid ARIA attribute on the bill page, skipped heading levels on two pages | **Not met** |
| M1 | Every change passes type-check, lint, tests and build before merge | CI runs all four, but GitHub only requires the Vercel deploy check, and that rule exempts admins, so a PR can merge with CI red | **Not met** |
| M2 | Rollback in ≤ 10 minutes | Vercel instant rollback is documented, with no timed drill on record | Not verified |

## 3. High-level design

```
LegiScan ─┐                                        ┌─ Vercel CDN ── readers
Open States ─┼─► sync jobs ─► Supabase Postgres ─► Next.js on Vercel
LRC (HTML) ─┘   (Vercel cron,      │               └─ /api/search, /api/me/*
                 GitHub Actions)   │
                                   ├─► daily digest ─► Resend ─► followers
                                   └─► health checks ─► Slack ─► owner
```

Four decisions carry most of the requirements:

| Decision | Serves | Cost |
|---|---|---|
| **Store, then serve.** Readers never trigger a LegiScan call | A3, C1, P3 | Pages are only as fresh as the last sync (F1) |
| **Cache at the CDN** with 1–60 minute revalidation | P1, P3, C2 | Any page that reads the query string is rendered per request |
| **Hash-gate every sync** and cap each run's budget | C1 | More code; a capped run finishes on the next run |
| **Managed services only**, one Postgres, no queue | One maintainer, cost | A Supabase or Vercel outage is our outage |

These hold at 10 times today's traffic. The gaps below are faults in how they are applied, not reasons to change them.

## 4. Deep dive on the gaps

### P4: search returns errors

**What happens.** One search runs two database functions in sequence, then 3 to 8 more queries in parallel. The public role stops any statement at 3 s. If one of the parallel queries fails, `fetchKyBillsMatchingSearch` throws and the reader gets a 500, even when full-text search already found results.

**Evidence.** Production logged Postgres error 57014 (statement timeout). The failures came on the first queries after a quiet period; later ones took 0.45–2.5 s. The parallel queries match with `ILIKE '%…%'`, which scans all of `ky_bills`. Warm, the two tested took 44 and 55 ms. Since April, the main search function has averaged 879 ms. The slow part is the first touch of data after a pause.

**Cause (measured 2026-12-31).** One summary scan took 4,938 ms after a pause and 60 ms when repeated, and Postgres reported every page as already cached both times. That pattern fits cached memory being swapped out. The instance is Nano, the smallest size (up to 0.5 GB), and Postgres reserves 224 MB of that for its cache. The dashboard showed 69% memory and 24% CPU on 2026-12-31; swap use is not confirmed. Three queries behind bill and member pages also used 63% of all database time since April: a member's session list (26%), the bill lookup by number (20%) and a member's votes (17%).

**Options.**

| Option | Effect | Trade-off |
|---|---|---|
| (a) Return what succeeded when a query fails | Removes most 500s. Code only | Some slow searches return fewer matches; still slow |
| (b) Drop the scans the index already covers | Far less database work. `search_vector` already holds title, topics, summary, description, subjects and last action | Partial-word matches disappear unless kept for short queries; compare results first |
| (c) Add trigram indexes | Keeps today's matching | Migration on the largest table; slower sync writes |
| (d) Larger database instance | Helps every query | Recurring cost; hides the cause |

**Recommendation:** (a) before 2027-01-05 (built 2026-12-31, not yet deployed or measured in production), then (b) with a before-and-after comparison on about 30 real queries. Use (c) or (d) only if P4 still fails.

### P3 and C2: member profiles are never cached

The page declares `revalidate = 300` and pre-renders every member. It also awaits `searchParams` for `?session=`, which makes Next.js render every request. Responses carry `no-store`, and all 3 repeat requests to one profile were cache misses. Finding legislators is what most visitors come for, so this is the most exposed page.

**Recommendation:** serve the newest session from the static page, and load other sessions from the client or a path such as `/members/[slug]/[session]`. Old `?session=` links must keep working.

### F1: bill status is staler than the schedule says

`sync-ky-bills-status.yml` is set to run every 6 h, but GitHub started about half the runs. The staleness alert allows 36 h, so nothing reported it.

**Recommendation:** move the intra-day bills sync to Vercel cron, which already runs the 05:00 sync, and keep the GitHub job for AI summaries. Runs cost about 2 LegiScan queries when nothing changed. Then lower the `bills` limit to 12 h during session. Confirm a floor-day run fits the 300 s function limit; the sync is resumable if it does not.

### A1 and A2: outages go unseen for up to a day

**Recommendation:** an external uptime monitor on `/` and `/api/search?q=education`, checked every 1–5 minutes and wired to the page channel. Sentry Uptime adds no vendor if the plan includes it (WS9-01 option a; confirm the allowance). The `/api/search` check must bypass the 60 s CDN cache to be useful.

### A3 and A4: recovery is untested

Most data can be rebuilt from public sources. Accounts, follows and preferences cannot. WS9-11a already specifies the restore drill; its planned window closes 2027-01-02.

## 5. Order of work

| # | Work | Closes | Who | When |
|---|---|---|---|---|
| 1 | Search returns partial results instead of a 500 | P4 (errors) | Agent | Before 2027-01-05 |
| 1a | Larger database instance: Nano to Small (2 GB); re-measure search after a quiet period | P4 | Owner | Before 2027-01-05 |
| 1b | Exact bill lookups; 1 h cache on member sessions and votes; skip search scans that cannot match | P4, P3 (partly) | Agent | Built 2026-12-31, not deployed |
| 2 | External uptime monitor, phone alert tested (WS9-02) | A1, A2 | Owner | Before 2027-01-05 |
| 3 | Intra-day bills sync on Vercel cron; 12 h alert | F1 | Agent | Before floor days resume 2027-02-02 |
| 4 | Backup restore drill (WS9-11a); roster check (WS9-13) | A4, F3 | Owner | By 2027-01-08 |
| 5 | Turn on GitHub security alerts (WS1-07). Advisories triaged 2027-01-01; upgrade `cheerio` and `react-email` dependencies in April | S1, S3 | Owner, then agent | January; upgrades in April |
| 6 | Make CI a required check (WS1-07) | M1 | Owner | January |
| 7 | Cache member profiles | P3, C2 | Agent | January recess |
| 8 | Remove redundant search scans | P4 (speed) | Agent | January recess |
| 9 | ARIA and heading fixes | X1 | Agent | January recess |

Items 7 and 8 exceed "small fixes only" in the W3 release rules, so each needs the owner's go-ahead or waits for April.

## 6. Keeping it true

| Requirement | Checked by | How often |
|---|---|---|
| P1, P2 | Vercel Speed Insights, p75 by device | Monthly check |
| P3, P4, A1, A2 | Uptime monitor (item 2), Vercel runtime errors | Continuous; Mondays in session |
| F1, F2 | `npm run health:sources` | Daily, automated |
| C1 | `npm run check:legiscan-quota` | Mondays in session |
| S1, S3 | GitHub security alerts (item 5) | On alert |
| A4, M2 | Drills recorded in [ops/log.md](ops/log.md) | Once a year |

## 7. What to revisit as it grows

- **More than about 10 times today's traffic, or search still failing after items 1a and 8:** a dedicated search index.
- **500 accounts, or a partner that needs a recovery point:** point-in-time recovery (already the trigger in DEFERRED.md).
- **A LegiScan month above 5,000 queries by the 15th:** the paid tier (existing trigger).
- **A partner contract with an uptime commitment:** A1 becomes a promise, and one maintainer is no longer enough.

## 8. How these numbers were taken

- **Real-user speed:** Vercel Speed Insights, production, 2026-12-02 to 12-31; 614 desktop and 216 mobile LCP samples.
- **TTFB and search:** `curl` from one US location. Small samples that show a fault exists, not its exact rate.
- **Lighthouse:** 12.8.2, mobile, one run each on `/`, `/members/map` and one bill page. The home page scored 65 with a 7.4 s lab LCP, which real-user data does not reproduce.
- **Database:** read-only queries against production; `pg_stat_statements` since 2026-04-17. Statements stopped by the timeout are not counted there, so averages run low.
- **Sync runs:** GitHub Actions history, 2026-12-02 to 12-31.
