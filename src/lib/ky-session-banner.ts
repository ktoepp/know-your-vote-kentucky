import {
  getActiveSession,
  getInterimPeriod,
  getSessionPhase,
  getMostRecentStartedSession,
  type KYSessionPhase,
} from '@/lib/ky-sessions';
import { formatCivicDate } from '@/lib/civic-date';
import { frankfortTodayIso } from '@/lib/home-session-timing';

export type NextSessionCountdown = {
  /** e.g. "2027 Regular Session". */
  name: string;
  /** Convening day with weekday, e.g. "Tuesday, January 5, 2027". */
  startLabel: string;
  /** Whole days from today (Frankfort time) to the convening day; 1 = tomorrow. */
  daysUntil: number;
  /** Short countdown, e.g. "18 days away" or "Tomorrow". */
  countdownLabel: string;
};

export type SessionBannerModel = {
  /** Primary headline, e.g. "2026 Regular Session" or "2026 Interim". */
  sessionName: string;
  /** Date range under the headline. May be open-ended ("April 16, 2026 – TBD") in interim. */
  dateRange: string;
  /** Current legislative-cycle phase. */
  phase: KYSessionPhase | 'interim';
  /** Optional second-line context — e.g. interim-committee note, veto-recess explanation. */
  contextLine?: string;
  /** Show the standing "check LRC for posted meetings" tail link. */
  showLrcLink: boolean;
  /** Interim only, when the next regular session is on the calendar: when it convenes. */
  nextSession?: NextSessionCountdown;
};

function daysBetweenIso(fromIso: string, toIso: string): number {
  const ms = Date.parse(`${toIso}T12:00:00Z`) - Date.parse(`${fromIso}T12:00:00Z`);
  return Math.round(ms / 86_400_000);
}

function countdownLabel(days: number): string {
  if (days <= 1) return 'Tomorrow';
  return `${days} days away`;
}

function fmtDate(d: string): string {
  return formatCivicDate(d) ?? d;
}

/** Pure session banner copy for server or client render. */
export function getSessionBannerModel(asOf: Date = new Date()): SessionBannerModel {
  const active = getActiveSession(asOf);
  const phase = getSessionPhase(asOf);

  if (active) {
    const sessionName = active.name;
    const dateRange = `${fmtDate(active.start)} – ${fmtDate(active.end)}`;
    if (phase === 'veto_recess' && active.milestones?.vetoRecessStart && active.milestones.vetoRecessEnd) {
      return {
        sessionName,
        dateRange,
        phase,
        contextLine:
          `Veto recess: ${fmtDate(active.milestones.vetoRecessStart)} – ${fmtDate(active.milestones.vetoRecessEnd)}. ` +
          'The Governor has up to 10 days to act on enrolled bills before chambers reconvene to consider overrides.',
        showLrcLink: true,
      };
    }
    if (phase === 'final_days') {
      return {
        sessionName,
        dateRange,
        phase,
        contextLine: 'Final days: chambers reconvene to consider veto overrides before sine die adjournment.',
        showLrcLink: true,
      };
    }
    return {
      sessionName,
      dateRange,
      phase,
      showLrcLink: false,
    };
  }

  const interim = getInterimPeriod(asOf);
  if (interim) {
    const endLabel = interim.end ? fmtDate(interim.end) : 'next session convenes';
    const next = interim.nextSession;
    const daysUntil = next ? daysBetweenIso(frankfortTodayIso(asOf), next.start) : 0;
    return {
      sessionName: interim.name,
      dateRange: `${fmtDate(interim.start)} – ${endLabel}`,
      phase: 'interim',
      contextLine:
        'Between regular sessions. Interim joint committees meet to study issues and pre-file bills for the next session.',
      showLrcLink: true,
      ...(next && daysUntil >= 1
        ? {
            nextSession: {
              name: next.name,
              startLabel: formatCivicDate(next.start, { weekday: 'long' }) ?? next.start,
              daysUntil,
              countdownLabel: countdownLabel(daysUntil),
            },
          }
        : {}),
    };
  }

  // Fallback (no active session, no derivable interim) — show the most recent session label.
  const session = getMostRecentStartedSession(asOf);
  return {
    sessionName: session.name,
    dateRange: `${fmtDate(session.start)} – ${fmtDate(session.end)}`,
    phase: 'interim',
    showLrcLink: true,
  };
}
