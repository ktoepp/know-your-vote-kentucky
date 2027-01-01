import type { Metadata } from 'next';
import { buildMemberProfileMetadata, MemberProfileScreen } from './member-profile-screen';

export const revalidate = 300;

/**
 * Each profile is built on its first visit, then served from the CDN. Building all of them at
 * deploy time would send several hundred queries to the database on every preview and release.
 */
export function generateStaticParams(): { slug: string }[] {
  return [];
}

type PageProps = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  return buildMemberProfileMetadata((await params).slug);
}

export default async function MemberProfilePage({ params }: PageProps) {
  return <MemberProfileScreen slug={(await params).slug} />;
}
