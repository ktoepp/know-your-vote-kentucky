import type { Metadata } from 'next';
import { notFound, permanentRedirect, redirect } from 'next/navigation';
import { getMemberProfilePageContext } from '@/lib/member-profile';
import { getCivicDataSessionName } from '@/lib/ky-sessions';
import { fetchSponsoredBillsForLegislator } from '@/lib/member-profile-data';
import { getMemberSessions, getMemberVoteRecord, shortenPageCache } from '@/lib/member-profile-cache';
import { fetchCommitteeAssignmentsForLegislator } from '@/lib/ky-member-committees';
import { fetchKyCommittees } from '@/lib/ky-committee-data';
import { MemberProfileView } from '@/components/members/MemberProfileView';
import { kyMemberTitleShort, memberCanonicalSlug, memberProfilePath } from '@/lib/ky-member-utils';
import { formatKyLegislatorDistrict, formatPartyLabel } from '@/lib/bill-display';
import { parseKyDistrictNumber } from '@/lib/ky-district-geo';
import { JsonLd } from '@/components/seo/JsonLd';
import { buildLegislatorJsonLd, buildBreadcrumbJsonLd } from '@/lib/structured-data';
import { buildPageMetadata } from '@/lib/seo';
import { memberSessionFromSegment } from '@/lib/member-session-path';

export async function buildMemberProfileMetadata(slug: string): Promise<Metadata> {
  const ctx = await getMemberProfilePageContext(slug);
  const leg = ctx?.leg;
  if (!leg) {
    return { title: 'Member not found' };
  }
  // Titles carry the role + district phrasing people search ("{name} kentucky senator");
  // chamber nouns come from the chamber (role_title can hold leadership titles).
  const isChamberMember = leg.chamber === 'house' || leg.chamber === 'senate';
  const districtNum = parseKyDistrictNumber(leg.district);
  const districtLabel = formatKyLegislatorDistrict(leg);
  const role = kyMemberTitleShort(leg);
  let title: string;
  let description: string;
  if (isChamberMember) {
    const roleNoun = leg.chamber === 'house' ? 'Representative' : 'Senator';
    title = `${leg.name}: Kentucky State ${roleNoun}${districtNum ? `, District ${districtNum}` : ''}`;
    const party = formatPartyLabel(leg.party);
    description = `${leg.name}${party ? ` (${party})` : ''}${districtLabel ? `, ${districtLabel}` : ''}, Kentucky General Assembly. Committee assignments, sponsored bills, contact information, and voting record.`;
  } else {
    title = `${leg.name}: ${role}, Kentucky`;
    description = `${leg.name}, ${role}, Commonwealth of Kentucky. Contact information and official links.`;
  }
  // Canonicalize alias slugs (legacy name variants, pre-042 URLs) to the member's stored slug.
  const canonicalPath = memberProfilePath(leg);
  return buildPageMetadata({ title, description, path: canonicalPath, ogType: 'profile' });
}

/**
 * Member profile for one session. `sessionSegment` is the `/members/{slug}/{session}` segment;
 * without it the page shows the newest session. Must not read the query string, cookies or
 * headers, or Next.js stops caching the page.
 */
export async function MemberProfileScreen({ slug, sessionSegment }: { slug: string; sessionSegment?: string }) {
  const ctx = await getMemberProfilePageContext(slug);
  if (!ctx) notFound();
  const { leg, roster } = ctx;

  // Alias slugs (legacy name variants, UUIDs, pre-042 URLs) 308 to the stored
  // canonical slug so search engines consolidate on one URL per member — mirrors
  // the bill page's slug redirect. Alias resolution above stays intact.
  const path = memberProfilePath(leg);
  if (decodeURIComponent(slug) !== memberCanonicalSlug(leg)) {
    permanentRedirect(sessionSegment ? `${path}/${sessionSegment}` : path);
  }

  let incomplete = false;
  const onIncomplete = () => {
    incomplete = true;
  };
  const sessionOptions = [...(await getMemberSessions(leg, onIncomplete))];
  const newestSession = sessionOptions[0] ?? getCivicDataSessionName();
  let sessionName = newestSession;
  if (sessionSegment) {
    const requested = memberSessionFromSegment(sessionSegment);
    if (!requested) notFound();
    // A session the member has no activity in, or the newest one, belongs on the main profile.
    // After a failed read the list is not reliable, so show the session that was asked for.
    if (requested === newestSession || (!incomplete && !sessionOptions.includes(requested))) redirect(path);
    sessionName = requested;
    if (!sessionOptions.includes(requested)) sessionOptions.push(requested);
  }
  const committees = await fetchKyCommittees();
  const [sponsoredBills, voteRecord, committeeAssignments] = await Promise.all([
    fetchSponsoredBillsForLegislator(leg, { sessionName, limit: 30 }, onIncomplete),
    getMemberVoteRecord(leg, { sessionName, maxRows: 200, recentLimit: 8 }, onIncomplete),
    fetchCommitteeAssignmentsForLegislator(leg, committees),
  ]);
  if (incomplete || committees.length === 0) await shortenPageCache();
  return (
    <>
      <JsonLd
        data={[
          buildLegislatorJsonLd(leg, path),
          buildBreadcrumbJsonLd([
            { name: 'Home', path: '/' },
            { name: 'Members', path: '/members' },
            { name: leg.name, path },
          ]),
        ]}
      />
      <MemberProfileView
        leg={leg}
        legislatorRoster={roster}
        sessionName={sessionName}
        sessionOptions={sessionOptions}
        sponsoredBills={sponsoredBills}
        voteRecord={voteRecord}
        committeeAssignments={committeeAssignments}
      />
    </>
  );
}
