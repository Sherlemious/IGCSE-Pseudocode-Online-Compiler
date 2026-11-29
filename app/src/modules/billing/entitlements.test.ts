import { describe, it, expect } from 'vitest';
import type { Plan } from '@prisma/client';
import {
  resolveTier,
  tierForUser,
  limitsFor,
  limitsForUser,
  LIMITS,
  LEGACY_STARTER_LIMITS,
  hasPremiumAccess,
  entitledHolder,
  holderWithAdminAccess,
  isAtStudentCap,
  isPlanActive,
  teacherBandForStudents,
  type PlanHolder,
} from './entitlements';
import { TEACHER_SLIDER_MIN } from './limits';

const IN_FUTURE = new Date(Date.now() + 60_000);
const IN_PAST = new Date(Date.now() - 60_000);

const plan = (p: string, trialEndsAt: Date | null = null): PlanHolder => ({
  plan: p as Plan,
  trialEndsAt,
});

describe('resolveTier', () => {
  it('maps plans to tiers', () => {
    expect(resolveTier({ plan: 'FREE' as Plan, trialEndsAt: null })).toBe('free');
    expect(resolveTier({ plan: 'STARTER' as Plan, trialEndsAt: null })).toBe('starter');
    expect(resolveTier({ plan: 'PRO' as Plan, trialEndsAt: null })).toBe('classroom');
    expect(resolveTier({ plan: 'SCHOOL' as Plan, trialEndsAt: null })).toBe('school');
    expect(resolveTier({ plan: 'STUDENT' as Plan, trialEndsAt: null })).toBe('free');
  });

  it('grants Classroom-level access during an active trial', () => {
    expect(resolveTier({ plan: 'FREE' as Plan, trialEndsAt: IN_FUTURE })).toBe('classroom');
  });

  it('ignores an expired trial', () => {
    expect(resolveTier({ plan: 'FREE' as Plan, trialEndsAt: IN_PAST })).toBe('free');
  });
});

describe('tierForUser', () => {
  const base = { trialEndsAt: null, planExpiresAt: null, legacyCapacity: false };

  it('prefers the exact planTier slug over the coarse plan', () => {
    expect(tierForUser({ ...base, plan: 'PRO' as Plan, planTier: 'department' })).toBe('department');
    expect(tierForUser({ ...base, plan: 'SCHOOL' as Plan, planTier: 'school' })).toBe('school');
  });

  it('maps the live $15 price slug pro → classroom for new buyers', () => {
    expect(tierForUser({ ...base, plan: 'PRO' as Plan, planTier: 'pro' })).toBe('classroom');
  });

  it('keeps grandfathered Pro on unlimited pro, not Classroom', () => {
    expect(
      tierForUser({
        ...base,
        plan: 'PRO' as Plan,
        planTier: 'pro',
        legacyCapacity: true,
      }),
    ).toBe('pro');
  });

  it('treats an expired student pass as free', () => {
    expect(
      tierForUser({
        trialEndsAt: null,
        plan: 'STUDENT' as Plan,
        planTier: 'student-may-june',
        planExpiresAt: IN_PAST,
      }),
    ).toBe('free');
  });

  it('does not grant teaching capacity for an active student pass', () => {
    expect(
      tierForUser({
        trialEndsAt: null,
        plan: 'STUDENT' as Plan,
        planTier: 'student-may-june',
        planExpiresAt: IN_FUTURE,
      }),
    ).toBe('free');
  });
});

