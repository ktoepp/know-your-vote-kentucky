# KYvKY metrics: definitions, exclusions, queries and ledger

One written definition per KPI, one exclusion rule set, one runnable query per KPI and the dated ledger. Owner: WS7 (WS7-01; monthly rows by WS7-12). **No decision rules or the numbers they compare against live here**; see the pointer in "2027 session measurement protocol" below. PostHog project 450281, timezone UTC. All queries are read-only aggregates: never paste person-level rows into this file.

## Definitions

Decision KPIs get ledger columns. Context KPIs have a query and are run on demand. "After exclusions" means E-test, E-auth-bot, E-scraper and E-internal below.

| ID | KPI | Tag | Definition (unit, period) | Query |
|---|---|---|---|---|
| KPI-1 | KY human visitors | decision | Unique persons with ≥ 1 `$pageview` where `$geoip_country_code = 'US'` and `$geoip_subdivision_1_code = 'KY'`, after exclusions. Per calendar month (UTC) and per ISO week (Monday–Sunday UTC). The month's **weekly median** is the median over ISO weeks whose Monday falls in that month. The in-session weekly median is WS8-08's reach metric. | `kpi-1` |
| KPI-2 | Human visitors | context | KPI-1 without the Kentucky condition. | `kpi-2` |
| KPI-3 | Week-1 return | decision | Among KPI-1 persons whose first `$pageview` since 2026-06-01 falls in ISO week W, the share with ≥ 1 `$pageview` in week W+1, after exclusions. A ledger row pools the cohort weeks whose Monday falls in that month (returned ÷ new). Gating return metric for WS8-08. Each row also records "PostHog retention (no E-auth-bot)" for continuity with T2. | `kpi-3`, `kpi-3-posthog` |
| KPI-4 | 30-day return | context | Among KPI-1 persons whose first `$pageview` falls in month M, the share with a `$pageview` on a different UTC day within 30 days of the first day. Never gating. The Strategy page's KPI (T9). | `kpi-4` |
| KPI-5 | Lookup rate | decision | Share of KPI-1 persons in the period with ≥ 1 `district_map_lookup` where `matched = true`. | `kpi-5` |
| KPI-6 | Accounts and subscribers | decision | Supabase, Owner-run, aggregate counts on the query date: accounts; verified accounts; accounts with ≥ 1 bill or committee follow; accounts with the digest on (`digest_frequency <> 'off'`, not unsubscribed, not suppressed); after WS7-09a, My Legislators subscribers (`my_legislators_weekly`, not unsubscribed, not suppressed, verified). | `kpi-6` (SQL) |
| KPI-7 | Email | decision | Sends per month by `delivery_status` (and by `kind` after WS7-07b), unique recipients per month, `bounced` and `complained` counts (Supabase, Owner-run); plus **email-attributed visitors**: unique persons with a `$pageview` where `utm_medium = 'email'`, by `utm_campaign` (after WS7-05 or WS7-09b). | `kpi-7` (SQL), `kpi-7-visits` |
| KPI-8 | Acquisition mix | context | Share of KPI-1 persons by the referring domain of their first `$pageview` in the period: **search** (Bing, Google, DuckDuckGo, Yahoo, Ecosia, Brave, Kagi, Qwant and any other search domain seen), **direct**, **social**, **partner** (`utm_medium = 'partner'`), **email** (`utm_medium = 'email'`), **other**. | `kpi-8` |
| KPI-9 | Weekly-email opt-in source | decision input (WS8-08 partner signals) | Count of `my_legislators_opt_in` events with `action = 'on'`, by the person's first-touch medium, checked in this order: `partner`, `email` (both from `$initial_utm_medium`, so they win over the referrer), `search`, `direct`, `other`, from `$initial_utm_medium` and `$initial_referring_domain` (both confirmed in the project's person properties on 2026-11-05). Needs only WS7-09d's event. | `kpi-9` |

**Partner-link convention (T4).** Partner placements link with `?utm_source=<partner-slug>&utm_medium=partner&utm_campaign=<placement>`. `posthog-js` keeps `utm_*` (`save_campaign_params` defaults to true), so KPI-8 and KPI-9 pick these up with no code. **Partner slugs:** _none yet._ List each one (slug, partner, first link date) here before its link goes live.

## Exclusions

Every PostHog query applies all four. In the queries below, `{FROM}` / `{TO}` mark the period literals to edit together.

