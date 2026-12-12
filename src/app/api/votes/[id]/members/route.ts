import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import {
  fetchLegislatorsByPeopleIds,
  groupRollCall,
  isUuid,
  parseRollCall,
} from '@/lib/roll-call-members';

/**
 * GET /api/votes/{ky_votes.id}/members — how each member voted on one roll call
 * (WS6-18). Read-only over ky_votes.roll_call, anon client, cached at the CDN
 * for a day. Includes each member's party letter (WS6-18 option a).
 */
const CACHE_HEADERS = {
  'Cache-Control': 'public, s-maxage=86400, stale-while-revalidate=604800',
};

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!isUuid(id)) {
    return NextResponse.json({ error: 'Invalid vote id' }, { status: 400 });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    return NextResponse.json({ error: 'Service unavailable' }, { status: 503 });
  }
  const supabase = createClient(url, key);

  const { data, error } = await supabase
    .from('ky_votes')
    .select('id, roll_call')
    .eq('id', id)
    .maybeSingle();
  if (error) {
    return NextResponse.json({ error: 'Could not load roll call' }, { status: 500 });
  }
  if (!data) {
    return NextResponse.json({ error: 'Roll call not found' }, { status: 404 });
  }

  const rollCall = parseRollCall(data.roll_call);
  const legislators = await fetchLegislatorsByPeopleIds(
    supabase,
    rollCall.map((r) => r.legislator_id),
  );
  const groups = groupRollCall(rollCall, legislators);

  return NextResponse.json({ api_version: 1, vote_id: data.id, groups }, { headers: CACHE_HEADERS });
}
