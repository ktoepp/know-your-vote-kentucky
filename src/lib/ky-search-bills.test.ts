import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import type { SupabaseClient } from '@supabase/supabase-js';
import { fetchKyBillsMatchingSearch } from './ky-search-bills';

const SESSION = '2026 Regular Session';
const TIMEOUT = { code: '57014', message: 'canceling statement due to statement timeout' };
const bill = (id: string) => ({ id, bill_number: `HB${id}`, title: 'An act on firearms', session: SESSION, topics: [] });

type Result = { data: unknown[] | null; error: unknown };

/** Stub client: every query resolves through `respond`, keyed by RPC name or filtered column. */
function stubClient(respond: (leg: string) => Result): SupabaseClient {
  const query = (initial: string) => {
    let leg = initial;
    const builder: Record<string, unknown> = {
      then: (ok: (r: Result) => unknown, fail?: (e: unknown) => unknown) =>
        Promise.resolve(respond(leg)).then(ok, fail),
    };
    for (const m of ['select', 'order', 'limit', 'eq']) builder[m] = () => builder;
    for (const m of ['ilike', 'contains']) {
      builder[m] = (column: string) => {
        leg = column;
        return builder;
      };
    }
    builder.or = () => {
      leg = 'or';
      return builder;
    };
    return builder;
  };
  return { from: () => query('table'), rpc: (name: string) => query(name) } as unknown as SupabaseClient;
}

const ok = (...rows: unknown[]): Result => ({ data: rows, error: null });
const timedOut: Result = { data: null, error: TIMEOUT };

async function search(respond: (leg: string) => Result, q = 'firearms', filters = {}) {
  const failures: unknown[] = [];
  const rows = await fetchKyBillsMatchingSearch(stubClient(respond), q, 20, filters, (e) => failures.push(e));
  return { ids: rows.map((r) => r.id), failures };
}

describe('fetchKyBillsMatchingSearch when a query times out', () => {
  test('returns full-text matches and reports them as partial', async () => {
    const r = await search((leg) => (leg === 'ky_bills_plain_search' ? ok(bill('1')) : leg === 'legiscan_subjects_search' ? timedOut : ok()));
    assert.deepEqual(r.ids, ['1']);
    assert.deepEqual(r.failures, [TIMEOUT]);
  });

  test('a full-text timeout is also reported as partial', async () => {
    const r = await search((leg) => (leg === 'ky_bills_plain_search' ? timedOut : leg === 'title' ? ok(bill('2')) : ok()));
    assert.deepEqual(r.ids, ['2']);
    assert.equal(r.failures.length, 1);
  });

  test('throws instead of claiming no results when nothing was found', async () => {
    await assert.rejects(search((leg) => (leg === 'ky_bills_plain_search' ? timedOut : ok())), (e) => e === TIMEOUT);
  });

  test('throws when filters remove every row that was found', async () => {
    await assert.rejects(
      search((leg) => (leg === 'ky_bills_plain_search' ? ok(bill('1')) : leg === 'title' ? timedOut : ok()), 'firearms', { session: '2025 Regular Session' }),
      (e) => e === TIMEOUT,
    );
  });

  test('throws when every query fails', async () => {
    await assert.rejects(search(() => timedOut), (e) => e === TIMEOUT);
  });

  test('a bill-number search still throws on failure', async () => {
    await assert.rejects(search(() => timedOut, '23'), (e) => e === TIMEOUT);
  });
});

describe('fetchKyBillsMatchingSearch when every query succeeds', () => {
  test('is not reported as partial, and an empty result stays empty', async () => {
    assert.deepEqual(await search((leg) => (leg === 'title' ? ok(bill('3')) : ok())), { ids: ['3'], failures: [] });
    assert.deepEqual(await search(() => ok()), { ids: [], failures: [] });
  });
});
