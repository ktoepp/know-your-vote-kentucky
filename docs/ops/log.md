# Ops log

Dated operational events: incidents, drills and monthly checks. Newest first, one entry per event, 10 lines or fewer each.
Events only: decisions go to ADRs (WS5-03a). Personal data never goes here. Format is checked by `src/lib/ops-docs.test.ts`.

```
## YYYY-MM-DD · incident|drill|check · <one-line title>
- Detected: <page / alert / reader / owner>, <when>
- Impact: <what users saw, for how long, or "none">
- Cause: <one line, or "n/a">
- Action: <what was done, PR link>
- Follow-up: <WP ID, ADR, or "none">
```

## 2026-10-05 · incident · Two scheduled GitHub runs never got a runner
- Detected: owner, 2026-10-06 post-cut health check
- Impact: one missed LRC calendar run and one missed legislator-links run; no reader impact
- Cause: GitHub-side; both jobs fired late, got no runner (`runner_id: 0`) and were cancelled after ~15 minutes
- Action: none needed in code; the next scheduled runs passed ([decisions.md § 2026-10-06](../../decisions.md#2026-10-06--legiscan-post-cut-health-check-lrc-calendar-fetch-retries-105-runs-never-got-a-runner))
- Follow-up: WS9-01 site check and failed-run alert (D5)

## 2026-08-24 · incident · The bills accuracy checker had been dead for three weeks
- Detected: agent, 2026-08-24, while checking a TASKS.md item
- Impact: no bill accuracy checks ran 2026-08-10 → 08-23; readers saw nothing
- Cause: the audit-marks query put ~22.5k keys in request URLs (~19.6 KB each), past the PostgREST request-line limit
- Action: query inverted to read marks for the scope ([decisions.md § 2026-08-24](../../decisions.md#2026-08-24--the-bills-accuracy-checker-had-been-dead-for-three-weeks))
- Follow-up: none

## 2026-06-26 · incident · Quota hold emptied bill pages
- Detected: owner, 2026-06-26
- Impact: every bill page showed empty sponsors, roll calls and steps while the LegiScan 95% hold was on
- Cause: the bill page read sponsors and roll calls from live LegiScan calls, which the hold returned as null
- Action: the read path moved to the database, zero LegiScan calls ([decisions.md § 2026-06-26](../../decisions.md#2026-06-26--bill-detail-rendered-entirely-from-the-db-no-live-legiscan-on-the-read-path))
- Follow-up: none
