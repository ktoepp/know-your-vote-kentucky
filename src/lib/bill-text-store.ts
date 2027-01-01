/**
 * Gets the official text of a bill's current version, fetching each version at most
 * once (WS3-08). Called only for bills about to be summarized.
 */
import { createHash } from 'node:crypto';
import { selectCurrentBillText, textDateOrNull } from './bill-text-versions';
import { BILL_TEXT_EXTRACTOR, type ExtractedBillText } from './bill-text-extract';
import type { LrcDocumentResult } from './lrc-document-fetch';

/**
 * Longest text sent to the model: about 220k tokens, or $0.65 of input at $3/MTok. High
 * enough for the largest 2026 act (HB 757, 677,000 characters). The fallback for a longer
 * bill is the description of the bill as introduced, which can be wrong about a bill that
 * changed: HB 757's describes a cigar tax rate that the act does not have.
 */
export const BILL_TEXT_MAX_CHARS = 800_000;
/** Below this a PDF has no usable text layer (a scan). The shortest real bill sampled had 315. */
const MIN_USABLE_CHARS = 150;
const BREAKER_THRESHOLD = 3;

export type BillTextDoc = {
  doc_id: number;
  type: string;
  date?: string | null;
  state_link?: string | null;
};

export type BillTextBill = {
  id: string;
  session: string | null;
  legiscan_texts?: unknown[] | null;
};

export type StoredBillText = {
  doc_id: number;
  text_type: string | null;
  text_date: string | null;
  sha256: string;
  char_count: number;
  extracted_text: string;
};

export type NewBillText = StoredBillText & {
  bill_id: string;
  source_url: string;
  page_count: number;
  extractor: string;
};

export type BillTextDb = {
  getByDocId(docId: number): Promise<StoredBillText | null>;
  insert(row: NewBillText): Promise<void>;
};

export type BillTextMode = 'plan' | 'dry' | 'live';

export type UsableBillText = {
  docId: number;
  text: string;
  sha256: string;
  textType: string | null;
  textDate: string | null;
};

export type EnsureBillTextResult =
  | ({ kind: 'existing' | 'stored' | 'fetched_dry' } & UsableBillText)
  | { kind: 'would_fetch'; docId: number }
  | { kind: 'over_cap'; docId: number }
  | { kind: 'budget'; docId: number }
  | { kind: 'no_doc' | 'ineligible' }
  | { kind: 'error'; message: string };

export function hasUsableText(r: EnsureBillTextResult): r is EnsureBillTextResult & UsableBillText {
  return r.kind === 'existing' || r.kind === 'stored' || r.kind === 'fetched_dry';
}

/** The current version's document, or null when LegiScan lists none with a link. */
export function currentBillTextDoc(bill: Pick<BillTextBill, 'legiscan_texts'>): BillTextDoc | null {
  const texts = Array.isArray(bill.legiscan_texts) ? (bill.legiscan_texts as BillTextDoc[]) : [];
  const doc = selectCurrentBillText(texts);
  return doc && Number.isInteger(doc.doc_id) && doc.state_link ? doc : null;
}

export function createBillTextStore(deps: {
  db: BillTextDb;
  fetchDoc: (url: string) => Promise<LrcDocumentResult>;
  extract: (bytes: Uint8Array) => Promise<ExtractedBillText>;
  isSessionEligible: (session: string | null) => boolean;
  maxFetches: number;
  maxChars?: number;
}) {
  const maxChars = deps.maxChars ?? BILL_TEXT_MAX_CHARS;
  const stats = { fetched: 0, fetchErrors: 0, breakerTripped: false };
  let consecutiveErrors = 0;

  function usable(kind: 'existing' | 'stored' | 'fetched_dry', row: StoredBillText): EnsureBillTextResult {
    if (row.char_count > maxChars) return { kind: 'over_cap', docId: row.doc_id };
    return {
      kind,
      docId: row.doc_id,
      text: row.extracted_text,
      sha256: row.sha256,
      textType: row.text_type,
      textDate: row.text_date,
    };
  }

  /** `oneDocument` failures (a 404) say nothing about the host, so they don't trip the breaker. */
  function fail(message: string, oneDocument = false): EnsureBillTextResult {
    stats.fetchErrors += 1;
    if (oneDocument) return { kind: 'error', message };
    consecutiveErrors += 1;
    if (consecutiveErrors >= BREAKER_THRESHOLD) stats.breakerTripped = true;
    return { kind: 'error', message };
  }

  async function ensureBillText(bill: BillTextBill, mode: BillTextMode): Promise<EnsureBillTextResult> {
    const doc = currentBillTextDoc(bill);
    if (!doc) return { kind: 'no_doc' };

    const existing = await deps.db.getByDocId(doc.doc_id);
    if (existing) return usable('existing', existing);

    if (!deps.isSessionEligible(bill.session)) return { kind: 'ineligible' };
    if (mode === 'plan') return { kind: 'would_fetch', docId: doc.doc_id };
    if (stats.breakerTripped) return { kind: 'error', message: 'stopped after repeated fetch errors' };
    if (stats.fetched >= deps.maxFetches) return { kind: 'budget', docId: doc.doc_id };

    stats.fetched += 1;
    const url = doc.state_link as string;
    const res = await deps.fetchDoc(url);
    if (res.kind === 'absent') return fail(`no document at ${url}`, true);
    if (res.kind === 'failed') return fail(`${url}: ${res.message}`);

    let extracted: ExtractedBillText;
    try {
      extracted = await deps.extract(res.bytes);
    } catch (err) {
      return fail(`${url}: ${err instanceof Error ? err.message : String(err)}`);
    }
    if (extracted.chars < MIN_USABLE_CHARS) return fail(`${url}: no usable text layer`);
    consecutiveErrors = 0;

    const row: NewBillText = {
      bill_id: bill.id,
      doc_id: doc.doc_id,
      text_type: extracted.printedType ?? doc.type ?? null,
      text_date: textDateOrNull(doc.date),
      source_url: url,
      sha256: createHash('sha256').update(extracted.text).digest('hex'),
      page_count: extracted.pages,
      char_count: extracted.chars,
      extracted_text: extracted.text,
      extractor: BILL_TEXT_EXTRACTOR,
    };
    // An over-cap text is stored too, so it is not fetched again on every run.
    if (mode === 'live') await deps.db.insert(row);
    return usable(mode === 'live' ? 'stored' : 'fetched_dry', row);
  }

  return { ensureBillText, stats };
}
