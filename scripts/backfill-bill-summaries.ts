#!/usr/bin/env npx tsx
/**
 * Populate ky_bills.ai_summary with AI plain-language summaries built from the official
 * text of each bill's current version, or from its description when there is no usable text.
 *
 *   npx tsx scripts/backfill-bill-summaries.ts --plan                # count + cost; no fetches, no Anthropic, no writes
 *   npx tsx scripts/backfill-bill-summaries.ts --dry-run --limit=15  # generate + print, no writes (still costs tokens)
 *   npx tsx scripts/backfill-bill-summaries.ts                       # new and changed bills, active session
 *   npx tsx scripts/backfill-bill-summaries.ts --only-missing        # only bills with no summary
 *   npx tsx scripts/backfill-bill-summaries.ts --session="2026 Regular Session"
 *   npx tsx scripts/backfill-bill-summaries.ts --all-sessions        # fetches text for the active session only
 *   npx tsx scripts/backfill-bill-summaries.ts --bills=HB1,SB197     # only these, always regenerated (--bill= also works)
 *   --upgrade-legacy       also rewrite v1 (description-only) summaries; they are skipped otherwise
 *   --changed-enacted      only enacted bills that changed after introduction
 *   --audit-live           check published v1 summaries against the bill text and print the result. Never writes.
 *                          Covers enacted bills that changed, or the bills named with --bills
 *   --audit-file=F         with --audit-live: JSON of { "HB1": "summary" } to check in place of the published text
 *   --limit=N              most bills handled this run
 *   --max-usd=N            stop starting summaries when this run's spend would pass N (default 5)
 *   --max-text-fetches=N   most LRC PDFs fetched this run (default 50; 0 turns text grounding off)
 *
 * Idempotent: a v2 summary is rewritten only when its bill text, title or editor notes
 * change. Zero LegiScan quota. Requires ANTHROPIC_API_KEY (not for --plan),
 * SUPABASE_SERVICE_ROLE_KEY and NEXT_PUBLIC_SUPABASE_URL.
 */
import './load-env';
import { readFileSync } from 'node:fs';
import Anthropic from '@anthropic-ai/sdk';
import { supabaseAdmin } from '../src/app/lib/supabaseAdminCore';
import { KY_BILL_SUMMARY_MODEL } from '../src/lib/anthropic-model';
import { runSummaryBackfill } from '../src/lib/ai-summary-backfill';
import type { SummaryRow } from '../src/lib/ai-summary-candidates';
import { extractBillText } from '../src/lib/bill-text-extract';
import { BILL_TEXT_MAX_CHARS, createBillTextStore, type StoredBillText } from '../src/lib/bill-text-store';
import { mapWithConcurrency } from '../src/lib/ky-committee-material-link-probe';
import {
  generateBillSummaryV2,
  type BillSummaryInputV2,
  type BillSummaryResultV2,
} from '../src/lib/ky-content-generation';
import { getCivicDataSessionName } from '../src/lib/ky-sessions';
import { auditLiveSummary, formatSummaryAudit } from '../src/lib/live-summary-audit';
import { createLrcDocumentFetcher } from '../src/lib/lrc-document-fetch';
import { notifySyncExceptionSlack } from '../src/lib/slack-webhook';

const args = process.argv.slice(2);
const has = (name: string) => args.includes(`--${name}`);
const value = (name: string): string | null => {
  const arg = args.find((a) => a.startsWith(`--${name}=`));
  return arg ? arg.slice(name.length + 3) : null;
};
/** A mistyped cap must stop the run, not silently become "no cap". */
function numberArg(name: string, fallback: number): number {
  const raw = value(name);
  if (raw === null) return fallback;
  const n = Number(raw);
  if (raw.trim() === '' || !Number.isFinite(n) || n < 0) throw new Error(`--${name} needs a number, got "${raw}"`);
  return n;
}

const CONCURRENCY = 4;
const PAGE = 1000;

