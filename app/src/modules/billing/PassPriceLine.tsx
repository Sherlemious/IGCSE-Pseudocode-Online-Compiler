'use client';

import { useEffect, useState } from 'react';
import PaddleProvider, { usePaddle } from './PaddleProvider';
import { getPaddleEnv } from './paddle/env';
import {
  amountFromPaddleTotal,
  earlyBirdFor,
  featuredPass,
  formatMajor,
  priceIdForPass,
  type featuredPassOffer,
} from './paddle/passes';

type Offer = NonNullable<ReturnType<typeof featuredPassOffer>>;

/**
 * "{price} once, open until {date}" with the price Paddle will actually charge
 * this visitor (their currency, regional pricing and tax). Paddle.js is
 * initialised only when this renders, i.e. on the Learn paywall. Until the
 * preview answers, or if it fails, the USD list price is shown with a note.
 */
export default function PassPriceLine({ offer }: { offer: Offer }) {
  return (
    <PaddleProvider>
      <PassPriceQuote offer={offer} />
    </PaddleProvider>
  );
}

/** The same line, for a page that already sits inside a `PaddleProvider`. */
export function PassPriceQuote({ offer }: { offer: Offer }) {
  const paddle = usePaddle();
  const [quote, setQuote] = useState<{ formatted: string; sale: string | null; perMonth: string | null } | null>(null);

  useEffect(() => {
    if (!paddle) return;
    const pass = featuredPass();
    let priceId = '';
    try {
      priceId = pass ? priceIdForPass(pass, getPaddleEnv()) : '';
    } catch {
      return;
    }
    if (!priceId) return;
    let cancelled = false;
    // No address: Paddle prices by the visitor's IP, the same way checkout will.
    paddle
      .PricePreview({ items: [{ priceId, quantity: 1 }] })
      .then((preview) => {
        if (cancelled) return;
        const item = preview.data.details.lineItems.find((i) => i.price.id === priceId);
        if (!item) return;
        const amount = amountFromPaddleTotal(item.totals.total, preview.data.currencyCode);
        const currency = preview.data.currencyCode;
        const bird = featuredPass() ? earlyBirdFor(featuredPass()!.kind) : null;
        const sale =
          bird && amount != null
            ? formatMajor(amount * (1 - bird.percent / 100), currency)
            : null;
        setQuote({
          formatted: item.formattedTotals.total,
          sale,
          perMonth: amount ? formatMajor(amount / offer.months, currency) : null,
        });
      })
      .catch(() => {
        /* keep the list price */
      });
    return () => {
      cancelled = true;
    };
  }, [paddle, offer.months]);

  const pass = featuredPass();
  const earlyBird = pass ? earlyBirdFor(pass.kind) : null;
  const earlyLine = earlyBird && (
    <span className="mt-1 block text-success">
      {earlyBird.label} until {earlyBird.endsLabel}. The price above is what checkout charges.
    </span>
  );
  const headline = quote?.sale ?? offer.salePrice;
  const struck = headline ? (quote?.formatted ?? offer.price) : null;
  const shown = headline ?? quote?.formatted ?? offer.price;
  return (
    <p className="text-light-text">
      <span className="text-lg font-semibold">{shown}</span>
      {struck && <span className="ml-2 text-sm text-dark-text line-through">{struck}</span>} once, open until{' '}
      {offer.until}.
      {!headline && quote?.perMonth && <span className="text-dark-text"> About {quote.perMonth} a month.</span>}
      {!headline && !quote && (
        <span className="text-dark-text">
          {' '}
          List price in USD; checkout shows your local price. About {offer.perMonth} a month, {offer.discountPct}% off
          paying monthly (was {offer.was}).
        </span>
      )}
      {earlyLine}
    </p>
  );
}
