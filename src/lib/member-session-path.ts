import { kySessionFromSlug, kySessionSlug } from '@/lib/ky-bill-slug';

/**
 * Session URLs for member profiles. `/members/{slug}` always shows the newest session and is
 * cached; other sessions live at `/members/{slug}/2025rs`. They used to be `?session=`, but a
 * page that reads the query string cannot be cached (docs/system-design.md, P3 and C2).
 */
export function memberSessionPath(profilePath: string, session: string, newestSession: string): string {
  const slug = session === newestSession ? null : kySessionSlug(session);
  return slug ? `${profilePath}/${slug}` : profilePath;
}

/**
 * Where an old `/members/{slug}?session=…` link now lives, or null when the URL is not one.
 * Unrecognized session values go to the profile itself, as they did before.
 */
export function legacyMemberSessionRedirect(pathname: string, session: string | null): string | null {
  if (session == null || !/^\/members\/[^/]+$/.test(pathname) || pathname === '/members/map') return null;
  const slug = kySessionSlug(session);
  return slug ? `${pathname}/${slug}` : pathname;
}

/** Session label for a `/members/{slug}/{session}` segment; null when it isn't one. */
export const memberSessionFromSegment = kySessionFromSlug;
