import { revalidateTag, unstable_cache } from 'next/cache';
import { isAdmin } from '@/modules/admin/isAdmin';
import { freshPrisma, prisma } from '@/shared/db';
import type { Plan, Prisma } from '@prisma/client';
import { LEGACY_STARTER_LIMITS, LIMITS, type Tier, type TierLimits } from './limits';

/**
 * Teacher-tier entitlements — the single source of truth for what a user's plan
 * allows. API routes, the classes UI, and the Paddle billing webhook all read
 * tiers and limits from here so the rules never drift.
 *
 * Paid ladder is priced by **total student capacity** for new checkouts.
 * Teachers who already had a paid plan at cutover keep `legacyCapacity` and
 * the limits they bought (Starter: 3 classes × 30 per class, no cross-class
 * total; Pro/School: unlimited). Student session passes never grant teaching
 * capacity and never set `legacyCapacity`.
 *
 * Bands (class-capacity axis):
 *   free       — 1 class, 5 students; also where student passes land.
 *   small      — 10 students total. Rides on `Plan.STARTER` with
 *                `planTier = 'small'`, so it needs no schema change.
 *   starter    — 30 students total (new checkouts).
 *   classroom  — 90 students. Sold as the $15 tier (was "Pro").
 *   department — 250 students.
 *   school     — 750 students.
 *
 * Each band also carries a hidden `maxClasses` (see limits.ts) that only exists to
 * stop abuse. It is never shown to teachers.
 *   campus     — unlimited (contact-only; was "Advanced").
 *   pro        — unlimited; grandfathered Pro subscribers only.
 */

export type { Tier, TierLimits } from './limits';
export { LEGACY_STARTER_LIMITS, LIMITS, teacherBandForStudents } from './limits';

/**
 * Marketing slug → capacity tier. `pro` maps to Classroom for *new* buyers of
 * the existing $15 price; grandfathered Pro users are handled in `tierForUser`
 * via `legacyCapacity` and stay on unlimited `pro`.
 */
const SLUG_TO_TIER: Record<string, Tier> = {
  small: 'small',
  starter: 'starter',
  classroom: 'classroom',
  pro: 'classroom',
  department: 'department',
  school: 'school',
  campus: 'campus',
  advanced: 'campus',
};

const PLAN_TO_TIER: Record<Plan, Tier> = {
  FREE: 'free',
  STUDENT: 'free',
  STARTER: 'starter',
  PRO: 'classroom',
  SCHOOL: 'school',
};

export interface PlanHolder {
  plan: Plan;
  trialEndsAt: Date | null;
  planExpiresAt?: Date | null;
  planTier?: string | null;
  legacyCapacity?: boolean | null;
}

/** Identity fields needed to apply the admin Pro overlay without a DB plan. */
export interface AdminAccount {
  email?: string | null;
  role?: string | null;
  emailVerified?: Date | null;
  password?: string | null;
}

/**
 * Overlay used when `isAdmin` is true. Grandfathered Pro (unlimited). Never
 * written to `User.plan` — the admin user list still shows the stored row.
 */
export const ADMIN_PRO_HOLDER: PlanHolder = {
  plan: 'PRO',
  trialEndsAt: null,
  planExpiresAt: null,
  planTier: 'pro',
  legacyCapacity: true,
};

/**
 * When `admin` is true, a missing or FREE holder becomes grandfathered Pro so
 * an env/role admin is entitled without a Paddle row.
 */
export function holderWithAdminAccess(holder: PlanHolder | null, admin: boolean): PlanHolder | null {
  if (admin) return ADMIN_PRO_HOLDER;
  return holder;
}

export function entitlementsForHolder(
  holder: PlanHolder | null,
  admin: boolean,
): { tier: Tier; limits: TierLimits } {
  const resolved = holderWithAdminAccess(holder, admin);
  if (!resolved) return { tier: 'free', limits: LIMITS.free };
  return { tier: tierForUser(resolved), limits: limitsForUser(resolved) };
}

/**
 * Same rule as the JWT: a password account is trusted only after verify;
 * an OAuth-only account (no password) got its address from the provider.
 * `password` omitted (`undefined`) does not count as trusted.
 */
export function isAdminAccount(user: AdminAccount): boolean {
  const emailTrusted = Boolean(user.emailVerified) || user.password === null || user.password === '';
  return isAdmin(user.email, user.role, emailTrusted);
}

/** Resolve seat caps / premium for a class owner, including env admins. */
export function entitledHolder(owner: PlanHolder & AdminAccount): PlanHolder {
  return holderWithAdminAccess(owner, isAdminAccount(owner)) ?? owner;
}

/** Fields needed to resolve a class owner's seat cap (and admin Pro overlay). */
export const OWNER_PLAN_SELECT = {
  plan: true,
  planTier: true,
  trialEndsAt: true,
  planExpiresAt: true,
  legacyCapacity: true,
  email: true,
  role: true,
  emailVerified: true,
  password: true,
} as const;

/** True when a paid plan is present and not past its (optional) expiry. */
export function isPlanActive(user: Pick<PlanHolder, 'plan' | 'planExpiresAt'>): boolean {
  if (user.plan === 'FREE') return false;
  if (user.planExpiresAt && user.planExpiresAt.getTime() <= Date.now()) return false;
  return true;
}

/**
 * Coarse tier from the Plan enum (no slug). Used for "is this class owner a
 * paying teacher?" — a student pass maps to free and does not confer a class.
 * An active trial lifts to Classroom-level access.
 */
