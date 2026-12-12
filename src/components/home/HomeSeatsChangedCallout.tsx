import NextLink from '@/components/ClientNextLink';
import { Box, Link as MuiLink, Typography } from '@mui/material';
import { KY_2026_SEAT_CHANGES } from '@/lib/ky-2026-election-seat-changes';
import { SEATS_CALLOUT_SESSION as NEXT_SESSION, shouldShowSeatsChangedCallout } from '@/lib/home-session-timing';
import { formatCivicDate } from '@/lib/civic-date';

const GUIDE_PATH = '/guides/kentucky-legislative-seats-changed-party-2026';

/**
 * Temporary home-page pointer to the 2026 seats guide. It hides itself when the 2027
 * Regular Session convenes (the home page revalidates every 60 seconds), so retiring it
 * needs no deploy; delete this component after that date.
 */
export function HomeSeatsChangedCallout({ now }: { now?: Date } = {}) {
  if (!NEXT_SESSION || !shouldShowSeatsChangedCallout(now)) return null;
  const changed = KY_2026_SEAT_CHANGES.length;
  return (
    <Box
      component="section"
      aria-labelledby="home-seats-changed-heading"
      data-attr="home-section-seats-changed"
      sx={{
        border: '1px solid',
        borderColor: 'divider',
        borderRadius: 3,
        bgcolor: 'background.paper',
        px: { xs: 2.5, sm: 3 },
        py: { xs: 2, sm: 2.5 },
        mt: { xs: 4, md: 6 },
        mb: { xs: 4, md: 6 },
        display: 'flex',
        flexDirection: { xs: 'column', sm: 'row' },
        alignItems: { xs: 'flex-start', sm: 'center' },
        justifyContent: 'space-between',
        gap: 1.5,
      }}
    >
      <Box>
        <Typography id="home-seats-changed-heading" component="h2" variant="subtitle1" fontWeight={700}>
          New legislators take office in January
        </Typography>
        <Typography variant="body2" color="text.secondary">
          {changed} Kentucky House and Senate seats changed party in the November 2026 election. The{' '}
          {NEXT_SESSION.name} convenes on {formatCivicDate(NEXT_SESSION.start)}.
        </Typography>
      </Box>
      <MuiLink
        component={NextLink}
        href={GUIDE_PATH}
        underline="hover"
        fontWeight={600}
        variant="body2"
        sx={{ whiteSpace: 'nowrap' }}
        data-attr="home-seats-changed-guide-link"
      >
        See which seats changed →
      </MuiLink>
    </Box>
  );
}
