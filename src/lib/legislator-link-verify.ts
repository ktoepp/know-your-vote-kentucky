/**
 * Probe and verdict rules for the weekly legislator outbound-link verifier
 * (`scripts/verify-legislator-external-links.ts`, run by `legislator-links-weekly.yml`).
 * The rules live here rather than in the script so `npm test` covers them.
 *
 * A link fails the job only when it is definitively broken:
 * - Redirects are followed; the final response decides.
 * - Status 0 (timeout or dropped connection), 408, 429 and any 5xx are transient. They are
 *   retried with exponential backoff plus jitter, waiting at least as long as `Retry-After`
 *   (capped). A link still transient after the last attempt is a warning, never a failure,
 *   because a host throttle or outage says nothing about whether the page exists.
 * - 403 from `legislature.ky.gov` is treated the same way: its public profile pages briefly refuse
 *   automated requests (2026-12-28: 2 of 138 returned 403, and all loaded the next day).
 *   A 403 from any other host still fails.
 * - A bot challenge (AWS WAF's `x-amzn-waf-action` header, e.g. Ballotpedia's empty 202) is a
 *   warning, not a pass: the server sends it for any path, so it doesn't show the page exists.
 * - A 4xx answer to HEAD is re-asked with GET before it counts, since some servers answer
 *   HEAD wrongly. A 4xx that GET confirms (404, 410, 400, …) fails.
 * - 401/403/429/999 from known bot-blocking social hosts are warnings (social probes are opt-in).
 * - LegiScan's public HTML 403 (Cloudflare) is a warning unless `--strict-legiscan`.
 */

export type LinkFieldKey =
  | 'lrc_profile_url'
  | 'website'
  | 'ballotpedia'
  | 'legiscan'
  | 'external_official'
  | 'external_other'
  | 'external_social';

export interface LinkProbeResult {
  ok: boolean;
  status: number;
  finalUrl: string;
  error?: string;
  /** True when the final response came from a different URL than the one probed. */
  redirected?: boolean;
  /** Parsed `Retry-After`, when the server sent one. */
  retryAfterMs?: number;
  /** Probe attempts made (1 = no retry). */
  attempts?: number;
  /** The server sent a bot challenge instead of the page: un-verifiable, neither OK nor broken. */
  botChallenge?: boolean;
  /** LegiScan API refused the call because the monthly quota is on sync hold: un-verifiable, not broken. */
  quotaHold?: boolean;
}

/** The subset of `Response` the prober reads, so tests can pass plain objects. */
export type ProbeResponse = {
  status: number;
  url: string;
  redirected?: boolean;
  headers?: { get(name: string): string | null };
};
export type ProbeFetch = (url: string, init: RequestInit) => Promise<ProbeResponse>;

export const PROBE_TIMEOUT_MS = 18_000;
/** Max probe attempts (initial + retries) for a URL that comes back transient. */
export const MAX_PROBE_ATTEMPTS = 3;
/** Exponential-backoff base between transient retries; jitter added on top. */
export const RETRY_BASE_MS = 800;
/** Longest wait between attempts, whatever `Retry-After` asks for. */
export const MAX_RETRY_WAIT_MS = 10_000;

export const PROBE_USER_AGENT =
  'KnowYourVoteKentucky-LinkVerifier/1.0 (integrity check; +https://www.kyvky.org)';

/**
 * Inconclusive signals, not "broken link": status 0, 408 Request Timeout, 429 Too Many
 * Requests, and any 5xx. Mirrors `classifyLinkStatus` in `ky-committee-material-link-probe.ts`.
 */
export function isTransientStatus(status: number): boolean {
  return status === 0 || status === 408 || status === 429 || (status >= 500 && status <= 599);
}

/** Hosts whose 403 means "refusing automated requests right now", not "this page is gone". */
const THROTTLING_403_HOSTS = new Set(['legislature.ky.gov']);

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return '';
  }
}

