/**
 * What an AI bill summary was built from, and the copy that says so (WS3-04).
 *
 * Every rendered AI summary states its basis: the bill text of a named version
 * (WS3-09d), or the official description. Other surfaces (WS6-09b, WS8-07b) import
 * `aiSummaryBasisLine` rather than re-typing this copy.
 */
import { formatCivicDate } from './civic-date';
import { selectCurrentBillText, TEXT_TYPE_LABELS, textDateOrNull } from './bill-text-versions';
import type { KYBill } from '../types/kentucky';

export type AiSummaryBasis =
  | { kind: 'description' }
  | { kind: 'bill_text'; versionLabel: string; date: string | null };

export const AI_SUMMARY_DESCRIPTION_BASIS_LINE =
  "Written by AI from the bill's title and official description, not the full bill text.";

/** Short name of a text version: "Enrolled", "Enacted", "Committee Substitute". */
export function billTextVersionLabel(textType: string | null | undefined): string {
  if (!textType) return 'official';
  return (TEXT_TYPE_LABELS[textType] ?? textType).split(/[:(]/)[0].trim();
}

/** The basis of a stored summary. Legacy rows, with no basis recorded, are description-based. */
export function aiSummaryBasisFromBill(
  bill: Pick<KYBill, 'ai_summary_basis' | 'ai_summary_text_type' | 'ai_summary_text_date'>,
): AiSummaryBasis {
  if (bill.ai_summary_basis !== 'bill_text') return { kind: 'description' };
  return {
    kind: 'bill_text',
    versionLabel: billTextVersionLabel(bill.ai_summary_text_type),
    date: textDateOrNull(bill.ai_summary_text_date),
  };
}

/** The sentence that says what a summary was built from. */
export function aiSummaryBasisLine(basis: AiSummaryBasis): string {
  if (basis.kind === 'description') return AI_SUMMARY_DESCRIPTION_BASIS_LINE;
  const date = formatCivicDate(basis.date, { month: 'short', day: 'numeric', year: 'numeric' });
  return `Written by AI from the ${basis.versionLabel} text${date ? ` dated ${date}` : ''}.`;
}

/**
 * True when the summary already describes the bill's current version, so the "changed
 * after it was introduced" caveat would be wrong.
 */
export function summaryCoversCurrentText(
  bill: Pick<KYBill, 'ai_summary_basis' | 'ai_summary_text_doc_id'>,
  texts: readonly { type: string; date?: string | null; doc_id: number }[],
): boolean {
  return (
    bill.ai_summary_basis === 'bill_text' &&
    bill.ai_summary_text_doc_id != null &&
    selectCurrentBillText(texts)?.doc_id === bill.ai_summary_text_doc_id
  );
}

/** Label the generator emits before the impacted-audience clause (kept in sync with ky-content-generation.ts). */
export const AUDIENCE_CLAUSE_LABEL = 'Who it may affect:';

/**
 * Whether to render the "Who it may affect" clause. Owner decision WS3-04 (2) = (b):
 * only on summaries built from bill text, where a quote from the text backs the clause
 * (WS3-09b). Stored summaries are never edited.
 */
export function showAudienceClause(basis: AiSummaryBasis): boolean {
  return basis.kind === 'bill_text';
}

/**
 * The summary text before the "Who it may affect:" label, trimmed. Returns the input
 * unchanged when the label is absent.
 */
export function stripAudienceClause(summary: string): string {
  const idx = summary.indexOf(AUDIENCE_CLAUSE_LABEL);
  if (idx === -1) return summary;
  return summary.slice(0, idx).trim();
}
