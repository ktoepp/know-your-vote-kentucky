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

## 2027-01-01 · drill · Production rollback and roll forward
- Detected: owner request (WS2-14), 2027-01-01, 14:07 Eastern
- Impact: none seen; the previous version served for 13 s. The two versions differ only in tests and docs
- Cause: n/a
- Action: rolled back from 631a510 to d69f7c2, then promoted 631a510. 19 s from start to restored. `/`, `/bills` and `/members` returned 200 both times, and all 11 production domains moved back
- Follow-up: none. After a rollback, always promote a deployment, or new merges may not go live. Confirmed here: the next merge (ca9cf73) went live by itself at 14:10

## 2027-01-01 · check · Migrations rebuilt and compared with the production schema
- Detected: owner request (WS9-11b), 2027-01-01
- Impact: none; production was only read (object names, no rows)
- Cause: 59 migrations on an empty PostgreSQL 17 give 21 differences. Only in production, 16: the 15 columns of `ky_committee_materials_legacy_dupes_048` and the function `rls_auto_enable()`. Only in migrations, 5: 4 columns and 1 index of `ky_accuracy_llm_cache` (053), a table production does not have. By kind: columns 19, functions 1, policies 0, indexes 1, triggers 0
- Action: 037 and 048 fail on an empty database (037 needs `rls_auto_enable()`; 048 refuses with no rows), so they were re-run without stop-on-error. Local database deleted
- Follow-up: DEFERRED 9.3 (baseline migration). Decide whether to apply 053; without it the accuracy checker skips its saved verdicts

## 2027-01-01 · check · Early roster check, before the new members are listed
- Detected: owner request (WS9-13), 2027-01-01, one day before its window opens
- Impact: `/members` and `/members/map` still show the outgoing members; so does the legislature's own site
- Cause: seat counts are right (100 House, 38 Senate, one active member each). The 10 seats that changed party still have the old member. LRC profile pages for 5 of them (House 28, 48, 95; Senate 6, 36) list the same people
- Action: none; the daily 06:00 UTC roster sync picks up changes from Open States. The 3 active rows without a district are statewide officers, not a fault
- Follow-up: WS9-13, repeat with the three address lookups by 2027-01-08

## 2027-01-01 · drill · Site-down page test
- Detected: owner request (WS9-02), 2027-01-01
- Impact: none; the Sentry uptime monitor was pointed at a failing address, and the site stayed up
- Cause: n/a
- Action: two runs. The owner confirmed the phone alert in the first. In the second (04:00–04:09 UTC), Slack was paged at 04:05 and the email arrived at 04:07. Monitor restored; the 04:10 check passed
- Follow-up: none. The monitor checks the home page only

## 2027-01-01 · drill · Database dump and restore into plain PostgreSQL 17
- Detected: owner request (WS9-11a), 2027-01-01
- Impact: none; production was only read
- Cause: n/a
- Action: dumped `public`, `auth`, `storage` and `supabase_migrations` in 12 s (20 MB) and restored in 5 s. One harmless error (schema `public` already exists). All 68 tables and 42,224 rows matched; bills, votes and legislators matched by checksum; search ran. Dump deleted
- Follow-up: WS9-11a. Pages OK: not tested. Docker is not installed, so the app, Supabase's own services and uploaded files were not restored. Backup retention and point-in-time recovery still need a dashboard check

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
