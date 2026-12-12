'use client';

import NextLink from 'next/link';
import { usePathname } from 'next/navigation';
import { forwardRef, type ComponentProps } from 'react';

/**
 * Pages that download large assets of their own on load. On these, viewport prefetch of
 * every other route's RSC payload and chunks (about 250 KB on /members/map at 1280px,
 * measured 2026-12-12) competes with the page's own map library and boundary files,
 * which matters most on phones. Links still navigate normally; they just fetch on click.
 */
const NO_PREFETCH_PATH_PREFIXES = ['/members/map'] as const;

export function isNoPrefetchPath(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  return NO_PREFETCH_PATH_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/**
 * `next/link` that turns off viewport prefetch while the current page is one of the
 * heavy pages above. An explicit `prefetch` prop always wins. Client module, so Server
 * Components can pass it to MUI's `component` prop (see `ClientNextLink`).
 */
const RouteAwareLink = forwardRef<HTMLAnchorElement, ComponentProps<typeof NextLink>>(function RouteAwareLink(
  { prefetch, ...rest },
  ref,
) {
  const pathname = usePathname();
  return <NextLink ref={ref} prefetch={prefetch ?? (isNoPrefetchPath(pathname) ? false : undefined)} {...rest} />;
});

export default RouteAwareLink;