/** `isTransientStatus`, plus a 403 from a host known to use it for throttling. */
export function isTransientForUrl(url: string, status: number): boolean {
  return isTransientStatus(status) || (status === 403 && THROTTLING_403_HOSTS.has(hostOf(url)));
}

/** `Retry-After` as milliseconds from `nowMs`: delta-seconds or an HTTP date. Undefined when absent or unparseable. */
export function parseRetryAfterMs(value: string | null | undefined, nowMs = Date.now()): number | undefined {
  const raw = (value ?? '').trim();
  if (!raw) return undefined;
  if (/^\d+$/.test(raw)) return parseInt(raw, 10) * 1000;
  const at = Date.parse(raw);
  if (Number.isNaN(at)) return undefined;
  return Math.max(0, at - nowMs);
}

function requestInit(method: 'HEAD' | 'GET', timeoutMs: number, extraHeaders?: Record<string, string>): RequestInit {
  return {
    method,
    redirect: 'follow',
    signal: AbortSignal.timeout(timeoutMs),
    headers: { 'User-Agent': PROBE_USER_AGENT, Accept: '*/*', ...extraHeaders },
  };
}

function toResult(requested: string, res: ProbeResponse): LinkProbeResult {
  const finalUrl = res.url || requested;
  const retryAfterMs = parseRetryAfterMs(res.headers?.get('retry-after'));
  const botChallenge = Boolean(res.headers?.get('x-amzn-waf-action'));
  return {
    ok: !botChallenge && res.status >= 200 && res.status < 400,
    status: res.status,
    finalUrl,
    ...(res.redirected || finalUrl !== requested ? { redirected: true } : {}),
    ...(retryAfterMs !== undefined ? { retryAfterMs } : {}),
    ...(botChallenge ? { botChallenge } : {}),
  };
}

/** HEAD answers that GET must confirm before they count: HEAD unsupported, or any non-throttle 4xx. */
function needsGetConfirmation(status: number): boolean {
  return status === 405 || status === 501 || (status >= 400 && status < 500 && status !== 429 && status !== 408);
}

/**
 * One probe: HEAD, confirmed by a 1-byte ranged GET when HEAD is unsupported or 4xx, and a plain
 * GET when the server rejects the range (416). If HEAD throws, falls back to ranged GET, then full GET.
 */
export async function probeOnce(
  url: string,
  fetchImpl: ProbeFetch = fetch,
  timeoutMs = PROBE_TIMEOUT_MS,
): Promise<LinkProbeResult> {
  const call = async (method: 'HEAD' | 'GET', headers?: Record<string, string>) =>
    toResult(url, await fetchImpl(url, requestInit(method, timeoutMs, headers)));
  const rangedGet = async () => {
    const r = await call('GET', { Range: 'bytes=0-0' });
    return r.status === 416 ? call('GET') : r;
  };
  try {
    const head = await call('HEAD');
    return needsGetConfirmation(head.status) ? await rangedGet() : head;
  } catch {
    try {
      return await rangedGet();
    } catch {
      try {
        return await call('GET');
      } catch (e: unknown) {
        return { ok: false, status: 0, finalUrl: url, error: e instanceof Error ? e.message : String(e) };
      }
    }
  }
}

/**
 * Probe with retries: transient results (see `isTransientForUrl`) are retried up to
 * `maxAttempts` with exponential backoff plus jitter, never waiting less than the server's
 * `Retry-After` nor more than `MAX_RETRY_WAIT_MS`. Definitive results return at once.
 */
