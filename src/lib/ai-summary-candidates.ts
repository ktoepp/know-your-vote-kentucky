/**
 * Decides which bills need an AI summary written (WS3-09c). Pure.
 *
 * Legacy summaries (written by prompt v1 from the description) are never rewritten
 * automatically, so turning on text grounding cannot regenerate a whole session.
 */
import { summaryInputHashV2 } from './ai-summary-input-hash';
import { classifyKyBillBrowseBucket } from './bill-display';
import { currentBillTextDoc } from './bill-text-store';
import {
  billChangedAfterIntroduction,
  type BillHistoryActionLike,
  type BillTextVersionLike,
} from './bill-text-versions';
import { isUsableSummary } from './ky-content-generation';
import type { KYBill } from '../types/kentucky';

export type SummaryRow = Pick<
  KYBill,
  | 'id'
  | 'bill_number'
  | 'session'
  | 'title'
  | 'description'
  | 'status'
  | 'last_action'
  | 'ai_summary'
  | 'ai_summary_basis'
  | 'ai_summary_text_doc_id'
  | 'ai_summary_prompt_version'
  | 'editor_notes'
  | 'legiscan_texts'
  | 'legiscan_history'
> & { ai_summary_input_hash: string | null };

export type SummaryFlags = {
  onlyMissing?: boolean;
  upgradeLegacy?: boolean;
  changedEnacted?: boolean;
  /** Bill numbers named on the command line. When set, only these run, and always regenerate. */
  bills?: ReadonlySet<string> | null;
};

/** What the store already holds, by doc_id, so an unchanged bill costs no text read. */
export type StoredTextMeta = ReadonlyMap<number, { sha256: string; overCap: boolean }>;

export type SummaryDecision =
  | { action: 'skip'; reason: 'filtered' | 'legacy' | 'has_summary' | 'unchanged' }
  | { action: 'generate'; reason: 'named' | 'missing' | 'legacy_upgrade' | 'inputs_changed' }
  /** A v2 summary whose current version is not stored yet: fetch it, then compare hashes. */
  | { action: 'check_text'; reason: 'new_version' | 'retry_text' };

/** The v2 hash for a row, from the text when there is one, else the description. */
export function rowInputHash(row: SummaryRow, textSha256: string | null): string {
  return summaryInputHashV2({
    title: row.title,
    textSha256,
    description: row.description,
    editorNotes: row.editor_notes,
  });
}

export function summaryCandidateDecision(
  row: SummaryRow,
  flags: SummaryFlags,
  stored: StoredTextMeta,
  isSessionEligible: (session: string | null) => boolean,
): SummaryDecision {
  if (flags.bills && !flags.bills.has(row.bill_number)) return { action: 'skip', reason: 'filtered' };
  if (
    flags.changedEnacted &&
    !(
      classifyKyBillBrowseBucket(row as unknown as KYBill) === 'signed' &&
      billChangedAfterIntroduction(
        row.legiscan_texts as BillTextVersionLike[] | null,
        row.legiscan_history as BillHistoryActionLike[] | null,
      )
    )
  ) {
    return { action: 'skip', reason: 'filtered' };
  }
  if (flags.bills) return { action: 'generate', reason: 'named' };
  if (!isUsableSummary(row.ai_summary)) return { action: 'generate', reason: 'missing' };
  if (flags.onlyMissing) return { action: 'skip', reason: 'has_summary' };
  if (row.ai_summary_prompt_version == null) {
    return flags.upgradeLegacy
      ? { action: 'generate', reason: 'legacy_upgrade' }
      : { action: 'skip', reason: 'legacy' };
  }

  const doc = currentBillTextDoc(row);
  const meta = doc ? stored.get(doc.doc_id) : undefined;
  const fromText = row.ai_summary_basis === 'bill_text';
  if (doc && !meta && isSessionEligible(row.session)) {
    return { action: 'check_text', reason: fromText ? 'new_version' : 'retry_text' };
  }
  const textSha256 = meta && !meta.overCap ? meta.sha256 : null;
  // A summary of an earlier version's text beats one of the description.
  if (fromText && textSha256 === null) return { action: 'skip', reason: 'unchanged' };
  const sameInputs = rowInputHash(row, textSha256) === row.ai_summary_input_hash;
  const sameDoc = !fromText || doc?.doc_id === row.ai_summary_text_doc_id;
  return sameInputs && sameDoc
    ? { action: 'skip', reason: 'unchanged' }
    : { action: 'generate', reason: 'inputs_changed' };
}