- **E-test (project test-account filter).** Cohort 339637 "Internal / Test users" (`not_in`) plus `$current_url` not containing `vercel.app`, as set in project settings with `test_account_filters_default_checked: true` (read 2026-11-05). **Changed 2027-01-01:** the PostHog project filter now also requires `$virt_is_bot = false`, so `filterTestAccounts: true` excludes more than the HogQL below does. Sometime between 2026-11-05 and 2027-01-01 it also excluded every user agent matching `Chrome/N.0.0.0`, which is all current Chrome and Edge (149 of 243 Kentucky visitors over 28 days). That rule was removed on 2027-01-01. The HogQL queries never used it, so only typed queries such as `kpi-3-posthog` and dashboards read during that time are too low. The cohort is: person property `$internal_or_test_user = true`, OR viewed a page whose URL contains `vercel.app` in the last 30 days. HogQL: `person_id NOT IN COHORT 339637` (syntax confirmed by running it, 2026-11-05) and `NOT (coalesce(properties.$current_url, '') ILIKE '%vercel.app%')`. Typed PostHog queries use `filterTestAccounts: true`.
- **E-auth-bot.** Exclude any person whose `$pageview`s **in the query's period** are all on paths starting `/auth/`, number at most 2, and all have `$referring_domain = '$direct'`. Evidence (T6): about 205 such persons on 2026-09-01 → 10-06, each with one pageview on `/auth/login`, almost all Chrome, mostly Linux from cloud regions. On 2026-11-05 this rule removed 223 persons in Jun–Sep (211 of them in September). `posthog-js` already drops `navigator.webdriver` and known bot user agents client-side.
- **E-scraper.** Exclude any person whose `$pageview`s **in the query's period** all have `$geoip_country_code` in (`CN`, `SG`, `HK`), number at most 2, and all have `$referring_domain = '$direct'`. Evidence (2026-12-12): in the ISO weeks of 2026-11-16 and 2026-11-30, 6,326 such persons over 2026-09-13 → 12-13 (nearly all in those two weeks), each with one pageview, almost all desktop Chrome on Windows or macOS, mostly on `/bills/*`. PostHog's user-agent bot detection (`isLikelyBot`) does not flag them. Queries with the Kentucky or US condition (KPI-1 and the KPIs built on it) already exclude them; KPI-2 and any query without a country condition must add the block below. Vercel spend in those weeks stayed within the normal range, so the site does not block this traffic.
- **E-internal.** n/a (pre-WS7-02b). Once WS7-02b merges, exclude persons or events carrying its internal marker here and in every query.

## Queries

Shared E-auth-bot block (paste into each query where marked; keep its dates equal to the period):
```sql
  AND person_id NOT IN (SELECT person_id FROM events        -- E-auth-bot
      WHERE event = '$pageview' AND timestamp >= {FROM} AND timestamp < {TO}
      GROUP BY person_id HAVING countIf(NOT (properties.$pathname LIKE '/auth/%')) = 0
         AND count() <= 2 AND countIf(coalesce(properties.$referring_domain, '') != '$direct') = 0)
```

Shared E-scraper block (paste into queries without a Kentucky or US condition; keep its dates equal to the period):
```sql
  AND person_id NOT IN (SELECT person_id FROM events        -- E-scraper
      WHERE event = '$pageview' AND timestamp >= {FROM} AND timestamp < {TO}
      GROUP BY person_id HAVING countIf(coalesce(properties.$geoip_country_code, '') NOT IN ('CN', 'SG', 'HK')) = 0
         AND count() <= 2 AND countIf(coalesce(properties.$referring_domain, '') != '$direct') = 0)
```

### KPI-1

```sql
-- kpi-1: KY human visitors for one period. Month: edit both dates. Week: Monday to next Monday.
SELECT uniq(person_id) AS kpi1 FROM events
WHERE event = '$pageview'
  AND timestamp >= toDateTime('2026-09-01') AND timestamp < toDateTime('2026-10-01')
  AND properties.$geoip_country_code = 'US' AND properties.$geoip_subdivision_1_code = 'KY'
  AND NOT (coalesce(properties.$current_url, '') ILIKE '%vercel.app%')   -- E-test
  AND person_id NOT IN COHORT 339637                                     -- E-test
  -- E-auth-bot block here, {FROM}/{TO} = the same two dates
  -- E-internal: n/a (pre-WS7-02b)
```

Weekly median: run `kpi-1` once per ISO week whose Monday falls in the month and take the median.

