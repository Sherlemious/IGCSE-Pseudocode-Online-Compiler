'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { usePostHog } from 'posthog-js/react';
import { UserPlus } from 'lucide-react';
import AuthSheet from '@/modules/auth/AuthSheet';
import { SITE_NAME, SUPPORT_EMAIL } from '@/shared/lib/seo';
import { studentCheckoutSlug } from './paddle/passes';
import { planBadge } from './planDisplay';
import PricingAudiencePicker, { PricingSwitchLink } from './PricingAudiencePicker';
import PricingClient, {
  type PricingTierView,
  type StudentMonthlyView,
  type StudentPassView,
} from './PricingClient';

type PricingView = 'choose' | 'student' | 'teacher';

function studentBlurb(passes: StudentPassView[]): string {
  const featured = passes.find((p) => p.featured) ?? passes[0];
  if (featured?.kind === 'may_june') {
    return 'One payment covers you until 30 June. Month-by-month is there if you only need a short stretch.';
  }
  if (featured?.kind === 'oct_nov') {
    return 'One payment covers you until 30 November. Month-by-month is there if you only need a short stretch.';
  }
  return '$1.99/month for the full practice and exam library. Cancel anytime.';
}

function PricingViewInner({
  teacherTiers,
  studentMonthly,
  studentPasses,
  paddleEnv,
}: {
  teacherTiers: PricingTierView[];
  studentMonthly: StudentMonthlyView | null;
  studentPasses: StudentPassView[];
  paddleEnv: string;
}) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { data: session, status: sessionStatus, update: updateSession } = useSession();
  const ph = usePostHog();

  // `?checkout=<slug>` opens that plan's checkout, but only once signed in:
  // without an account the purchase can only be matched by the email typed at
  // checkout, which often isn't the account email. The Learn paywall links here
  // with the featured session pass; a signed-out click on any buy button sets it too.
  // Either way, sign them in first, in place, then checkout opens.
  const checkoutFrom = searchParams.get('from');
  const checkoutSlug = searchParams.get('checkout');
  const checkoutForTeacher =Boolean(checkoutSlug && teacherTiers.some((t) => t.slug === checkoutSlug));
  // "Pay without an account": Stripe Checkout opens straight away and the webhook puts
  // the plan on the account for the email paid with (made if missing). Since
  // sign-in-first shipped, most signed-out buyers closed the sign-in sheet.
  const [guestCheckout, setGuestCheckout] = useState(false);
  // `&email=` on a buy link in our own emails (PostHog fills it per recipient).
  // People read those emails on their phone, where they aren't signed in, and
  // the sign-in sheet lost all of them (Nov 2026 sale: 66 shown, 0 bought). With
  // the email in the link, Stripe opens straight away with it filled in, and the
  // webhook puts the plan on the account with that email. A forged link can only
  // pay for someone else's plan, so the email needs no signature. Read once and
  // then dropped from the URL, so it doesn't sit in pageview URLs.
  const [linkEmail] = useState(() => {
    const raw = searchParams.get('email')?.trim() ?? '';
    return raw.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw) ? raw : null;
  });
  const emailLinkCheckout = Boolean(checkoutSlug && linkEmail) && sessionStatus === 'unauthenticated';
  useEffect(() => {
    if (!searchParams.has('email')) return;
    const next = new URLSearchParams(searchParams.toString());
    next.delete('email');
    router.replace(`/pricing?${next.toString()}`, { scroll: false });
  }, [router, searchParams]);
  const needsSignInForCheckout =
    Boolean(checkoutSlug) && sessionStatus === 'unauthenticated' && !guestCheckout && !emailLinkCheckout;
  const [checkoutAuthOpen, setCheckoutAuthOpen] = useState(false);
  const payAsGuest = () => {
    ph?.capture('pricing_guest_checkout_chosen', { source: checkoutFrom ?? 'unknown', tier: checkoutSlug, paddle_env: paddleEnv });
    setGuestCheckout(true);
    setCheckoutAuthOpen(false);
  };
  useEffect(() => {
    if (!needsSignInForCheckout) return;
    setCheckoutAuthOpen(true);
    ph?.capture('pricing_signin_prompt_shown', {
      source: checkoutFrom ?? 'unknown',
      tier: checkoutSlug,
      paddle_env: paddleEnv,
    });
  }, [needsSignInForCheckout, checkoutFrom, checkoutSlug, ph, paddleEnv]);
  const signInToCheckout = ({ slug, interval }: { slug: string; interval: string }) => {
    const next = new URLSearchParams(searchParams.toString());
    next.set('checkout', slug);
    if (interval === 'year') next.set('interval', 'year');
    else next.delete('interval');
    if (!next.get('from')) next.set('from', 'pricing');
    router.replace(`/pricing?${next.toString()}`, { scroll: false });
    // Same URL after a dismissed sheet won't re-run the effect above.
    setCheckoutAuthOpen(true);
  };
  const checkoutReturnPath =
    typeof window !== 'undefined'
      ? `${window.location.pathname}${window.location.search}`
      : `/pricing?view=student&checkout=${studentCheckoutSlug()}`;
  const portalFailed = searchParams.get('portal') === 'error';

  useEffect(() => {
    if (searchParams.get('reason') == null) return;
    const next = new URLSearchParams(searchParams.toString());
    next.delete('reason');
    const qs = next.toString();
    router.replace(qs ? `/pricing?${qs}` : '/pricing', { scroll: false });
  }, [router, searchParams]);

  const viewParam = searchParams.get('view');
  const role = session?.user?.role;
  const defaultView: PricingView = !session
    ? 'choose'
    : role === 'STUDENT'
      ? 'student'
      : 'teacher';
  const view: PricingView =
    viewParam === 'student' || viewParam === 'teacher' ? viewParam : defaultView;

  const showTeachers = view === 'teacher';
  const showPasses = view === 'student';
  const viewerIsTeacher = role === 'TEACHER';

  const [now] = useState(() => Date.now());
  const passActiveUntil =
    session?.user?.planExpiresAt && new Date(session.user.planExpiresAt).getTime() > now
      ? session.user.planExpiresAt
      : null;
  const currentTier = session?.user?.planTier ?? null;
  const currentPlanLabel = currentTier
    ? planBadge({
        plan: session?.user?.plan,
        planTier: currentTier,
        legacyCapacity: session?.user?.legacyCapacity,
        planExpiresAt: session?.user?.planExpiresAt ? new Date(session.user.planExpiresAt) : null,
      }).label
    : null;
  // Only a Stripe subscription can be managed: a pass has nothing to change.
  const canManageBilling = Boolean(session?.user?.hasStripeSubscription);
  // A plan bought through the old provider can't be changed or renewed there,
  // so its owner gets the normal buy buttons, including for the same plan.
  const onOldProvider = Boolean(
    session?.user?.hasPaddleSubscription && !canManageBilling && currentTier && !currentTier.startsWith('student-'),
  );

  const switchTo =
    view === 'student' && teacherTiers.length
      ? { href: '/pricing?view=teacher', label: 'Teaching a class? See teacher plans →' }
      : view === 'teacher'
        ? { href: '/pricing?view=student', label: 'Looking for a student plan? →' }
        : null;

  const empty =
    (showTeachers ? teacherTiers.length === 0 : true) &&
    (showPasses ? !studentMonthly && studentPasses.length === 0 : true);

  const heading = useMemo(() => {
    if (view === 'choose') return 'Who are you buying for?';
    if (view === 'student') return 'Student plans';
    return 'Plans for teachers';
  }, [view]);

  return (
    <div className="flex-1 min-h-0 overflow-y-auto bg-background bg-dot-grid scrollbar-pretty">
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 70% 45% at 50% -10%, rgba(var(--color-primary-rgb), 0.12) 0%, transparent 70%)',
        }}
      />

      <div className="relative mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
        <div className="mb-8 text-center">
          <p className="mono-label text-primary mb-3">Plans</p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-light-text">{heading}</h1>
          <p className="mx-auto mt-3 max-w-2xl text-sm text-light-text/90 leading-relaxed">
            {view === 'choose' ? (
              'Pick student or teacher and we will show the right prices — not both at once.'
            ) : view === 'student' ? (
              <>
                {studentBlurb(studentPasses)} The {SITE_NAME} editor stays free; a plan unlocks
                the practice and exam library. See{' '}
                <Link href="/compare" className="text-primary hover:text-primary-hover">
                  what Student includes
                </Link>
                .
              </>
            ) : (
              <>
                Your students get the full library without paying. You get autograded homework,
                your own questions and a mark book.
              </>
            )}
          </p>
        </div>

        {portalFailed && (
          <div
            className="mb-8 rounded-xl border border-error/40 bg-error/10 px-4 py-3 text-center"
            role="alert"
          >
            <p className="text-sm text-light-text">
              We couldn&apos;t open the billing portal. Email{' '}
              <a
                href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent('Billing portal — update payment or cancel')}`}
                className="font-medium text-primary hover:text-primary-hover"
              >
                {SUPPORT_EMAIL}
              </a>{' '}
              from this account to update your payment method or cancel.
            </p>
          </div>
        )}

        {switchTo && (
          <div className={`mb-8 text-center ${portalFailed ? '' : '-mt-2'}`}>
            <PricingSwitchLink
              href={switchTo.href}
              audience={view === 'student' ? 'teacher' : 'student'}
              paddleEnv={paddleEnv}
              className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:text-primary-hover transition-colors"
            >
              {switchTo.label}
            </PricingSwitchLink>
            {!session && (
              <>
                <span className="mx-2 text-dark-text/50">·</span>
                <PricingSwitchLink
                  href="/pricing"
                  audience="choose"
                  paddleEnv={paddleEnv}
                  className="inline-flex items-center gap-1 text-sm font-medium text-dark-text hover:text-light-text transition-colors"
                >
                  Choose again
                </PricingSwitchLink>
              </>
            )}
          </div>
        )}

        {needsSignInForCheckout && (
          <div className="mb-8 mx-auto max-w-xl rounded-2xl border border-primary/30 bg-primary/[0.06] p-5 text-center">
            <p className="text-sm font-semibold text-light-text">
              {checkoutForTeacher ? 'Sign in first so the plan goes on your account' : 'Pay now, or sign in so it goes on your account'}
            </p>
            <p className="mt-1 text-xs text-dark-text">
              {checkoutForTeacher
                ? 'Use the account you teach with. Checkout opens right after, and the plan covers your classes on that account.'
                : 'Checkout opens either way. Signing in puts levels 4–10 on the account you study with.'}
            </p>
            {!checkoutForTeacher && (
              <button
                type="button"
                onClick={payAsGuest}
                className="mt-3 inline-flex items-center min-h-10 px-4 rounded-lg bg-primary text-sm font-semibold text-white hover:bg-primary-hover"
              >
                Pay without an account
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                ph?.capture('pricing_signin_prompt_clicked', { source: checkoutFrom ?? 'unknown', paddle_env: paddleEnv });
                setCheckoutAuthOpen(true);
              }}
              className={`mt-3 inline-flex items-center gap-1.5 min-h-10 px-4 rounded-lg text-sm font-medium ${
                checkoutForTeacher
                  ? 'bg-primary/15 text-primary hover:bg-primary/25'
                  : 'ml-2 border border-border text-light-text hover:bg-surface'
              }`}
            >
              <UserPlus size={14} />
              Sign in to continue
            </button>
            {checkoutForTeacher && (
              <button
                type="button"
                onClick={payAsGuest}
                className="mt-3 ml-2 inline-flex items-center min-h-10 px-4 rounded-lg border border-border text-sm font-medium text-light-text hover:bg-surface"
              >
                Pay without an account
              </button>
            )}
          </div>
        )}

        {checkoutAuthOpen && needsSignInForCheckout && (
          <AuthSheet
            ariaLabel={checkoutForTeacher ? 'Sign in to buy a teacher plan' : 'Sign in to unlock the Student plan'}
            headerLabel={checkoutForTeacher ? 'Teacher plan' : 'Student plan'}
            headerIcon={UserPlus}
            title={checkoutForTeacher ? "Sign in, then we'll open checkout." : 'Pay for the pass'}
            description={
              checkoutForTeacher
                ? 'The plan attaches to the account you sign in with, so use the one you teach with.'
                : 'Pay with the email you have a card for. Or sign in below and the pass goes on that account.'
            }
            signInSource="pricing_checkout"
            role={checkoutForTeacher ? 'TEACHER' : 'STUDENT'}
            altAction={{
              label: 'Pay without an account',
              hint: 'We put the plan on an account for the email you pay with and email you a link to set a password.',
              emphasis: checkoutForTeacher ? undefined : 'primary',
              onClick: payAsGuest,
            }}
            googleCallbackUrl={checkoutReturnPath}
            onClose={() => {
              ph?.capture('pricing_signin_prompt_dismissed', { source: checkoutFrom ?? 'unknown', paddle_env: paddleEnv });
              setCheckoutAuthOpen(false);
            }}
            onFlushBeforeOAuth={() => {}}
            onAuthenticated={async () => {
              ph?.capture('pricing_signin_prompt_completed', { source: checkoutFrom ?? 'unknown', paddle_env: paddleEnv });
              await updateSession({});
              setCheckoutAuthOpen(false);
            }}
          />
        )}

        {view === 'choose' ? (
          <PricingAudiencePicker paddleEnv={paddleEnv} />
        ) : empty ? (
          <div className="rounded-2xl border border-border bg-surface/80 p-8 text-center text-sm text-dark-text">
            Pricing is being finalized — please check back soon.
          </div>
        ) : (
          <>
            <PricingClient
              teacherTiers={showTeachers ? teacherTiers : []}
              studentMonthly={showPasses ? studentMonthly : null}
              studentPasses={showPasses ? studentPasses : []}
              showTeachers={showTeachers}
              showPasses={showPasses}
              viewerIsTeacher={viewerIsTeacher}
              customerEmail={session?.user?.email ?? undefined}
              appUserId={session?.user?.id}
              currentTier={onOldProvider ? null : currentTier}
              currentPlanLabel={currentPlanLabel}
              passActiveUntil={passActiveUntil}
              canManageBilling={canManageBilling}
              onOldProvider={onOldProvider}
              paddleEnv={paddleEnv}
              autoCheckout={checkoutSlug}
              autoInterval={searchParams.get('interval')}
              checkoutSource={checkoutFrom}
              onSignInToCheckout={signInToCheckout}
              guestCheckout={(guestCheckout || emailLinkCheckout) && !session}
              prefillEmail={emailLinkCheckout ? linkEmail : null}
            />
          </>
        )}

        <p className="mt-8 text-center text-sm text-dark-text">
          Payments are processed by Stripe. See the{' '}
          <Link href="/refund" className="text-primary hover:text-primary-hover transition-colors font-medium">
            Refund Policy
          </Link>{' '}
          for cancellations and refunds.
        </p>
      </div>
    </div>
  );
}

export default function PricingPageClient(props: {
  teacherTiers: PricingTierView[];
  studentMonthly: StudentMonthlyView | null;
  studentPasses: StudentPassView[];
  paddleEnv: string;
}) {
  return (
    <Suspense fallback={<div className="flex-1 bg-background" />}>
      <PricingViewInner {...props} />
    </Suspense>
  );
}
