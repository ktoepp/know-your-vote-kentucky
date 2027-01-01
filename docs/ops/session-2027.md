# 2027 Regular Session runbook

The few written checks that carry KYvKY through the 2027 session (2027-01-05 → 03-30). About 5 minutes on floor days and 20 minutes on Mondays.
Runbooks: [sources](runbooks/sources.md), [LegiScan](runbooks/legiscan.md). Events go to [`log.md`](log.md). Flag any check you will not do, so it is removed rather than ignored.

## Go/no-go

Filled by WS9-12 during the freeze. A drill that has not run is "not met", not a blocker.
Evidence gathered 2027-01-01. Status is the owner's: `met`, `not met` or `accepted risk`.

| Item | Source | Status | Evidence |
|---|---|---|---|
| Quality gate checks | `01-quality-gates.md` §Pre-session gate checks | | Suggest **met**. Checks 1–4 pass; baseline (check 5) is 44 test files, 496 tests. Fresh clone at d69f7c2 with `npm run check` and `npm run build`; [CI on `main`](https://github.com/ktoepp/know-your-vote-kentucky/actions/runs/53161457729) (631a510); `main` requires `Vercel`, `checks` and `build` (read 2027-01-01; administrators are exempt); session-rollover and district-boundary tests merged in [#364](https://github.com/ktoepp/know-your-vote-kentucky/pull/364) |
| Security readiness | WS2-14 | | Suggest **not met**. WS2-14 ran 2027-01-01. Met: rollback drill ([log](log.md), 19 s to roll back and restore), Next 16 and React 19, one shared operator guard, feedback file clean, CSP Report-Only, 0 advisor errors, 0 open secret alerts, the three operator secrets present in Vercel. Accepted by the owner until April 2027: 11 high package advisories (0 critical; they trace to `domutils` and `parse5` through cheerio and react-email, with no path found for visitor-supplied HTML and no fix short of a major upgrade), the 17 high alerts for the development-only package `tar`, and keeping Dependabot's automatic update PRs off. Dependabot alerts are on; secret scanning and push protection are on. Not met: 3 advisor warnings beyond the accepted one, no `SECURITY.md`, vendor 2FA unconfirmed |
| Session load rehearsal | WS4-15 | accepted risk | Accepted by the owner 2027-01-01. WS4-15 ran 2027-01-01: the projected peak is February, about 3,900–5,500 LegiScan queries. The upper end passes the 5,000 target but is 55% of the 10,000 cap ([data-budget.md](../data-budget.md) §Session rehearsal) |
| Product readiness | WS6-19 | accepted risk | Accepted by the owner 2027-01-01. WS6-19 walked in code 2027-01-01: member votes on roll calls shipped ([#350](https://github.com/ktoepp/know-your-vote-kentucky/pull/350)) and the home page switches on Jan 5 by date (tested). Most other items belong to packages that were never picked up, so they are deferred. Accessibility: core pages fixed ([#363](https://github.com/ktoepp/know-your-vote-kentucky/pull/363)); no axe run and no screen-reader test. Owner checks for Jan 5–6: [launch-checklist.md](../launch-checklist.md) |
| Measurement and email readiness | WS7-11 (email steps skipped: weekly email deferred to W5) | | Suggest **met**. WS7-11 ran 2027-01-01: every query ran, the November row is in [metrics.md](../metrics.md), and the KPI protocol and evaluation plan were committed 2026-11-05, before the session ([#319](https://github.com/ktoepp/know-your-vote-kentucky/pull/319)) |
| AI summary grounding (A2) | WS3 go/no-go of 2026-12-07; WS3-10 done or deferred; WS3-04 basis label live. `met` when the outcome is recorded and the label is live, either way | | Suggest **met**. Outcome recorded: the owner chose **Go** on 2027-01-01 (the 2026-12-07 date passed with no record), aiming to finish before Jan 5. The basis label is live ([#306](https://github.com/ktoepp/know-your-vote-kentucky/pull/306); seen on SB 98, 2027-01-01). WS3-08 to WS3-10 are not done yet; if they slip, defer WS3-10 and note it here |
| Page test within 14 days | WS9-02 | | Suggest **met**. Site-down alert reached Slack, phone and email: [`log.md`](log.md), 2027-01-01 page test. It covers the home page only |
| Backup drill and schema drift count | WS9-11a, WS9-11b | | Suggest **not met**. Restore drill done: 68 tables and 42,224 rows matched. Schema drift: **21** differences, and 2 of 59 migrations fail on an empty database ([`log.md`](log.md), 2027-01-01). Missing: app pages on the restored copy, and backup retention (Supabase dashboard) |
| Runbooks present | WS9-06a, WS9-06b | | Suggest **met**. [LegiScan](runbooks/legiscan.md) ([#307](https://github.com/ktoepp/know-your-vote-kentucky/pull/307)) and [sources](runbooks/sources.md) ([#355](https://github.com/ktoepp/know-your-vote-kentucky/pull/355)). Some `[verify]` items are still open |
| Release calendar shows FZ and W3 | WS9-03, [release.md](release.md) | | Suggest **met**. [release.md](release.md) §Calendar lists both ([#314](https://github.com/ktoepp/know-your-vote-kentucky/pull/314)) |
| `KY_SESSIONS` 2027 entry unchanged, or updated from LRC | `src/lib/ky-sessions.ts` | | Suggest **met**. Entry is 2027-01-05 to 2027-03-30. The LRC PDF still says "Posted September 10, 2026", the version the entry came from; its January 5 and February 2 dates match |
| No renewal or card expiry before 2027-04-01 | [vendors.md](vendors.md) | met | Owner answered 2027-01-01: no cards expire, and auto-renew covers every domain and plan. Renewal dates in `vendors.md` are still `[owner]` |
| Emergency access or shared vault for one trusted person (yes/no, no names) | owner's password manager [verify the feature] | met | Owner answered **yes**, 2027-01-01 |
| Owner available Jan 5–8 and Feb 2–Mar 30, or a backup reviewer (yes/no, no names) | owner | met | Owner answered **yes**, 2027-01-01 |

## Key dates

From `KY_SESSIONS` in `src/lib/ky-sessions.ts` and its source comment (LRC 27RS calendar, posted 09.10.26), except Jan 1.

- **Jan 1:** new members' terms begin (Ky. Const. § 30, checked 2026-12-12). Roster check WS9-13 runs Jan 2–8.
- **Jan 5–8:** Part I, the bill filing surge.
- **Feb 2:** Part II convenes.
- **Mar 11–12:** concurrence days.
- **Mar 13–24:** veto recess.
- **Mar 25:** reconvene (veto overrides).
- **Mar 30:** sine die.
- **March:** re-check the [LRC calendar PDF](https://legislature.ky.gov/Documents/27RS_Calendar.pdf) and update `KY_SESSIONS` milestones by hotfix PR.
- **After the Attorney General's opinion:** add `actsEffectiveDate`.

## First pickup

- Previewed 2027-01-01: LegiScan lists "2027 Regular Session" (exact name, session 2299) with 0 bills. The scheduled syncs pick bills up with no manual step. When bills appear, compare the count with the caps in `docs/data-budget.md` (2025 had 1,441 bills).
- Run `npm run check:legiscan-quota` daily during the first week.

## Daily, on floor days (5 minutes or less)

- Did anything page? If yes, open its runbook.
- Glance at `#errors` once.
- Does `/bills` filtered to the 2027 session show new bills dated yesterday?

## Weekly, Mondays (20 minutes or less)

- `npm run health:sources`
- `npm run check:legiscan-quota` against "5,000 by the 15th" (`docs/data-budget.md` paid-tier trigger).
- Sentry: the top 3 new issues.
- Resend bounce and complaint counts (Resend dashboard or the KPI-7 SQL in `docs/metrics.md`).
- The corrections inbox (WS3-14).
- **One roll-call spot check:** pick one floor vote from the LRC record, then compare the bill page tally and one member page label.
- **One meeting spot check:** compare tomorrow's `/meetings` with the LRC calendar.

## Monthly

Do the one monthly check in [vendors.md](vendors.md) §Monthly check. Its `check` entry includes pages this month and pages that needed action. No other monthly list. Log an incident only when one happens.

## When to stop a check

A check that found nothing in 4 weeks drops to every other week. Record that as a `check` entry in [`log.md`](log.md).
