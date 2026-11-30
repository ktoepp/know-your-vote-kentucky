import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
  MAX_RETRY_WAIT_MS,
  classifyLinkProbe,
  formatLinkReport,
  githubErrorAnnotations,
  isTransientStatus,
  makeHostCircuitBreaker,
  parseRetryAfterMs,
  probeOnce,
  probeWithRetry,
  stepSummaryMarkdown,
  type LinkProbeResult,
  type LinkReportRow,
  type ProbeFetch,
  type ProbeResponse,
} from "./legislator-link-verify";

type Call = { url: string; method: string; range?: string };

/** A fetch stub that answers each call from `answers` in order and records what was asked. */
function scriptedFetch(answers: Array<ProbeResponse | Error>) {
  const calls: Call[] = [];
  const impl: ProbeFetch = async (url, init) => {
    const headers = (init.headers ?? {}) as Record<string, string>;
    calls.push({ url, method: String(init.method), range: headers.Range });
    const next = answers.shift();
    if (!next) throw new Error(`unexpected fetch #${calls.length} (${init.method} ${url})`);
    if (next instanceof Error) throw next;
    return next;
  };
  return { impl, calls };
}

const res = (status: number, url: string, extra: Partial<ProbeResponse> = {}): ProbeResponse => ({
  status,
  url,
  ...extra,
});
const retryAfter = (value: string) => ({ get: (n: string) => (n.toLowerCase() === "retry-after" ? value : null) });

const URL_A = "https://example.gov/page";

describe("probeOnce", () => {
  test("follows redirects: a 200 at the final URL passes and records where it landed", async () => {
    const { impl, calls } = scriptedFetch([res(200, "https://www.kyvky.org/members/x", { redirected: true })]);
    const r = await probeOnce("https://kyvky.com/members/x", impl);
    assert.equal(r.ok, true);
    assert.equal(r.status, 200);
    assert.equal(r.finalUrl, "https://www.kyvky.org/members/x");
    assert.equal(r.redirected, true);
    assert.deepEqual(calls.map((c) => c.method), ["HEAD"]);
  });

  test("a redirect that lands on a 404 is still a 404", async () => {
    const { impl } = scriptedFetch([res(404, "https://new.example.gov/gone"), res(404, "https://new.example.gov/gone")]);
    const r = await probeOnce(URL_A, impl);
    assert.equal(r.ok, false);
    assert.equal(r.status, 404);
    assert.equal(r.finalUrl, "https://new.example.gov/gone");
  });

  test("a HEAD 404 is confirmed with a ranged GET before it counts", async () => {
    const { impl, calls } = scriptedFetch([res(404, URL_A), res(404, URL_A)]);
    const r = await probeOnce(URL_A, impl);
    assert.equal(r.status, 404);
    assert.deepEqual(
      calls.map((c) => [c.method, c.range]),
      [
        ["HEAD", undefined],
        ["GET", "bytes=0-0"],
      ],
    );
  });

  test("a server that answers HEAD wrongly but GET correctly passes", async () => {
    const { impl } = scriptedFetch([res(403, URL_A), res(206, URL_A)]);
    const r = await probeOnce(URL_A, impl);
    assert.equal(r.ok, true);
    assert.equal(r.status, 206);
  });

  test("405 on HEAD falls back to GET; 416 on the ranged GET falls back to a plain GET", async () => {
    const { impl, calls } = scriptedFetch([res(405, URL_A), res(416, URL_A), res(200, URL_A)]);
    const r = await probeOnce(URL_A, impl);
    assert.equal(r.ok, true);
    assert.deepEqual(
      calls.map((c) => [c.method, c.range]),
      [
        ["HEAD", undefined],
        ["GET", "bytes=0-0"],
        ["GET", undefined],
      ],
    );
  });

  test("429 on HEAD is not re-asked with GET (the retry loop handles throttling)", async () => {
    const { impl, calls } = scriptedFetch([res(429, URL_A, { headers: retryAfter("3") })]);
    const r = await probeOnce(URL_A, impl);
    assert.equal(r.status, 429);
    assert.equal(r.retryAfterMs, 3000);
    assert.equal(calls.length, 1);
  });

  test("network errors on every method give status 0 with the error message", async () => {
    const { impl } = scriptedFetch([new Error("ECONNRESET"), new Error("ECONNRESET"), new Error("socket hang up")]);
    const r = await probeOnce(URL_A, impl);
    assert.equal(r.ok, false);
    assert.equal(r.status, 0);
    assert.equal(r.finalUrl, URL_A);
    assert.equal(r.error, "socket hang up");
  });
});