export async function probeWithRetry(
  url: string,
  deps: {
    probe?: (url: string) => Promise<LinkProbeResult>;
    sleep?: (ms: number) => Promise<void>;
    random?: () => number;
    maxAttempts?: number;
    baseMs?: number;
  } = {},
): Promise<LinkProbeResult> {
  const probe = deps.probe ?? ((u: string) => probeOnce(u));
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const random = deps.random ?? Math.random;
  const maxAttempts = deps.maxAttempts ?? MAX_PROBE_ATTEMPTS;
  const baseMs = deps.baseMs ?? RETRY_BASE_MS;

  let result = await probe(url);
  let attempts = 1;
  while (attempts < maxAttempts && !result.ok && !result.botChallenge && isTransientForUrl(url, result.status)) {
    const backoff = baseMs * 2 ** (attempts - 1) + Math.floor(random() * 400);
    await sleep(Math.min(MAX_RETRY_WAIT_MS, Math.max(backoff, result.retryAfterMs ?? 0)));
    result = await probe(url);
    attempts++;
  }
  return { ...result, attempts };
}

/**
 * Per-host circuit breaker. Once a host has returned `threshold` transient results in a row
 * (after retries), its remaining URLs are not probed and are recorded as transient. A host
 * that times out on every request would otherwise cost ~1 min per URL and run the job into
 * its timeout, which fails it with no report. Any non-transient result resets the count.
 */
export function makeHostCircuitBreaker(threshold = 5) {
  const streak = new Map<string, number>();
  return {
    /** A transient result to record instead of probing, or null to probe as normal. */
    openFor(url: string): LinkProbeResult | null {
      const n = streak.get(hostOf(url)) ?? 0;
      if (n < threshold) return null;
      return {
        ok: false,
        status: 0,
        finalUrl: url,
        attempts: 0,
        error: `not probed: ${hostOf(url)} returned ${n} transient results in a row`,
      };
    },
    record(url: string, result: LinkProbeResult): void {
      const host = hostOf(url);
      if (!result.ok && !result.botChallenge && isTransientForUrl(url, result.status)) streak.set(host, (streak.get(host) ?? 0) + 1);
      else streak.set(host, 0);
    },
  };
}

/** Hosts that routinely return 401/403/429 to automated probes. */
const BOT_BLOCKING_SOCIAL_HOSTS = new Set([
  'twitter.com',
  'x.com',
  'facebook.com',
  'fb.com',
  'instagram.com',
  'tiktok.com',
  'linkedin.com',
  'threads.net',
  'truth.social',
]);

export type LinkVerdict =
  | 'ok'
  | 'fail'
  | 'skip_legiscan_html_403'
  | 'skip_legiscan_quota'
  | 'skip_social_bot_block'
  | 'skip_bot_challenge'
  | 'skip_transient';

/** Decide what one probe result means for the job: pass, fail, or a warning (`skip_*`). */
export function classifyLinkProbe(input: {
  field: LinkFieldKey;
  url: string;
  result: Pick<LinkProbeResult, 'ok' | 'status' | 'quotaHold' | 'botChallenge'>;
  strictLegiscan?: boolean;
}): LinkVerdict {
  const { field, url, result } = input;
  if (result.ok) return 'ok';
  if (result.quotaHold) return 'skip_legiscan_quota';
  if (result.botChallenge) return 'skip_bot_challenge';
  if (field === 'legiscan' && result.status === 403 && !input.strictLegiscan) return 'skip_legiscan_html_403';
  if (field === 'external_social' && [401, 403, 429, 999].includes(result.status)) {
    if (BOT_BLOCKING_SOCIAL_HOSTS.has(hostOf(url).replace(/^www\./, ''))) return 'skip_social_bot_block';
  }
  if (isTransientForUrl(url, result.status)) return 'skip_transient';
  return 'fail';
}

export type LinkReportRow = {
  name: string;
  field: LinkFieldKey;
  url: string;
  finalUrl: string;
  status: number;
  verdict: LinkVerdict;
  error?: string;
};

const SKIP_LABEL: Record<Exclude<LinkVerdict, 'ok' | 'fail'>, string> = {
  skip_transient: 'server unavailable or rate-limited after retries',
  skip_bot_challenge: 'bot challenge',
  skip_social_bot_block: 'social host blocks bots',
  skip_legiscan_html_403: 'LegiScan HTML blocks bots',
  skip_legiscan_quota: 'LegiScan quota on hold',
};

