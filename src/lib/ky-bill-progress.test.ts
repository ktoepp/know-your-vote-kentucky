import { afterEach, beforeEach, describe, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import type { KYBill } from '@/types/kentucky';
import { classifyKyBillBrowseBucket } from './bill-display';
import { billProgressKind, getBillProgress, type BillTerminalState } from './ky-bill-progress';
import { mapLegiScanBillStatus } from './map-legiscan-bill-status';

/**
 * WS1-10: pins the progress meter, including the 2027 session rollover. `getBillProgress` reads
 * the clock through `sessionHasEnded`, so every test sets the clock and none uses the real date.
 */
const makeBill = (overrides: Partial<KYBill>): KYBill =>
  ({
    bill_number: 'HB900',
    chamber: 'house',
    session: '2026 Regular Session',
    status: 'Introduced',
    last_action: '',
    ...overrides,
  }) as KYBill;

const setToday = (isoDate: string) => mock.timers.setTime(Date.parse(`${isoDate}T17:00:00Z`));

beforeEach(() => mock.timers.enable({ apis: ['Date'] }));
afterEach(() => mock.timers.reset());

describe('billProgressKind', () => {
  const cases = {
    HB1: 'bill',
    SB1: 'bill',
    HJR1: 'bill',
    SJR1: 'bill',
    HCR1: 'concurrent_resolution',
    SCR1: 'concurrent_resolution',
    HR1: 'simple_resolution',
    SR1: 'simple_resolution',
  } as const;
  for (const [number, kind] of Object.entries(cases)) {
    test(`${number} is a ${kind}`, () => assert.equal(billProgressKind(number), kind));
  }
});

describe('getBillProgress: a House bill during its session', () => {
  const cases: Array<[status: string, reachedIndex: number, terminal: BillTerminalState]> = [
    ['Introduced', 0, null],
    ['In Committee', 0, null],
    ['Engrossed', 1, null],
    ['Passed Chamber', 1, null],
    ['Enrolled', 2, null],
    ['Passed', 2, null],
    ['Signed', 3, null],
    ['Chaptered', 3, null],
    ['Veto Override', 3, null],
    ['Vetoed', 2, 'vetoed'],
    ['Failed', 0, 'failed'],
    ['Failed in Committee', 0, 'failed'],
  ];
  for (const [status, reachedIndex, terminal] of cases) {
    test(`"${status}" reaches stage ${reachedIndex}${terminal ? ` and is ${terminal}` : ''}`, () => {
      setToday('2026-02-01');
      const p = getBillProgress(makeBill({ status }));
      assert.equal(p.reachedIndex, reachedIndex);
      assert.equal(p.terminal, terminal);
      assert.equal(p.statusLabel, status);
    });
  }

  test('stages name the origin chamber first', () => {
    setToday('2026-02-01');
    const labels = (chamber: 'house' | 'senate', bill_number: string) =>
      getBillProgress(makeBill({ chamber, bill_number })).stages.map((s) => s.label);
    assert.deepEqual(labels('house', 'HB900'), ['Introduced', 'Passed House', 'Passed Senate', 'Became law']);
    assert.deepEqual(labels('senate', 'SB900'), ['Introduced', 'Passed Senate', 'Passed House', 'Became law']);
  });
});

describe('getBillProgress: session rollover', () => {
  const pendingIn = (session: string) => getBillProgress(makeBill({ session, status: 'In Committee' }));

  test('a pending 2026 bill is adjourned after sine die', () => {
    setToday('2026-10-06');
    const p = pendingIn('2026 Regular Session');
    assert.equal(p.terminal, 'adjourned');
    assert.equal(p.statusLabel, 'Adjourned Sine Die');
  });

  test('a pending 2027 bill is active on 2027-01-06', () => {
    setToday('2027-01-06');
    const p = pendingIn('2027 Regular Session');
    assert.equal(p.terminal, null);
    assert.equal(p.statusLabel, 'In Committee');
  });

  test('a pending 2026 bill stays adjourned once the 2027 session convenes', () => {
    setToday('2027-01-06');
    assert.equal(pendingIn('2026 Regular Session').terminal, 'adjourned');
  });

  test('a pending 2027 bill is active during the veto recess', () => {
    setToday('2027-03-20');
    assert.equal(pendingIn('2027 Regular Session').terminal, null);
  });

  test('a pending 2027 bill is adjourned on 2027-04-01', () => {
    setToday('2027-04-01');
    const p = pendingIn('2027 Regular Session');
    assert.equal(p.terminal, 'adjourned');
    assert.equal(p.statusLabel, 'Adjourned Sine Die');
  });

  test('a bill that became law is unaffected by adjournment', () => {
    setToday('2027-04-01');
    const p = getBillProgress(makeBill({ session: '2027 Regular Session', status: 'Chaptered' }));
    assert.equal(p.terminal, null);
    assert.equal(p.reachedIndex, 3);
  });
});

describe('getBillProgress: resolutions', () => {
  test('a concurrent resolution has three stages and ends at both chambers', () => {
    setToday('2026-02-01');
    const p = getBillProgress(makeBill({ bill_number: 'HCR900', status: 'Enrolled' }));
    assert.equal(p.stages.length, 3);
    assert.equal(p.reachedIndex, 2);
  });

  test('a simple resolution has two stages and ends at adoption', () => {
    setToday('2026-02-01');
    const p = getBillProgress(
      makeBill({ bill_number: 'SR900', chamber: 'senate', last_action: 'adopted 38-0' }),
    );
    assert.equal(p.stages.length, 2);
    assert.equal(p.reachedIndex, 1);
    assert.equal(p.statusLabel, 'Passed');
  });

  test('procedural "passed over" and "substitute adopted" text is not adoption (SR231)', () => {
    setToday('2026-02-01');
    for (const last_action of ['passed over and retained in the Orders of the Day', 'committee substitute adopted']) {
      const p = getBillProgress(makeBill({ bill_number: 'SR900', chamber: 'senate', last_action }));
      assert.equal(p.reachedIndex, 0, last_action);
    }
  });
});

describe('LegiScan code → status → bucket → progress meter', () => {
  const expected: Record<number, [reachedIndex: number, terminal: BillTerminalState]> = {
    1: [0, null], // Introduced
    2: [1, null], // Engrossed
    3: [2, null], // Enrolled
    4: [2, null], // Passed
    5: [2, 'vetoed'], // Vetoed
    6: [0, 'failed'], // Failed
    7: [3, null], // Veto Override
    8: [3, null], // Chaptered
    9: [0, null], // Referred
    10: [0, null], // Reported
    11: [0, 'failed'], // Failed in Committee
    12: [0, null], // Draft
  };
  for (const [code, [reachedIndex, terminal]] of Object.entries(expected)) {
    test(`code ${code}`, () => {
      setToday('2026-02-01');
      const bill = makeBill({ status: mapLegiScanBillStatus(Number(code), '') });
      const p = getBillProgress(bill);
      assert.equal(p.reachedIndex, reachedIndex);
      assert.equal(p.terminal, terminal);
      assert.equal(p.terminal === 'vetoed', classifyKyBillBrowseBucket(bill) === 'vetoed');
    });
  }
});
