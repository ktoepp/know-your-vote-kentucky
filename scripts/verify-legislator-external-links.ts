#!/usr/bin/env npx tsx
/**
 * Systematically verify reachability of legislator outbound URLs in ky_legislators.
 *
 * Checks (when present): lrc_profile_url, website, Ballotpedia (resolved), LegiScan person page.
 * Probe and verdict rules live in `src/lib/legislator-link-verify.ts` (unit-tested): redirects are
 * followed; HEAD first, and a HEAD 4xx/405/501 is re-asked with GET before it counts.
 *
 * Transient signals (status 0 / connection drop, 408, 429, any 5xx — e.g. legislature.ky.gov 503
 * under load) are retried with exponential backoff + jitter (honouring Retry-After), and any that
 * still don't resolve are recorded as **skip** (warning), NOT a failure. Only a definitive 4xx
 * (404/410/…) means a link is broken; a host throttle or blip must never flip a good link to
 * "failed" and page #errors. Skips are still listed so a genuine host-wide outage stays visible.
 *
 * Every mode (including --json) prints each broken URL with its status to stdout; under GitHub
 * Actions each one is also an `::error` annotation and a row in the step summary.
 *
 * LegiScan: the public `legiscan.com/people/id/...` HTML is often **403** for scripts (Cloudflare). That shows as
 * `skip` in human output — the URL was still probed; the site blocked automation, not "missing link."
 * When **LEGISCAN_API_KEY** is set (same as bill sync), LegiScan rows are validated with **getPerson** instead,
 * so you get a real OK/fail per `people_id` without relying on public HTML.
 *
 * Usage:
 *   npx tsx scripts/verify-legislator-external-links.ts
 *   npx tsx scripts/verify-legislator-external-links.ts --limit 20
 *   npx tsx scripts/verify-legislator-external-links.ts --json
 *   npx tsx scripts/verify-legislator-external-links.ts --strict-legiscan
 *   npx tsx scripts/verify-legislator-external-links.ts --http-legiscan-only   # ignore API; force HTTP probe only
 *
 * Requires: SUPABASE_SERVICE_ROLE_KEY + NEXT_PUBLIC_SUPABASE_URL (or SUPABASE_URL) in .env.local
 * Optional: LEGISCAN_API_KEY — LegiScan API verification for person IDs (recommended).
 * Optional Slack (GitHub Actions / CLI): SLACK_WEBHOOK_STATUS_REPORTS (+ SLACK_WEBHOOK_ERRORS) and SLACK_SYNC_NOTIFY_CLI=true
 *
 * Exit: 0 if every non-exempt probe returns 2xx/3xx (LegiScan API counts as OK when getPerson succeeds); 1 if any other failure.
 */
import fs from 'node:fs';
import './load-env';
import { supabaseAdmin } from '../src/app/lib/supabaseAdminCore';
import { legiscanPersonUrl, normalizeBallotpediaHref } from '../src/lib/external-legislative-links';
import { normalizeHttpsUrl, type LegislatorExternalLink } from '../src/lib/legislator-link-normalize';
import { getKyLegiScanClient } from '../src/lib/ky-legiscan-client';
import { fetchLatestNonEmptySessionRoster } from '../src/lib/ky-legiscan-session-discovery';
import { makeHostGateRouter, type HostLimit } from '../src/lib/host-rate-gate';
import { isLegiscanQuotaHoldError } from '../src/lib/legiscan-quota';
import {
  MAX_PROBE_ATTEMPTS,
  classifyLinkProbe,
  formatLinkReport,
  githubErrorAnnotations,
  makeHostCircuitBreaker,
  probeWithRetry,
  stepSummaryMarkdown,
  type LinkFieldKey,
  type LinkProbeResult,
  type LinkReportRow,
  type LinkVerdict,
} from '../src/lib/legislator-link-verify';
import {
  markSlackErrorNotified,
  notifyLegislatorLinksVerifySlack,
} from '../src/lib/slack-webhook';

