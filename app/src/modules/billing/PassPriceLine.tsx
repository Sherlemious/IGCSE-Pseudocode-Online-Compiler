'use client';

import { earlyBirdFor, featuredPass, featuredPassOffer } from './paddle/passes';
import { usePriceRegion } from './usePriceRegion';

type Offer = NonNullable<ReturnType<typeof featuredPassOffer>>;

/**
 * "{price} once, open until {date}" at the price checkout charges this visitor
 * (tax included, regional where there is one). Renders nothing out of season.
 */
export default function PassPriceLine() {
  const region = usePriceRegion();
  const offer = featuredPassOffer(undefined, region ?? 'list');
  if (!offer) return null;
  // Laid out but hidden until the region is known, so the price never changes in front of them.
  return (
    <div className={region ? undefined : 'invisible'}>
      <PassPriceQuote offer={offer} />
    </div>
  );
}

export function PassPriceQuote({ offer }: { offer: Offer }) {
  const pass = featuredPass();
  const earlyBird = pass ? earlyBirdFor(pass.kind) : null;
  const earlyLine = earlyBird && (
    <span className="mt-1 block text-success">
      {earlyBird.label} until {earlyBird.endsLabel}. The price above is what checkout charges.
    </span>
  );
  const headline = offer.salePrice;
  const struck = headline ? offer.price : null;
  const shown = headline ?? offer.price;
  return (
    <p className="text-light-text">
      <span className="text-lg font-semibold">{shown}</span>
      {struck && <span className="ml-2 text-sm text-dark-text line-through">{struck}</span>} once, open until{' '}
      {offer.until}.
      {!headline && (
        <span className="text-dark-text">
          {' '}
          About {offer.perMonth} a month, {offer.discountPct}% off paying monthly (was {offer.was}).
        </span>
      )}
      {earlyLine}
    </p>
  );
}
