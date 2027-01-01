import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MONITORED_SOURCES, evaluateSourceHealth, type SourceRow } from './source-health';
import { VERCEL_SYNC_CRON_MONITORS } from './sentry-sync-cron';

const vercel = JSON.parse(readFileSync('vercel.json', 'utf8')) as {
  crons: { path: string; schedule: string }[];
};

const vercelSyncs = new Map<string, string>();
for (const { path, schedule } of vercel.crons) {
  const source = new URL(path, 'https://example.test').searchParams.get('source');
  if (source) vercelSyncs.set(source, schedule);
}

test('source health and Sentry use the schedules in vercel.json', () => {
  assert.ok(vercelSyncs.size > 0);
  for (const [source, schedule] of vercelSyncs) {
    assert.equal(MONITORED_SOURCES[source]?.schedule, schedule, `source-health: ${source}`);
    assert.equal(VERCEL_SYNC_CRON_MONITORS[source]?.schedule.value, schedule, `Sentry: ${source}`);
  }
  for (const [source, expect] of Object.entries(MONITORED_SOURCES)) {
    if (expect.scheduler === 'Vercel cron') assert.ok(vercelSyncs.has(source), source);
  }
  for (const source of Object.keys(VERCEL_SYNC_CRON_MONITORS)) {
    assert.ok(vercelSyncs.has(source), source);
  }
});

test('the bills sync runs at least every 8 hours', () => {
  const hours = vercelSyncs.get('bills')!.split(' ')[1].split(',').map(Number);
  const gaps = hours.map((h, i) => (hours[(i + 1) % hours.length] - h + 24) % 24 || 24);
  assert.ok(Math.max(...gaps) <= 8, `gaps: ${gaps.join(', ')}`);
});

function billsBreach(lastSyncAt: string, now: string) {
  const row: SourceRow = {
    source_name: 'bills',
    status: 'success',
    last_sync_at: lastSyncAt,
    items_synced: 0,
    error_message: null,
  };
  return evaluateSourceHealth([row], new Date(now)).breaches.find((b) => b.source === 'bills');
}

test('the 14:00 health check tolerates one missed bills run and reports two', () => {
  assert.equal(billsBreach('2027-02-02T05:00:00Z', '2027-02-02T14:00:00Z'), undefined);
  assert.equal(billsBreach('2027-02-01T22:00:00Z', '2027-02-02T14:00:00Z')?.kind, 'stale');
});
