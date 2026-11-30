'use client';

import { useSession } from 'next-auth/react';
import { useEffect, useState } from 'react';

const WAIT_MS = 30_000;

/**
 * Signed-in buyers land here before the webhook has always written the plan.
 * Say so until the session badge catches up, instead of leaving the header on Free.
 */
export default function PaymentStatusLine() {
  const { data: session, status } = useSession();
  const [fromCheckout, setFromCheckout] = useState(false);
  const [waited, setWaited] = useState(false);

  useEffect(() => {
    const checkout = new URLSearchParams(window.location.search).has('_ptxn');
    setFromCheckout(checkout);
    if (!checkout) return;
    const timer = window.setTimeout(() => setWaited(true), WAIT_MS);
    return () => window.clearTimeout(timer);
  }, []);

  if (!fromCheckout || status !== 'authenticated') return null;
  if (session?.user?.plan && session.user.plan !== 'FREE') {
    return <p className="mt-3 text-sm text-success">Your plan is active on this account.</p>;
  }
  if (waited) {
    return (
      <p className="mt-3 text-sm text-dark-text leading-relaxed">
        Payment received. If the account menu still says Free, refresh this page.
      </p>
    );
  }
  return <p className="mt-3 text-sm text-dark-text leading-relaxed">Switching your plan on — this usually takes a few seconds.</p>;
}
