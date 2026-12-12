'use client';

/**
 * "Show how members voted" disclosure for one roll call (WS6-18). Collapsed by
 * default; the member list is fetched once, on first expand, from
 * /api/votes/{voteId}/members (CDN-cached), so the bill page payload is unchanged.
 * One linked chip per member (portrait with party badge, name, district), like
 * the sponsor cards, sorted by last name. Portraits lazy-load and big groups show
 * 24 chips until expanded, so first paint stays light.
 */
import React, { useCallback, useId, useState } from 'react';
import NextLink from 'next/link';
import { Box, Button, Collapse, Link, Typography } from '@mui/material';
import { ExpandMore } from '@mui/icons-material';
import { useTheme } from '@mui/material/styles';
import type { VoteBucket } from '@/lib/legiscan-vote-tally';
import { voteBucketChipColor, voteBucketLabel } from '@/lib/vote-display';
import { LegislatorAvatar } from '@/components/members/LegislatorAvatar';
import type { RollCallGroups, RollCallMember } from '@/lib/roll-call-members';

/** Mirrors ROLL_CALL_GROUP_ORDER in roll-call-members.ts (kept local so no server code enters the client bundle). */
const ROLL_CALL_GROUP_ORDER: readonly VoteBucket[] = ['yea', 'nay', 'nv', 'absent', 'unknown'];

type LoadState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; groups: RollCallGroups };

/** Screen-reader-only text (same rules as MUI's visuallyHidden). */
const SR_ONLY = {
  border: 0,
  clip: 'rect(0 0 0 0)',
  height: '1px',
  margin: '-1px',
  overflow: 'hidden',
  padding: 0,
  position: 'absolute',
  whiteSpace: 'nowrap',
  width: '1px',
} as const;

/** Groups larger than this show the first N rows until "Show all" is pressed. */
const GROUP_PREVIEW_ROWS = 24;

const PARTY_NAMES: Record<string, string> = { R: 'Republican', D: 'Democrat', I: 'Independent', L: 'Libertarian', G: 'Green' };

/** "HD 54" / "SD 12": compact, the notation the LRC uses. */
function districtLabel(m: RollCallMember): string | null {
  if (!m.district) return null;
  if (m.chamber === 'house') return `HD ${m.district}`;
  if (m.chamber === 'senate') return `SD ${m.district}`;
  return m.district;
}

const CHIP_SX = {
  display: 'flex',
  alignItems: 'center',
  gap: 1,
  minWidth: 0,
  height: '100%',
  py: 0.5,
  pl: 0.5,
  pr: 1.5,
  borderRadius: 999,
  border: '1px solid',
  borderColor: 'divider',
  bgcolor: 'background.paper',
  textDecoration: 'none',
  color: 'text.primary',
  transition: 'border-color 120ms',
  '&:hover': { borderColor: 'primary.main' },
  '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 2 },
} as const;

/** Medium chip like the sponsor cards: portrait with party badge, name, district below. */
function MemberChip({ m }: { m: RollCallMember }) {
  if (!m.name || !m.kyvky_path) {
    return (
      <Box component="li" sx={{ ...CHIP_SX, pl: 1.5, color: 'text.secondary', fontSize: '0.8125rem' }}>
        Member not matched (LegiScan ID {m.legiscan_people_id ?? 'unknown'})
      </Box>
    );
  }
  const district = districtLabel(m);
  const party = m.party_letter ? PARTY_NAMES[m.party_letter] ?? m.party_letter : null;
  return (
    <Box component="li" sx={{ minWidth: 0 }}>
      <Box component={NextLink} href={m.kyvky_path} sx={CHIP_SX}>
        <LegislatorAvatar
          src={m.photo_url || undefined}
          alt=""
          initials={m.initials || '?'}
          party={m.party_letter}
          imgProps={{ referrerPolicy: 'no-referrer', loading: 'lazy' }}
          sx={{ width: 32, height: 32, fontSize: '0.75rem' }}
        />
        <Box sx={{ minWidth: 0, lineHeight: 1.25 }}>
          <Box
            component="span"
            sx={{ display: 'block', fontWeight: 600, fontSize: '0.875rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
          >
            {m.name}
          </Box>
          {party && <Box component="span" sx={SR_ONLY}>{`, ${party}`}</Box>}
          {district && (
            <Box component="span" sx={{ display: 'block', fontSize: '0.75rem', color: 'text.secondary' }}>
              {district}
            </Box>
          )}
        </Box>
      </Box>
    </Box>
  );
}

function GroupList({ bucket, members }: { bucket: VoteBucket; members: RollCallMember[] }) {
  const theme = useTheme();
  const [showAll, setShowAll] = useState(false);
  const color = voteBucketChipColor(bucket);
  const accent = color === 'default' ? theme.palette.text.disabled : theme.palette[color].main;
  const label = `${voteBucketLabel(bucket)} (${members.length})`;
  const capped = !showAll && members.length > GROUP_PREVIEW_ROWS;
  const visible = capped ? members.slice(0, GROUP_PREVIEW_ROWS) : members;
  return (
    <Box component="section" aria-label={label}>
      <Typography
        variant="subtitle2"
        // Not an <h4>: globals.css styles h1-h6 unlayered, which beats MUI's layered sx.
        component="p"
        role="heading"
        aria-level={4}
        sx={{
          fontWeight: 700,
          fontSize: '0.9375rem',
          color: 'text.primary',
          borderLeft: `3px solid ${accent}`,
          pl: 1,
          mb: 0.5,
          lineHeight: 1.4,
        }}
      >
        {label}
      </Typography>
      <Typography
        variant="body2"
        component="ul"
        sx={{
          m: 0,
          p: 0,
          listStyle: 'none',
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 160px), 1fr))',
          gap: 0.75,
        }}
      >
        {visible.map((m, i) => (
          <MemberChip key={`${m.legiscan_people_id ?? 'x'}-${i}`} m={m} />
        ))}
      </Typography>
      {members.length > GROUP_PREVIEW_ROWS && (
        <Button
          size="small"
          onClick={() => setShowAll((v) => !v)}
          aria-expanded={showAll}
          sx={{ textTransform: 'none', fontWeight: 600, ml: 0.5 }}
        >
          {showAll ? 'Show fewer' : `Show all ${members.length}`}
        </Button>
      )}
    </Box>
  );
}

