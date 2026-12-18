import { Box, Container, Typography } from '@mui/material';
import EventOutlinedIcon from '@mui/icons-material/EventOutlined';
import { getSessionBannerModel } from '@/lib/ky-session-banner';
import { LRC_LEGISLATIVE_CALENDAR_URL } from '@/lib/ky-committee-display';

export function SessionBannerServer({ now }: { now?: Date } = {}) {
  const { sessionName, dateRange, contextLine, showLrcLink, nextSession } = getSessionBannerModel(now);

  if (nextSession) {
    // Interim with the next regular session on the calendar: lead with when it convenes.
    return (
      <Box
        component="section"
        aria-label="Next legislative session"
        data-attr="home-session-banner-next"
        sx={{ bgcolor: 'primary.dark', color: 'common.white', py: { xs: 2, sm: 1.75 } }}
      >
        <Container maxWidth="xl">
          <Box
            sx={{
              display: 'flex',
              flexDirection: { xs: 'column', sm: 'row' },
              alignItems: 'center',
              justifyContent: 'center',
              gap: { xs: 1, sm: 1.5 },
              textAlign: 'center',
            }}
          >
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <EventOutlinedIcon aria-hidden sx={{ fontSize: 22, display: { xs: 'none', sm: 'block' } }} />
              <Typography component="p" sx={{ color: 'common.white', fontSize: { xs: '1rem', sm: '1.125rem' }, fontWeight: 700, lineHeight: 1.35 }}>
                The {nextSession.name} begins {nextSession.startLabel}
              </Typography>
            </Box>
            <Box
              component="span"
              sx={{
                display: 'inline-flex',
                alignItems: 'center',
                height: 28,
                px: 1.5,
                borderRadius: 999,
                bgcolor: 'common.white',
                color: 'primary.dark',
                fontSize: '0.8125rem',
                fontWeight: 700,
                whiteSpace: 'nowrap',
              }}
            >
              {nextSession.countdownLabel}
            </Box>
          </Box>
          <Typography
            component="p"
            sx={{ mt: 0.75, fontSize: '0.8125rem', textAlign: 'center', color: 'rgba(255, 255, 255, 0.85)' }}
          >
            {sessionName}: interim joint committees meet and lawmakers pre-file bills until then.{' '}
            {showLrcLink && (
              <Box
                component="a"
                href={LRC_LEGISLATIVE_CALENDAR_URL}
                target="_blank"
                rel="noopener noreferrer"
                sx={{ color: 'common.white', fontWeight: 600, textDecoration: 'underline' }}
              >
                See posted meetings on the LRC calendar.
              </Box>
            )}
          </Typography>
        </Container>
      </Box>
    );
  }

  return (
    <Box
      sx={{
        borderBottom: '1px solid',
        borderColor: 'divider',
        bgcolor: 'background.paper',
        py: 1,
      }}
    >
      <Container maxWidth="xl">
        <Typography variant="body2" color="text.secondary" fontWeight={500} textAlign="center">
          {sessionName}: {dateRange}
        </Typography>
        {(contextLine || showLrcLink) && (
          <Typography variant="caption" color="text.secondary" display="block" textAlign="center">
            {contextLine}
            {contextLine && showLrcLink ? ' ' : null}
            {showLrcLink && (
              <Box
                component="a"
                href={LRC_LEGISLATIVE_CALENDAR_URL}
                target="_blank"
                rel="noopener noreferrer"
                sx={{ color: 'primary.main', textDecoration: 'underline' }}
              >
                Check the Legislative Research Commission (LRC) for posted meetings.
              </Box>
            )}
          </Typography>
        )}
      </Container>
    </Box>
  );
}