### KPI-2
`kpi-2`: the `kpi-1` query with the line `AND properties.$geoip_country_code = 'US' AND properties.$geoip_subdivision_1_code = 'KY'` removed, plus the E-scraper block. Same exclusions otherwise.

### KPI-3

```sql
-- kpi-3: KY week-1 return by first-visit ISO week. Window = 2026-06-01 → one week after the last cohort.
WITH pv AS (SELECT person_id, toStartOfWeek(timestamp, 1) AS w,
    (properties.$geoip_country_code = 'US' AND properties.$geoip_subdivision_1_code = 'KY') AS ky
  FROM events WHERE event = '$pageview'
    AND timestamp >= toDateTime('2026-06-01') AND timestamp < toDateTime('2026-10-12')
    AND NOT (coalesce(properties.$current_url, '') ILIKE '%vercel.app%') AND person_id NOT IN COHORT 339637
    -- E-auth-bot block here, {FROM}/{TO} = the window; E-internal: n/a (pre-WS7-02b)
  ),
pw AS (SELECT person_id, w, max(ky) AS kyw FROM pv GROUP BY person_id, w),
pp AS (SELECT person_id, min(w) AS fw, argMin(kyw, w) AS ky1, groupArray(w) AS ws FROM pw GROUP BY person_id)
SELECT fw AS cohort_week, countIf(ky1 = 1) AS ky_new,
       countIf(ky1 = 1 AND has(ws, addWeeks(fw, 1))) AS ky_returned
FROM pp GROUP BY fw ORDER BY fw
```

`kpi-3-posthog` (continuity only, no E-auth-bot): PostHog → Retention, `$pageview` first time → `$pageview`, period Week, `filterTestAccounts: true`, same window. That filter changed on 2027-01-01 (see E-test), so compare later readings with earlier ones only after re-running the earlier months. The project's weeks start on **Sunday** (`week_start_day: 0`), so a row pools cohorts whose Sunday falls in the month.

### KPI-4

```sql
-- kpi-4: KY 30-day return by first-visit month. Window end = last month end + 30 days.
WITH pv AS (SELECT person_id, timestamp AS t,
    (properties.$geoip_country_code = 'US' AND properties.$geoip_subdivision_1_code = 'KY') AS ky
  FROM events WHERE event = '$pageview'
    AND timestamp >= toDateTime('2026-06-01') AND timestamp < toDateTime('2026-10-31')
    AND NOT (coalesce(properties.$current_url, '') ILIKE '%vercel.app%') AND person_id NOT IN COHORT 339637
    -- E-auth-bot block here, {FROM}/{TO} = the window; E-internal: n/a (pre-WS7-02b)
  ),
pp AS (SELECT person_id, toDate(min(t)) AS d0, argMin(ky, t) AS ky0, groupUniqArray(toDate(t)) AS days
  FROM pv GROUP BY person_id)
SELECT toStartOfMonth(d0) AS first_month, countIf(ky0 = 1) AS ky_new,
       countIf(ky0 = 1 AND arrayExists(x -> x > d0 AND x <= d0 + 30, days)) AS ky_returned_30d
FROM pp WHERE d0 < toDate('2026-10-01') GROUP BY first_month ORDER BY first_month
```

### KPI-5

```sql
-- kpi-5: share of KY human visitors with a matched lookup, one period (edit all dates).
WITH ev AS (SELECT person_id, event, toString(properties.matched) AS matched,
    (properties.$geoip_country_code = 'US' AND properties.$geoip_subdivision_1_code = 'KY') AS ky
  FROM events WHERE event IN ('$pageview', 'district_map_lookup')
    AND timestamp >= toDateTime('2026-09-16') AND timestamp < toDateTime('2026-10-01')
    AND NOT (coalesce(properties.$current_url, '') ILIKE '%vercel.app%') AND person_id NOT IN COHORT 339637
    -- E-auth-bot block here, same dates; E-internal: n/a (pre-WS7-02b)
  ),
pm AS (SELECT person_id, max(event = '$pageview' AND ky) AS is_ky,
    max(event = 'district_map_lookup' AND matched = 'true') AS looked FROM ev GROUP BY person_id)
SELECT countIf(is_ky = 1) AS kpi1, countIf(is_ky = 1 AND looked = 1) AS kpi1_matched_lookup FROM pm
```

### KPI-6