export function resolveTier(user: { plan: Plan; trialEndsAt: Date | null }): Tier {
  if (user.trialEndsAt && user.trialEndsAt.getTime() > Date.now()) return 'classroom';
  return PLAN_TO_TIER[user.plan] ?? 'free';
}

/**
 * Precise capacity tier. Grandfathered teachers keep `pro` (unlimited) or
 * Starter-with-legacy-limits rather than the new Classroom/30-total bands.
 */
export function tierForUser(user: PlanHolder): Tier {
  if (user.trialEndsAt && user.trialEndsAt.getTime() > Date.now()) return 'classroom';
  if (!isPlanActive(user)) return 'free';
  if (user.legacyCapacity) {
    if (user.plan === 'STARTER') return 'starter';
    if (user.plan === 'PRO') return 'pro';
    if (user.plan === 'SCHOOL') return 'campus';
  }
  if (user.planTier && SLUG_TO_TIER[user.planTier]) return SLUG_TO_TIER[user.planTier];
  return PLAN_TO_TIER[user.plan] ?? 'free';
}

export function limitsFor(tier: Tier): TierLimits {
  return LIMITS[tier];
}

/** Limits the owner actually has, including frozen pre-band Starter seats. */
export function limitsForUser(user: PlanHolder): TierLimits {
  if (user.trialEndsAt && user.trialEndsAt.getTime() > Date.now()) return LIMITS.classroom;
  if (!isPlanActive(user)) return LIMITS.free;
  if (user.legacyCapacity && user.plan === 'STARTER') return LEGACY_STARTER_LIMITS;
  if (user.legacyCapacity && (user.plan === 'PRO' || user.plan === 'SCHOOL')) return LIMITS.pro;
  return LIMITS[tierForUser(user)];
}

export function isAtStudentCap(opts: {
  limits: TierLimits;
  studentsInClass: number;
  studentsAcrossClasses: number;
}): boolean {
  if (opts.studentsInClass >= opts.limits.maxStudentsPerClass) return true;
  if (Number.isFinite(opts.limits.maxStudentsTotal) && opts.studentsAcrossClasses >= opts.limits.maxStudentsTotal) {
    return true;
  }
  return false;
}

async function adminFromSession(userId: string): Promise<boolean> {
  try {
    const { auth } = await import('@/modules/auth/auth');
    const session = await auth();
    if (session?.user?.id !== userId) return false;
    return isAdmin(session.user.email, session.user.role, session.user.emailTrusted);
  } catch {
    return false;
  }
}

export async function getEntitlements(userId: string): Promise<{ tier: Tier; limits: TierLimits }> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: OWNER_PLAN_SELECT,
  });
  if (!user) return entitlementsForHolder(null, await adminFromSession(userId));
  return entitlementsForHolder(user, isAdminAccount(user));
}

/**
 * Whether a student is entitled to premium (gated) questions. Two independent
 * paths grant access:
 *   1. Their own plan is paid and not expired (incl. a still-valid student pass)
 *      or they have an active trial.
 *   2. They're enrolled in a class whose teacher is on a paid teacher tier.
 *      A student pass on the *teacher* does not confer this (STUDENT → free).
 */
export function hasPremiumAccess(input: PlanHolder & { classOwners: PlanHolder[] }): boolean {
  if (isPlanActive(input)) return true;
  if (input.trialEndsAt && input.trialEndsAt.getTime() > Date.now()) return true;
  return input.classOwners.some((owner) => resolveTier(owner) !== 'free');
}

export function premiumAccessTag(userId: string): string {
  return `premium-access:${userId}`;
}

export function revalidatePremiumAccess(userId: string): void {
  revalidateTag(premiumAccessTag(userId), 'max');
}

async function loadPremiumAccess(
  userId: string,
  db: Pick<Prisma.TransactionClient, 'user'>,
): Promise<boolean> {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: {
      plan: true,
      trialEndsAt: true,
      planExpiresAt: true,
      email: true,
      role: true,
      emailVerified: true,
      password: true,
      classEnrollments: {
        where: { class: { archived: false } },
        select: {
          class: { select: { owner: { select: OWNER_PLAN_SELECT } } },
        },
      },
    },
  });
  if (!user) return adminFromSession(userId);
  if (isAdminAccount(user)) return true;
  return hasPremiumAccess({
    plan: user.plan,
    trialEndsAt: user.trialEndsAt,
    planExpiresAt: user.planExpiresAt,
    classOwners: user.classEnrollments.map((m) => entitledHolder(m.class.owner)),
  });
}

export async function getPremiumAccess(
  userId: string,
  db: Pick<Prisma.TransactionClient, 'user'> = prisma,
): Promise<boolean> {
  if (await adminFromSession(userId)) return true;
  if (db !== prisma) return loadPremiumAccess(userId, db);
  return unstable_cache(
    // freshPrisma: this runs right after revalidatePremiumAccess on a grant or
    // revoke, and the cached Hyperdrive binding would hand back the plan from
    // before the write, then keep that answer for the whole TTL (Nov 2026: an
    // admin-granted plan still showed the Premium upsell).
    () => loadPremiumAccess(userId, freshPrisma),
    ['premium-access', userId],
    // Every grant/revoke path calls revalidatePremiumAccess, so this TTL only
    // bounds the two time-based edges (trialEndsAt / planExpiresAt elapsing and
    // the nightly expire-passes sweep). It is deliberately longer than the
    // 5-min Neon scale-to-zero window: at the previous 120s a single active
    // student held the compute awake continuously.
    { revalidate: 1800, tags: [premiumAccessTag(userId)] },
  )();
}
