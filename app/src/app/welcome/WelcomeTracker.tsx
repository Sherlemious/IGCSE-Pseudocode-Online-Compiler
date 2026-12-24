'use client';

import { useEffect, useRef } from 'react';
import { usePostHog } from 'posthog-js/react';

/**
 * Fires the post-checkout landing event once. Rendered on `/welcome`, which
 * Stripe redirects to on a successful checkout (`session_id`; older Paddle
 * checkouts carried `_ptxn`). Renders nothing.
 */
export default function WelcomeTracker() {
  const ph = usePostHog();
  const firedRef = useRef(false);

  useEffect(() => {
    if (!ph || firedRef.current) return;
    firedRef.current = true;
    const query = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
    const transaction = query?.get('session_id') ?? query?.get('_ptxn') ?? null;
    ph.capture('checkout_success_viewed', { transaction: transaction ?? null });
  }, [ph]);

  return null;
}