describe('limits', () => {
  it('new starter is 30 students total; its class cap is a hidden anti-abuse bound', () => {
    expect(limitsFor('starter')).toEqual({
      maxClasses: 10,
      maxStudentsTotal: 30,
      maxStudentsPerClass: 30,
    });
  });

  it('hidden class caps stay generous: at least one class per 6 students, never shown', () => {
    for (const tier of ['small', 'starter', 'classroom', 'department', 'school'] as const) {
      expect(LIMITS[tier].maxClasses * 6).toBeGreaterThanOrEqual(LIMITS[tier].maxStudentsTotal);
    }
  });

  it('bands scale by total students', () => {
    expect(LIMITS.classroom.maxStudentsTotal).toBe(90);
    expect(LIMITS.department.maxStudentsTotal).toBe(250);
    expect(LIMITS.school.maxStudentsTotal).toBe(750);
    expect(LIMITS.campus.maxStudentsTotal).toBe(Infinity);
  });

  it('Small class is 10 students total, split any way across classes', () => {
    expect(limitsFor('small')).toEqual({
      maxClasses: 5,
      maxStudentsTotal: 10,
      maxStudentsPerClass: 10,
    });
    const limits = limitsForUser({
      plan: 'STARTER' as Plan,
      trialEndsAt: null,
      planTier: 'small',
      legacyCapacity: false,
    });
    expect(limits).toEqual(LIMITS.small);
    expect(isAtStudentCap({ limits, studentsInClass: 4, studentsAcrossClasses: 10 })).toBe(true);
    expect(isAtStudentCap({ limits, studentsInClass: 4, studentsAcrossClasses: 9 })).toBe(false);
  });

  it('a Small class teacher counts as paid, so their students get premium questions', () => {
    expect(
      hasPremiumAccess({
        plan: 'FREE' as Plan,
        trialEndsAt: null,
        classOwners: [{ plan: 'STARTER' as Plan, trialEndsAt: null, planTier: 'small' }],
      }),
    ).toBe(true);
  });

  it('maps a student-count onto the matching paid band', () => {
    expect(teacherBandForStudents(3).tier).toBe('small');
    expect(teacherBandForStudents(10).tier).toBe('small');
    expect(teacherBandForStudents(11).tier).toBe('starter');
    expect(teacherBandForStudents(30).tier).toBe('starter');
    expect(teacherBandForStudents(31).tier).toBe('classroom');
    expect(teacherBandForStudents(TEACHER_SLIDER_MIN).tier).toBe('starter');
    expect(teacherBandForStudents(90).tier).toBe('classroom');
    expect(teacherBandForStudents(91).tier).toBe('department');
    expect(teacherBandForStudents(250).tier).toBe('department');
    expect(teacherBandForStudents(251).tier).toBe('school');
    expect(teacherBandForStudents(750).tier).toBe('school');
    expect(teacherBandForStudents(751).tier).toBe('campus');
  });

  it('grandfathered Starter keeps 3 classes × 30 per class with no total cap', () => {
    const limits = limitsForUser({
      plan: 'STARTER' as Plan,
      trialEndsAt: null,
      planTier: 'starter',
      legacyCapacity: true,
    });
    expect(limits).toEqual(LEGACY_STARTER_LIMITS);
    expect(limits.maxStudentsTotal).toBe(Infinity);
    expect(isAtStudentCap({ limits, studentsInClass: 30, studentsAcrossClasses: 90 })).toBe(true);
    expect(isAtStudentCap({ limits, studentsInClass: 29, studentsAcrossClasses: 87 })).toBe(false);
  });

  it('new Starter hits the total cap even when a class is not full', () => {
    const limits = limitsForUser({
      plan: 'STARTER' as Plan,
      trialEndsAt: null,
      planTier: 'starter',
      legacyCapacity: false,
    });
    expect(isAtStudentCap({ limits, studentsInClass: 10, studentsAcrossClasses: 30 })).toBe(true);
    expect(isAtStudentCap({ limits, studentsInClass: 10, studentsAcrossClasses: 29 })).toBe(false);
  });

  it('grandfathered Pro stays unlimited', () => {
    const limits = limitsForUser({
      plan: 'PRO' as Plan,
      trialEndsAt: null,
      planTier: 'pro',
      legacyCapacity: true,
    });
    expect(limits.maxStudentsTotal).toBe(Infinity);
    expect(limits.maxClasses).toBe(Infinity);
  });
});

describe('isPlanActive', () => {
  it('rejects an expired pass', () => {
    expect(isPlanActive({ plan: 'STUDENT' as Plan, planExpiresAt: IN_PAST })).toBe(false);
  });
  it('accepts a subscription with no expiry', () => {
    expect(isPlanActive({ plan: 'STARTER' as Plan, planExpiresAt: null })).toBe(true);
  });
});

