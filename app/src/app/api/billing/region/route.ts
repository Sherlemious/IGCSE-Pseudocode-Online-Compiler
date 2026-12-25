import { NextResponse } from 'next/server';
import { chargedRegion } from '@/modules/billing/stripe/region';
import { requestCountry } from '@/shared/http/country';
import { route } from '@/shared/http/route';

export const dynamic = 'force-dynamic';

/** Which student prices this visitor is charged. Pages are cached for everyone, so they ask here. */
export const GET = route(async (req) =>
  NextResponse.json(
    { region: await chargedRegion(requestCountry(req.headers)) },
    { headers: { 'Cache-Control': 'private, no-store' } },
  ),
);
