/**
 * The run loop behind scripts/backfill-bill-summaries.ts (WS3-09c), with every outside
 * call injected so tests can run it without a database, the LRC or Anthropic.
 */
import {
  rowInputHash,
  summaryCandidateDecision,
  type StoredTextMeta,
  type SummaryDecision,
  type SummaryFlags,
  type SummaryRow,
} from './ai-summary-candidates';
import { billTextVersionLabel } from './ai-summary-basis';
import { estimateAnthropicCallUsd } from './anthropic-model';
import { hasUsableText, type createBillTextStore } from './bill-text-store';
import {
  BILL_SUMMARY_RESERVE_OUTPUT_TOKENS,
  BILL_SUMMARY_PROMPT_VERSION,
  type BillSummaryInputV2,
  type BillSummaryResultV2,
} from './ky-content-generation';

/** About one average text-based summary and its checks on claude-sonnet-5-6. See docs/specs/bill-text-source-decision.md. */
export const AVERAGE_SUMMARY_USD = 0.09;
/** Alert when more than this share of fetches fail. */
const FETCH_ERROR_ALERT_SHARE = 0.05;
/** System prompt, tool definitions and message wrappers of both calls. */
const PROMPT_OVERHEAD_TOKENS = 4_000;
/** Low for English, so the reserved cost errs high. */
const CHARS_PER_TOKEN = 3;

export type SummaryUpdate = Partial<{
  ai_summary: string;
  ai_summary_generated_at: string;
  ai_summary_model: string;
  ai_summary_input_hash: string;
  ai_summary_basis: 'description' | 'bill_text';
  ai_summary_prompt_version: number;
}> & {
  ai_summary_text_doc_id: number | null;
  ai_summary_text_type: string | null;
  ai_summary_text_date: string | null;
};

export type BackfillOptions = {
  flags: SummaryFlags;
  mode: 'plan' | 'dry' | 'live';
  limit: number;
  maxUsd: number;
  maxTextFetches: number;
  model: string;
};

export type BackfillDeps = {
  store: ReturnType<typeof createBillTextStore>;
  storedTexts: StoredTextMeta;
  isSessionEligible: (session: string | null) => boolean;
  generate: (input: BillSummaryInputV2) => Promise<BillSummaryResultV2>;
  /** Returns an error message, or null. */
  save: (billId: string, update: SummaryUpdate) => Promise<string | null>;
  notifyFetchFailure: (message: string) => Promise<void>;
  /** Runs `fn` over the items with bounded concurrency. */
  forEach: (rows: SummaryRow[], fn: (row: SummaryRow) => Promise<void>) => Promise<unknown>;
  log: (line: string) => void;
  now?: () => Date;
};

export type BackfillResult = {
  planned: number;
  generated: number;
  textBasis: number;
  descriptionBasis: number;
  unusable: number;
  deferred: number;
  writeErrors: number;
  spentUsd: number;
};

/** Missing summaries first; rows that only retry a text we failed to read go last. */
function priority(d: SummaryDecision): number {
  if (d.action === 'generate') return 0;
  return d.reason === 'new_version' ? 1 : 2;
}

