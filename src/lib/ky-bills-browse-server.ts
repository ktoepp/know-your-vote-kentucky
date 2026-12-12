import { unstable_cache } from 'next/cache';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import * as Sentry from '@sentry/nextjs';
import type { KYBill } from '@/types/kentucky';
import {
  billMatchesBrowseStatusFilter,
  compareKyBills,
  effectiveBillChamber,
  isKyJointResolutionBill,
  type KyBillSortKey,
} from '@/lib/bill-display';
import { getCivicDataSessionName } from '@/lib/ky-sessions';

export type KyBillsBrowseChamberMode = 'all' | 'house' | 'senate';

/** Empty string = no chamber filter (all bills). */
export type KyBillsBrowseChamberFilter = '' | 'house' | 'senate' | 'joint';

/** Columns needed for browse cards + filters (omit long narrative fields). */
export const KY_BILL_BROWSE_SELECT =
  'id,bill_number,title,status,last_action,last_action_date,introduced_date,session,chamber,sponsors,topics,legiscan_id,committee_name,openstates_id,official_short_titles';

// PostgREST caps every response at 1000 rows (`max_rows`), so a single `.limit()`
// above that silently returns 1000. The in-memory path (status filter, non-default
// sort, joint chip, follows) therefore pages in POSTGREST_MAX_ROWS chunks up to
// IN_MEMORY_FILTER_CAP. One Regular Session carries 1,200-1,750 bills, so a
// 1,000-row ceiling dropped a session's oldest bills from status filters (e.g.
// SB172 2026RS, signed Feb 19, was missing from "Signed"). The cap still bounds
// the unscoped all-sessions case; `capped` stays honest when it is hit.
const POSTGREST_MAX_ROWS = 1000;
const IN_MEMORY_FILTER_CAP = 4000;
// Bound the browse-count query the same way. An exact head-count on the full
// ky_bills table drives a Seq Scan over the whole heap (~4.2 s cold, past the 3 s
// anon statement_timeout — TASKS.md defect 4). Fetching up to CAP+1 ids stops at
// the first page of the pk index and never scans the whole table; the UI renders
// "1,000+" when the ceiling is hit and pagination continues past it via load-more.
const BROWSE_COUNT_CAP = 1000;
const BILLS_BROWSE_REVALIDATE_SECONDS = 60;

export type KyBillsBrowseQuery = {
  chamberMode: KyBillsBrowseChamberMode;
  chamberFilter: KyBillsBrowseChamberFilter;
  statusFilter: string;
  topicFilter: string;
  /** Exact match against `ky_bills.session`. Empty string = all sessions. */
  sessionFilter: string;
  followIds: string[];
  sortBy: KyBillSortKey;
  sortDir: 'asc' | 'desc';
  page: number;
  pageSize: number;
};

export type KyBillsBrowseResult = {
  bills: KYBill[];
  /**
   * Row count for this query. When `capped` is true, this is a lower bound
   * (BROWSE_COUNT_CAP) — actual matches may be higher; the UI renders it as "N+"
   * and load-more keeps working past the ceiling.
   */
  total: number;
  capped: boolean;
};

function createAnonClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return createClient(url, key);
}

function effectiveChamber(
  chamberMode: KyBillsBrowseChamberMode,
  chamberFilter: KyBillsBrowseChamberFilter,
): 'all' | 'house' | 'senate' | 'joint' {
  if (chamberMode === 'house' || chamberMode === 'senate') return chamberMode;
  return chamberFilter || 'all';
}

type BillQuery = {
  or: (filter: string) => BillQuery;
  contains: (column: string, value: string[]) => BillQuery;
  order: (column: string, opts: { ascending: boolean; nullsFirst?: boolean }) => BillQuery;
  limit: (n: number) => BillQuery;
  range: (from: number, to: number) => BillQuery;
  select: (columns: string, opts?: { count?: 'exact'; head?: boolean }) => BillQuery;
};

/** Cast helper: PostgrestFilterBuilder has `.eq`, but adding it to BillQuery causes deep type instantiation. */
function eqBillSession<T extends BillQuery>(query: T, session: string): T {
  return (query as unknown as { eq: (col: string, val: string) => T }).eq('session', session);
}

function applyChamberToQuery<T extends BillQuery>(
  query: T,
  chamber: 'all' | 'house' | 'senate' | 'joint',
): T {
  if (chamber === 'house') return query.or('chamber.eq.house,bill_number.ilike.H%') as T;
  if (chamber === 'senate') return query.or('chamber.eq.senate,bill_number.ilike.S%') as T;
  if (chamber === 'joint') {
    return query.or(
      'bill_number.ilike.HJR%,bill_number.ilike.HCR%,bill_number.ilike.SJR%,bill_number.ilike.SCR%',
    ) as T;
  }
  return query;
}

