import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '../../lib/supabaseClient';
import { buildKyBillSearchFiltersFromUrlSearch, canonicalizeKyBillSearchInput, fetchKyBillsMatchingSearch } from '@/lib/ky-search-bills';
import { parseLimit, ValidationError } from '@/lib/api-validation';
import { LEGISCAN_API_ATTRIBUTION } from '@/lib/legiscan-attribution';

/** Public bill data only — safe for CDN caching (matches /api/bills/browse). */
const SEARCH_CACHE_HEADERS = {
  'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
};

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const query = searchParams.get('q') || '';
    const limit = parseLimit(searchParams.get('limit'), { default: 20, max: 100 });

    if (!query.trim()) {
      return NextResponse.json({ results: [], query: '', count: 0 }, { headers: SEARCH_CACHE_HEADERS });
    }

    const qRaw = query.trim();
    const q = canonicalizeKyBillSearchInput(qRaw);

    if (!supabase) {
      return NextResponse.json({
        results: [],
        query: q,
        count: 0,
        message: 'Supabase is not configured',
      });
    }

    const filters = buildKyBillSearchFiltersFromUrlSearch(searchParams);
    let partial = false;
    const bills = await fetchKyBillsMatchingSearch(supabase, q, limit, filters, (failure) => {
      partial = true;
      console.warn('Partial search results:', failure);
    });

    const results = bills.map((b) => ({
      id: b.id,
      bill_number: b.bill_number,
      session: b.session,
      title: b.title,
      status: b.status,
      chamber: b.chamber,
      type: 'bill' as const,
    }));

    return NextResponse.json(
      {
        results,
        query: q,
        count: results.length,
        ...(partial ? { partial: true } : {}),
        attribution: LEGISCAN_API_ATTRIBUTION,
      },
      // An incomplete list must not be cached and served to everyone else.
      { headers: partial ? { 'Cache-Control': 'no-store' } : SEARCH_CACHE_HEADERS },
    );
  } catch (error) {
    if (error instanceof ValidationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error('Error in search API:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
