import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import type { KYBill } from '@/types/kentucky';
import { billMatchesBrowseStatusFilter, billStatusChipLabel } from './bill-display';

const bill = (status: string, session: string | null): KYBill =>
  ({ status, session, last_action: '' }) as unknown as KYBill;

// During the 2027 session: 2026 RS has adjourned sine die, 2027 RS has not.
const DURING_2027 = new Date('2027-02-01T12:00:00Z');

describe('billMatchesBrowseStatusFilter: pending bills from ended sessions', () => {
  test('a 2026 bill left in committee is not "In committee" once the session ended', () => {
    assert.equal(billMatchesBrowseStatusFilter(bill('In Committee', '2026 Regular Session'), 'in_committee', DURING_2027), false);
  });

  test('a 2026 bill left at Introduced is not "Introduced" once the session ended', () => {
    assert.equal(billMatchesBrowseStatusFilter(bill('Introduced', '2026 Regular Session'), 'introduced', DURING_2027), false);
  });

  test('a 2027 bill in committee during the 2027 session still matches', () => {
    assert.equal(billMatchesBrowseStatusFilter(bill('In Committee', '2027 Regular Session'), 'in_committee', DURING_2027), true);
  });

  test('an unknown session is never treated as ended', () => {
    assert.equal(billMatchesBrowseStatusFilter(bill('In Committee', 'Unknown Session'), 'in_committee', DURING_2027), true);
  });

  test('a finished 2026 bill keeps its own filter', () => {
    assert.equal(billMatchesBrowseStatusFilter(bill('Chaptered', '2026 Regular Session'), 'signed', DURING_2027), true);
  });

  test('"All" still includes bills that died at sine die', () => {
    assert.equal(billMatchesBrowseStatusFilter(bill('In Committee', '2026 Regular Session'), 'all', DURING_2027), true);
  });
});

describe('billStatusChipLabel', () => {
  test('"Chaptered" reads as "Became Law"', () => {
    assert.equal(billStatusChipLabel('Chaptered'), 'Became Law');
  });

  test('other statuses are unchanged', () => {
    assert.equal(billStatusChipLabel('Signed'), 'Signed by Governor');
    assert.equal(billStatusChipLabel('veto override'), 'Veto Override');
    assert.equal(billStatusChipLabel('In Committee'), 'In Committee');
  });
});