function needsInMemoryFiltering(query: KyBillsBrowseQuery): boolean {
  const nonDefaultSort = query.sortBy !== 'last_action_date' || query.sortDir !== 'desc';
  // House/Senate are fully SQL-expressible (chamber column OR bill_number prefix), so a
  // chamber chip can use the exact-count + SQL-pagination path. Only `joint` needs the
  // in-memory path because joint detection (isKyJointResolutionBill) is stricter than the
  // bill_number prefix match.
  return (
    nonDefaultSort ||
    (query.statusFilter !== '' && query.statusFilter !== 'all') ||
    query.followIds.length > 0 ||
    (query.chamberMode === 'all' && query.chamberFilter === 'joint')
  );
}

function filterBrowseRows(bills: KYBill[], query: KyBillsBrowseQuery): KYBill[] {
  const chamber = effectiveChamber(query.chamberMode, query.chamberFilter);
  return bills.filter((bill) => {
    if (query.chamberMode === 'all' && query.chamberFilter) {
      if (query.chamberFilter === 'joint') {
        if (!isKyJointResolutionBill(bill)) return false;
      } else if (effectiveBillChamber(bill) !== query.chamberFilter) {
        return false;
      }
    }
    if (!billMatchesBrowseStatusFilter(bill, query.statusFilter)) return false;
    if (query.topicFilter && !bill.topics?.includes(query.topicFilter)) return false;
    if (query.sessionFilter && bill.session !== query.sessionFilter) return false;
    if (query.followIds.length > 0 && !query.followIds.includes(bill.id)) return false;
    if (chamber !== 'all' && effectiveBillChamber(bill) !== chamber && query.chamberMode !== 'all') {
      return false;
    }
    return true;
  });
}

function sortBrowseRows(bills: KYBill[], query: KyBillsBrowseQuery): KYBill[] {
  const next = [...bills];
  next.sort((a, b) => {
    const c = compareKyBills(a, b, query.sortBy);
    return query.sortDir === 'asc' ? c : -c;
  });
  return next;
}

type PostgrestErrorLike = {
  message?: string | null;
  code?: string | null;
  details?: string | null;
  hint?: string | null;
};

/**
 * Supabase returns a plain PostgrestError object (`{message, code, details, hint}`), not an
 * `Error` instance. Throwing it raw surfaced in Sentry/Vercel as `Error: {"message":""}` with
 * no stack whenever the message was blank — e.g. a statement timeout (code 57014) or an aborted
 * request (TASKS.md ops finding #1). Converting it to a real `Error` here — the origin — gives
 * every failure a descriptive message, a stack, and the query context, and capturing it also
 * makes background ISR revalidation failures on the `ky-bills-browse` cache key diagnosable
 * rather than blending into Next's routine "revalidating cache with key…" log noise (finding #2).
 * The wrapped error is still thrown, so the page fails exactly as before — only now legibly.
 */
function throwBrowseQueryError(
  error: PostgrestErrorLike,
  query: KyBillsBrowseQuery,
  stage: 'chamber-scoped' | 'count' | 'rows',
): never {
  const context = [
    error?.message?.trim() || '(empty PostgREST message)',
    error?.code ? `code=${error.code}` : null,
    error?.details ? `details=${error.details}` : null,
    error?.hint ? `hint=${error.hint}` : null,
  ]
    .filter(Boolean)
    .join(' ');
  const wrapped = new Error(`ky_bills browse query failed [${stage}]: ${context}`, { cause: error });
  Sentry.captureException(wrapped, {
    tags: { route: 'bills/browse', stage, postgrest_code: error?.code ?? 'none' },
    extra: {
      chamberMode: query.chamberMode,
      chamberFilter: query.chamberFilter,
      statusFilter: query.statusFilter,
      topicFilter: query.topicFilter,
      sessionFilter: query.sessionFilter,
      sortBy: query.sortBy,
      sortDir: query.sortDir,
      page: query.page,
      pageSize: query.pageSize,
    },
  });
  throw wrapped;
}

async function fetchChamberScopedRows(
  supabase: SupabaseClient,
  query: KyBillsBrowseQuery,
  limit: number,
): Promise<{ rows: KYBill[]; capped: boolean }> {
  const chamber = effectiveChamber(query.chamberMode, query.chamberFilter);
  // A PostgREST builder is mutated by `.range()`, so build a fresh one per page.
  const buildQuery = () => {
    let q = supabase
      .from('ky_bills')
      .select(KY_BILL_BROWSE_SELECT)
      .order('session', { ascending: false })
      .order('last_action_date', { ascending: false, nullsFirst: false })
      // Tie-break on id so consecutive range pages neither skip nor repeat rows.
      .order('id', { ascending: true });
    q = applyChamberToQuery(q, chamber);
    if (query.topicFilter) {
      q = q.contains('topics', [query.topicFilter]);
    }
    if (query.sessionFilter) {
      q = eqBillSession(q, query.sessionFilter);
    }
    return q;
  };
  const rows: KYBill[] = [];
  // Sequential pages: a single session (the common case) needs two requests at most,
  // and a short page ends the loop without querying deeper offsets.
  for (let from = 0; from < limit; from += POSTGREST_MAX_ROWS) {
    const to = Math.min(limit, from + POSTGREST_MAX_ROWS) - 1;
    const { data, error } = await buildQuery().range(from, to);
    if (error) throwBrowseQueryError(error, query, 'chamber-scoped');
    const chunk = (data ?? []) as KYBill[];
    rows.push(...chunk);
    if (chunk.length < to - from + 1) break;
  }
  return { rows, capped: rows.length >= limit };
}