function urlCell(r: LinkReportRow): string {
  return r.finalUrl && r.finalUrl !== r.url ? `${r.url} → ${r.finalUrl}` : r.url;
}

/**
 * Plain-text block for the job log: every failing URL with its status (these fail the job),
 * then warnings (up to `maxWarnings`; the JSON report has the rest). Bot challenges cover a whole
 * host at a time, so they get one line per host rather than crowding out the other warnings.
 */
export function formatLinkReport(rows: LinkReportRow[], maxWarnings = 25): string {
  const failures = rows.filter((r) => r.verdict === 'fail');
  const challengedByHost = new Map<string, number>();
  for (const r of rows) {
    if (r.verdict !== 'skip_bot_challenge') continue;
    const host = hostOf(r.url);
    challengedByHost.set(host, (challengedByHost.get(host) ?? 0) + 1);
  }
  const warnings = rows.filter(
    (r) => r.verdict !== 'ok' && r.verdict !== 'fail' && r.verdict !== 'skip_bot_challenge',
  );
  const lines: string[] = [];
  if (failures.length > 0) {
    lines.push(`Broken links (${failures.length}) — these fail the job:`);
    for (const r of failures) {
      lines.push(`  ${String(r.status).padEnd(3)}  ${urlCell(r)}  (${r.name} · ${r.field})${r.error ? `  ${r.error}` : ''}`);
    }
  } else {
    lines.push('Broken links: none.');
  }
  if (warnings.length > 0) {
    lines.push(`Warnings (${warnings.length}) — not failures:`);
    for (const r of warnings.slice(0, maxWarnings)) {
      const label = SKIP_LABEL[r.verdict as keyof typeof SKIP_LABEL];
      lines.push(`  ${String(r.status).padEnd(3)}  ${urlCell(r)}  (${r.name} · ${r.field}; ${label})`);
    }
    if (warnings.length > maxWarnings) {
      lines.push(`  …and ${warnings.length - maxWarnings} more in the JSON report.`);
    }
  }
  for (const [host, n] of challengedByHost) {
    lines.push(`Not verified: ${n} ${host} link${n === 1 ? '' : 's'} (the site answers automated checks with a bot challenge).`);
  }
  return lines.join('\n');
}

/** Escape a value for a GitHub Actions workflow command (`::error title=…::message`). */
function escapeCommandData(s: string): string {
  return s.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
}
function escapeCommandProperty(s: string): string {
  return escapeCommandData(s).replace(/:/g, '%3A').replace(/,/g, '%2C');
}

/** One `::error` annotation per broken link, so each shows on the run's summary page. */
export function githubErrorAnnotations(rows: LinkReportRow[]): string[] {
  return rows
    .filter((r) => r.verdict === 'fail')
    .map(
      (r) =>
        `::error title=${escapeCommandProperty(`Broken link (HTTP ${r.status})`)}::${escapeCommandData(
          `${urlCell(r)} (${r.name} · ${r.field})`,
        )}`,
    );
}

function mdEscape(s: string): string {
  return s.replace(/\|/g, '\\|');
}

/** Markdown for `$GITHUB_STEP_SUMMARY`: counts, then a table of broken links. */
export function stepSummaryMarkdown(rows: LinkReportRow[], counts: { legislators: number; probes: number }): string {
  const failures = rows.filter((r) => r.verdict === 'fail');
  const warnings = rows.filter((r) => r.verdict !== 'ok' && r.verdict !== 'fail').length;
  const out = [
    '### Legislator outbound links',
    '',
    `${counts.legislators} legislators · ${counts.probes} link checks · **${failures.length} broken** · ${warnings} warnings`,
    '',
  ];
  if (failures.length > 0) {
    out.push('| Status | URL | Legislator | Field |', '| --- | --- | --- | --- |');
    for (const r of failures) {
      out.push(`| ${r.status} | ${mdEscape(urlCell(r))} | ${mdEscape(r.name)} | \`${r.field}\` |`);
    }
    out.push('');
  }
  return out.join('\n');
}
