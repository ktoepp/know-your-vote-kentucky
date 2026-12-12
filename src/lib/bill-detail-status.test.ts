import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { deriveBillDetailStatus } from './bill-detail-status';

const h = (date: string, action: string, importance = 1) => ({ date, action, importance });

describe('deriveBillDetailStatus', () => {
  test('line-item veto reads as enacted, not vetoed (SB197 2026RS)', () => {
    const history = [
      h('2026-04-15', 'delivered to Governor', 0),
      h('2026-04-27', 'line items vetoed'),
      h('2026-04-27', 'delivered to Secretary of State (Acts Ch. 202)'),
    ];
    assert.equal(deriveBillDetailStatus('Chaptered', history), 'Chaptered');
  });

  test('full veto without override stays vetoed (SB70 2026RS)', () => {
    const history = [h('2026-04-15', '3rd reading, passed 97-1'), h('2026-04-23', 'Vetoed'), h('2026-04-23', 'delivered to Secretary of State')];
    assert.equal(deriveBillDetailStatus('Vetoed', history), 'Vetoed');
  });

  test('veto override anywhere in history wins (HB2 2026RS)', () => {
    const history = [h('2026-04-13', 'line items vetoed'), h('2026-04-14', 'vetoes overridden'), h('2026-04-14', 'delivered to Secretary of State (Acts Ch. 179)')];
    assert.equal(deriveBillDetailStatus('Veto Override', history), 'Veto Override');
  });

  test('signed by governor', () => {
    assert.equal(deriveBillDetailStatus('Signed', [h('2026-02-19', 'signed by Governor (Acts Ch. 1)')]), 'Signed by Governor');
  });

  test('procedural veto posting falls back to stored status', () => {
    assert.equal(
      deriveBillDetailStatus('Vetoed', [h('2026-04-14', "posted for passage for consideration of Governor's veto")]),
      'Vetoed',
    );
  });

  test('empty history returns stored status', () => {
    assert.equal(deriveBillDetailStatus('In Committee', []), 'In Committee');
  });
});