describe('hasPremiumAccess', () => {
  it('denies a free student with no classes', () => {
    expect(hasPremiumAccess({ ...plan('FREE'), classOwners: [] })).toBe(false);
  });

  it('grants any paid student plan on its own', () => {
    for (const p of ['STUDENT', 'STARTER', 'PRO', 'SCHOOL']) {
      expect(hasPremiumAccess({ ...plan(p), classOwners: [] })).toBe(true);
    }
  });

  it('does not grant an expired student pass', () => {
    expect(
      hasPremiumAccess({
        ...plan('STUDENT'),
        planExpiresAt: IN_PAST,
        classOwners: [],
      }),
    ).toBe(false);
  });

  it('grants a still-valid student pass', () => {
    expect(
      hasPremiumAccess({
        ...plan('STUDENT'),
        planExpiresAt: IN_FUTURE,
        classOwners: [],
      }),
    ).toBe(true);
  });

  it('grants a free student during their own active trial', () => {
    expect(hasPremiumAccess({ ...plan('FREE', IN_FUTURE), classOwners: [] })).toBe(true);
    expect(hasPremiumAccess({ ...plan('FREE', IN_PAST), classOwners: [] })).toBe(false);
  });

  it('grants a free student whose teacher is on a paid teacher tier', () => {
    for (const p of ['STARTER', 'PRO', 'SCHOOL']) {
      expect(hasPremiumAccess({ ...plan('FREE'), classOwners: [plan(p)] })).toBe(true);
    }
  });

  it('does NOT inherit from a free or student-pass teacher', () => {
    expect(hasPremiumAccess({ ...plan('FREE'), classOwners: [plan('FREE')] })).toBe(false);
    expect(hasPremiumAccess({ ...plan('FREE'), classOwners: [plan('STUDENT')] })).toBe(false);
  });
});

describe('holderWithAdminAccess', () => {
  it('turns a FREE holder into grandfathered Pro', () => {
    const holder = holderWithAdminAccess(plan('FREE'), true)!;
    expect(tierForUser(holder)).toBe('pro');
    expect(limitsForUser(holder)).toEqual(LIMITS.pro);
  });

  it('turns a missing holder into grandfathered Pro', () => {
    const holder = holderWithAdminAccess(null, true)!;
    expect(tierForUser(holder)).toBe('pro');
    expect(limitsForUser(holder).maxClasses).toBe(Infinity);
    expect(limitsForUser(holder).maxStudentsTotal).toBe(Infinity);
  });

  it('leaves FREE unchanged when the flag is off', () => {
    expect(holderWithAdminAccess(plan('FREE'), false)).toEqual(plan('FREE'));
    expect(holderWithAdminAccess(null, false)).toBeNull();
    expect(tierForUser(holderWithAdminAccess(plan('FREE'), false)!)).toBe('free');
  });

  it('grants a free student whose class owner is an admin', () => {
    expect(
      hasPremiumAccess({
        ...plan('FREE'),
        classOwners: [holderWithAdminAccess(plan('FREE'), true)!],
      }),
    ).toBe(true);
  });

  it('treats a FREE row with role ADMIN as Pro', () => {
    const holder = entitledHolder({ ...plan('FREE'), role: 'ADMIN' });
    expect(tierForUser(holder)).toBe('pro');
    expect(limitsForUser(holder)).toEqual(LIMITS.pro);
  });

  it('treats a trusted ADMIN_EMAILS address as Pro, not an unproven one', () => {
    const prev = process.env.ADMIN_EMAILS;
    process.env.ADMIN_EMAILS = 'admin@x.com';
    try {
      expect(
        tierForUser(
          entitledHolder({
            ...plan('FREE'),
            email: 'admin@x.com',
            role: 'STUDENT',
            emailVerified: new Date(),
            password: 'hash',
          }),
        ),
      ).toBe('pro');
      expect(
        tierForUser(
          entitledHolder({
            ...plan('FREE'),
            email: 'admin@x.com',
            role: 'STUDENT',
            emailVerified: null,
            password: 'hash',
          }),
        ),
      ).toBe('free');
    } finally {
      process.env.ADMIN_EMAILS = prev;
    }
  });
});
