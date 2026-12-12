/**
 * Who voted how on one roll call (WS6-18). Pure grouping plus one server
 * fetch helper; the route at /api/votes/[id]/members wires them together.
 *
 * `ky_votes.roll_call` elements are `{ legislator_id: String(people_id), vote }`
 * (see the votes sync in ky-sync-pipeline.ts). Members are matched to
 * `ky_legislators.legiscan_id`, inactive members included.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import type { KYLegislator } from '@/types/kentucky';
import { bucketLegiscanVoteText, type VoteBucket } from '@/lib/legiscan-vote-tally';
import {
  kyLegislatorAvatarInitials,
  memberProfilePath,
  normalizeLegislatorPhotoUrl,
} from '@/lib/ky-member-utils';
import { formatPartyLetterAbbrev } from '@/lib/bill-display';
import { parseKyDistrictNumber } from '@/lib/ky-district-geo';

export interface RollCallEntry {
  legislator_id: string;
  vote: string | null;
}

export type RollCallLegislator = Pick<
  KYLegislator,
  'id' | 'legiscan_id' | 'name' | 'last_name' | 'chamber' | 'district' | 'party'
> & {
  profile_slug?: string | null;
  first_name?: string | null;
  photo_url?: string | null;
  legiscan_image_url?: string | null;
};

export interface RollCallMember {
  legiscan_people_id: number | null;
  /** null when the LegiScan person is not in ky_legislators. */
  name: string | null;
  kyvky_path: string | null;
  chamber: 'house' | 'senate' | null;
  /** Bare district number ("54" from "HD-054"). */
  district: string | null;
  /** Official affiliation as a letter ("R", "D", ...), or null when unknown. */
  party_letter: string | null;
  /** Portrait (photo_url, else LegiScan image), or null. */
  photo_url: string | null;
  /** Avatar fallback initials. */
  initials: string | null;
}

export type RollCallGroups = Record<VoteBucket, RollCallMember[]>;

export const ROLL_CALL_GROUP_ORDER: readonly VoteBucket[] = ['yea', 'nay', 'nv', 'absent', 'unknown'];

/** Accepts the raw JSONB value and keeps only well-formed entries. */
export function parseRollCall(raw: unknown): RollCallEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: RollCallEntry[] = [];
  for (const r of raw) {
    if (!r || typeof r !== 'object') continue;
    const id = (r as { legislator_id?: unknown }).legislator_id;
    if (id == null || String(id).trim() === '') continue;
    const vote = (r as { vote?: unknown }).vote;
    out.push({ legislator_id: String(id).trim(), vote: typeof vote === 'string' ? vote : null });
  }
  return out;
}

function sortKey(m: RollCallMember, leg: RollCallLegislator | undefined): string {
  const last = (leg?.last_name || '').trim() || (m.name || '').trim().split(/\s+/).pop() || '';
  return `${last.toLowerCase()}|${(m.name || '').toLowerCase()}`;
}

/**
 * Bucket each entry with `bucketLegiscanVoteText`, sort each bucket by last
 * name only (never by party), and put unmatched members last.
 */
export function groupRollCall(
  rollCall: readonly RollCallEntry[],
  legislatorsByPeopleId: ReadonlyMap<string, RollCallLegislator>,
): RollCallGroups {
  const tmp: Record<VoteBucket, Array<{ m: RollCallMember; key: string }>> = {
    yea: [],
    nay: [],
    nv: [],
    absent: [],
    unknown: [],
  };
  for (const entry of rollCall) {
    const leg = legislatorsByPeopleId.get(entry.legislator_id);
    const pid = Number(entry.legislator_id);
    const m: RollCallMember = {
      legiscan_people_id: Number.isFinite(pid) ? pid : null,
      name: leg?.name?.trim() || null,
      kyvky_path: leg ? memberProfilePath(leg) : null,
      chamber: leg?.chamber ?? null,
      district: parseKyDistrictNumber(leg?.district) ?? leg?.district ?? null,
      party_letter: formatPartyLetterAbbrev(leg?.party) || null,
      photo_url: leg ? normalizeLegislatorPhotoUrl(leg.photo_url || leg.legiscan_image_url) : null,
      initials: leg
        ? kyLegislatorAvatarInitials({ name: leg.name, first_name: leg.first_name ?? null, last_name: leg.last_name })
        : null,
    };
    tmp[bucketLegiscanVoteText(entry.vote)].push({ m, key: sortKey(m, leg) });
  }
  const groups = {} as RollCallGroups;
  for (const b of ROLL_CALL_GROUP_ORDER) {
    groups[b] = tmp[b]
      .sort((a, z) => {
        const au = a.m.name == null ? 1 : 0;
        const zu = z.m.name == null ? 1 : 0;
        if (au !== zu) return au - zu;
        if (au === 1) return (a.m.legiscan_people_id ?? 0) - (z.m.legiscan_people_id ?? 0);
        return a.key.localeCompare(z.key);
      })
      .map((x) => x.m);
  }
  return groups;
}

/** One query against ky_legislators, inactive members included. */
export async function fetchLegislatorsByPeopleIds(
  supabase: SupabaseClient,
  peopleIds: readonly string[],
): Promise<Map<string, RollCallLegislator>> {
  const ids = [...new Set(peopleIds.map(Number).filter((n) => Number.isFinite(n)))];
  const map = new Map<string, RollCallLegislator>();
  if (ids.length === 0) return map;
  const { data, error } = await supabase
    .from('ky_legislators')
    .select(
      'id, legiscan_id, name, first_name, last_name, profile_slug, chamber, district, party, photo_url, legiscan_image_url',
    )
    .in('legiscan_id', ids);
  if (error || !data) return map;
  for (const row of data as RollCallLegislator[]) {
    if (row.legiscan_id == null) continue;
    const key = String(row.legiscan_id);
    if (!map.has(key)) map.set(key, row);
  }
  return map;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}
