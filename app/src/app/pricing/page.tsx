import type { Metadata } from 'next';
import { passPriceKey, tierPriceKey, TIER_PRICES_USD_CENTS } from '@/modules/billing/stripe/catalog';
import { SHARE_IMAGE, SITE_URL } from '@/shared/lib/seo';
import PricingPageClient from '@/modules/billing/PricingPageClient';
import { type PricingTierView, type StudentMonthlyView, type StudentPassView } from '@/modules/billing/PricingClient';
import { TIER_COPY } from '@/modules/billing/tierCopy';
import {
  expiryForPurchase,
  featuredPassKind,
  visiblePasses,
} from '@/modules/billing/paddle/passes';

export const metadata: Metadata = {
  title: 'Pricing',
  description:
    'Student monthly access at $1.99, optional exam-series passes, and teacher plans priced by how many students you teach.',
  alternates: { canonical: '/pricing' },
  openGraph: {
    title: 'Pricing',
    description:
      'Teacher plans priced by student capacity, plus a $1.99/month student plan and exam-series passes.',
    url: `${SITE_URL}/pricing`,
    type: 'website',
    images: [SHARE_IMAGE],
  },
};

export const revalidate = 86400;

function passDescription(kind: string): { description: string; features: string[] } {
  if (kind === 'may_june') {
    return {
      description: 'One payment covers practice and exams until 30 June.',
      features: [
        'Full practice + exam library until 30 June',
        'A marked result on every 15-mark question, 20 a day',
        'Unlimited saved solutions',
        'Personal progress analytics',
        'Does not auto-renew',
      ],
    };
  }
  if (kind === 'oct_nov') {
    return {
      description: 'Sit the Oct/Nov series. One payment, no auto-renew.',
      features: [
        'Full practice + exam library until 30 November',
        'A marked result on every 15-mark question, 20 a day',
        'Unlimited saved solutions',
        'Personal progress analytics',
        'Does not auto-renew',
      ],
    };
  }
  return {
    description: 'Sit this exam series. One payment, no auto-renew.',
    features: [
      'Full practice + exam library until the series ends',
        'A marked result on every 15-mark question, 20 a day',
      'Unlimited saved solutions',
      'Personal progress analytics',
      'Does not auto-renew',
    ],
  };
}

const TEACHER_SLUGS = ['small', 'starter', 'pro', 'department', 'school'] as const;

/** Amounts and price keys come from the Stripe catalog in code, so this page needs no key and no database. */
function teacherTierViews(): PricingTierView[] {
  const paid = TEACHER_SLUGS.map((slug) => ({
    slug,
    ...TIER_COPY[slug],
    monthPriceId: tierPriceKey(slug, 'month'),
    yearPriceId: tierPriceKey(slug, 'year'),
    contactOnly: false,
    listUsdMonth: TIER_PRICES_USD_CENTS[slug].month / 100,
    listUsdYear: TIER_PRICES_USD_CENTS[slug].year / 100,
  }));
  return [...paid, { slug: 'advanced', ...TIER_COPY.advanced, monthPriceId: '', yearPriceId: '', contactOnly: true }];
}

export default function PricingPage() {
  // Analytics label only. The real mode follows the server's Stripe key.
  const billingEnv = process.env.NODE_ENV === 'production' ? 'stripe_live' : 'stripe_test';
  const now = new Date();

  const featuredKind = featuredPassKind(now);

  const studentPasses: StudentPassView[] = visiblePasses(now)
    .filter((pass): pass is typeof pass & { kind: 'may_june' | 'oct_nov' } => pass.kind !== 'month')
    .map((pass) => {
      const copy = passDescription(pass.kind);
      return {
        slug: pass.tier,
        kind: pass.kind,
        name: pass.label,
        description: copy.description,
        features: copy.features,
        priceId: passPriceKey(pass.kind),
        listUsd: pass.listUsd,
        wasUsd: pass.wasUsd,
        discountPct: pass.discountPct,
        coversUntil: expiryForPurchase(pass, { now }).toISOString(),
        featured: pass.kind === featuredKind,
      };
    });

  const studentCopy = TIER_COPY.student;
  const studentMonthly: StudentMonthlyView | null = {
    slug: 'student',
    name: studentCopy.name,
    description: studentCopy.description,
    features: studentCopy.features,
    monthPriceId: tierPriceKey('student', 'month'),
    listUsdMonth: TIER_PRICES_USD_CENTS.student.month / 100,
  };

  return (
    <PricingPageClient
      teacherTiers={teacherTierViews()}
      studentMonthly={studentMonthly}
      studentPasses={studentPasses}
      paddleEnv={billingEnv}
    />
  );
}
