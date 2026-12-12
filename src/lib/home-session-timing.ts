import { KY_SESSIONS } from '@/lib/ky-sessions';

/** Today's date (YYYY-MM-DD) in Frankfort's time zone. */
export function frankfortTodayIso(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/New_York',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/** True while any Kentucky session is between its start and end dates, inclusive. */
export function isKySessionInProgress(now: Date = new Date()): boolean {
  const today = frankfortTodayIso(now);
  return KY_SESSIONS.some((s) => s.start <= today && today <= s.end);
}

export const SEATS_CALLOUT_SESSION = KY_SESSIONS.find((s) => s.name === '2027 Regular Session');

/**
 * The home page's 2026 seats-changed callout runs until the 2027 Regular Session
 * convenes, when the newly elected members are seated. Delete the callout after that.
 */
export function shouldShowSeatsChangedCallout(now: Date = new Date()): boolean {
  if (!SEATS_CALLOUT_SESSION) return false;
  return frankfortTodayIso(now) < SEATS_CALLOUT_SESSION.start;
}
