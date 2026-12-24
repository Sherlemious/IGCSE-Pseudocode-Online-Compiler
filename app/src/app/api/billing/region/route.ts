import { NextResponse } from 'next/server';
import { priceRegionFor } from '@/modules/billing/ppp';
import { requestCountry } from '@/shared/http/country';
import { route } from '@/shared/http/route';

export const dynamic = 'force-dynamic';

/** Which student prices this visitor is charged. Pages are cached for everyone, so they ask here. */
export const GET = route(async (req) =>
  NextResponse.json(
    { region: priceRegionFor(requestCountry(req.headers)) },
    { headers: { 'Cache-Control': 'private, no-store' } },
  ),
);
