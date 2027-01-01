/**
 * Fetches one official bill PDF from the Kentucky LRC (WS3-08). Serial, at most one
 * request a second per process (operating manual §4). WS4-09a's shared LRC helper is
 * not built yet; fold this into it when it is.
 */
const LRC_DOCUMENT_HOST = 'apps.legislature.ky.gov';
const HEADERS = {
  'User-Agent': 'KnowYourVoteKentucky/1.0 (+https://www.kyvky.org; bill-text)',
  Accept: 'application/pdf',
};
export const LRC_DOCUMENT_MAX_BYTES = 10_000_000;
const SPACING_MS = 1_000;
const TIMEOUT_MS = 30_000;
const MAX_ATTEMPTS = 2;

export type LrcDocumentResult =
  | { kind: 'ok'; bytes: Uint8Array }
  | { kind: 'absent' }
  | { kind: 'failed'; message: string };

type Deps = {
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
};

/** True only for bill and act PDFs on the LRC host over https. */
export function isLrcBillDocumentUrl(raw: string): boolean {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  return (
    url.protocol === 'https:' &&
    url.host === LRC_DOCUMENT_HOST &&
    /^\/(recorddocuments\/bill|law\/acts)\/.+\.pdf$/i.test(url.pathname)
  );
}

/** Returns a fetcher whose calls run one at a time, with at least a second between requests. */
export function createLrcDocumentFetcher(deps: Deps = {}): (url: string) => Promise<LrcDocumentResult> {
  const fetchImpl = deps.fetchImpl ?? fetch;
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const now = deps.now ?? Date.now;
  let lastRequestAt = -Infinity;
  let chain: Promise<unknown> = Promise.resolve();

  async function attempt(url: string): Promise<LrcDocumentResult & { retry?: boolean }> {
    const wait = SPACING_MS - (now() - lastRequestAt);
    if (wait > 0) await sleep(wait);
    lastRequestAt = now();
    try {
      // A redirect could leave the allowed host, so it counts as a failure.
      const res = await fetchImpl(url, {
        headers: HEADERS,
        redirect: 'error',
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (res.status === 404 || res.status === 410) return { kind: 'absent' };
      if (!res.ok) {
        return { kind: 'failed', message: `HTTP ${res.status}`, retry: res.status >= 500 };
      }
      if (Number(res.headers.get('content-length') ?? 0) > LRC_DOCUMENT_MAX_BYTES) {
        await res.body?.cancel();
        return { kind: 'failed', message: 'PDF over the size limit' };
      }
      const bytes = new Uint8Array(await res.arrayBuffer());
      if (bytes.length > LRC_DOCUMENT_MAX_BYTES) return { kind: 'failed', message: 'PDF over the size limit' };
      if (new TextDecoder('latin1').decode(bytes.subarray(0, 5)) !== '%PDF-') {
        return { kind: 'failed', message: 'response is not a PDF' };
      }
      return { kind: 'ok', bytes };
    } catch (err) {
      return { kind: 'failed', message: err instanceof Error ? err.message : String(err), retry: true };
    }
  }

  async function run(url: string): Promise<LrcDocumentResult> {
    if (!isLrcBillDocumentUrl(url)) return { kind: 'failed', message: 'not an LRC bill document URL' };
    for (let n = 1; ; n++) {
      const { retry, ...result } = await attempt(url);
      if (!retry || n >= MAX_ATTEMPTS) return result;
      await sleep(2_000);
    }
  }

  return (url) => {
    const next = chain.then(() => run(url));
    chain = next.catch(() => {});
    return next;
  };
}
