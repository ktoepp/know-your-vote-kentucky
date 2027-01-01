/**
 * Hashes of the inputs an AI bill summary was built from. A summary is regenerated only
 * when its hash changes, so changing what a hash covers can regenerate a whole session.
 * The golden tests exist to make that a deliberate act.
 */
import { createHash } from 'node:crypto';
import type { KYBill } from '../types/kentucky';

/** v1 (legacy, description-based): no longer used to trigger regeneration. */
export function summaryInputHash(
  row: Pick<KYBill, 'title' | 'description' | 'topics' | 'legiscan_subjects' | 'editor_notes'>,
): string {
  const subjectNames = (row.legiscan_subjects ?? [])
    .map((s) => s?.subject_name?.trim())
    .filter((s): s is string => !!s)
    .sort();
  const topics = (row.topics ?? []).slice().sort();
  const editorNotes = row.editor_notes?.trim();
  const payload = JSON.stringify({
    title: row.title ?? '',
    description: row.description ?? '',
    topics,
    subjects: subjectNames,
    ...(editorNotes ? { editor_notes: editorNotes } : {}),
  });
  return createHash('sha1').update(payload).digest('hex');
}

/**
 * v2: the bill text when there is one, else the description. Topics, subjects and status
 * are not inputs, so reclassifying a bill does not rewrite its summary.
 */
export function summaryInputHashV2(input: {
  title: string | null;
  textSha256: string | null;
  description: string | null;
  editorNotes?: string | null;
}): string {
  const editorNotes = input.editorNotes?.trim();
  const payload = JSON.stringify({
    v: 2,
    title: input.title ?? '',
    text: input.textSha256,
    description: input.textSha256 ? null : (input.description ?? ''),
    ...(editorNotes ? { editor_notes: editorNotes } : {}),
  });
  return createHash('sha1').update(payload).digest('hex');
}
