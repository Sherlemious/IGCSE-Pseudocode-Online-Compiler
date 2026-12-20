import type { Prisma } from '@prisma/client';
import { prisma } from '@/shared/db';

/** Practice progress (one row per user per question). */

export function listProgress(userId: string) {
  return prisma.progress.findMany({
    where: { userId },
    select: { questionId: true, status: true, bestScore: true, totalTests: true, updatedAt: true },
  });
}

export function findProgress(userId: string, questionId: string) {
  return prisma.progress.findUnique({
    where: { userId_questionId: { userId, questionId } },
    select: { lastCode: true, lastFlowchart: true, status: true, attempts: true },
  });
}

/**
 * Records one graded attempt: status only ever upgrades to SOLVED, attempts
 * count up, the latest code is kept, and bestScore only rises.
 */
export async function recordGradedAttempt(
  userId: string,
  questionId: string,
  result: { passCount: number; totalCount: number; code: string; flowchart: Prisma.InputJsonValue | null },
) {
  const allPassed = result.passCount === result.totalCount;
  const flowchart = result.flowchart == null ? null : JSON.stringify(result.flowchart);
  // Prisma supplies cuid() and @updatedAt on ORM writes only. The row ID is
  // opaque, and the unique user/question pair arbitrates simultaneous grades.
  await prisma.$executeRaw`
    INSERT INTO "Progress" AS p (
      "id", "userId", "questionId", "status", "bestScore", "totalTests",
      "attempts", "lastCode", "lastFlowchart", "updatedAt"
    ) VALUES (
      gen_random_uuid()::text, ${userId}, ${questionId},
      ${allPassed ? 'SOLVED' : 'ATTEMPTED'}::"ProgressStatus",
      ${result.passCount}::int, ${result.totalCount}::int,
      1, ${result.code}, ${flowchart}::jsonb, CURRENT_TIMESTAMP
    )
    ON CONFLICT ("userId", "questionId") DO UPDATE SET
      "status" = CASE WHEN EXCLUDED."status" = 'SOLVED' THEN EXCLUDED."status" ELSE p."status" END,
      "bestScore" = GREATEST(p."bestScore", EXCLUDED."bestScore"),
      "totalTests" = EXCLUDED."totalTests",
      "attempts" = p."attempts" + 1,
      "lastCode" = EXCLUDED."lastCode",
      "lastFlowchart" = COALESCE(EXCLUDED."lastFlowchart", p."lastFlowchart"),
      "updatedAt" = CURRENT_TIMESTAMP
  `;
}
