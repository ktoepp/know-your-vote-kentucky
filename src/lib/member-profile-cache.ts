import { unstable_cache } from 'next/cache';
import type { KYLegislator } from '@/types/kentucky';
import {
  fetchMemberSessionsForLegislator,
  fetchMemberVoteRecord,
  type MemberVoteRecord,
} from '@/lib/member-profile-data';
import { cacheCompleteOnly } from '@/lib/cache-complete-only';
import { getCivicDataSessionName } from '@/lib/ky-sessions';

/**
 * Cached reads for member profiles. Pages are cached for 5 minutes; these hold the two heaviest
 * queries on the site for an hour, so a page refresh does not repeat them.
 */
const MEMBER_PROFILE_REVALIDATE_SECONDS = 3600;

/** How long a page built from a failed read may stay cached. */
const INCOMPLETE_PAGE_REVALIDATE_SECONDS = 15;

/**
 * Shorten this page's cache life. Next.js revalidates a page at the shortest interval of any
 * cached read it makes, so one short-lived read is enough. Call it when a read failed: a
 * timeout must not show "no sponsored bills" to everyone for 5 minutes.
 */
export async function shortenPageCache(): Promise<void> {
  await unstable_cache(async () => true, ['ky-member-page-incomplete'], {
    revalidate: INCOMPLETE_PAGE_REVALIDATE_SECONDS,
  })();
}

export function getMemberSessions(leg: KYLegislator, onIncomplete?: () => void): Promise<string[]> {
  return cacheCompleteOnly(
    (incomplete) =>
      fetchMemberSessionsForLegislator(leg, () => {
        incomplete();
        onIncomplete?.();
      }),
    (read) =>
      unstable_cache(
        read,
        ['ky-member-sessions', leg.id, String(leg.legiscan_id ?? ''), getCivicDataSessionName()],
        { revalidate: MEMBER_PROFILE_REVALIDATE_SECONDS },
      )(),
  );
}

export function getMemberVoteRecord(
  leg: KYLegislator,
  options: { sessionName: string; maxRows: number; recentLimit: number },
  onIncomplete?: () => void,
): Promise<MemberVoteRecord> {
  return cacheCompleteOnly(
    (incomplete) =>
      fetchMemberVoteRecord(leg, options, () => {
        incomplete();
        onIncomplete?.();
      }),
    (read) =>
      unstable_cache(
        read,
        [
          'ky-member-vote-record',
          leg.id,
          String(leg.legiscan_id ?? ''),
          options.sessionName,
          String(options.maxRows),
          String(options.recentLimit),
        ],
        { revalidate: MEMBER_PROFILE_REVALIDATE_SECONDS },
      )(),
  );
}
