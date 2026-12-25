'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePostHog } from 'posthog-js/react';
import {
  MONTH_PASS_USD,
  compareToMonthly,
  earlyBirdFor,
  formatMajor,
} from './paddle/passes';
import {
  LIMITS,
  TEACHER_SLIDER_MAX,
  TEACHER_SLIDER_MIN,
  findTierView,
  formatCap,
  teacherBandForStudents,
} from './limits';
import { TEACHER_COMPARE } from './tierCopy';
import { REGIONAL_STUDENT_PRICES } from './ppp';
import { usePriceRegion } from './usePriceRegion';
import AskParentButton from './AskParentButton';
import PassMarkSample from './PassMarkSample';
import PaymentsPausedDialog from './PaymentsPausedDialog';
import { PAYMENTS_PAUSED } from './paymentsPaused';

export interface PricingTierView {
  slug: string;
  name: string;
  description: string;
  features: string[];
  monthPriceId: string;
  yearPriceId: string;
  contactOnly: boolean;
  /** Shown when Paddle IDs are not seeded yet. */
  listUsdMonth?: number;
  listUsdYear?: number;
}

export interface StudentPassView {
  slug: string;
  kind: 'may_june' | 'oct_nov';
  name: string;
  description: string;
  features: string[];
  priceId: string;
  listUsd: number;
  wasUsd: number;
  discountPct: number;
  coversUntil: string;
  featured: boolean;
}

export interface StudentMonthlyView {
  slug: string;
  name: string;
  description: string;
  features: string[];
  monthPriceId: string;
  listUsdMonth: number;
}

type Interval = 'month' | 'year';

type PriceQuote = {
  formatted: string;
  amount: number | null;
  currency: string | null;
};

