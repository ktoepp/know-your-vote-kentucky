'use client';

/**
 * "Show how members voted" disclosure for one roll call (WS6-18). Collapsed by
 * default; the member list is fetched once, on first expand, from
 * /api/votes/{voteId}/members (CDN-cached), so the bill page payload is unchanged.
 * Names are plain text links sorted by last name; no avatars, no party labels.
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

function MemberLink({ m }: { m: RollCallMember }) {
  if (!m.name || !m.kyvky_path) {
    return (
      <Box component="span" sx={{ color: 'text.secondary' }}>
        Member not matched (LegiScan ID {m.legiscan_people_id ?? 'unknown'})
      </Box>
    );
  }
  return (
    <Link component={NextLink} href={m.kyvky_path} underline="hover" color="text.primary">
      {m.name}
    </Link>
  );
}

function GroupList({ bucket, members }: { bucket: VoteBucket; members: RollCallMember[] }) {
  const theme = useTheme();
  const color = voteBucketChipColor(bucket);
  const dot = color === 'default' ? theme.palette.text.disabled : theme.palette[color].main;
  return (
    <Box component="section" aria-label={`${voteBucketLabel(bucket)} (${members.length})`}>
      <Typography
        variant="caption"
        component="h4"
        sx={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: 0.75, mb: 0.25 }}
      >
        <Box component="span" aria-hidden sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: dot }} />
        {voteBucketLabel(bucket)} ({members.length})
      </Typography>
      <Typography variant="body2" component="ul" sx={{ m: 0, p: 0, listStyle: 'none', lineHeight: 1.6 }}>
        {members.map((m, i) => (
          <Box component="li" key={`${m.legiscan_people_id ?? 'x'}-${i}`} sx={{ display: 'inline' }}>
            <MemberLink m={m} />
            {i < members.length - 1 ? ', ' : ''}
          </Box>
        ))}
      </Typography>
    </Box>
  );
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
              ROLL_CALL_GROUP_ORDER.filter((b) => state.groups[b].length > 0).map((b) => (
                <GroupList key={b} bucket={b} members={state.groups[b]} />
              ))
            ))}
        </Box>
      </Collapse>
    </Box>
  );
}