/** Smallest groups first so Nay, Not voting and Absent are never buried under Yea; "Other" last. */
function orderedGroups(groups: RollCallGroups): VoteBucket[] {
  return ROLL_CALL_GROUP_ORDER.filter((b) => groups[b].length > 0).sort((a, b) => {
    if (a === 'unknown') return 1;
    if (b === 'unknown') return -1;
    return groups[a].length - groups[b].length || ROLL_CALL_GROUP_ORDER.indexOf(a) - ROLL_CALL_GROUP_ORDER.indexOf(b);
  });
}

export function RollCallMembers({ voteId }: { voteId: string }) {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<LoadState>({ status: 'idle' });
  const panelId = useId();

  const load = useCallback(async () => {
    setState({ status: 'loading' });
    try {
      const res = await fetch(`/api/votes/${encodeURIComponent(voteId)}/members`);
      if (!res.ok) throw new Error(String(res.status));
      const body = (await res.json()) as { groups?: RollCallGroups };
      if (!body.groups) throw new Error('no groups');
      setState({ status: 'ready', groups: body.groups });
    } catch {
      setState({ status: 'error' });
    }
  }, [voteId]);

  const toggle = () => {
    const next = !open;
    setOpen(next);
    if (next && state.status === 'idle') void load();
  };

  return (
    <Box>
      <Button
        size="small"
        onClick={toggle}
        aria-expanded={open}
        aria-controls={panelId}
        endIcon={
          <ExpandMore
            aria-hidden
            sx={{ transition: 'transform 150ms', transform: open ? 'rotate(180deg)' : 'none' }}
          />
        }
        sx={{ textTransform: 'none', fontWeight: 600, px: 0, minWidth: 0 }}
      >
        {open ? 'Hide how members voted' : 'Show how members voted'}
      </Button>
      <Collapse in={open} unmountOnExit={false}>
        <Box id={panelId} aria-live="polite" sx={{ pt: 0.5, display: 'flex', flexDirection: 'column', gap: 1.5 }}>
          {state.status === 'loading' && (
            <Typography variant="body2" color="text.secondary">
              Loading members…
            </Typography>
          )}
          {state.status === 'error' && (
            <Typography variant="body2" color="text.secondary">
              Could not load the member list.{' '}
              <Button size="small" onClick={() => void load()} sx={{ textTransform: 'none', p: 0, minWidth: 0 }}>
                Try again
              </Button>
            </Typography>
          )}
          {state.status === 'ready' &&
            (ROLL_CALL_GROUP_ORDER.every((b) => state.groups[b].length === 0) ? (
              <Typography variant="body2" color="text.secondary">
                LegiScan has no member-level record for this roll call.
              </Typography>
            ) : (
              orderedGroups(state.groups).map((b) => (
                <GroupList key={b} bucket={b} members={state.groups[b]} />
              ))
            ))}
        </Box>
      </Collapse>
    </Box>
  );
}