export async function runSummaryBackfill(
  rows: readonly SummaryRow[],
  options: BackfillOptions,
  deps: BackfillDeps,
): Promise<BackfillResult> {
  const { flags, mode, limit, maxUsd, model } = options;
  const result: BackfillResult = {
    planned: 0,
    generated: 0,
    textBasis: 0,
    descriptionBasis: 0,
    unusable: 0,
    deferred: 0,
    writeErrors: 0,
    spentUsd: 0,
  };

  const decided = rows
    .map((row) => ({ row, d: summaryCandidateDecision(row, flags, deps.storedTexts, deps.isSessionEligible) }))
    .filter(({ d }) => d.action !== 'skip')
    .sort((a, b) => priority(a.d) - priority(b.d))
    .slice(0, limit);
  const decisions = new Map(decided.map(({ row, d }) => [row.id, d]));
  const candidates = decided.map(({ row }) => row);
  result.planned = candidates.length;

  if (mode === 'plan') {
    let fetches = 0;
    for (const row of candidates) {
      if ((await deps.store.ensureBillText(row, 'plan')).kind === 'would_fetch') fetches += 1;
    }
    deps.log(
      `[PLAN] candidates=${candidates.length} text_fetches=${fetches} ` +
        `(at most ${options.maxTextFetches} per run) ` +
        `estimated_cost≈$${(candidates.length * AVERAGE_SUMMARY_USD).toFixed(2)}. ` +
        'No fetches, Anthropic calls or writes were made.',
    );
    return result;
  }

  if (estimateAnthropicCallUsd(model, { input_tokens: 0, output_tokens: 0 }) === null) {
    throw new Error(`no price for model ${model}; add it to ANTHROPIC_PRICES_USD_PER_MTOK`);
  }

  // Cost of calls in flight, so concurrent calls cannot overrun --max-usd together.
  let reservedUsd = 0;

  async function save(row: SummaryRow, update: SummaryUpdate) {
    if (mode !== 'live') return;
    const error = await deps.save(row.id, update);
    if (error) {
      result.writeErrors += 1;
      deps.log(`  update ${row.bill_number}: ${error}`);
    }
  }

  await deps.forEach(candidates, async (row) => {
    const forced = decisions.get(row.id)?.action === 'generate' && !!flags.bills;
    const res = await deps.store.ensureBillText(row, mode);
    if (res.kind === 'error') deps.log(`  text ${row.bill_number}: ${res.message}`);
    if (res.kind === 'budget' && options.maxTextFetches > 0) {
      // Wait for the next run instead of paying for a description summary now and a
      // text one later. --max-text-fetches=0 is the off switch, so there it falls back.
      result.deferred += 1;
      return;
    }
    const text = hasUsableText(res) ? res : null;
    if (!text && row.ai_summary_basis === 'bill_text') return; // never downgrade

    const hash = rowInputHash(row, text?.sha256 ?? null);
    const provenance = {
      ai_summary_text_doc_id: text?.docId ?? null,
      ai_summary_text_type: text?.textType ?? null,
      ai_summary_text_date: text?.textDate ?? null,
    };
    const current =
      !forced && row.ai_summary_prompt_version != null && decisions.get(row.id)?.reason !== 'missing';
    if (current && hash === row.ai_summary_input_hash) {
      // A new version with the same words: point at it, and keep the summary.
      if (text && text.docId !== row.ai_summary_text_doc_id) await save(row, provenance);
      return;
    }

    const inputChars =
      (text?.text.length ?? row.description?.length ?? 0) +
      (row.title?.length ?? 0) +
      (row.editor_notes?.length ?? 0);
    const reserve =
      estimateAnthropicCallUsd(model, {
        input_tokens: PROMPT_OVERHEAD_TOKENS,
        cache_creation_input_tokens: inputChars / CHARS_PER_TOKEN,
        cache_read_input_tokens: (4 * inputChars) / CHARS_PER_TOKEN, // up to two checks and two verdicts
        output_tokens: BILL_SUMMARY_RESERVE_OUTPUT_TOKENS,
      }) ?? 0;
    if (result.spentUsd + reservedUsd + reserve > maxUsd) {
      result.deferred += 1;
      return;
    }
    reservedUsd += reserve;
    const out = await deps
      .generate({
        billNumber: row.bill_number,
        title: row.title,
        description: row.description,
        editorNotes: row.editor_notes,
        text: text
          ? { body: text.text, versionLabel: billTextVersionLabel(text.textType), date: text.textDate }
          : null,
      })
      .finally(() => {
        reservedUsd -= reserve;
      });
    result.spentUsd += out.costUsd ?? 0;
    if ('unavailable' in out) {
      result.unusable += 1;
      deps.log(`  skip ${row.bill_number}: no usable summary returned`);
      return;
    }
    result.generated += 1;
    if (out.basis === 'bill_text') result.textBasis += 1;
    else result.descriptionBasis += 1;
    if (mode === 'dry' || result.generated <= 15) {
      const source = text ? `${billTextVersionLabel(text.textType)} text` : 'description';
      deps.log(`\n${row.bill_number} (${row.session ?? '?'}, from the ${source})\n${out.aiSummary}`);
    }
    await save(row, {
      ai_summary: out.aiSummary,
      ai_summary_generated_at: (deps.now?.() ?? new Date()).toISOString(),
      ai_summary_model: model,
      ai_summary_input_hash: hash,
      ai_summary_basis: out.basis,
      ai_summary_prompt_version: BILL_SUMMARY_PROMPT_VERSION,
      ...provenance,
    });
  });

  const { fetched, fetchErrors, breakerTripped } = deps.store.stats;
  deps.log(
    `\nplanned=${result.planned} generated=${result.generated} text_basis=${result.textBasis} ` +
      `description_basis=${result.descriptionBasis} unusable=${result.unusable} deferred=${result.deferred} ` +
      `fetched=${fetched} fetch_errors=${fetchErrors} write_errors=${result.writeErrors} ` +
      `spentThisRun≈$${result.spentUsd.toFixed(2)} model=${model} ` +
      `${mode === 'dry' ? '[DRY RUN - no writes]' : '[APPLIED]'}`,
  );
  if (breakerTripped || fetchErrors / Math.max(fetched, 1) > FETCH_ERROR_ALERT_SHARE) {
    await deps.notifyFetchFailure(
      `Bill text fetch errors: ${fetchErrors} of ${fetched} fetches failed` +
        `${breakerTripped ? ', and fetching stopped early' : ''}. ` +
        'Affected new bills got a summary from the official description.',
    );
  }
  return result;
}
