'use client';

import { useSession } from 'next-auth/react';
import { useEffect, useRef } from 'react';
import { CHECKOUT_COMPLETED_EVENT } from '@/modules/billing/checkoutEvents';

const POLL_MS = 2_000;
const POLL_FOR_MS = 30_000;

interface PlanSnap {
  plan?: string | null;
  tier?: string | null;
  exp?: string | null;
}

function snap(session: { user?: { plan?: string | null; planTier?: string | null; planExpiresAt?: string | null } } | null | undefined): PlanSnap {
  return {
    plan: session?.user?.plan,
    tier: session?.user?.planTier,
    exp: session?.user?.planExpiresAt,
  };
}

function planChanged(before: PlanSnap, after: PlanSnap): boolean {
  if (!after.plan || after.plan === 'FREE') return false;
  return after.plan !== before.plan || after.tier !== before.tier || after.exp !== before.exp;
}

/**
 * After a successful checkout, pull the new plan into the session every couple
 * of seconds until it differs from the pre-payment one. The header badge reads
 * the session, and nothing else refetches it, so without this it stays Free
 * for the rest of the visit.
 */
export default function PlanRefresh() {
  const { data: session, status, update } = useSession();
  const sessionRef = useRef(session);
  const startedRef = useRef(false);

  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  useEffect(() => {
    if (status !== 'authenticated') return;
    let cancelled = false;
    let timer = 0;

    const poll = () => {
      if (startedRef.current || cancelled) return;
      startedRef.current = true;
      const before = snap(sessionRef.current);
      const deadline = Date.now() + POLL_FOR_MS;

      const tick = async () => {
        if (cancelled) return;
        const next = await update({ awaitingPayment: true });
        if (cancelled) return;
        if (planChanged(before, snap(next)) || Date.now() >= deadline) return;
        timer = window.setTimeout(() => void tick(), POLL_MS);
      };
      void tick();
    };

    const onCheckout = () => poll();
    window.addEventListener(CHECKOUT_COMPLETED_EVENT, onCheckout);
    const params = new URLSearchParams(window.location.search);
    if (window.location.pathname === '/welcome' || params.has('_ptxn') || params.has('session_id')) poll();

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      window.removeEventListener(CHECKOUT_COMPLETED_EVENT, onCheckout);
    };
  }, [status, update]);

  return null;
}