```sql
-- kpi-6 (Supabase SQL editor, Owner-run, SELECT only). Counts as of the moment it runs.
SELECT
  (SELECT count(*) FROM ky_user_profiles) AS accounts,
  (SELECT count(*) FROM ky_user_profiles WHERE email_verified_at IS NOT NULL) AS verified,
  (SELECT count(*) FROM (SELECT user_id FROM ky_bill_follows
                         UNION SELECT user_id FROM ky_committee_follows) f) AS with_follow,
  (SELECT count(*) FROM ky_notification_preferences
     WHERE digest_frequency <> 'off' AND unsubscribed_all_at IS NULL AND suppressed_at IS NULL) AS digest_on;
  -- After WS7-09a, add verified, not unsubscribed, not suppressed my_legislators_weekly subscribers.
```

### KPI-7

```sql
-- kpi-7 (Supabase SQL editor, Owner-run, SELECT only). Add `kind` to SELECT/GROUP BY after WS7-07b.
SELECT date_trunc('month', sent_at) AS month, delivery_status,
       count(*) AS sends, count(DISTINCT user_id) AS recipients
FROM ky_notifications_log
WHERE sent_at >= '2026-06-01' AND sent_at < '2026-10-01'
GROUP BY 1, 2 ORDER BY 1, 2;
```

```sql
-- kpi-7-visits: email-attributed visitors by campaign (PostHog). Empty until WS7-05 or WS7-09b.
SELECT coalesce(toString(properties.utm_campaign), '(none)') AS campaign, uniq(person_id) AS persons
FROM events WHERE event = '$pageview' AND properties.utm_medium = 'email'
  AND timestamp >= toDateTime('2026-09-01') AND timestamp < toDateTime('2026-10-01')
  AND NOT (coalesce(properties.$current_url, '') ILIKE '%vercel.app%') AND person_id NOT IN COHORT 339637
  -- E-auth-bot block here, same dates; E-internal: n/a (pre-WS7-02b)
GROUP BY campaign ORDER BY persons DESC
```

### KPI-8

```sql
-- kpi-8: first-touch group of KY human visitors, one period (edit all dates).
WITH pv AS (SELECT person_id, timestamp AS t, coalesce(properties.$referring_domain, '') AS rd,
    coalesce(properties.utm_medium, '') AS um,
    (properties.$geoip_country_code = 'US' AND properties.$geoip_subdivision_1_code = 'KY') AS ky
  FROM events WHERE event = '$pageview'
    AND timestamp >= toDateTime('2026-06-01') AND timestamp < toDateTime('2026-10-01')
    AND NOT (coalesce(properties.$current_url, '') ILIKE '%vercel.app%') AND person_id NOT IN COHORT 339637
    -- E-auth-bot block here, same dates; E-internal: n/a (pre-WS7-02b)
  ),
f AS (SELECT person_id, argMin(rd, t) AS frd, argMin(um, t) AS fum, max(ky) AS is_ky FROM pv GROUP BY person_id)
SELECT multiIf(fum = 'partner', 'partner', fum = 'email', 'email',
    match(frd, '(^|\\.)(google|bing|duckduckgo|yahoo|ecosia|brave|kagi|qwant|baidu|yandex|startpage)\\.'), 'search',
    frd IN ('$direct', ''), 'direct',
    match(frd, '(^|\\.)(facebook|instagram|linkedin|reddit|threads|bsky|nextdoor|twitter|x)\\.') OR frd IN ('t.co', 'lnkd.in'), 'social',
    'other') AS grp, count() AS persons
FROM f WHERE is_ky = 1 GROUP BY grp ORDER BY persons DESC
```

### KPI-9

```sql
-- kpi-9: weekly-email opt-ins by first-touch medium. Returns nothing until WS7-09d ships the event.
SELECT multiIf(person.properties.$initial_utm_medium = 'partner', 'partner',
    person.properties.$initial_utm_medium = 'email', 'email',
    match(coalesce(person.properties.$initial_referring_domain, ''),
          '(^|\\.)(google|bing|duckduckgo|yahoo|ecosia|brave|kagi|qwant|baidu|yandex|startpage)\\.'), 'search',
    person.properties.$initial_referring_domain = '$direct', 'direct', 'other') AS first_touch, count() AS opt_ins
FROM events WHERE event = 'my_legislators_opt_in' AND properties.action = 'on'
  AND timestamp >= toDateTime('2027-01-01') AND timestamp < toDateTime('2027-02-01')
  AND NOT (coalesce(properties.$current_url, '') ILIKE '%vercel.app%') AND person_id NOT IN COHORT 339637
  -- E-auth-bot block here, same dates; E-internal: n/a (pre-WS7-02b)
GROUP BY first_touch ORDER BY opt_ins DESC
```

