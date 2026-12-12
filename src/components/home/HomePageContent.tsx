import { Box, Container } from '@mui/material';
import type { KYBill, KYLegislatorRoster } from '@/types/kentucky';
import { HomeBillCarousel } from '@/components/home/HomeBillCarousel';
import { HomeSearchSection } from '@/components/home/HomeSearchSection';
import { HomeSeatsChangedCallout } from '@/components/home/HomeSeatsChangedCallout';
import { LandingFeatures } from '@/components/home/LandingFeatures';
import { LandingMapSection } from '@/components/home/LandingMapSection';
import { LandingTopics } from '@/components/home/LandingTopics';
import { isKySessionInProgress } from '@/lib/home-session-timing';

/**
 * Server shell for `/`. The auth-branching hero is a tiny client island passed
 * in as `authHero`; the rest of the tree stays server-rendered so the initial
 * hydration wave only carries the pieces that actually need it (features cards
 * + map section, each hydrating on their own timer).
 */
export function HomePageContent({
  currentSessionBillCount,
  authHero,
  trendingBills,
  latestActionBills,
  legislators,
}: {
  currentSessionBillCount?: number;
  authHero: React.ReactNode;
  trendingBills?: KYBill[];
  latestActionBills?: KYBill[];
  legislators?: KYLegislatorRoster[];
}) {
  const trending =
    trendingBills && trendingBills.length > 0 ? (
      <HomeBillCarousel
        title="Most viewed bills"
        bills={trendingBills}
        legislators={legislators ?? []}
        kind="trending"
      />
    ) : null;
  const latest =
    latestActionBills && latestActionBills.length > 0 ? (
      <HomeBillCarousel
        title="Recent legislative action"
        bills={latestActionBills}
        legislators={legislators ?? []}
        kind="action"
      />
    ) : null;
  // During a session, what moved this week matters more than what was popular.
  const inSession = isKySessionInProgress();

  // Order follows PostHog engagement (Sep-Dec 2026): the district lookup is the most
  // used feature, then bill pages. `data-attr` names each section so autocapture
  // shows which one a click came from.
  return (
    <>
      {authHero}
      <Container maxWidth="lg">
        <HomeSeatsChangedCallout />
        <Box data-attr="home-section-map">
          <LandingMapSection />
        </Box>
        <Box data-attr="home-section-features">
          <LandingFeatures currentSessionBillCount={currentSessionBillCount} />
        </Box>
        <Box data-attr="home-section-bills">
          {inSession ? latest : trending}
          {inSession ? trending : latest}
        </Box>
        <Box data-attr="home-section-search">
          <HomeSearchSection />
        </Box>
        <Box data-attr="home-section-topics">
          <LandingTopics />
        </Box>
      </Container>
    </>
  );
}