describe("probeWithRetry", () => {
  const sequence = (results: LinkProbeResult[]) => {
    let n = 0;
    return {
      probe: async () => {
        const r = results[Math.min(n, results.length - 1)]!;
        n++;
        return r;
      },
      count: () => n,
    };
  };
  const noJitter = () => 0;

  test("retries a 503 with exponential backoff and returns the recovered result", async () => {
    const s = sequence([
      { ok: false, status: 503, finalUrl: URL_A },
      { ok: false, status: 503, finalUrl: URL_A },
      { ok: true, status: 200, finalUrl: URL_A },
    ]);
    const waits: number[] = [];
    const r = await probeWithRetry(URL_A, { probe: s.probe, sleep: async (ms) => void waits.push(ms), random: noJitter });
    assert.equal(r.ok, true);
    assert.equal(r.attempts, 3);
    assert.deepEqual(waits, [800, 1600]);
  });

  test("retries a 429, waiting at least Retry-After (capped)", async () => {
    const s = sequence([
      { ok: false, status: 429, finalUrl: URL_A, retryAfterMs: 5000 },
      { ok: false, status: 429, finalUrl: URL_A, retryAfterMs: 120_000 },
      { ok: true, status: 200, finalUrl: URL_A },
    ]);
    const waits: number[] = [];
    const r = await probeWithRetry(URL_A, { probe: s.probe, sleep: async (ms) => void waits.push(ms), random: noJitter });
    assert.equal(r.ok, true);
    assert.deepEqual(waits, [5000, MAX_RETRY_WAIT_MS]);
  });

  test("gives up after the last attempt and returns the transient result", async () => {
    const s = sequence([{ ok: false, status: 0, finalUrl: URL_A, error: "timeout" }]);
    const r = await probeWithRetry(URL_A, { probe: s.probe, sleep: async () => {}, random: noJitter });
    assert.equal(r.status, 0);
    assert.equal(r.attempts, 3);
    assert.equal(s.count(), 3);
  });

  test("a real 404 is not retried", async () => {
    const s = sequence([{ ok: false, status: 404, finalUrl: URL_A }]);
    const r = await probeWithRetry(URL_A, { probe: s.probe, sleep: async () => assert.fail("should not wait"), random: noJitter });
    assert.equal(r.status, 404);
    assert.equal(r.attempts, 1);
    assert.equal(s.count(), 1);
  });
});

describe("makeHostCircuitBreaker", () => {
  const down: LinkProbeResult = { ok: false, status: 0, finalUrl: "", error: "timeout" };
  const up: LinkProbeResult = { ok: true, status: 200, finalUrl: "" };

  test("opens for a host after N transient results in a row; other hosts are unaffected", () => {
    const b = makeHostCircuitBreaker(2);
    b.record("https://slow.example.gov/1", down);
    assert.equal(b.openFor("https://slow.example.gov/2"), null);
    b.record("https://slow.example.gov/2", down);
    const skipped = b.openFor("https://slow.example.gov/3");
    assert.ok(skipped);
    assert.equal(skipped.status, 0);
    assert.match(skipped.error ?? "", /slow\.example\.gov returned 2 transient results in a row/);
    assert.equal(classifyLinkProbe({ field: "lrc_profile_url", url: "https://slow.example.gov/3", result: skipped }), "skip_transient");
    assert.equal(b.openFor("https://other.example.gov/1"), null);
  });

  test("a 404 or a success resets the streak, so real broken links keep being probed", () => {
    const b = makeHostCircuitBreaker(2);
    b.record("https://h.example.gov/1", down);
    b.record("https://h.example.gov/2", { ok: false, status: 404, finalUrl: "" });
    b.record("https://h.example.gov/3", down);
    assert.equal(b.openFor("https://h.example.gov/4"), null);
    b.record("https://h.example.gov/4", up);
    assert.equal(b.openFor("https://h.example.gov/5"), null);
  });
});

describe("classifyLinkProbe", () => {
  const verdict = (field: Parameters<typeof classifyLinkProbe>[0]["field"], url: string, status: number, extra = {}) =>
    classifyLinkProbe({ field, url, result: { ok: status >= 200 && status < 400, status, ...extra } });

  test("a real 404 fails, on any host, including a partner site", () => {
    assert.equal(verdict("external_other", "https://governor.ky.gov/contact/contact-us", 404), "fail");
    assert.equal(verdict("lrc_profile_url", "https://legislature.ky.gov/x", 404), "fail");
    assert.equal(verdict("external_social", "https://x.com/gone", 404), "fail");
    assert.equal(verdict("website", URL_A, 410), "fail");
  });

  test("5xx, 429, 408 and status 0 left after retries are warnings, not failures", () => {
    for (const status of [0, 408, 429, 500, 502, 503, 504]) {
      assert.equal(verdict("lrc_profile_url", "https://legislature.ky.gov/x", status), "skip_transient", `status ${status}`);
    }
  });

  test("bot blocks: social hosts and LegiScan HTML are warnings; the same status elsewhere fails", () => {
    assert.equal(verdict("external_social", "https://www.facebook.com/someone", 403), "skip_social_bot_block");
    assert.equal(verdict("external_social", "https://www.linkedin.com/in/someone", 999), "skip_social_bot_block");
    assert.equal(verdict("legiscan", "https://legiscan.com/people/id/1", 403), "skip_legiscan_html_403");
    assert.equal(
      classifyLinkProbe({ field: "legiscan", url: "https://legiscan.com/people/id/1", result: { ok: false, status: 403 }, strictLegiscan: true }),
      "fail",
    );
    assert.equal(verdict("website", "https://campaign.example.com", 403), "fail");
  });

  test("a LegiScan quota hold is a warning", () => {
    assert.equal(verdict("legiscan", "https://legiscan.com/people/id/1", 0, { quotaHold: true }), "skip_legiscan_quota");
  });

  test("2xx and 3xx pass", () => {
    assert.equal(verdict("ballotpedia", "https://ballotpedia.org/X", 202), "ok");
    assert.equal(verdict("website", URL_A, 200), "ok");
  });
});

