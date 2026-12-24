'use client';

import { earlyBirdFor, featuredPass, type featuredPassOffer } from './paddle/passes';

type Offer = NonNullable<ReturnType<typeof featuredPassOffer>>;

/**
 * "{price} once, open until {date}". Prices are USD and tax-inclusive, so the
 * list price is what checkout charges in every country.
 */
export default function PassPriceLine({ offer }: { offer: Offer }) {
  return <PassPriceQuote offer={offer} />;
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
