import 'next-auth';
import 'next-auth/jwt';

declare module 'next-auth' {
  interface Session {
    user: {
      id: string;
      name?: string | null;
      email?: string | null;
      image?: string | null;
      plan: string; // 'FREE' | 'STUDENT' | 'STARTER' | 'PRO' | 'SCHOOL'
      role: string; // 'STUDENT' | 'TEACHER' | 'ADMIN'
      planTier?: string | null; // marketing tier slug for display, set by the billing webhook
      legacyCapacity?: boolean;
      planExpiresAt?: string | null;
      ownsClass?: boolean;
      roleChosen?: boolean;
      hasPaddleCustomer?: boolean;
      hasPaddleSubscription?: boolean;
      /** Has a running Stripe subscription (cleared when it ends), so there is something to manage in the portal. */
      hasStripeSubscription?: boolean;
      /** The email is proven (verified, or an OAuth-only account); gates ADMIN_EMAILS. */
      emailTrusted?: boolean;
    };
  }

  interface User {
    plan: string;
    role: string;
    planTier?: string | null;
    legacyCapacity?: boolean;
  }
}

declare module 'next-auth/jwt' {
  interface JWT {
    id: string;
    plan: string;
    role: string;
    planTier?: string | null;
    legacyCapacity?: boolean;
    planExpiresAt?: string | null;
    ownsClass?: boolean;
    roleChosen?: boolean;
    refreshedAt?: number; // epoch ms of the last DB re-read of plan/role/planTier
    /** Epoch ms. While this is in the future, every session read reloads the plan. */
    awaitingPaymentUntil?: number;
    hasPaddleCustomer?: boolean;
    hasPaddleSubscription?: boolean;
    hasStripeSubscription?: boolean;
    emailTrusted?: boolean;
  }
}
