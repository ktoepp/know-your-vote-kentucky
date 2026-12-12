import {
  ACTS_CHAPTER_RE,
  legiscanActionIndicatesFullVeto,
  legiscanActionIndicatesLineItemVeto,
  legiscanActionIndicatesVetoOverride,
  legiscanHistoryIndicatesVetoOverride,
} from '@/lib/map-legiscan-bill-status';

export type BillHistoryEntry = { date: string; action: string; importance: number };

/**
 * Status shown on the bill detail page. LegiScan's status code (bill.status) can lag
 * its history, so the most recent important history action wins when they disagree.
 *
 * A line-item veto is NOT a veto of the bill: under Ky. Const. §88 only the struck
 * appropriation items fail and the rest becomes law (e.g. SB197 2026RS, "line items
 * vetoed" then Acts Ch. 202), so it reads as enacted. Procedural postings that only
 * mention a veto ("posted for consideration of Governor's veto") fall through.
 */
export function deriveBillDetailStatus(
  status: string | null,
  history: ReadonlyArray<BillHistoryEntry>,
): string | null {
  if (legiscanHistoryIndicatesVetoOverride(history)) return 'Veto Override';
  if (!history.length) return status;

  const sorted = [...history].sort((a, b) => b.date.localeCompare(a.date) || b.importance - a.importance);
  const topImportant = sorted.find((h) => h.importance === 1);
  if (!topImportant) return status;
  const a = topImportant.action.toLowerCase();

  if (legiscanActionIndicatesVetoOverride(topImportant.action)) return 'Veto Override';
  if (legiscanActionIndicatesLineItemVeto(topImportant.action)) return 'Chaptered';
  if (legiscanActionIndicatesFullVeto(topImportant.action)) return 'Vetoed';
  if (a.includes('signed by governor') || a.includes('enacted') || a.includes('signed into law')) {
    return 'Signed by Governor';
  }
  if (a.includes('delivered to secretary of state') || ACTS_CHAPTER_RE.test(a)) return 'Chaptered';
  if (a.includes('became law without')) return 'Enacted';
  if (a.includes('failed') || a.includes('died')) return 'Failed';
  if (a.includes('enrolled')) return 'Enrolled';
  if (a.includes('engrossed')) return 'Engrossed';
  if (a.includes('passed') && (a.includes('house') || a.includes('senate') || a.includes('chamber'))) return 'Passed';
  return status;
}