async function main() {
  const db = supabaseAdmin;
  if (!db) {
    throw new Error('supabaseAdmin not configured (SUPABASE_SERVICE_ROLE_KEY + NEXT_PUBLIC_SUPABASE_URL)');
  }
  const auditing = has('audit-live');
  const mode = has('plan') ? 'plan' : has('dry-run') || auditing ? 'dry' : 'live';
  if (mode !== 'plan' && !process.env.ANTHROPIC_API_KEY) {
    throw new Error('ANTHROPIC_API_KEY not set — cannot generate summaries.');
  }
  const limit = numberArg('limit', Infinity);
  const maxUsd = numberArg('max-usd', 5);
  const maxTextFetches = numberArg('max-text-fetches', 50);
  const named = value('bills') ?? value('bill');
  const bills =
    named === null
      ? null
      : new Set(named.split(',').map((b) => b.toUpperCase().replace(/\s+/g, '')).filter(Boolean));
  if (bills?.size === 0) throw new Error('--bills needs at least one bill number');

  const activeSession = value('session') ?? getCivicDataSessionName();
  const sessionName = has('all-sessions') ? null : activeSession;
  const isSessionEligible = (session: string | null) => session === activeSession;

  async function readAll<T>(page: (from: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>) {
    const out: T[] = [];
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await page(from);
      if (error) throw new Error(error.message);
      const rows = (data ?? []) as T[];
      out.push(...rows);
      if (rows.length < PAGE) return out;
    }
  }

  const allRows = await readAll<SummaryRow>((from) => {
    let q = db
      .from('ky_bills')
      .select(
        'id, bill_number, session, title, description, status, last_action, editor_notes, legiscan_texts, ' +
          'legiscan_history, ai_summary, ai_summary_input_hash, ai_summary_basis, ai_summary_text_doc_id, ' +
          'ai_summary_prompt_version',
      )
      .order('id', { ascending: true })
      .range(from, from + PAGE - 1);
    if (sessionName) q = q.eq('session', sessionName);
    if (bills) q = q.in('bill_number', [...bills]);
    return q;
  });
  const auditFile = value('audit-file');
  const auditOverrides: Record<string, string> = auditFile ? JSON.parse(readFileSync(auditFile, 'utf8')) : {};
  /** What to check, by bill number. Bill numbers repeat across sessions, so this needs one session. */
  const published = new Map<string, string>();
  if (auditing) {
    if (!sessionName) throw new Error('--audit-live checks one session at a time');
    for (const row of allRows) {
      const summary = auditOverrides[row.bill_number] ?? (row.ai_summary_prompt_version == null ? row.ai_summary : null);
      if (summary?.trim()) published.set(row.bill_number, summary);
    }
  }
  const rows = auditing ? allRows.filter((row) => published.has(row.bill_number)) : allRows;
  const metas = await readAll<{ doc_id: number; sha256: string; char_count: number }>((from) =>
    db
      .from('ky_bill_texts')
      .select('doc_id, sha256, char_count')
      .order('doc_id', { ascending: true })
      .range(from, from + PAGE - 1),
  );

  console.log(`Scope: ${sessionName ? `session="${sessionName}"` : 'all sessions'}, scanned=${rows.length}, mode=${mode}`);

  const store = createBillTextStore({
    db: {
      async getByDocId(docId) {
        const { data, error } = await db
          .from('ky_bill_texts')
          .select('doc_id, text_type, text_date, sha256, char_count, extracted_text')
          .eq('doc_id', docId)
          .maybeSingle();
        if (error) throw new Error(error.message);
        return data as StoredBillText | null;
      },
      async insert(row) {
        const { error } = await db.from('ky_bill_texts').upsert(row, { onConflict: 'doc_id', ignoreDuplicates: true });
        if (error) throw new Error(error.message);
      },
    },
    fetchDoc: createLrcDocumentFetcher(),
    extract: extractBillText,
    isSessionEligible,
    maxFetches: maxTextFetches,
  });

  const anthropic = auditing && mode !== 'plan' ? new Anthropic() : null;
  async function audit(input: BillSummaryInputV2): Promise<BillSummaryResultV2> {
    const result = await auditLiveSummary(input, published.get(input.billNumber) ?? '', anthropic!);
    if ('unavailable' in result) {
      console.log(`  ${input.billNumber} not checked: ${result.unavailable}`);
      return result;
    }
    return { aiSummary: formatSummaryAudit(result), basis: 'bill_text', costUsd: result.costUsd };
  }

  await runSummaryBackfill(
    rows,
    {
      flags: {
        onlyMissing: has('only-missing'),
        upgradeLegacy: has('upgrade-legacy') || auditing,
        changedEnacted: has('changed-enacted') || (auditing && !bills),
        bills,
      },
      mode,
      limit,
      maxUsd,
      maxTextFetches,
      model: KY_BILL_SUMMARY_MODEL,
    },
    {
      store,
      storedTexts: new Map(
        metas.map((m) => [m.doc_id, { sha256: m.sha256, overCap: m.char_count > BILL_TEXT_MAX_CHARS }]),
      ),
      isSessionEligible,
      generate: auditing ? audit : (input) => generateBillSummaryV2(input),
      async save(billId, update) {
        const { error } = await db.from('ky_bills').update(update).eq('id', billId);
        return error?.message ?? null;
      },
      async notifyFetchFailure(message) {
        await notifySyncExceptionSlack({
          error: new Error(message),
          source: 'bill-text-fetch',
          dryRun: false,
          isVercelCron: false,
          fromCli: true,
        });
      },
      forEach: (items, fn) => mapWithConcurrency(items, CONCURRENCY, fn),
      log: (line) => console.log(line),
    },
  );
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