function CheckIcon() {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      className="mt-0.5 h-4 w-4 flex-none text-primary"
      aria-hidden="true"
    >
      <path
        d="M5 10.5l3.2 3.2L15 7"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function formatUntil(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function usd(n: number): string {
  return `$${Number.isInteger(n) ? n : n.toFixed(2)}`;
}

function Mark({ on }: { on: boolean }) {
  return on ? (
    <span className="inline-flex justify-center" aria-label="Included">
      <CheckIcon />
    </span>
  ) : (
    <span className="text-dark-text/50" aria-label="Not included">
      —
    </span>
  );
}

/** Free class vs any paid plan, one row each. Every paid band has the same tools. */
function TeacherCompare() {
  return (
    <section className="mx-auto mt-10 max-w-4xl">
      <h2 className="text-center text-lg font-semibold text-light-text">Every paid plan includes</h2>
      <p className="mt-1 text-center text-sm text-dark-text">
        Plans differ only in how many classes and students they hold.
      </p>
      <div className="mt-5 overflow-hidden rounded-2xl border border-border bg-surface/80 backdrop-blur-sm">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-xs uppercase tracking-wide text-dark-text">
              <th className="px-4 py-3 text-left font-medium">
                <span className="sr-only">Feature</span>
              </th>
              <th className="w-20 px-2 py-3 text-center font-medium sm:w-28">Free class</th>
              <th className="w-20 px-2 py-3 text-center font-medium text-primary sm:w-28">Paid</th>
            </tr>
          </thead>
          <tbody>
            {TEACHER_COMPARE.map((row) => (
              <tr key={row.label} className="border-b border-border/60 last:border-0">
                <td className="px-4 py-2.5 text-light-text/90">
                  {row.label}
                  {row.who === 'students' && (
                    <span className="ml-2 whitespace-nowrap rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary">
                      for students
                    </span>
                  )}
                </td>
                <td className="px-2 py-2.5 text-center">
                  {typeof row.free === 'string' ? <span className="text-dark-text">{row.free}</span> : <Mark on={row.free} />}
                </td>
                <td className="px-2 py-2.5 text-center">
                  {typeof row.paid === 'string' ? (
                    <span className="font-medium text-light-text">{row.paid}</span>
                  ) : (
                    <Mark on={row.paid} />
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/** Whole-number % saved by paying yearly, from the shown prices (same currency) or the list fallback. */
function yearlySavingPct(
  tier: PricingTierView | null | undefined,
  quotes: Record<string, PriceQuote>,
): number | null {
  if (!tier || tier.contactOnly) return null;
  const m = tier.monthPriceId ? quotes[tier.monthPriceId] : undefined;
  const y = tier.yearPriceId ? quotes[tier.yearPriceId] : undefined;
  let month = tier.listUsdMonth ?? null;
  let year = tier.listUsdYear ?? null;
  if (m?.amount != null && y?.amount != null && m.currency && m.currency === y.currency) {
    month = m.amount;
    year = y.amount;
  }
  if (!(month && month > 0) || !(year && year > 0)) return null;
  const pct = Math.round((1 - year / (month * 12)) * 100);
  return pct >= 5 ? pct : null;
}

function CapacityStats({ maxStudents }: { maxStudents: number }) {
  return (
    <div className="mt-5">
      <div className="rounded-xl border border-border bg-background/50 px-3 py-3">
        <p className="text-2xl font-bold tracking-tight text-light-text">{formatCap(maxStudents)}</p>
        <p className="mt-0.5 text-xs text-dark-text">students, split across your classes however you like</p>
      </div>
    </div>
  );
}

export default function PricingClient({
  teacherTiers,
  studentMonthly,
  studentPasses,
  showTeachers,
  showPasses,
  viewerIsTeacher,
  countryCode,
  customerEmail,
  appUserId,
  currentTier,
  currentPlanLabel,
  passActiveUntil,
  canManageBilling,
  onOldProvider = false,
  paddleEnv,
  autoCheckout,
  autoInterval,
  checkoutSource,
  onSignInToCheckout,
  guestCheckout = false,
  prefillEmail = null,
}: {
  teacherTiers: PricingTierView[];
  studentMonthly: StudentMonthlyView | null;
  studentPasses: StudentPassView[];
  showTeachers: boolean;
  showPasses: boolean;
  viewerIsTeacher: boolean;
  countryCode?: string;
  customerEmail?: string;
  appUserId?: string;
  currentTier?: string | null;
  currentPlanLabel?: string | null;
  passActiveUntil?: string | null;
  canManageBilling?: boolean;
  /** Their plan was bought through the previous payment provider, so it has to be bought again to continue. */
  onOldProvider?: boolean;
  /** Billing environment (`stripe_test` / `stripe_live`), attached to analytics. Kept under its old prop name. */
  paddleEnv: string;
  /**
   * `?checkout=<slug>`: open that plan's checkout on load once signed in
   * (the featured session pass from the Learn paywall, or whatever a signed-out buyer clicked).
   */
  autoCheckout?: string | null;
  /** `?interval=year` alongside a teacher-plan `autoCheckout`. */
  autoInterval?: string | null;
  /** `?from=`: where the buyer came from, attached to subscribe/pass clicks. */
  checkoutSource?: string | null;
  /**
   * Signed-out click on a buy button. Checkout never opens without an account
   * unless they choose "pay without an account": the plan could only be matched
   * by the email typed at checkout, and signed-out buyers rarely got past it.
   */
  onSignInToCheckout?: (target: { slug: string; interval: Interval | 'pass' }) => void;
  /**
   * The signed-out buyer chose "pay without an account": go to Stripe straight
   * away. The webhook puts the plan on the account for the email they pay with,
   * creating it if needed (metadata `guest`, `intended_role`).
   */
  guestCheckout?: boolean;
  /**
   * Signed-out buyer from one of our emails (`&email=` on the link): fill it
   * into Stripe Checkout so it opens on the payment step and the webhook matches
   * the existing account by that email.
   */
  prefillEmail?: string | null;
}) {
  const ph = usePostHog();
  // Teacher plans open on yearly: one payment for the year.
  // `?interval=month` still honours an explicit monthly choice.
  const [interval, setInterval] = useState<Interval>(
    autoInterval === 'month' ? 'month' : autoInterval === 'year' || showTeachers ? 'year' : 'month',
  );
  // Teacher prices are the list price everywhere. Student prices depend on the
  // visitor's country, so they wait for the region; no quote means list price.
  const region = usePriceRegion(showPasses);
  const loading = showPasses && region === null;
  const quotes: Record<string, PriceQuote> = {};
  if (region && region !== 'list') {
    const regional = REGIONAL_STUDENT_PRICES[region];
    const quote = (minor: number): PriceQuote => ({
      amount: minor / 100,
      currency: regional.currency,
      formatted: formatMajor(minor / 100, regional.currency),
    });
    if (studentMonthly?.monthPriceId) quotes[studentMonthly.monthPriceId] = quote(regional.month);
    for (const pass of studentPasses) quotes[pass.priceId] = quote(regional.passes[pass.kind]);
  }
  const [error, setError] = useState<string | null>(null);
  const [seats, setSeats] = useState(LIMITS.classroom.maxStudentsTotal);
  const [sessionSlug, setSessionSlug] = useState<string | null>(null);

  const viewedRef = useRef(false);
  useEffect(() => {
    if (!ph || viewedRef.current) return;
    viewedRef.current = true;
    ph.capture('pricing_viewed', {
      paddle_env: paddleEnv,
      tier_count: teacherTiers.length,
      pass_count: studentPasses.length,
      has_student_monthly: Boolean(studentMonthly),
      has_session_switcher: studentPasses.length > 1,
      country: countryCode ?? null,
      signed_in: Boolean(customerEmail),
      audience: showTeachers && !showPasses ? 'teacher' : showPasses && !showTeachers ? 'student' : 'all',
    });
  }, [
    ph,
    paddleEnv,
    teacherTiers.length,
    studentPasses.length,
    studentMonthly,
    countryCode,
    customerEmail,
    showTeachers,
    showPasses,
  ]);

  const [pausedPlan, setPausedPlan] = useState<string | null>(null);
  const planLabel = (slug: string, interval: Interval | 'pass') => {
    const pass = studentPasses.find((p) => p.slug === slug);
    if (pass) return pass.kind === 'may_june' ? 'the May/June pass' : 'the Oct/Nov pass';
    if (studentMonthly?.slug === slug) return 'Student monthly';
    const tier = teacherTiers.find((t) => t.slug === slug);
    return `${tier?.name ?? slug} (${interval === 'year' ? 'yearly' : 'monthly'})`;
  };

  const [starting, setStarting] = useState(false);
  const openCheckout = (opts: {
    slug: string;
    priceId: string;
    interval: Interval | 'pass';
    auto?: boolean;
  }) => {
    if (!opts.priceId || starting) return;
    ph?.capture(opts.interval === 'pass' ? 'pass_clicked' : 'subscribe_clicked', {
      tier: opts.slug,
      interval: opts.interval,
      price_id: opts.priceId,
      paddle_env: paddleEnv,
      sku_type: opts.interval === 'pass' ? 'session_pass' : 'subscription',
      price_region: region ?? 'unknown',
      source: checkoutSource ?? 'pricing',
      auto_opened: Boolean(opts.auto),
      signed_in: Boolean(appUserId),
      email_link: Boolean(!appUserId && prefillEmail),
      payments_paused: PAYMENTS_PAUSED,
    });
    if (PAYMENTS_PAUSED) {
      setPausedPlan(planLabel(opts.slug, opts.interval));
      return;
    }
    if (!appUserId && onSignInToCheckout && !guestCheckout) {
      onSignInToCheckout({ slug: opts.slug, interval: opts.interval });
      return;
    }
    const checkoutEmail = customerEmail ?? (appUserId ? undefined : prefillEmail ?? undefined);
    setStarting(true);
    setError(null);
    fetch('/api/stripe/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        // The catalog lookup key (`tier_small_year`, `pass_may_june`), stored where Paddle ids used to be.
        priceKey: opts.priceId,
        from: checkoutSource ?? 'pricing',
        ...(appUserId
          ? {}
          : {
              guestRole:
                studentPasses.some((p) => p.slug === opts.slug) || opts.slug === studentMonthly?.slug
                  ? 'STUDENT'
                  : 'TEACHER',
              ...(checkoutEmail ? { email: checkoutEmail } : {}),
            }),
      }),
    })
      .then(async (res) => {
        const body = (await res.json().catch(() => ({}))) as { url?: string; error?: string; code?: string };
        if (res.ok && body.url) {
          window.location.assign(body.url);
          return;
        }
        if (body.code === 'PAYMENTS_PAUSED') {
          setPausedPlan(planLabel(opts.slug, opts.interval));
        } else {
          setError(body.error || 'Could not start checkout. Please try again.');
        }
        setStarting(false);
      })
      .catch(() => {
        setError('Could not start checkout. Please try again.');
        setStarting(false);
      });
  };

  // A student who closes checkout without paying. Most who leave never pick a
  // payment method, and "no card, a parent has to pay" is the reason they give
  // (checkout survey, Nov 2026), so offer the parent link right then.
  const [leftCheckout, setLeftCheckout] = useState(false);
  const leftCheckoutShownRef = useRef(false);
  // Stripe sends a buyer who backs out to /pricing?payment=cancelled.
  useEffect(() => {
    if (!showPasses || !appUserId || viewerIsTeacher || leftCheckoutShownRef.current) return;
    if (new URLSearchParams(window.location.search).get('payment') !== 'cancelled') return;
    leftCheckoutShownRef.current = true;
    setLeftCheckout(true);
    ph?.capture('nudge_shown', { nudge: 'ask_parent_after_close', surface: 'pricing', price_id: null });
  }, [showPasses, appUserId, viewerIsTeacher, ph]);

  // `?checkout=<slug>` hand-off (Learn paywall, or a signed-out click that went
  // through sign-in): open that plan's checkout as soon as the buyer is signed
  // in, once per page load.
  const autoOpenedRef = useRef(false);
  useEffect(() => {
    if (autoOpenedRef.current || !autoCheckout) return;
    if (currentTier) return;
    if (!PAYMENTS_PAUSED && !appUserId && !guestCheckout) return;
    const teacherTier = teacherTiers.find((t) => t.slug === autoCheckout && !t.contactOnly);
    const pass = studentPasses.find((p) => p.slug === autoCheckout);
    let target: { slug: string; priceId: string; interval: Interval | 'pass' } | null = null;
    if (teacherTier) {
      const tierInterval: Interval = autoInterval === 'year' ? 'year' : 'month';
      const priceId = tierInterval === 'year' ? teacherTier.yearPriceId : teacherTier.monthPriceId;
      if (priceId) target = { slug: teacherTier.slug, priceId, interval: tierInterval };
    } else if (!viewerIsTeacher && pass?.priceId) {
      target = { slug: pass.slug, priceId: pass.priceId, interval: 'pass' };
    } else if (!viewerIsTeacher && studentMonthly?.monthPriceId && autoCheckout === studentMonthly.slug) {
      target = { slug: studentMonthly.slug, priceId: studentMonthly.monthPriceId, interval: 'month' };
    }
    if (!target) return;
    autoOpenedRef.current = true;
    openCheckout({ ...target, auto: true });
  });

  const intervalLabel = interval === 'month' ? 'mo' : 'yr';

  const sessionPasses = studentPasses;
  const featuredSession = sessionPasses.find((p) => p.featured) ?? sessionPasses[0] ?? null;
  const activeSession =
    sessionPasses.find((p) => p.slug === sessionSlug) ?? featuredSession;
  const otherSession = sessionPasses.find((p) => p.slug !== activeSession?.slug) ?? null;

  const reportSeats = (next: number) => {
    const nextBand = teacherBandForStudents(next);
    const caps = LIMITS[nextBand.tier];
    ph?.capture('pricing_teacher_seats_changed', {
      seats: next >= TEACHER_SLIDER_MAX ? 751 : next,
      plan_tier: nextBand.tier,
      max_classes: Number.isFinite(caps.maxClasses) ? caps.maxClasses : null,
      paddle_env: paddleEnv,
    });
  };
  const small = findTierView(teacherTiers, ['small']);
  const band = teacherBandForStudents(seats);
  const selected = findTierView(teacherTiers, band.slugs);
  const selectedLimits = LIMITS[band.tier];
  const seatLabel = seats >= TEACHER_SLIDER_MAX ? '750+' : String(seats);
  const yearlySaving = yearlySavingPct(small ?? selected, quotes);

  const renderPassCard = (pass: StudentPassView) => {
    const passQuote = pass.priceId ? quotes[pass.priceId] : undefined;
    const monthQuote = studentMonthly?.monthPriceId
      ? quotes[studentMonthly.monthPriceId]
      : undefined;
    const total = passQuote?.formatted;
    const months = MONTH_PASS_USD > 0 ? Math.round(pass.wasUsd / MONTH_PASS_USD) : 0;
    const sameCurrency =
      passQuote?.currency != null && passQuote.currency === monthQuote?.currency;
    const offer =
      passQuote?.amount != null && monthQuote?.amount != null && sameCurrency
        ? compareToMonthly({
            monthlyAmount: monthQuote.amount,
            passAmount: passQuote.amount,
            months,
          })
        : null;
    const localizedAway =
      passQuote?.amount != null &&
      (passQuote.currency !== 'USD' || Math.abs(passQuote.amount - pass.listUsd) > 0.02);
    const quotePending = Boolean(loading && pass.priceId && !passQuote);
    const discountPct = offer ? offer.discountPct : localizedAway ? 0 : pass.discountPct;
    // The strike price is the full window (May/June = 10 months). A pass that is
    // not the one we are leading with can have little of that window left, so
    // the "% off" line would oversell it.
    const showDiscount = pass.featured && discountPct > 0;
    const wasLabel =
      offer && passQuote?.currency ? formatMajor(offer.wasAmount, passQuote.currency) : usd(pass.wasUsd);
    const isCurrent = Boolean(currentTier) && pass.slug === currentTier;
    const earlyBird = earlyBirdFor(pass.kind);
    // Prices are tax-inclusive, so the percentage of the shown total is what checkout charges.
    const earlyPrice =
      earlyBird && passQuote?.amount != null && passQuote.currency
        ? formatMajor(passQuote.amount * (1 - earlyBird.percent / 100), passQuote.currency)
        : null;
    // Shown at once, so the card does not lead with the $13 list price.
    const catalogSale = earlyBird && !loading
      ? formatMajor(Number((pass.listUsd * (1 - earlyBird.percent / 100)).toFixed(2)), 'USD')
      : null;
    const chargePrice = earlyPrice ?? catalogSale;
    const canBuy = Boolean(pass.priceId) && !viewerIsTeacher && !isCurrent;
    const price = (
      <>
        {loading && pass.priceId && total === undefined && !chargePrice ? (
          <span className="inline-block h-8 w-24 animate-pulse rounded bg-border/60" />
        ) : (
          <>
            <span className="text-3xl font-bold tracking-tight text-light-text">
              {chargePrice ?? total ?? usd(pass.listUsd)}
            </span>
            {chargePrice ? (
              <span className="text-sm text-dark-text line-through">{total ?? usd(pass.listUsd)}</span>
            ) : (
              showDiscount && <span className="text-sm text-dark-text line-through">{wasLabel}</span>
            )}
          </>
        )}
      </>
    );
    const cta = isCurrent ? (
      <button
        type="button"
        disabled
        className="w-full cursor-default rounded-lg border border-primary/40 px-4 py-2.5 text-sm font-semibold text-primary opacity-70"
      >
        Current pass
      </button>
    ) : viewerIsTeacher ? (
      <p className="text-center text-xs text-dark-text">Student checkout only</p>
    ) : canBuy ? (
      <button
        type="button"
        onClick={() => openCheckout({ slug: pass.slug, priceId: pass.priceId, interval: 'pass' })}
        className="w-full rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors bg-primary text-white hover:bg-primary-hover"
      >
        {pass.kind === 'may_june' ? 'Buy the May/June pass' : 'Buy the Oct/Nov pass'}
        {chargePrice ? ` for ${chargePrice}` : ''}
      </button>
    ) : (
      <button
        type="button"
        disabled
        className="w-full cursor-not-allowed rounded-lg border border-border px-4 py-2.5 text-sm font-semibold text-dark-text opacity-70"
      >
        {pass.priceId ? 'Loading…' : 'Available soon'}
      </button>
    );

    return (
      <div
        key={pass.slug}
        className={`relative flex flex-col rounded-2xl border p-6 backdrop-blur-sm ${
          isCurrent
            ? 'border-primary bg-surface shadow-intense ring-1 ring-primary/50'
            : pass.featured
              ? 'border-primary/60 bg-surface shadow-intense'
              : 'border-border bg-surface/80'
        }`}
      >
        {isCurrent ? (
          <span className="absolute -top-3 right-4 rounded-full bg-primary px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">
            Current pass
          </span>
        ) : (
          pass.featured && (
            <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-primary px-3 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-white">
              Best value
            </span>
          )
        )}
        <h2 className="text-lg font-semibold text-light-text">{pass.name}</h2>
        <p className="mt-1 text-sm text-dark-text">{pass.description}</p>
        <div className="mt-5 flex items-baseline gap-2">{price}</div>
        <p className="mt-1 text-xs text-dark-text">
          One-time · covers until {formatUntil(pass.coversUntil)}
          {!quotePending && showDiscount ? ` · ${discountPct}% less than paying monthly` : ''}
        </p>
        {earlyBird && !isCurrent && (
          <p className="mt-3 rounded-lg border border-success/30 bg-success/10 px-3 py-2 text-xs text-success">
            <span className="font-semibold">{earlyBird.label} until {earlyBird.endsLabel}.</span> The price above is what checkout charges. No code needed.
          </p>
        )}
        {pass.featured && (
          <div className="mt-5">
            <PassMarkSample where="pricing" />
          </div>
        )}
        <ul className="mt-6 flex-1 space-y-2.5">
          {pass.features.map((feature) => (
            <li key={feature} className="flex gap-2 text-sm text-dark-text">
              <CheckIcon />
              <span>{feature}</span>
            </li>
          ))}
        </ul>
        <div className="mt-6">{cta}</div>
        {/* The parent page sells the featured pass, so only that card offers the link. */}
        {appUserId && !viewerIsTeacher && !isCurrent && pass.featured && (
          <div className="mt-3">
            <AskParentButton surface="pricing" until={formatUntil(pass.coversUntil)} />
          </div>
        )}
      </div>
    );
  };

  const renderTeacherCta = (tier: PricingTierView, matchSlugs: readonly string[], featured: boolean) => {
    const priceId = interval === 'month' ? tier.monthPriceId : tier.yearPriceId;
    const isCurrent = currentTier ? matchSlugs.includes(currentTier) : false;
    if (tier.contactOnly) {
      const subject = `${tier.name} plan enquiry`;
      return (
        <Link
          href={`/contact?subject=${encodeURIComponent(subject)}`}
          onClick={() => ph?.capture('contact_sales_clicked', { tier: tier.slug, paddle_env: paddleEnv })}
          className="relative z-10 mt-6 block w-full cursor-pointer rounded-lg bg-primary px-4 py-2.5 text-center text-sm font-semibold text-white transition-colors hover:bg-primary-hover"
        >
          Contact me
        </Link>
      );
    }
    if (isCurrent) {
      return (
        <button
          type="button"
          disabled
          className="mt-6 w-full cursor-default rounded-lg border border-primary/40 px-4 py-2.5 text-sm font-semibold text-primary opacity-70"
        >
          Current plan
        </button>
      );
    }
    if (canManageBilling && !PAYMENTS_PAUSED) {
      return (
        <a
          href="/api/stripe/portal"
          className="mt-6 block w-full rounded-lg border border-primary/40 px-4 py-2.5 text-center text-sm font-semibold text-primary transition-colors hover:bg-primary/10"
        >
          Change plan
        </a>
      );
    }
    if (priceId) {
      return (
        <button
          type="button"
          onClick={() => openCheckout({ slug: tier.slug, priceId, interval })}
          className={`mt-6 w-full rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors ${
            featured
              ? 'bg-primary text-white hover:bg-primary-hover'
              : 'border border-primary/40 text-primary hover:bg-primary/10'
          }`}
        >
          {tier.slug === 'small' ? 'Start with Small class' : `Subscribe to ${tier.name}`}
        </button>
      );
    }
    return (
      <button
        type="button"
        disabled
        className="mt-6 w-full cursor-not-allowed rounded-lg border border-border px-4 py-2.5 text-sm font-semibold text-dark-text opacity-70"
      >
        {priceId ? 'Loading…' : 'Available soon'}
      </button>
    );
  };

  const renderTeacherPrice = (tier: PricingTierView) => {
    const priceId = interval === 'month' ? tier.monthPriceId : tier.yearPriceId;
    const total = priceId ? quotes[priceId]?.formatted : undefined;
    const listFallback = interval === 'month' ? tier.listUsdMonth : tier.listUsdYear;
    if (tier.contactOnly) {
      return <span className="text-3xl font-bold tracking-tight text-light-text">Let&apos;s talk</span>;
    }
    if (loading && priceId && total === undefined) {
      return <span className="inline-block h-8 w-24 animate-pulse rounded bg-border/60" />;
    }
    return (
      <>
        <span className="text-3xl font-bold tracking-tight text-light-text">
          {total ?? (listFallback != null ? usd(listFallback) : '—')}
        </span>
        <span className="text-sm text-dark-text">/{intervalLabel}</span>
        {interval === 'year' && perMonthLabel(tier)}
      </>
    );
  };

  /** "≈ $4.17/mo, billed yearly" beside a yearly price, in the shown currency. */
  const perMonthLabel = (tier: PricingTierView) => {
    const q = tier.yearPriceId ? quotes[tier.yearPriceId] : undefined;
    const amount = q ? q.amount : (tier.listUsdYear ?? null);
    const currency = q ? q.currency : 'USD';
    if (amount == null || !currency) return null;
    return (
      <span className="ml-2 text-xs text-dark-text">
        ≈ {formatMajor(amount / 12, currency)}/mo, billed yearly
      </span>
    );
  };

  return (
    <div>
      {currentPlanLabel && (
        <div className="mb-6 flex flex-col items-center justify-center gap-1.5 rounded-xl border border-primary/40 bg-primary/5 px-4 py-3 text-center sm:flex-row sm:gap-3">
          <span className="text-sm text-light-text">
            You&apos;re on{' '}
            <span className="font-semibold text-primary">{currentPlanLabel}</span>
            {passActiveUntil ? <> until {formatUntil(passActiveUntil)}.</> : '.'}
            {onOldProvider && !PAYMENTS_PAUSED && <> We changed payment provider, so subscribe again below to keep it.</>}
          </span>
          {canManageBilling && !PAYMENTS_PAUSED && (
            <a
              href="/api/stripe/portal"
              className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:text-primary-hover transition-colors"
            >
              Manage subscription →
            </a>
          )}
        </div>
      )}

      {showTeachers && (
        <div className="mb-8 flex flex-col items-center gap-2">
          <div
            role="radiogroup"
            aria-label="Billing interval"
            className="inline-flex items-center gap-1 rounded-full border border-border bg-surface/80 p-1"
          >
            {(['month', 'year'] as const).map((value) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={interval === value}
                onClick={() => {
                  setInterval(value);
                  ph?.capture('pricing_interval_changed', { interval: value, paddle_env: paddleEnv });
                }}
                className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
                  interval === value
                    ? 'bg-primary text-white'
                    : 'text-dark-text hover:text-light-text'
                }`}
              >
                {value === 'month' ? 'Monthly' : 'Yearly'}
                {value === 'year' && yearlySaving != null && (
                  <span
                    className={`ml-1.5 rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                      interval === 'year' ? 'bg-white/20 text-white' : 'bg-primary/15 text-primary'
                    }`}
                  >
                    Save {yearlySaving}%
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      )}

      <PaymentsPausedDialog
        plan={pausedPlan}
        surface={checkoutSource ?? 'pricing'}
        defaultEmail={customerEmail ?? prefillEmail}
        onClose={() => setPausedPlan(null)}
      />

      {PAYMENTS_PAUSED && (
        <div className="mx-auto mb-6 max-w-2xl rounded-xl border border-warning/40 bg-warning/5 px-4 py-3 text-center text-sm text-light-text" role="status">
          Payments are paused while we move to a new payment provider. Pick a plan below to
          leave your email, and we&apos;ll tell you when it&apos;s back. Plans you already paid for keep working.
        </div>
      )}

      {error && !PAYMENTS_PAUSED && (
        <p className="mb-6 text-center text-sm text-error" role="alert">
          {error}
        </p>
      )}

      {showPasses && (
        <section className="mx-auto flex max-w-md flex-col gap-4">
          {leftCheckout && appUserId && !viewerIsTeacher && !currentTier && (
            <div className="rounded-2xl border border-primary/40 bg-primary/[0.07] p-4" role="status">
              <p className="text-sm font-semibold text-light-text">No card? A parent can pay from their phone.</p>
              <p className="mt-1 text-xs text-dark-text leading-relaxed">
                Send them a link. They pay, and the pass goes on your account.
              </p>
              <div className="mt-2">
                <AskParentButton
                  surface="checkout_closed"
                  until={featuredSession ? formatUntil(featuredSession.coversUntil) : undefined}
                />
              </div>
            </div>
          )}
          {viewerIsTeacher && (
            <p className="mb-0 text-center text-sm text-dark-text">
              Session passes and the student plan are for students only. Your classes stay on a teacher plan.
            </p>
          )}

          {activeSession && renderPassCard(activeSession)}

          {activeSession && otherSession && (
            <p className="text-center text-xs text-dark-text">
              <button
                type="button"
                onClick={() => {
                  setSessionSlug(otherSession.slug);
                  ph?.capture('pricing_session_changed', {
                    session: otherSession.kind,
                    paddle_env: paddleEnv,
                  });
                }}
                className="underline decoration-border underline-offset-2 hover:text-light-text"
              >
                {otherSession.kind === 'oct_nov'
                  ? 'Sitting Oct/Nov this year?'
                  : 'Need it until June? See the May/June pass'}
              </button>
            </p>
          )}

          {studentMonthly &&
            (() => {
              const priceId = studentMonthly.monthPriceId;
              const total = priceId ? quotes[priceId]?.formatted : undefined;
              const isCurrent = currentTier === 'student';
              const canBuy = Boolean(priceId) && !viewerIsTeacher && !isCurrent;
              const priceLabel = loading && priceId && total === undefined
                ? null
                : `${total ?? usd(studentMonthly.listUsdMonth)}/mo`;
              const monthlyButton = isCurrent ? (
                canManageBilling && !PAYMENTS_PAUSED ? (
                  <a
                    href="/api/stripe/portal"
                    className="shrink-0 rounded-lg border border-primary/40 px-3 py-2 text-center text-sm font-semibold text-primary transition-colors hover:bg-primary/10"
                  >
                    Manage subscription
                  </a>
                ) : (
                  <span className="shrink-0 text-sm font-semibold text-primary">Current plan</span>
                )
              ) : viewerIsTeacher ? (
                <span className="shrink-0 text-xs text-dark-text">Student checkout only</span>
              ) : canBuy ? (
                <button
                  type="button"
                  onClick={() =>
                    openCheckout({
                      slug: studentMonthly.slug,
                      priceId,
                      interval: 'month',
                    })
                  }
                  className="shrink-0 rounded-lg border border-border px-3 py-2 text-sm font-medium text-dark-text transition-colors hover:border-primary/40 hover:text-light-text"
                >
                  Subscribe monthly
                </button>
              ) : (
                <button
                  type="button"
                  disabled
                  className="shrink-0 cursor-not-allowed rounded-lg border border-border px-3 py-2 text-sm text-dark-text opacity-70"
                >
                  {priceId ? 'Loading…' : 'Available soon'}
                </button>
              );

              if (activeSession) {
                return (
                  <div className="flex flex-col gap-3 rounded-xl border border-border bg-surface/50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="text-sm font-medium text-light-text">Only need a short stretch?</p>
                      <p className="mt-0.5 text-xs text-dark-text">
                        {priceLabel ? `${priceLabel} · ` : ''}
                        renews every month until you cancel
                      </p>
                    </div>
                    {monthlyButton}
                  </div>
                );
              }

              return (
                <div
                  className={`relative flex flex-col rounded-2xl border p-6 backdrop-blur-sm ${
                    isCurrent
                      ? 'border-primary bg-surface shadow-intense ring-1 ring-primary/50'
                      : 'border-border bg-surface/80'
                  }`}
                >
                  {isCurrent && (
                    <span className="absolute -top-3 right-4 rounded-full bg-primary px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">
                      Current plan
                    </span>
                  )}
                  <h2 className="text-lg font-semibold text-light-text">{studentMonthly.name}</h2>
                  <p className="mt-1 text-sm text-dark-text">{studentMonthly.description}</p>
                  <div className="mt-5 flex items-baseline gap-1">
                    {priceLabel == null ? (
                      <span className="inline-block h-8 w-24 animate-pulse rounded bg-border/60" />
                    ) : (
                      <>
                        <span className="text-3xl font-bold tracking-tight text-light-text">
                          {total ?? usd(studentMonthly.listUsdMonth)}
                        </span>
                        <span className="text-sm text-dark-text">/mo</span>
                      </>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-dark-text">Recurring monthly · cancel anytime</p>
                  <ul className="mt-6 flex-1 space-y-2.5">
                    {studentMonthly.features.map((feature) => (
                      <li key={feature} className="flex gap-2 text-sm text-dark-text">
                        <CheckIcon />
                        <span>{feature}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-6 [&_a]:block [&_a]:w-full [&_button]:w-full">{monthlyButton}</div>
                </div>
              );
            })()}
        </section>
      )}

      {showTeachers && (
        <section className={`mx-auto grid max-w-4xl gap-6 ${small ? 'lg:grid-cols-2' : ''}`}>
          {small && (
            <div
              className={`relative flex flex-col rounded-2xl border p-6 backdrop-blur-sm ${
                currentTier === 'small'
                  ? 'border-primary bg-surface shadow-intense ring-1 ring-primary/50'
                  : 'border-border bg-surface/80'
              }`}
            >
              {currentTier === 'small' && (
                <span className="absolute -top-3 right-4 rounded-full bg-primary px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">
                  Current plan
                </span>
              )}
              <h2 className="text-lg font-semibold text-light-text">{small.name}</h2>
              <p className="mt-1 text-sm text-dark-text">{small.description}</p>
              <div className="mt-5 flex items-baseline gap-1">{renderTeacherPrice(small)}</div>
              <CapacityStats maxStudents={LIMITS.small.maxStudentsTotal} />
              {renderTeacherCta(small, ['small'], false)}
              {currentTier !== 'small' && !canManageBilling && (
                <Link
                  href={`/contact?subject=${encodeURIComponent('Small class plan invoice')}`}
                  onClick={() =>
                    ph?.capture('contact_sales_clicked', {
                      tier: 'small',
                      paddle_env: paddleEnv,
                      source: 'invoice',
                    })
                  }
                  className="mt-3 block text-center text-xs text-dark-text hover:text-primary"
                >
                  Need a school invoice? Email me
                </Link>
              )}
              {!currentTier && (
                <div className="mt-auto pt-6">
                  <div className="rounded-xl border border-dashed border-border bg-background/40 px-4 py-3">
                    <p className="text-xs font-medium uppercase tracking-wide text-dark-text">Not sure yet?</p>
                    <p className="mt-1 text-sm text-light-text/90">
                      Start a free class of five students. Assign homework and watch their progress, then upgrade when
                      the rest of the roster joins.
                    </p>
                    <Link
                      href="/classes"
                      onClick={() => ph?.capture('nav_clicked', { destination: '/classes', from: 'pricing_teacher' })}
                      className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-primary hover:text-primary-hover"
                    >
                      Start a free class →
                    </Link>
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="relative flex flex-col rounded-2xl border border-primary/60 bg-surface p-6 shadow-intense backdrop-blur-sm">
            <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-primary px-3 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-white">
              Need more seats
            </span>
            <h2 className="text-lg font-semibold text-light-text">How many students?</h2>

            <div className="mt-6">
              <div className="flex items-end justify-between gap-3">
                <p className="text-4xl font-bold tracking-tight text-light-text">{seatLabel}</p>
                <p className="pb-1 text-sm text-dark-text">students</p>
              </div>
              <input
                type="range"
                min={TEACHER_SLIDER_MIN}
                max={TEACHER_SLIDER_MAX}
                step={1}
                value={seats}
                onChange={(e) => setSeats(Number(e.target.value))}
                onPointerUp={(e) => reportSeats(Number((e.target as HTMLInputElement).value))}
                onKeyUp={(e) => reportSeats(Number((e.target as HTMLInputElement).value))}
                aria-label="Number of students"
                aria-valuetext={`${seatLabel} students, ${selected?.name ?? band.tier} plan`}
                className="relative z-0 mt-4 block h-2 w-full cursor-pointer appearance-none rounded-full bg-border accent-primary"
              />
              <div className="mt-3 flex flex-wrap gap-2">
                {(
                  [
                    [LIMITS.classroom.maxStudentsTotal, '90'],
                    [LIMITS.department.maxStudentsTotal, '250'],
                    [LIMITS.school.maxStudentsTotal, '750'],
                    [TEACHER_SLIDER_MAX, '750+'],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => {
                      setSeats(value);
                      reportSeats(value);
                    }}
                    className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      seats === value
                        ? 'border-primary bg-primary/15 text-primary'
                        : 'border-border text-dark-text hover:text-light-text'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {selected ? (
              <>
                <div className="mt-6 border-t border-border pt-5">
                  <p className="text-xs font-medium uppercase tracking-wide text-primary">{selected.name}</p>
                  <p className="mt-1 text-sm text-dark-text">{selected.description}</p>
                  <div className="mt-4 flex items-baseline gap-1">{renderTeacherPrice(selected)}</div>
                  <CapacityStats maxStudents={selectedLimits.maxStudentsTotal} />
                </div>
                {renderTeacherCta(selected, band.slugs, true)}
              </>
            ) : (
              <p className="mt-6 text-sm text-dark-text">That plan is being finalized — please check back soon.</p>
            )}
          </div>
        </section>
      )}

      {showTeachers && <TeacherCompare />}
    </div>
  );
}
