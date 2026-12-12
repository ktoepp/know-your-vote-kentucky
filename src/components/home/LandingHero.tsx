import type { SvgIconComponent } from '@mui/icons-material';
import {
  DescriptionOutlined,
  East,
  NotificationsNoneOutlined,
  PlaceOutlined,
} from '@mui/icons-material';
import { Box, Container, Typography } from '@mui/material';
import NextLink from '@/components/ClientNextLink';
import { LANDING_FEATURE_CARDS } from '@/components/home/landing-data';
import { LANDING_HERO_BACKGROUND, LANDING_HERO_SCRIM } from '@/components/home/landingHeroStyles';

/** One outline icon per card, in the order of `LANDING_FEATURE_CARDS`. */
const CARD_ICONS: readonly SvgIconComponent[] = [PlaceOutlined, DescriptionOutlined, NotificationsNoneOutlined];
const CARD_ATTRS = ['home-hero-find-reps', 'home-hero-track-bills', 'home-hero-get-notified'] as const;

function HeroCard({
  title,
  body,
  href,
  Icon,
  dataAttr,
  primary,
}: {
  title: string;
  body: string;
  href: string;
  Icon: SvgIconComponent;
  dataAttr: string;
  primary: boolean;
}) {
  return (
    <Box
      component={NextLink}
      href={href}
      data-attr={dataAttr}
      sx={{
        display: 'flex',
        alignItems: 'flex-start',
        gap: 1.75,
        height: '100%',
        p: { xs: 2, sm: 2.5 },
        borderRadius: 3,
        textAlign: 'left',
        textDecoration: 'none',
        border: '1px solid',
        transition: 'background-color 0.2s ease, transform 0.2s ease, box-shadow 0.2s ease',
        ...(primary
          ? {
              bgcolor: 'common.white',
              borderColor: 'common.white',
              color: 'text.primary',
              boxShadow: '0 8px 28px rgba(15, 23, 42, 0.28)',
            }
          : {
              bgcolor: 'rgba(15, 23, 42, 0.38)',
              borderColor: 'rgba(255, 255, 255, 0.32)',
              color: 'common.white',
              backdropFilter: 'blur(6px)',
            }),
        '&:hover': {
          transform: 'translateY(-2px)',
          bgcolor: primary ? 'common.white' : 'rgba(15, 23, 42, 0.52)',
        },
        '&:hover .hero-card-arrow': { transform: 'translateX(3px)' },
        '&:focus-visible': { outline: '3px solid', outlineColor: 'common.white', outlineOffset: 2 },
      }}
    >
      <Box
        aria-hidden
        sx={{
          flexShrink: 0,
          width: 40,
          height: 40,
          borderRadius: '50%',
          display: 'grid',
          placeItems: 'center',
          bgcolor: primary ? 'primary.main' : 'common.white',
          color: primary ? 'common.white' : 'primary.main',
        }}
      >
        <Icon sx={{ fontSize: 22 }} />
      </Box>
      <Box sx={{ minWidth: 0 }}>
        <Typography
          component="span"
          variant="subtitle1"
          fontWeight={700}
          sx={{ display: 'flex', alignItems: 'center', gap: 0.75, lineHeight: 1.3 }}
        >
          {title}
          <East className="hero-card-arrow" aria-hidden sx={{ fontSize: 18, transition: 'transform 0.2s ease' }} />
        </Typography>
        <Typography
          component="span"
          variant="body2"
          sx={{ display: 'block', mt: 0.5, color: primary ? 'text.secondary' : 'rgba(255, 255, 255, 0.88)' }}
        >
          {body}
        </Typography>
      </Box>
    </Box>
  );
}

/** Server-rendered marketing hero (no auth or Mapbox). Its three cards are the page's main actions. */
export function LandingHero({ currentSessionBillCount }: { currentSessionBillCount?: number }) {
  const billsBody =
    currentSessionBillCount && currentSessionBillCount > 0
      ? `Browse and search ${currentSessionBillCount.toLocaleString('en-US')} bills & resolutions by topic`
      : undefined;

  return (
    <Box
      sx={{
        ...LANDING_HERO_BACKGROUND,
        py: { xs: 7, md: 11 },
        textAlign: 'center',
      }}
    >
      <Box sx={LANDING_HERO_SCRIM} />
      <Container maxWidth="lg" sx={{ position: 'relative', zIndex: 1 }}>
        <Typography
          variant="h2"
          component="h1"
          fontWeight={700}
          gutterBottom
          sx={{
            fontSize: { xs: '2rem', sm: '2.5rem', md: '3rem' },
            lineHeight: 1.15,
            textShadow: '0 1px 12px rgba(15, 23, 42, 0.45)',
          }}
        >
          Your vote doesn&apos;t stop at the ballot box.
        </Typography>
        <Typography
          variant="subtitle1"
          component="p"
          sx={{
            opacity: 0.95,
            mb: { xs: 4, md: 5 },
            maxWidth: 520,
            mx: 'auto',
            lineHeight: 1.6,
            textShadow: '0 1px 8px rgba(15, 23, 42, 0.35)',
          }}
        >
          Free tool for Kentucky residents to find their representatives, track bills, and get notified when
          legislation moves.
        </Typography>
        <Box
          component="nav"
          aria-label="Get started"
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' },
            gap: { xs: 1.5, md: 2 },
            maxWidth: 1040,
            mx: 'auto',
          }}
        >
          {LANDING_FEATURE_CARDS.map(({ title, body, href }, i) => (
            <HeroCard
              key={title}
              title={title}
              body={title === 'Track bills' && billsBody ? billsBody : body}
              href={href}
              Icon={CARD_ICONS[i]}
              dataAttr={CARD_ATTRS[i]}
              primary={i === 0}
            />
          ))}
        </Box>
      </Container>
    </Box>
  );
}
