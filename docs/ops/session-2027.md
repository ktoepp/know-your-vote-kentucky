# 2027 Regular Session runbook

The few written checks that carry KYvKY through the 2027 session (2027-01-05 → 03-30). About 5 minutes on floor days and 20 minutes on Mondays.
Runbooks: [sources](runbooks/sources.md), [LegiScan](runbooks/legiscan.md). Events go to [`log.md`](log.md). Flag any check you will not do, so it is removed rather than ignored.

## Go/no-go

Filled by WS9-12 during the freeze. A drill that has not run is "not met", not a blocker.
Evidence gathered 2027-01-01. Status is the owner's: `met`, `not met` or `accepted risk`.

| Item | Source | Status | Evidence |
|---|---|---|---|
| Quality gate checks | `01-quality-gates.md` §Pre-session gate checks | | Suggest **not met**. Passing: fresh clone of `main` (d69f7c2), `npm run check` 421/421 tests and `npm run build`; [CI on `main`](https://github.com/ktoepp/know-your-vote-kentucky/actions/runs/53090274588). Missing: `main` requires only the Vercel check, not `checks` or `build` (WS1-07); the WS1-10 rollover and WS1-15 boundary tests are not written. `getSessionPhase` returns `in_session` for 2027-01-06 |
| Security readiness | WS2-14 | | Suggest **not met**. WS2-14 has not run, including its rollback drill. Known so far: no open secret-scanning alerts; push protection on; Dependabot alerts off; `npm audit --omit=dev` lists 11 high, 0 critical; Supabase security advisors show 4 warnings, 0 errors |
| Session load rehearsal | WS4-15 | | Suggest **not met**. WS4-15 has not run, so there is no projected peak month. Known so far: LegiScan use was 228, 173 and 245 queries in Oct, Nov and Dec; the run budget ([#315](https://github.com/ktoepp/know-your-vote-kentucky/pull/315)) and resumable bill sync ([#320](https://github.com/ktoepp/know-your-vote-kentucky/pull/320)) are merged |
| Product readiness | WS6-19 | | Suggest **not met**. WS6-19 has not run, and most WPs it depends on are not done. Known so far: automated accessibility failures on core pages fixed ([#363](https://github.com/ktoepp/know-your-vote-kentucky/pull/363)), not tested with a screen reader |
| Measurement and email readiness | WS7-11 (email steps skipped: weekly email deferred to W5) | | Suggest **not met**. WS7-11 has not run: no November KPI row and no pre-registration date check. The KPI protocol is merged ([#319](https://github.com/ktoepp/know-your-vote-kentucky/pull/319)) |
| AI summary grounding (A2) | WS3 go/no-go of 2026-12-07; WS3-10 done or deferred; WS3-04 basis label live. `met` when the outcome is recorded and the label is live, either way | | Suggest **not met**. The basis label is live ([#306](https://github.com/ktoepp/know-your-vote-kentucky/pull/306); seen on SB 98, checked 2027-01-01). No record of the 2026-12-07 go/no-go was found. WS3-08 to WS3-10 are still `todo`, so recording "No-go, WS3-10 deferred" would meet this row |
| Page test within 14 days | WS9-02 | | Suggest **met**. Site-down alert reached Slack, phone and email: [`log.md`](log.md), 2027-01-01 page test. It covers the home page only |
| Backup drill and schema drift count | WS9-11a, WS9-11b | | Suggest **not met**. Restore drill done: 68 tables and 42,224 rows matched ([`log.md`](log.md), 2027-01-01). Missing: app pages on the restored copy, backup retention, and the drift count (WS9-11b has not run) |
| Runbooks present | WS9-06a, WS9-06b | | Suggest **met**. [LegiScan](runbooks/legiscan.md) ([#307](https://github.com/ktoepp/know-your-vote-kentucky/pull/307)) and [sources](runbooks/sources.md) ([#355](https://github.com/ktoepp/know-your-vote-kentucky/pull/355)). Some `[verify]` items are still open |
| Release calendar shows FZ and W3 | WS9-03, [release.md](release.md) | | Suggest **met**. [release.md](release.md) §Calendar lists both ([#314](https://github.com/ktoepp/know-your-vote-kentucky/pull/314)) |
| `KY_SESSIONS` 2027 entry unchanged, or updated from LRC | `src/lib/ky-sessions.ts` | | Suggest **met**. Entry is 2027-01-05 to 2027-03-30. The LRC PDF still says "Posted September 10, 2026", the version the entry came from; its January 5 and February 2 dates match |
| No renewal or card expiry before 2027-04-01 | [vendors.md](vendors.md) | | **Owner to answer.** Every renewal cell in `vendors.md` is still `[owner]` |
| Emergency access or shared vault for one trusted person (yes/no, no names) | owner's password manager [verify the feature] | | **Owner to answer:** yes or no |
| Owner available Jan 5–8 and Feb 2–Mar 30, or a backup reviewer (yes/no, no names) | owner | | **Owner to answer:** yes or no |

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

- Once LegiScan lists the session, the owner runs `npm run sync:ky:session-preview` (1–2 queries). Confirm `session_name` is exactly "2027 Regular Session", and read the printed `getBill` count against the caps in `docs/data-budget.md` (2025 had 1,441 bills).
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