const CONCURRENCY = 6;
/**
 * Per-host caps layered under the global pool.
 *
 * `legislature.ky.gov` throttles under the full 6-way burst: run #18 (2026-07-20)
 * came back with 79 `lrc_profile_url` probes at HTTP 503 / status-0. Those are
 * classified as transient skips rather than failures (the `202f383` fix), which
 * is correct but means a throttled run silently verifies nothing for that host.
 * Capping LRC at 2 in flight, with a floor on the gap between request starts,
 * keeps coverage instead of trading it for speed. Other hosts are unaffected —
 * they still run at the global limit.
 */
const HOST_LIMITS: Record<string, HostLimit> = {
  'legislature.ky.gov': { concurrency: 2, minSpacingMs: 400 },
};
/** Small pre-probe jitter (ms) to spread the concurrency burst across the host. */
const PROBE_JITTER_MS = 250;

type FieldKey = LinkFieldKey;
type ProbeResult = LinkProbeResult;

interface Row {
  id: string;
  name: string;
  legiscan_id: number | null;
  lrc_profile_url: string | null;
  website: string | null;
  ballotpedia: string | null;
  external_links: LegislatorExternalLink[] | null;
}

interface LinkProbe {
  legislatorId: string;
  name: string;
  field: FieldKey;
  url: string;
}

function parseArgs(): {
  limit: number | null;
  json: boolean;
  strictLegiscan: boolean;
  httpLegiscanOnly: boolean;
  probeSocial: boolean;
  output: string | null;
} {
  const args = process.argv.slice(2);
  let limit: number | null = null;
  let json = false;
  let strictLegiscan = false;
  let httpLegiscanOnly = false;
  let probeSocial = false;
  let output: string | null = null;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--limit' && args[i + 1]) {
      limit = Math.max(1, parseInt(args[i + 1]!, 10));
      i++;
    } else if (args[i] === '--json') {
      json = true;
    } else if (args[i] === '--strict-legiscan') {
      strictLegiscan = true;
    } else if (args[i] === '--http-legiscan-only') {
      httpLegiscanOnly = true;
    } else if (args[i] === '--probe-social') {
      probeSocial = true;
    } else if (args[i] === '--output' && args[i + 1]) {
      output = args[i + 1]!;
      i++;
    } else if (args[i] === '--help' || args[i] === '-h') {
      console.log(
        'Usage: npx tsx scripts/verify-legislator-external-links.ts [--limit N] [--json [--output FILE]] [--strict-legiscan] [--http-legiscan-only] [--probe-social]',
      );
      process.exit(0);
    }
  }
  return { limit, json, strictLegiscan, httpLegiscanOnly, probeSocial, output };
}

function legiscanPeopleIdFromPublicUrl(url: string): number | null {
  const m = url.match(/\/people\/id\/(\d+)/i);
  if (!m) return null;
  const n = parseInt(m[1]!, 10);
  return Number.isFinite(n) ? n : null;
}

/**
 * people_ids in the latest KY session's roster — one `getSessionPeople` call per run.
 * Every probed row is an active legislator, so the roster confirms nearly all of
 * them; `getPerson` is only spent on ids the roster doesn't contain. This used to
 * be one `getPerson` per legislator (~138/week, 59% of September 2026's quota).
 */
let sessionRosterIds: Promise<Set<number>> | null = null;
function latestSessionRosterIds(): Promise<Set<number>> {
  if (!sessionRosterIds) {
    sessionRosterIds = (async () => {
      const client = getKyLegiScanClient();
      const sessions = await client.fetchSessions();
      const roster = await fetchLatestNonEmptySessionRoster(sessions, (id) =>
        client.getSessionPeople(id),
      );
      return new Set((roster?.people ?? []).map((p) => p.people_id));
    })();
  }
  return sessionRosterIds;
}

/** True when LegiScan API confirms this people_id exists (avoids Cloudflare on public HTML). */
async function verifyLegiscanPersonViaApi(peopleId: number): Promise<ProbeResult> {
  try {
    const roster = await latestSessionRosterIds();
    if (roster.has(peopleId)) {
      return { ok: true, status: 200, finalUrl: legiscanPersonUrl(peopleId) };
    }
    const client = getKyLegiScanClient();
    const person = await client.getPerson(peopleId);
    if (person?.people_id === peopleId) {
      return { ok: true, status: 200, finalUrl: legiscanPersonUrl(peopleId) };
    }
    return {
      ok: false,
      status: 404,
      finalUrl: legiscanPersonUrl(peopleId),
      error: 'getPerson returned empty or mismatched people_id',
    };
  } catch (e: unknown) {
    return {
      ok: false,
      status: 0,
      finalUrl: legiscanPersonUrl(peopleId),
      error: e instanceof Error ? e.message : String(e),
      quotaHold: isLegiscanQuotaHoldError(e),
    };
  }
}

