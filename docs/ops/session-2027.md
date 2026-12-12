# 2027 Regular Session runbook

The few written checks that carry KYvKY through the 2027 session (2027-01-05 → 03-30). About 5 minutes on floor days and 20 minutes on Mondays.
Runbooks: [sources](runbooks/sources.md), [LegiScan](runbooks/legiscan.md). Events go to [`log.md`](log.md). Flag any check you will not do, so it is removed rather than ignored.

## Go/no-go

Filled by WS9-12 during the freeze. A drill that has not run is "not met", not a blocker.

| Item | Source | Status | Evidence |
|---|---|---|---|
| Quality gate checks | `01-quality-gates.md` §Pre-session gate checks | | |
| Security readiness | WS2-14 | | |
| Session load rehearsal | WS4-15 | | |
| Product readiness | WS6-19 | | |
| Measurement and email readiness | WS7-11 (email steps skipped: weekly email deferred to W5) | | |
| AI summary grounding (A2) | WS3 go/no-go of 2026-12-07; WS3-10 done or deferred; WS3-04 basis label live. `met` when the outcome is recorded and the label is live, either way | | |
| Page test within 14 days | WS9-02 | | |
| Backup drill and schema drift count | WS9-11a, WS9-11b | | |
| Runbooks present | WS9-06a, WS9-06b | | |
| Release calendar shows FZ and W3 | WS9-03, [release.md](release.md) | | |
| `KY_SESSIONS` 2027 entry unchanged, or updated from LRC | `src/lib/ky-sessions.ts` | | |
| No renewal or card expiry before 2027-04-01 | [vendors.md](vendors.md) | | |
| Emergency access or shared vault for one trusted person (yes/no, no names) | owner's password manager [verify the feature] | | |
| Owner available Jan 5–8 and Feb 2–Mar 30, or a backup reviewer (yes/no, no names) | owner | | |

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