describe("helpers", () => {
  test("isTransientStatus", () => {
    assert.deepEqual([0, 408, 429, 500, 599].map(isTransientStatus), [true, true, true, true, true]);
    assert.deepEqual([200, 301, 400, 403, 404, 410].map(isTransientStatus), [false, false, false, false, false, false]);
  });

  test("parseRetryAfterMs reads seconds and HTTP dates", () => {
    assert.equal(parseRetryAfterMs("7"), 7000);
    const now = Date.parse("2026-11-30T12:00:00Z");
    assert.equal(parseRetryAfterMs("Mon, 30 Nov 2026 12:00:04 GMT", now), 4000);
    assert.equal(parseRetryAfterMs("garbage"), undefined);
    assert.equal(parseRetryAfterMs(null), undefined);
  });
});

describe("report output", () => {
  const rows: LinkReportRow[] = [
    {
      name: "Andy Beshear",
      field: "external_other",
      url: "https://governor.ky.gov/contact/contact-us",
      finalUrl: "https://governor.ky.gov/contact/contact-us",
      status: 404,
      verdict: "fail",
    },
    {
      name: "Someone",
      field: "website",
      url: "https://old.example.com/a",
      finalUrl: "https://new.example.com/b",
      status: 404,
      verdict: "fail",
    },
    {
      name: "Rep One",
      field: "lrc_profile_url",
      url: "https://legislature.ky.gov/1",
      finalUrl: "https://legislature.ky.gov/1",
      status: 503,
      verdict: "skip_transient",
    },
    { name: "Rep Two", field: "website", url: URL_A, finalUrl: URL_A, status: 200, verdict: "ok" },
  ];

  test("the log block lists every broken URL with its status, then warnings", () => {
    const text = formatLinkReport(rows);
    assert.match(text, /Broken links \(2\) — these fail the job:/);
    assert.match(text, /404\s+https:\/\/governor\.ky\.gov\/contact\/contact-us\s+\(Andy Beshear · external_other\)/);
    assert.match(text, /https:\/\/old\.example\.com\/a → https:\/\/new\.example\.com\/b/);
    assert.match(text, /Warnings \(1\) — not failures:/);
    assert.match(text, /503\s+https:\/\/legislature\.ky\.gov\/1 .*server unavailable or rate-limited/);
    assert.doesNotMatch(text, /Rep Two/);
  });

  test("no failures says so", () => {
    assert.match(formatLinkReport(rows.filter((r) => r.verdict !== "fail")), /^Broken links: none\./);
  });

  test("warnings are capped with a pointer to the JSON report", () => {
    const many = Array.from({ length: 30 }, (_, i): LinkReportRow => ({ ...rows[2]!, url: `https://legislature.ky.gov/${i}` }));
    assert.match(formatLinkReport(many, 25), /…and 5 more in the JSON report\./);
  });

  test("one ::error annotation per broken link, with workflow-command escaping", () => {
    const lines = githubErrorAnnotations(rows);
    assert.equal(lines.length, 2);
    assert.equal(
      lines[0],
      "::error title=Broken link (HTTP 404)::https://governor.ky.gov/contact/contact-us (Andy Beshear · external_other)",
    );
    const escaped = githubErrorAnnotations([{ ...rows[0]!, name: "A\nB 100%" }]);
    assert.match(escaped[0]!, /A%0AB 100%25/);
  });

  test("step summary has counts and a table row per broken link", () => {
    const md = stepSummaryMarkdown(rows, { legislators: 141, probes: 421 });
    assert.match(md, /141 legislators · 421 link checks · \*\*2 broken\*\* · 1 warnings/);
    assert.match(md, /\| 404 \| https:\/\/governor\.ky\.gov\/contact\/contact-us \| Andy Beshear \| `external_other` \|/);
  });
});
