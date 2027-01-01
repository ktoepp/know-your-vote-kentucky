import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import type { KYBill } from '@/types/kentucky';
import {
  actionIndicatesResolutionAdopted,
  billMatchesBrowseStatusFilter,
  classifyKyBillBrowseBucket,
  effectiveKyBillDisplayStatus,
  isActivePendingBillStatus,
  type KyBillBrowseBucket,
} from './bill-display';

/** WS1-10: pins the status string → browse bucket step of the bill-status chain. */
const makeBill = (overrides: Partial<KYBill>): KYBill =>
  ({ bill_number: 'HB900', session: '2026 Regular Session', status: null, last_action: '', ...overrides }) as KYBill;

// Every status string `mapLegiScanBillStatus` can return.
const BUCKET_BY_STATUS: Array<[string, KyBillBrowseBucket]> = [
  ['Introduced', 'introduced'],
  ['Draft', 'introduced'],
  ['In Committee', 'in_committee'],
  ['Referred', 'in_committee'],
  ['Reported', 'in_committee'],
  ['Engrossed', 'passed_one_chamber'],
  ['Passed Chamber', 'passed_one_chamber'],
  ['Enrolled', 'passed'],
  ['Passed', 'passed'],
  ['Signed', 'signed'],
  ['Chaptered', 'signed'],
  ['Veto Override', 'signed'],
  ['Vetoed', 'vetoed'],
  ['Failed', 'other'],
  ['Failed in Committee', 'other'],
];

describe('classifyKyBillBrowseBucket', () => {
  for (const [status, bucket] of BUCKET_BY_STATUS) {
    test(`"${status}" is ${bucket}`, () => {
      assert.equal(classifyKyBillBrowseBucket(makeBill({ status })), bucket);
    });
  }

  test('a bill delivered to the governor counts as passed', () => {
    assert.equal(
      classifyKyBillBrowseBucket(makeBill({ status: 'Engrossed', last_action: 'delivered to the Governor' })),
      'passed',
    );
  });
});

describe('isActivePendingBillStatus', () => {
  test('only early-stage statuses are pending', () => {
    const pending = BUCKET_BY_STATUS.map(([s]) => s).filter(isActivePendingBillStatus);
    assert.deepEqual(pending, ['Introduced', 'Draft', 'In Committee', 'Referred', 'Reported']);
  });
});

describe('effectiveKyBillDisplayStatus', () => {
  const adopted = { status: 'Introduced', last_action: 'adopted 38-0' };

  test('a simple resolution adopted by roll call reads "Passed"', () => {
    assert.equal(effectiveKyBillDisplayStatus({ bill_number: 'SR900', ...adopted }), 'Passed');
    assert.equal(effectiveKyBillDisplayStatus({ bill_number: 'HR900', ...adopted }), 'Passed');
  });

  test('a pending simple resolution keeps its stored status', () => {
    assert.equal(
      effectiveKyBillDisplayStatus({ bill_number: 'SR900', status: 'Introduced', last_action: 'to Senate Floor' }),
      'Introduced',
    );
  });

  test('bills and concurrent resolutions are never corrected', () => {
    assert.equal(effectiveKyBillDisplayStatus({ bill_number: 'HB900', ...adopted }), 'Introduced');
    assert.equal(effectiveKyBillDisplayStatus({ bill_number: 'SCR900', ...adopted }), 'Introduced');
  });

  test('procedural uses of "adopted" and "passed" are not adoptions (SR231)', () => {
    for (const action of [
      'committee substitute adopted',
      'floor amendment (1) adopted 30-5',
      'passed over and retained in the Orders of the Day',
    ]) {
      assert.equal(actionIndicatesResolutionAdopted(action), false, action);
    }
  });
});

describe('billMatchesBrowseStatusFilter', () => {
  const asOf = new Date('2027-01-06T17:00:00Z');

  test('"all" matches every status', () => {
    for (const [status] of BUCKET_BY_STATUS) {
      assert.equal(billMatchesBrowseStatusFilter(makeBill({ status }), 'all', asOf), true);
    }
  });

  test('a bucket filter matches its own statuses only', () => {
    const matched = BUCKET_BY_STATUS.map(([s]) => s).filter((status) =>
      billMatchesBrowseStatusFilter(makeBill({ status }), 'signed', asOf),
    );
    assert.deepEqual(matched, ['Signed', 'Chaptered', 'Veto Override']);
  });
});
