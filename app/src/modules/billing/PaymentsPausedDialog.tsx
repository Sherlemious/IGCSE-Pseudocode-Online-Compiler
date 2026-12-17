'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, Clock } from 'lucide-react';
import { usePostHog } from 'posthog-js/react';
import Modal from '@/shared/ui/Modal';
import { PAYMENTS_PAUSED_SUBJECT } from './paymentsPaused';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface Props {
  /** The plan or pass they tried to buy, e.g. "Small class (year)"; null closes the dialog. */
  plan: string | null;
  /** Where the buy click came from: `pricing`, `parent_pay`, … */
  surface: string;
  defaultEmail?: string | null;
  onClose: () => void;
}

/**
 * Shown instead of checkout while `PAYMENTS_PAUSED` is on. Saves the email
 * through the contact form route, so it lands in the admin inbox.
 */
export default function PaymentsPausedDialog({ plan, surface, defaultEmail, onClose }: Props) {
  const ph = usePostHog();
  const [email, setEmail] = useState(defaultEmail ?? '');
  const [state, setState] = useState<'idle' | 'sending' | 'done' | 'error'>('idle');
  const [errorText, setErrorText] = useState<string | null>(null);
  const shownFor = useRef<string | null>(null);

  useEffect(() => {
    if (!plan || shownFor.current === plan) return;
    shownFor.current = plan;
    setState('idle');
    setErrorText(null);
    ph?.capture('payments_paused_shown', { plan, surface, has_email: Boolean(defaultEmail) });
  }, [plan, surface, defaultEmail, ph]);

  useEffect(() => {
    if (defaultEmail) setEmail((current) => current || defaultEmail);
  }, [defaultEmail]);

  const trimmed = email.trim();
  const canSend = EMAIL_RE.test(trimmed) && state !== 'sending';

  async function send() {
    if (!canSend || !plan) return;
    setState('sending');
    setErrorText(null);
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: trimmed,
          subject: `${PAYMENTS_PAUSED_SUBJECT}: ${plan}`,
          message: `Wants to buy ${plan} (from ${surface}). Email them when payments are back.`,
          pageUrl: window.location.pathname + window.location.search,
        }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error ?? 'Could not save your email. Please try again.');
      }
      setState('done');
      ph?.capture('payments_paused_email_left', { plan, surface });
    } catch (err) {
      setState('error');
      setErrorText(err instanceof Error ? err.message : 'Could not save your email. Please try again.');
    }
  }

  return (
    <Modal
      open={Boolean(plan)}
      onClose={() => {
        shownFor.current = null;
        onClose();
      }}
      title="Payments are paused for a few days"
      icon={<Clock className="h-4 w-4 text-primary" />}
      widthClass="max-w-md"
    >
      {state === 'done' ? (
        <div className="space-y-3 text-sm">
          <p className="flex items-center gap-2 font-medium text-light-text">
            <Check className="h-4 w-4 text-success" /> Thanks, you&apos;re on the list.
          </p>
          <p className="text-dark-text leading-relaxed">
            We&apos;ll email <span className="text-light-text">{trimmed}</span> as soon as you can buy {plan}.
            Everything free on the site keeps working in the meantime.
          </p>
        </div>
      ) : (
        <form
          className="space-y-3 text-sm"
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
        >
          <p className="text-dark-text leading-relaxed">
            We&apos;re moving to a new payment provider, so checkout is off for now. Leave your email and
            we&apos;ll tell you the moment you can buy <span className="text-light-text">{plan}</span>.
          </p>
          <p className="text-dark-text leading-relaxed">
            Already paid? Your plan is safe and keeps working.
          </p>
          <label className="block">
            <span className="mb-1 block text-xs text-dark-text">Your email</span>
            <input
              type="email"
              required
              autoFocus
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-light-text placeholder:text-dark-text/40 focus:border-primary/50 focus:outline-none"
            />
          </label>
          {errorText && (
            <p className="text-xs text-error" role="alert">
              {errorText}
            </p>
          )}
          <button
            type="submit"
            disabled={!canSend}
            className="w-full rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-primary-hover disabled:opacity-60"
          >
            {state === 'sending' ? 'Saving…' : 'Email me when it’s back'}
          </button>
        </form>
      )}
    </Modal>
  );
}
