import type { Metadata } from 'next';
import Link from 'next/link';
import WelcomeTracker from './WelcomeTracker';
import PaymentStatusLine from './PaymentStatusLine';
import { LogoBadge } from '@/shared/brand';
import { auth } from '@/modules/auth/auth';
import LearnUnlockedLevels from '@/modules/learn/LearnUnlockedLevels';

export const metadata: Metadata = {
  title: 'Welcome',
  description: 'Your payment is confirmed.',
  // Post-checkout landing — not a page we want indexed.
  robots: { index: false, follow: false },
  alternates: { canonical: '/welcome' },
};

interface Props {
  searchParams: Promise<{ guest?: string; linked?: string }>;
}

export default async function WelcomePage({ searchParams }: Props) {
  const session = await auth();
  const teacher = session?.user?.role === 'TEACHER';
  const params = await searchParams;
  // Paid without an account: the webhook made one on the email they paid with.
  const guest = !session?.user && params.guest === '1';
  // Paid signed out from an email link: the account already exists (no claim email).
  const linked = params.linked === '1';
  return (
    <div className="flex-1 min-h-0 overflow-y-auto bg-background bg-dot-grid scrollbar-pretty">
      <WelcomeTracker />
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 70% 45% at 50% -10%, rgba(var(--color-primary-rgb), 0.12) 0%, transparent 70%)',
        }}
      />

      <div className="relative mx-auto flex w-full max-w-lg flex-col items-center px-4 py-16 text-center sm:py-24">
        <div className="w-full rounded-2xl border border-border bg-surface/80 backdrop-blur-sm p-6 sm:p-8 shadow-intense">
          <LogoBadge size={64} animate className="mx-auto mb-4" />
          {guest && linked ? (
            <>
              <p className="mono-label text-primary mb-3">Payment confirmed</p>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-light-text">Your plan is on your account</h1>
              <p className="mt-3 text-sm text-dark-text leading-relaxed">
                Sign in the way you usually do and everything is unlocked. The plan is usually on within a few seconds.
                Your receipt is on its way to your email.
              </p>
              <p className="mt-3 text-xs text-dark-text leading-relaxed">
                Changed the email in checkout? Then the plan is on that address instead, and we emailed it a link to
                set a password.
              </p>
              <Link
                href="/auth/signin?callbackUrl=%2Flearn"
                className="mt-6 inline-flex items-center justify-center min-h-11 px-5 rounded-lg bg-primary text-white text-sm font-semibold hover:bg-primary-hover"
              >
                Sign in
              </Link>
            </>
          ) : guest ? (
            <>
              <p className="mono-label text-primary mb-3">Payment confirmed</p>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-light-text">Check your email</h1>
              <p className="mt-3 text-sm text-dark-text leading-relaxed">
                Your plan is on an account for the email you paid with. We sent that address a link to set a
                password. It can take a minute or two to arrive.
              </p>
              <p className="mt-3 text-sm text-dark-text leading-relaxed">
                Paid with a Google address? Skip the email and{' '}
                <Link href="/auth/signin?callbackUrl=%2Fwelcome" className="text-primary hover:text-primary-hover">
                  continue with Google
                </Link>
                .
              </p>
            </>
          ) : teacher ? (
            <>
              <p className="mono-label text-primary mb-3">Subscription confirmed</p>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-light-text">
                You&apos;re all set
              </h1>
              <p className="mt-3 text-sm text-dark-text leading-relaxed">
                Thanks for subscribing. Your plan is active — a receipt is on its way to your email.
              </p>
              <PaymentStatusLine />

              <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center">
                <Link
                  href="/classes"
                  className="rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-white hover:bg-primary-hover transition-colors"
                >
                  Go to my classes
                </Link>
                <Link
                  href="/"
                  className="rounded-lg border border-primary/40 px-4 py-2.5 text-sm font-semibold text-primary hover:bg-primary/10 transition-colors"
                >
                  Open the editor
                </Link>
              </div>
            </>
          ) : (
            <>
              <p className="mono-label text-primary mb-3">Payment confirmed</p>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-light-text">
                Levels 4–10 are unlocked
              </h1>
              <p className="mt-3 text-sm text-dark-text leading-relaxed">
                Go straight to the topic you need — every level opens at its first lesson. A receipt
                is on its way to your email.
              </p>
              <PaymentStatusLine />
              <LearnUnlockedLevels />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