function collectProbes(rows: Row[], probeSocial: boolean): LinkProbe[] {
  const probes: LinkProbe[] = [];
  const seenPerLegislator = new Map<string, Set<string>>();
  const pushUnique = (legislatorId: string, name: string, field: FieldKey, url: string) => {
    let seen = seenPerLegislator.get(legislatorId);
    if (!seen) {
      seen = new Set<string>();
      seenPerLegislator.set(legislatorId, seen);
    }
    if (seen.has(url)) return;
    seen.add(url);
    probes.push({ legislatorId, name, field, url });
  };

  for (const row of rows) {
    const push = (field: FieldKey, raw: string | null | undefined) => {
      const t = (raw ?? '').trim();
      if (!t) return;
      const n = normalizeHttpsUrl(t) ?? t;
      pushUnique(row.id, row.name, field, n);
    };

    push('lrc_profile_url', row.lrc_profile_url);
    push('website', row.website);

    const bp = normalizeBallotpediaHref(row.ballotpedia);
    if (bp) pushUnique(row.id, row.name, 'ballotpedia', bp);

    if (row.legiscan_id != null && Number.isFinite(Number(row.legiscan_id))) {
      pushUnique(row.id, row.name, 'legiscan', legiscanPersonUrl(Number(row.legiscan_id)));
    }

    for (const link of row.external_links ?? []) {
      const field: FieldKey =
        link.category === 'official'
          ? 'external_official'
          : link.category === 'social'
            ? 'external_social'
            : 'external_other';
      if (field === 'external_social' && !probeSocial) continue;
      pushUnique(row.id, row.name, field, link.url);
    }
  }
  return probes;
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * Retries belong inside the host gate so a backing-off URL keeps its slot rather than
 * releasing it to a fresh burst. A small pre-probe jitter spreads the concurrency burst
 * so we don't provoke the host's rate limiter in the first place.
 */
const gateForUrl = makeHostGateRouter(HOST_LIMITS);
const breaker = makeHostCircuitBreaker();

async function probeUrl(url: string): Promise<ProbeResult> {
  const run = async () => {
    const skipped = breaker.openFor(url);
    if (skipped) return skipped;
    await sleep(Math.floor(Math.random() * PROBE_JITTER_MS));
    const result = await probeWithRetry(url);
    breaker.record(url, result);
    return result;
  };
  const gate = gateForUrl(url);
  return gate ? gate(run) : run();
}

async function mapLimit<T, R>(items: T[], concurrency: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (true) {
      const i = next++;
      if (i >= items.length) break;
      results[i] = await fn(items[i]!);
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
  return results;
}

async function main() {
  const { limit, json, strictLegiscan, httpLegiscanOnly, probeSocial, output } = parseArgs();

  if (!supabaseAdmin) {
    console.error(
      'Missing Supabase admin client. Set SUPABASE_SERVICE_ROLE_KEY and NEXT_PUBLIC_SUPABASE_URL in .env.local',
    );
    process.exit(1);
  }

  const useLegiscanApi = Boolean(process.env.LEGISCAN_API_KEY?.trim()) && !httpLegiscanOnly;

  let query = supabaseAdmin
    .from('ky_legislators')
    .select('id, name, legiscan_id, lrc_profile_url, website, ballotpedia, external_links')
    .eq('active', true)
    .order('last_name', { ascending: true });

  if (limit != null) {
    query = query.limit(limit);
  }

  const { data, error } = await query;
  if (error) {
    console.error('Supabase:', error.message);
    process.exit(1);
  }

  const rows = (data ?? []) as Row[];
  const probes = collectProbes(rows, probeSocial);
  const httpProbeList = probes.filter((p) => !(useLegiscanApi && p.field === 'legiscan'));
  const uniqueUrls = [...new Set(httpProbeList.map((p) => p.url))];

  const probeResults = await mapLimit(uniqueUrls, CONCURRENCY, (url) => probeUrl(url));
  const urlCache = new Map<string, ProbeResult>();
  for (let i = 0; i < uniqueUrls.length; i++) {
    urlCache.set(uniqueUrls[i]!, probeResults[i]!);
  }

  type RowOut = LinkProbe & ProbeResult & { verdict: LinkVerdict; legiscanVia?: 'api' | 'http' };
  const table: RowOut[] = [];
  for (const p of probes) {
    const viaApi = p.field === 'legiscan' && useLegiscanApi;
    let r: ProbeResult;
    if (viaApi) {
      const pid = legiscanPeopleIdFromPublicUrl(p.url);
      r =
        pid != null
          ? await verifyLegiscanPersonViaApi(pid)
          : { ok: false, status: 0, finalUrl: p.url, error: 'Could not parse people id from URL' };
    } else {
      r = urlCache.get(p.url)!;
    }
    table.push({
      ...p,
      ...r,
      verdict: classifyLinkProbe({ field: p.field, url: p.url, result: r, strictLegiscan }),
      legiscanVia: p.field === 'legiscan' ? (viaApi ? 'api' : 'http') : undefined,
    });
  }

  const count = (v: LinkVerdict) => table.filter((t) => t.verdict === v).length;
  const failed = count('fail');
  const skippedLegiscan403 = count('skip_legiscan_html_403');
  const skippedLegiscanQuota = count('skip_legiscan_quota');
  const skippedSocialBlock = count('skip_social_bot_block');
  const skippedBotChallenge = count('skip_bot_challenge');
  const skippedTransient = count('skip_transient');

  const VERIFIER_NOTE: Partial<Record<LinkVerdict, string>> = {
    skip_legiscan_html_403: 'legiscan_html_403_exempt',
    skip_legiscan_quota: 'legiscan_quota_hold_exempt',
    skip_social_bot_block: 'social_host_bot_block_exempt',
    skip_bot_challenge: 'bot_challenge_unverified',
    skip_transient: 'transient_server_unavailable_exempt',
  };

  const legApiN = table.filter((t) => t.legiscanVia === 'api').length;
  const skipNote =
    skippedLegiscan403 > 0 && !strictLegiscan ? ` | LegiScan HTTP skipped (403 bot block): ${skippedLegiscan403}` : '';
  const quotaNote =
    skippedLegiscanQuota > 0 ? ` | LegiScan API skipped (monthly quota on sync hold): ${skippedLegiscanQuota}` : '';
  const socialNote =
    skippedSocialBlock > 0 ? ` | Social hosts skipped (401/403/429 bot block): ${skippedSocialBlock}` : '';
  const challengeNote = skippedBotChallenge > 0 ? ` | Not verified (bot challenge): ${skippedBotChallenge}` : '';
  const transientNote =
    skippedTransient > 0
      ? ` | Transient skipped (5xx/429/timeout/LRC 403 after ${MAX_PROBE_ATTEMPTS} tries — server unavailable, not a dead link): ${skippedTransient}`
      : '';
  const apiNote =
    useLegiscanApi && legApiN > 0
      ? ` | LegiScan checked via API (getPerson): ${legApiN}`
      : !useLegiscanApi && table.some((t) => t.field === 'legiscan')
        ? ' | LegiScan: set LEGISCAN_API_KEY to validate people_id via API (public HTML often 403).'
        : '';
  const summaryLine = `Legislators: ${rows.length} | Link checks: ${table.length} (${uniqueUrls.length} unique HTTP URLs) | Failed: ${failed}${skipNote}${quotaNote}${socialNote}${challengeNote}${transientNote}${apiNote}`;

  const reportRows: LinkReportRow[] = table.map((t) => ({
    name: t.name,
    field: t.field,
    url: t.url,
    finalUrl: t.finalUrl,
    status: t.status,
    verdict: t.verdict,
    ...(t.error ? { error: t.error } : {}),
  }));

  if (json) {
    const payload = {
      legislators: rows.length,
      probes: table.length,
      failed,
      skippedLegiscan403,
      skippedLegiscanQuota,
      skippedSocialBlock,
      skippedBotChallenge,
      skippedTransient,
      strictLegiscan,
      probeSocial,
      legiscanVerification: useLegiscanApi ? 'legiscan_api_getperson' : 'public_http',
      rows: table.map(({ verdict, ...rest }) => ({
        ...rest,
        ...(VERIFIER_NOTE[verdict] ? { verifierNote: VERIFIER_NOTE[verdict] } : {}),
      })),
    };
    const json2 = JSON.stringify(payload, null, 2);
    if (output) {
      fs.writeFileSync(output, json2, 'utf8');
      console.log(`Wrote ${output}`);
      // The JSON goes to a file, so the job log needs the verdict itself: which URLs broke and why.
      console.log(`${summaryLine}\n\n${formatLinkReport(reportRows)}`);
    } else {
      console.log(json2);
    }
  } else {
    console.log(`${summaryLine}\n`);
    if (strictLegiscan && !useLegiscanApi) {
      console.log(
        'Mode: --strict-legiscan (LegiScan person URLs that return HTTP 403 count as failures). ' +
          'Set LEGISCAN_API_KEY to validate LegiScan via getPerson instead of public HTML.\n',
      );
    }
    console.log(
      'Legend: STAT = HTTP status (or 200 for LegiScan API OK). OK = yes if 2xx–3xx. ' +
        'LegiScan **skip** = public legiscan.com returned 403 to automated HTTP (Cloudflare); the store link may still work in a browser. ' +
        '**skip** on a 5xx/429/status-0, or a 403 from legislature.ky.gov = server was unavailable/throttled after retries (transient), not a dead link. ' +
        '**skip** on a 202 = the site sent a bot challenge, so the link was not verified. ' +
        'With LEGISCAN_API_KEY, LegiScan rows use the API instead of public HTML. ' +
        'Use --http-legiscan-only to force HTTP probes only.\n',
    );
    const wName = Math.min(28, Math.max(12, ...table.map((t) => t.name.length), 12));
    const head = `${'NAME'.padEnd(wName)} ${'FIELD'.padEnd(18)} ${'HTTP'.padEnd(4)} OK    URL`;
    console.log(head);
    console.log('-'.repeat(Math.min(120, head.length + 40)));
    for (const t of table) {
      const okStr = t.verdict === 'ok' ? 'yes' : t.verdict === 'fail' ? 'no ' : 'skip';
      console.log(
        `${t.name.slice(0, wName).padEnd(wName)} ${t.field.padEnd(18)} ${String(t.status).padEnd(4)} ${okStr}   ${t.finalUrl}`,
      );
      if (t.verdict === 'fail' && t.error) console.log(`${''.padEnd(wName)} ${''.padEnd(18)}      note: ${t.error}`);
    }
    console.log(`\n${formatLinkReport(reportRows)}`);
  }

  if (process.env.GITHUB_ACTIONS === 'true') {
    for (const line of githubErrorAnnotations(reportRows)) console.log(line);
  }
  const stepSummaryPath = process.env.GITHUB_STEP_SUMMARY;
  if (stepSummaryPath) {
    try {
      fs.appendFileSync(
        stepSummaryPath,
        stepSummaryMarkdown(reportRows, { legislators: rows.length, probes: table.length }) + '\n',
      );
    } catch (e) {
      console.error('[step-summary] write failed:', e);
    }
  }

  const failures = table
    .filter((row) => row.verdict === 'fail')
    .map((row) => ({
      name: row.name,
      field: row.field,
      status: row.status,
      url: row.finalUrl,
    }));

  const slackDelivered = await notifyLegislatorLinksVerifySlack({
    legislators: rows.length,
    probes: table.length,
    failed,
    skippedLegiscan403,
    skippedLegiscanQuota,
    skippedSocialBlock,
    skippedBotChallenge,
    skippedTransient,
    failures,
    fromCli: true,
  }).catch((e) => {
    console.error('[Slack] verify notify failed:', e);
    return false;
  });

  // Failures were already posted to #errors above; suppress the workflow's
  // generic failure-notify step to avoid a duplicate message — but only if the
  // post actually landed. If Slack was down or no webhook is configured, keep the
  // sentinel absent so that fallback step is still the one thing that reports.
  if (failed > 0) markSlackErrorNotified(slackDelivered);
  process.exit(failed > 0 ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
