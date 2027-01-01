import type { Metadata } from 'next';
import { buildMemberProfileMetadata, MemberProfileScreen } from '../member-profile-screen';

/** A member profile for a past session. Its canonical URL is the main profile. */
export const revalidate = 300;

/** Built on first visit, then cached (see the main profile page). */
export function generateStaticParams(): { session: string }[] {
  return [];
}

type PageProps = { params: Promise<{ slug: string; session: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  return buildMemberProfileMetadata((await params).slug);
}

export default async function MemberProfileSessionPage({ params }: PageProps) {
  const { slug, session } = await params;
  return <MemberProfileScreen slug={slug} sessionSegment={session} />;
}
