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
 * Cached reads for member profiles. The page reads `?session=`, so it renders on every request;
 * without this, each view (mostly crawlers) repeats the two heaviest queries on the site and
 * slows everything else in the database, including search.
 */
const MEMBER_PROFILE_REVALIDATE_SECONDS = 3600;

export function getMemberSessions(leg: KYLegislator): Promise<string[]> {
  return cacheCompleteOnly(
    (onIncomplete) => fetchMemberSessionsForLegislator(leg, onIncomplete),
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
): Promise<MemberVoteRecord> {
  return cacheCompleteOnly(
    (onIncomplete) => fetchMemberVoteRecord(leg, options, onIncomplete),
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