async function fetchKyBillsBrowsePageUncached(query: KyBillsBrowseQuery): Promise<KyBillsBrowseResult> {
  const supabase = createAnonClient();
  if (!supabase) return { bills: [], total: 0, capped: false };

  const page = Math.max(1, query.page);
  const pageSize = Math.min(100, Math.max(1, query.pageSize));

  if (needsInMemoryFiltering(query)) {
    const { rows, capped } = await fetchChamberScopedRows(supabase, query, IN_MEMORY_FILTER_CAP);
    const filtered = sortBrowseRows(filterBrowseRows(rows, query), query);
    const total = filtered.length;
    const start = (page - 1) * pageSize;
    return {
      bills: filtered.slice(start, start + pageSize),
      total,
      capped,
    };
  }

  const chamber = effectiveChamber(query.chamberMode, query.chamberFilter);
  // Only the truly unfiltered browse (no session, no topic) triggers the Seq Scan
  // over the whole ky_bills heap that timed out at ~4.2 s cold (TASKS.md defect 4).
  // Session- and topic-scoped counts are index-served and cheap, so keep them exact
  // — losing precision there would show "1,000+" for common filters (most
  // Regular Sessions carry 1,200–1,750 bills) when we can trivially count them.
  const canCountExactly = Boolean(query.sessionFilter) || Boolean(query.topicFilter);
  let countQ = canCountExactly
    ? supabase.from('ky_bills').select('id', { count: 'exact', head: true })
    : supabase.from('ky_bills').select('id').limit(BROWSE_COUNT_CAP + 1);
  countQ = applyChamberToQuery(countQ, chamber);
  if (query.topicFilter) {
    countQ = countQ.contains('topics', [query.topicFilter]);
  }
  if (query.sessionFilter) {
    countQ = eqBillSession(countQ, query.sessionFilter);
  }

  let rowQ = supabase
    .from('ky_bills')
    .select(KY_BILL_BROWSE_SELECT)
    .order('session', { ascending: false })
    .order('last_action_date', { ascending: false, nullsFirst: false });
  rowQ = applyChamberToQuery(rowQ, chamber);
  if (query.topicFilter) {
    rowQ = rowQ.contains('topics', [query.topicFilter]);
  }
  if (query.sessionFilter) {
    rowQ = eqBillSession(rowQ, query.sessionFilter);
  }

  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  const [countRes, rowRes] = await Promise.all([countQ, rowQ.range(from, to)]);
  if (countRes.error) throwBrowseQueryError(countRes.error, query, 'count');
  if (rowRes.error) throwBrowseQueryError(rowRes.error, query, 'rows');

  const bills = sortBrowseRows((rowRes.data ?? []) as KYBill[], query);
  if (canCountExactly) {
    return {
      bills,
      total: countRes.count ?? bills.length,
      capped: false,
    };
  }
  const countedIds = (countRes.data ?? []) as { id: string }[];
  // `>=`, not `>`: PostgREST's 1000-row max_rows truncates `.limit(CAP + 1)` to
  // exactly CAP rows, so `> CAP` never fired and the page read "1,000 bills".
  const capped = countedIds.length >= BROWSE_COUNT_CAP;
  const total = capped ? BROWSE_COUNT_CAP : countedIds.length;
  return {
    bills,
    total,
    capped,
  };
}

function getCachedKyBillsBrowsePage(query: KyBillsBrowseQuery): Promise<KyBillsBrowseResult> {
  return unstable_cache(
    () => fetchKyBillsBrowsePageUncached(query),
    [
      'ky-bills-browse',
      query.chamberMode,
      query.chamberFilter,
      query.statusFilter,
      query.topicFilter,
      query.sessionFilter,
      query.sortBy,
      query.sortDir,
      String(query.page),
      String(query.pageSize),
    ],
    { revalidate: BILLS_BROWSE_REVALIDATE_SECONDS },
  )();
}

export async function fetchKyBillsBrowsePage(query: KyBillsBrowseQuery): Promise<KyBillsBrowseResult> {
  if (needsInMemoryFiltering(query)) {
    return fetchKyBillsBrowsePageUncached(query);
  }
  return getCachedKyBillsBrowsePage(query);
}

/** Exact measure count (bills + resolutions) for the current/most-recent session — for the home card. */
export async function fetchKyCurrentSessionBillCount(): Promise<number> {
  return unstable_cache(
    async () => {
      const supabase = createAnonClient();
      if (!supabase) return 0;
      const session = getCivicDataSessionName();
      const { count, error } = await supabase
        .from('ky_bills')
        .select('id', { count: 'exact', head: true })
        .eq('session', session);
      if (error) return 0;
      return count ?? 0;
    },
    ['ky-current-session-bill-count'],
    { revalidate: BILLS_BROWSE_REVALIDATE_SECONDS },
  )();
}