### Landing page types (context)

```sql
-- landing-page-types: first $pageview route of KY human visitors, one period (edit all dates).
WITH pv AS (SELECT person_id, timestamp AS t, coalesce(properties.$pathname, '') AS p,
    (properties.$geoip_country_code = 'US' AND properties.$geoip_subdivision_1_code = 'KY') AS ky
  FROM events WHERE event = '$pageview'
    AND timestamp >= toDateTime('2026-10-20') AND timestamp < toDateTime('2026-11-05')
    AND NOT (coalesce(properties.$current_url, '') ILIKE '%vercel.app%') AND person_id NOT IN COHORT 339637
    -- E-auth-bot block here, same dates; E-internal: n/a (pre-WS7-02b)
  ),
f AS (SELECT person_id, argMin(p, t) AS first_path, max(ky) AS is_ky FROM pv GROUP BY person_id)
SELECT multiIf(first_path = '/', '/',
    match(first_path, '^/members/map/?$'), '/members/map',
    match(first_path, '^/members/[^/]+/?$'), '/members/[slug]',
    match(first_path, '^/members/?$'), '/members',
    match(first_path, '^/bills/[^/]+'), '/bills/[slug]',
    match(first_path, '^/bills/?$'), '/bills',
    match(first_path, '^/committees/[^/]+'), '/committees/[slug]',
    match(first_path, '^/meetings'), '/meetings',
    match(first_path, '^/search'), '/search',
    concat('/', splitByChar('/', first_path)[2])) AS route, count() AS persons
FROM f WHERE is_ky = 1 GROUP BY route ORDER BY persons DESC LIMIT 12
```

### Tier-1 handoff queries (no new events)

```sql
-- handoff-search-source: Task 1 validation, searches by source for any two-week window.
SELECT coalesce(toString(properties.source), '(none)') AS source, count() AS searches, uniq(person_id) AS persons
FROM events WHERE event = 'search_performed'
  AND timestamp >= toDateTime('2026-10-20') AND timestamp < toDateTime('2026-11-03')
  AND NOT (coalesce(properties.$current_url, '') ILIKE '%vercel.app%') AND person_id NOT IN COHORT 339637
  -- E-auth-bot block here, same dates; E-internal: n/a (pre-WS7-02b)
GROUP BY source ORDER BY searches DESC
```

```sql
-- handoff-outbound-links: Task 2, outbound clicks on member profiles by destination host (autocapture).
SELECT domain(elements_chain_href) AS host, count() AS clicks, uniq(person_id) AS persons
FROM events WHERE event = '$autocapture' AND properties.$pathname LIKE '/members/%'
  AND elements_chain_href LIKE 'http%' AND NOT match(domain(elements_chain_href), 'kyvky\\.(com|org)$')
  AND timestamp >= toDateTime('2026-09-01') AND timestamp < toDateTime('2026-10-07')
  AND NOT (coalesce(properties.$current_url, '') ILIKE '%vercel.app%') AND person_id NOT IN COHORT 339637
  -- E-auth-bot block here, same dates; E-internal: n/a (pre-WS7-02b)
GROUP BY host ORDER BY clicks DESC
```

## Caveats

