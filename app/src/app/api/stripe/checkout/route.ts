import { optionalUser } from '@/modules/auth/guards';
import { createCheckout } from '@/modules/billing/stripe/checkout';
import { enforceRateLimit, requesterKey } from '@/shared/http/rateLimit';
import { oneOf, optionalText, readJson, requiredText } from '@/shared/http/input';
import { requestCountry } from '@/shared/http/country';
import { route } from '@/shared/http/route';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Starts a Stripe Checkout Session and returns `{ url }` for the browser to
 * open. Signed-in buyers, parent-pay links and "pay without an account" guests
 * all come through here; `createCheckout` decides what each may buy.
 */
export const POST = route(async (req) => {
  const user = await optionalUser();
  enforceRateLimit(`stripe-checkout:${requesterKey(req, user?.id)}`, { limit: 20, windowMs: 10 * 60_000 });
  const body = await readJson(req);

  const guestRole = oneOf(body.guestRole, ['STUDENT', 'TEACHER'] as const);
  return createCheckout(
    user ? { id: user.id, email: user.email ?? null, role: user.role ?? null } : null,
    {
      priceKey: requiredText(body.priceKey, 60, 'Choose a plan.'),
      country: requestCountry(req.headers),
      from: optionalText(body.from, 60),
      payFor: optionalText(body.payFor, 200),
      guest: !user && guestRole ? { role: guestRole, email: optionalText(body.email, 200) } : null,
    },
  );
});
