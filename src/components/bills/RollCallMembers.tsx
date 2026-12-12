'use client';

/**
 * "Show how members voted" disclosure for one roll call (WS6-18). Collapsed by
 * default; the member list is fetched once, on first expand, from
 * /api/votes/{voteId}/members (CDN-cached), so the bill page payload is unchanged.
 * One linked row per member with party letter and district (design option A),
 * sorted by last name; no avatars.
 */
import React, { useCallback, useId, useState } from 'react';
import NextLink from 'next/link';
import { Box, Button, Collapse, Link, Typography } from '@mui/material';
import { ExpandMore } from '@mui/icons-material';
import { useTheme } from '@mui/material/styles';
import type { VoteBucket } from '@/lib/legiscan-vote-tally';
import { voteBucketChipColor, voteBucketLabel } from '@/lib/vote-display';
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

function memberMeta(m: RollCallMember): string {
  const parts: string[] = [];
  if (m.party_letter) parts.push(m.party_letter);
  if (m.district) parts.push(`District ${m.district}`);
  return parts.join(' · ');
}

function MemberRow({ m }: { m: RollCallMember }) {
  const matched = Boolean(m.name && m.kyvky_path);
  const meta = memberMeta(m);
  return (
    <Box
      component="li"
      sx={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'baseline',
        gap: 1,
        px: 1,
        py: 0.75,
        borderRadius: 1,
        minWidth: 0,
        '&:hover': { bgcolor: 'action.hover' },
      }}
    >
      {matched ? (
        <Link
          component={NextLink}
          href={m.kyvky_path as string}
          underline="hover"
          sx={{ fontWeight: 500, minWidth: 0, overflowWrap: 'anywhere' }}
        >
          {m.name}
          {/* Screen readers hear party and district with the name. */}
          {meta && <Box component="span" sx={SR_ONLY}>{`, ${meta}`}</Box>}
        </Link>
      ) : (
        <Box component="span" sx={{ color: 'text.secondary' }}>
          Member not matched (LegiScan ID {m.legiscan_people_id ?? 'unknown'})
        </Box>
      )}
      {matched && meta && (
        <Box component="span" aria-hidden sx={{ color: 'text.secondary', fontSize: '0.8125rem', whiteSpace: 'nowrap' }}>
          {meta}
        </Box>
      )}
    </Box>
  );
}

function GroupList({ bucket, members }: { bucket: VoteBucket; members: RollCallMember[] }) {
  const theme = useTheme();
  const [showAll, setShowAll] = useState(false);
  const color = voteBucketChipColor(bucket);
  const dot = color === 'default' ? theme.palette.text.disabled : theme.palette[color].main;
  const label = `${voteBucketLabel(bucket)} (${members.length})`;
  const capped = !showAll && members.length > GROUP_PREVIEW_ROWS;
  const visible = capped ? members.slice(0, GROUP_PREVIEW_ROWS) : members;
  return (
    <Box component="section" aria-label={label}>
      <Typography
        variant="body2"
        component="h4"
        sx={{ fontFamily: theme.typography.fontFamily, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 0.75, mb: 0.25, color: 'text.secondary' }}
      >
        <Box component="span" aria-hidden sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: dot }} />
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
          gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))', md: 'repeat(3, minmax(0, 1fr))' },
          columnGap: 2,
        }}
      >
        {visible.map((m, i) => (
          <MemberRow key={`${m.legiscan_people_id ?? 'x'}-${i}`} m={m} />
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
        <Box id={panelId} aria-live="polite" sx={{ pt: 0.5, display: 'flex', flexDirection: 'column', gap: 1.25 }}>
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