- **Identity is per browser.** A return on another device or after cleared storage counts as a new person (KPI-1 to KPI-5).
- **Safari** caps script-set storage for sites not visited in 7 days (WebKit ITP, 2020; not re-checked here), so KPI-3 and KPI-4 undercount iPhone returns.
- **Geolocation is approximate.** Mobile carriers and VPNs can place Kentuckians elsewhere, so KPI-1 undercounts. It also removes most automation and foreign spikes (for example July's overseas spike), which is why it is the headline.
- **The headline is both numbers, Kentucky first** (owner decision 2026-10-06, option (c)): cite KPI-1 and KPI-2 side by side.
- **E-test drifts.** Cohort 339637's `vercel.app` rule looks back 30 days, so re-running an old period can count internal browsers it used to exclude (the cohort held 2 persons on 2026-10-06 and 0 on 2026-11-05). A few Kentucky persons arrive with a Vercel preview or dashboard referrer and are not excluded until E-internal exists. Record the query date with every number.
- **No session baseline.** PostHog starts on 2026-06-01, so the 2026 session (Jan–Apr) was never measured (T7).
- **One analytics source.** PostHog is the only source (T10). This file's ledger is the durable record if the vendor changes.
- **KPI-5 history.** `district_map_lookup` starts 2026-07-13 and its `matched` property on 2026-09-16, so KPI-5 is n/a before 2026-09-16.
- **KPI-6 is a point-in-time snapshot.** Digest and suppression state cannot be rebuilt for past dates.
- **KPI-7.** Until WS7-07b, the webhook stores complaints as `bounced` and delayed mail as `failed`, and welcome emails are not logged.
- **KPI-8.** AI assistants on search domains (for example `gemini.google.com`) count as search.
- **No PMF score** is reported (WS7-06).

## Ledger

Query date 2026-11-05 for every PostHog cell. KPI-3 and PostHog retention show percent (returned/new). KPI-6 and KPI-7 are Supabase counts, run read-only on 2026-11-05. KPI-7: every logged send in Jun–Oct has `delivery_status = sent`; no bounces or complaints are recorded.

| Period | KPI-1 (month) | KPI-1 (weekly median) | KPI-3 | PostHog retention (no E-auth-bot) | KPI-5 | KPI-6 | KPI-7 | KPI-9 | Query date |
|---|---|---|---|---|---|---|---|---|---|
| Jun 2026 | 34 | 8 | 7.7% (3/39) | 2.2% (4/180) | n/a (`kpi-5`: no `matched` before 09-16) | n/a (`kpi-6` is point-in-time; see Citable figures) | 11 sent, 3 recipients | n/a (pre-WS7-09d, `kpi-9`) | 2026-11-05 |
| Jul 2026 | 115 | 32.5 | 2.7% (3/112) | 0.3% (2/684) | n/a (`kpi-5`: no `matched` before 09-16) | n/a (`kpi-6` is point-in-time; see Citable figures) | 2 sent, 1 recipient | n/a (pre-WS7-09d, `kpi-9`) | 2026-11-05 |
| Aug 2026 | 250 | 61 | 2.4% (7/292) | 2.0% (14/702) | n/a (`kpi-5`: no `matched` before 09-16) | n/a (`kpi-6` is point-in-time; see Citable figures) | 3 sent, 1 recipient | n/a (pre-WS7-09d, `kpi-9`) | 2026-11-05 |
| Sep 2026 | 371 | 92.5 | 2.5% (9/353) | 1.5% (13/884) | 12.9% (25/194; Sep 16–30 only) | n/a (`kpi-6` is point-in-time; see Citable figures) | 1 sent, 1 recipient | n/a (pre-WS7-09d, `kpi-9`) | 2026-11-05 |
| Oct 1–6 2026 | 76 | n/a (`kpi-1`: no complete ISO week inside Oct 1–6) | n/a (`kpi-3`: no complete cohort week inside Oct 1–6) | n/a (`kpi-3-posthog`, same reason) | 21.1% (16/76) | n/a (`kpi-6` is point-in-time; see Citable figures) | n/a (`kpi-7` is monthly; Oct full month: 2 sent, 1 recipient) | n/a (pre-WS7-09d, `kpi-9`) | 2026-11-05 |
| **Jun–Sep 2026 (baseline)** | 757 unique (KPI-2: 2,157) | — | 2.8% (22/796) | 1.3% (33/2,450) | — | — | — | — | 2026-11-05 |
| Oct 2026 | 462 (KPI-2: 834) | 97 (weeks of Oct 5, 12, 19, 26: 80, 94, 100, 174) | 3.3% (14/419; cohorts Oct 5–26) | not run (12-12) | 24.2% (112/462) | n/a (`kpi-6` is point-in-time; see Citable figures) | 2 sent, 1 recipient (2026-11-05 run) | n/a (pre-WS7-09d, `kpi-9`) | 2026-12-12 |
| **Election period Oct 20 → Nov 4 2026** | 469 | Oct 20–25 (Tue–Sun): 90 · week of Oct 26: 174 · Nov 2–4 (Mon–Wed): 214 | 3.8% (10/261; cohorts Oct 19 and 26) | not run (12-12) | 27.3% (128/469) | — | — | — | 2026-12-12 |
| Nov 2026 | 490 (KPI-2: 1,848) | 74 (weeks of Nov 2, 9, 16, 23, 30: 289, 82, 70, 33, 74) | 1.5% (8/526; cohorts Nov 2–30) | not run (01-01) | 19.0% (93/490) | n/a (`kpi-6` is point-in-time; see Citable figures) | 2 sent, 1 recipient | n/a (pre-WS7-09d, `kpi-9`) | 2027-01-01 |

Each month's KPI-1 applies E-auth-bot within that month, so the monthly figures do not sum to the Jun–Sep unique count. The October and election-period rows were added by WS7-14 on 2026-12-12 (late; due 11-10), so E-test drift applies (see Caveats). The November row was added by WS7-11 on 2027-01-01. Later rows (Dec 2026 → Mar 2027) are added by WS7-12.

**Election-period landing pages** (`landing-page-types`, 2026-12-12): first `$pageview` route of the 469 Kentucky visitors. `/districts` and `/districts/[slug]` 148 · `/members/map` 106 · `/bills/[slug]` 78 · `/members/[slug]` 73 · `/members` 42. The rest: `/guides` 11, `/bills` 4, `/` 3, other 4.

**Surveys (WS7-06, owner 2026-11-25).** Both PostHog surveys stopped 2026-11-25 16:52 UTC. The intent survey's planned 2026-11-04 stop was missed and its 200-response cap was never reached. Legislator page intent survey: shown 238, dismissed 85, answered 19: "Who my representatives are" 13, "What my representatives have been doing" 3, "How to contact my representatives" 3. PMF survey: shown 480, dismissed 135, answered 20; no score is reported.

## Citable figures

Funder and partner copy uses only these rows, with the "as of" date (WS7-03). Kentucky figure first, all-visitor figure beside it.

| As of | Figure | Wording allowed | KPI and query |
|---|---|---|---|
| 2026-11-05 | 757 | "About 760 people in Kentucky visited KYvKY from June to September 2026 (counted by browser, after removing bots and test accounts)." | KPI-1, `kpi-1` (Jun 1 → Oct 1) |
| 2026-11-05 | 2,157 | "About 2,160 people in all visited KYvKY from June to September 2026 (counted by browser, after removing bots and test accounts)." | KPI-2, `kpi-2` (Jun 1 → Oct 1) |
| 2026-11-05 | 18 | "18 people have created a KYvKY account." (also on 2026-11-05: 3 verified, 6 follow at least one bill or committee, 4 have the email digest on) | KPI-6, `kpi-6` |
| 2026-11-05 | 12.9% | "About 1 in 8 Kentucky visitors in late September 2026 looked up their own legislators." | KPI-5, `kpi-5` (Sep 16 → Oct 1) |
| 2026-11-05 | 2.8% | "About 3 in 100 first-time Kentucky visitors came back the next week (June–September 2026)." | KPI-3, `kpi-3` |
| 2026-11-05 | 86.5% (655/757) | "Most Kentucky visitors (about 87%) found KYvKY through a search engine (June–September 2026)." | KPI-8, `kpi-8` (Jun 1 → Oct 1) |
| 2026-12-12 | 462 | "About 460 people in Kentucky visited KYvKY in October 2026 (counted by browser, after removing bots and test accounts)." | KPI-1, `kpi-1` (Oct 1 → Nov 1) |
| 2026-12-12 | 834 | "About 830 people in all visited KYvKY in October 2026 (counted by browser, after removing bots and test accounts)." | KPI-2, `kpi-2` (Oct 1 → Nov 1) |
| 2026-12-12 | 174 | "In the last full week before the 2026 election, about 170 people in Kentucky visited KYvKY." | KPI-1, `kpi-1` (Oct 26 → Nov 2) |
| 2026-12-12 | 214 | "In the three days through Election Day 2026 (Nov 2–4), about 210 people in Kentucky visited KYvKY." | KPI-1, `kpi-1` (Nov 2 → Nov 5) |
| 2026-12-12 | 27.3% (128/469) | "About 1 in 4 Kentucky visitors in the two weeks before the 2026 election looked up their own legislators." | KPI-5, `kpi-5` (Oct 20 → Nov 5) |

## 2027 session measurement protocol (pre-registered)

Thresholds and verdict rules live only in docs/evaluation/README.md (WS8-08). This section defines how each number is measured.

Owner: WS7 (WS7-08). Values are filled by WS7-12 (monthly rows) and WS7-13 (2027 session measured values). Data-cost measurement (LegiScan, LRC, Anthropic) is defined by WS4-15 (load rehearsal) and WS4-16 (`docs/data-cost-per-state.md`) and is not repeated here.

**Period.** 2027-01-05 → 2027-03-30. Weekly metrics use the 13 ISO weeks whose Mondays run from 2027-01-04 to 2027-03-29, so PostHog queries use `{FROM}` = `2027-01-04` and `{TO}` = `2027-04-05`. Every PostHog number applies E-test, E-auth-bot, E-scraper and E-internal exactly as written in Exclusions, with E-auth-bot and E-scraper evaluated over the query's own period. KPI definitions are those in Definitions as of 2027-01-05; any change is an amendment below.

**Metric map.** One row per WS8-08 metric. Backlog owners are marked; if one has not reported by 2027-04-15, WS7-13 records that input as `not measured`.

| WS8-08 metric | Measured by | How, for the 2027 session |
|---|---|---|
| Weekly KY human visitors (in-session weekly median) | KPI-1, `kpi-1` | KPI-1 per ISO week for the 13 weeks; the median of the 13 values. |
| Week-1 return (gating return metric) | KPI-3, `kpi-3` | Cohort weeks 2027-01-04 → 2027-03-22 (12 cohorts, so every W+1 ends by 2027-04-04), pooled as returned ÷ new. Final on 2027-04-05. Also recorded: `kpi-3-posthog` for continuity. |
| 30-day return (context) | KPI-4, `kpi-4` | First-pageview months Jan, Feb and Mar 2027. The March cohort is final on 2027-04-30, so WS7-13 records its query date. |
| Find-my-legislators share (context) | KPI-5, `kpi-5` | One value over the period, plus one per month. |
| Weekly-email subscribers | KPI-6, `kpi-6` (SQL) | The My Legislators subscriber count from a snapshot run on 2027-03-30 (Owner-run). The state cannot be rebuilt later, so a late run records its actual date. |
| Digest recipients and weekly-email sends | KPI-7, `kpi-7` (SQL), `kpi-7-visits` | Jan, Feb and Mar 2027 by `kind`: sends by `delivery_status`, unique recipients, `bounced`, `complained`; email-attributed visitors by `utm_campaign`. March unique bill-digest recipients is the KPI-7 figure WS8-08 compares with KPI-6. |
| Partner-attributed opt-ins (context) | KPI-9, `kpi-9` | The `partner` row of `kpi-9` over the period. Other rows are reported beside it. |
| Owner maintenance hours | WS5-13 (Backlog) | `docs/evaluation/2027-04-maintenance.md`, in-session monthly average. |
| Cash cost and data headroom (context) | WS4-16 (Backlog), from WS4-15 | `docs/data-cost-per-state.md`. |
| Corrections and audit faithfulness (context) | WS3-14 (Backlog), WS3-11a (Backlog, applied by WS9-14) | The corrections log count for the period, and the audit result as WS9-14 reports it. |
| Partner signals and "partner conversation open" | WS8-11 (Backlog) counts | Category counts on 2027-04-15, counts only. The definition is in WS8-08's file. |

**What will not be claimed.** No PMF score. No "users" meaning accounts: say "accounts". No visitor total without the "human" qualifier and the Kentucky figure first. No comparison with the 2026 session, which was not measured (T7).

**Readout dates.** 2026-11-10: October and election-period readout (WS7-14). On or after 2027-01-02: December row (WS7-12). 2027-02-02 and 2027-03-02: January and February rows (WS7-12). 2027-03-30: KPI-6 snapshot (Owner-run). 2027-04-01 → 04-15: March row and 2027 session measured values (WS7-13), handed to WS8-16 by 2027-04-15.

**Retention-bet status** (filled by the owner on 2026-12-07):

`Weekly email at the 2026-12-07 cut line: deferred to W5` (none of WS7-09b, 09e, 09c or 09d had merged; confirmed by the owner 2026-12-12)

The 2027 session is measured without a retention bet. KPI-6 weekly-email subscribers and KPI-9 are reported as n/a.

- If deferred: `The 2027 session is measured without a retention bet. KPI-6 weekly-email subscribers and KPI-9 are reported as n/a.`
- If signed-in only (WS7-09f did not ship): KPI-6 weekly-email subscribers count only visitors who opted in while logged in, and WS7-13 states this beside the figure.

### Amendments

Changes after 2027-01-05 need an ADR, per WS8-08's rule. List each here with its date and ADR.

_None._
