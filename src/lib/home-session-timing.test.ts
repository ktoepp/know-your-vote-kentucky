import { test } from 'node:test';
import assert from 'node:assert/strict';
import { frankfortTodayIso, isKySessionInProgress, shouldShowSeatsChangedCallout } from '@/lib/home-session-timing';

test('frankfortTodayIso uses Eastern time, not UTC', () => {
  // 03:00 UTC on Jan 5 is still Jan 4 in Frankfort.
  assert.equal(frankfortTodayIso(new Date('2027-01-05T03:00:00Z')), '2027-01-04');
});

test('seats callout shows before the 2027 session and hides from its first day', () => {
  assert.equal(shouldShowSeatsChangedCallout(new Date('2026-12-14T15:00:00Z')), true);
  assert.equal(shouldShowSeatsChangedCallout(new Date('2027-01-05T03:00:00Z')), true);
  assert.equal(shouldShowSeatsChangedCallout(new Date('2027-01-05T06:00:00Z')), false);
  assert.equal(shouldShowSeatsChangedCallout(new Date('2027-02-01T15:00:00Z')), false);
});

test('session-in-progress follows the 2027 Regular Session dates', () => {
  assert.equal(isKySessionInProgress(new Date('2026-12-14T15:00:00Z')), false);
  assert.equal(isKySessionInProgress(new Date('2027-01-05T15:00:00Z')), true);
  assert.equal(isKySessionInProgress(new Date('2027-03-30T15:00:00Z')), true);
  assert.equal(isKySessionInProgress(new Date('2027-03-31T15:00:00Z')), false);
});
