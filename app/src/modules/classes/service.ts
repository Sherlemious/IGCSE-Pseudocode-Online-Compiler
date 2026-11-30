import { Prisma } from '@prisma/client';
import { prisma } from '@/shared/db';
import { HttpError, badRequest, conflict, notFound } from '@/shared/http/errors';
import { generateShareCode, normalizeShareCode } from '@/shared/lib/shareCode';
import {
  entitledHolder,
  getEntitlements,
  getPremiumAccess,
  isAtStudentCap,
  limitsForUser,
  revalidatePremiumAccess,
} from '@/modules/billing/entitlements';
import { PREMIUM_GATING_ENABLED } from '@/modules/billing/featureFlags';
import { createExam, findOwnedExam } from '@/modules/exams/repo';
import { promoteToTeacher } from '@/modules/auth/userRepo';
import { existingCatalogQuestionIds, getQuestionCatalog } from '@/shared/lib/catalogCache';
import { getQuestionSocialStats } from '@/modules/practice/loadSocialStats';
import { recommendStarterQuestions } from '@/modules/practice/practiceNext';
import {
  buildMarkBook,
  marksCsvFilename,
  previewMarkBook,
  serializeMarkBookCsv,
  type MarkPreview,
} from './markBook';
import { ASSIGN_QUESTIONS_MAX, assignmentTimeLimitMin, assignmentTitle, sameQuestionSet } from './assignPlan';
import * as repo from './repo';
import { captureServerEvent } from '@/modules/telemetry/serverCapture';

/** A class/assignment failure with its HTTP status and machine-readable code. */
export class ClassRequestError extends HttpError {
  constructor(status: number, code: string, message: string) {
    super(status, message, code);
  }
}

const unavailable = () => new ClassRequestError(404, 'ASSIGNMENT_UNAVAILABLE', 'This assignment is no longer available.');
const isUniqueViolation = (err: unknown) =>
  err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';

/** Throws a 404 unless `userId` owns the class. Same answer for "missing" and "not yours". */
async function requireOwnedClass(classId: string, userId: string) {
  const cls = await repo.findClassOwnership(classId);
  if (!cls || cls.ownerId !== userId) throw notFound();
  return cls;
}

// ── Teacher: classes ───────────────────────────────────────────────────────

/** Create a class within the plan's class limit. The first class makes a student a teacher. */
export async function createClass(user: { id: string; role: string }, name: string) {
  const { limits } = await getEntitlements(user.id);
  if ((await repo.countActiveClasses(user.id)) >= limits.maxClasses) {
    throw new ClassRequestError(403, 'LIMIT_CLASSES', 'You have reached the class limit for your plan. Archive a class you no longer use, or upgrade.');
  }
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const created = await repo.createClass({ ownerId: user.id, name, joinCode: generateShareCode() });
      if (user.role !== 'ADMIN') await promoteToTeacher(user.id);
      return created;
    } catch (err) {
      if (isUniqueViolation(err)) continue; // joinCode collision — regenerate
      throw err;
    }
  }
  throw new HttpError(500, 'Could not generate a unique join code. Please try again.');
}

/** Name of the class a new teacher gets without asking. They can rename it on the class page. */
export const FIRST_CLASS_NAME = 'My class';

/**
 * A teacher who has never made a class gets one, so their first screen is a
 * join link to send instead of an empty form (37 of 43 teachers never got a
 * student in). Never recreated: a teacher who archived theirs has made one.
 * Returns the class id, or null when nothing was created.
 */
export async function ensureFirstClass(user: { id: string; role: string }): Promise<string | null> {
  if (user.role !== 'TEACHER') return null;
  if ((await repo.countAllClasses(user.id)) > 0) return null;
  try {
    const created = await createClass(user, FIRST_CLASS_NAME);
    await captureServerEvent(user.id, 'class_auto_created', { class_id: created.id });
    return created.id;
  } catch {
    // A plan limit or a join-code clash: fall back to the normal create form.
    return null;
  }
}

export async function listClasses(userId: string) {
  const [owned, enrolled] = await Promise.all([repo.listOwnedClasses(userId), repo.listEnrolledClasses(userId)]);
  return { owned, enrolled };
}

export async function getOwnedClassWithRoster(classId: string, userId: string) {
  const cls = await repo.findClassWithRoster(classId);
  if (!cls || cls.ownerId !== userId) throw notFound();
  return cls;
}

/**
 * Rename and/or archive a class. Archived classes don't count toward the plan
 * limits, so restoring one is checked like creating a class and adding its students.
 */
export async function updateClass(classId: string, userId: string, data: { name?: string; archived?: boolean }) {
  const cls = await requireOwnedClass(classId, userId);
  if (data.archived === false && cls.archived) {
    const { limits } = await getEntitlements(userId);
    const [activeClasses, activeStudents] = await Promise.all([
      repo.countActiveClasses(userId),
      repo.countActiveStudents(userId),
    ]);
    if (activeClasses >= limits.maxClasses) {
      throw new ClassRequestError(
        403,
        'LIMIT_CLASSES',
        'You have reached the class limit for your plan. Archive another class or upgrade to restore this one.',
      );
    }
    if (activeStudents + cls._count.memberships > limits.maxStudentsTotal) {
      throw new ClassRequestError(403, 'LIMIT_STUDENTS', 'Restoring this class would go over your plan’s student limit.');
    }
  }
  await repo.updateClass(classId, data);
}

export async function removeStudent(classId: string, ownerId: string, studentId: string) {
  await requireOwnedClass(classId, ownerId);
  await repo.removeMember(classId, studentId);
}

// ── Teacher: assignments ───────────────────────────────────────────────────

/**
 * Assign one of the teacher's own exams to a class they own. An exam keeps its
 * timer unless the teacher picks "no time limit" (`timed: false`).
 */
export async function assignExam(
  classId: string,
  userId: string,
  examId: string,
  dueDate: Date | null,
  timed = true,
  dueTimeZone: string | null = null,
) {
  await requireOwnedClass(classId, userId);
  if (!(await findOwnedExam(examId, userId))) throw notFound('That exam could not be found.');
  try {
    return await repo.createAssignment({ classId, examId, dueDate, dueTimeZone: dueDate ? dueTimeZone : null, timed });
  } catch (err) {
    if (isUniqueViolation(err)) throw conflict('That exam is already assigned to this class.', 'ALREADY_ASSIGNED');
    throw err;
  }
}

/**
 * Assign practice questions by creating a small published exam and handing it
 * to the class. Exams are the only thing an assignment can point at. Homework
 * is untimed unless the teacher asks for the timer (`timed: true`); the exam
 * still carries the suggested limit so the teacher can switch it on later.
 */
export async function assignQuestions(
  classId: string,
  userId: string,
  questionIds: string[],
  dueDate: Date | null,
  title?: string | null,
  timed = false,
  dueTimeZone: string | null = null,
) {
  const cls = await requireOwnedClass(classId, userId);
  const requested = [...new Set(questionIds.filter((id) => id.trim()))];
  if (requested.length === 0) throw badRequest('Add at least one question.');
  if (requested.length > ASSIGN_QUESTIONS_MAX) {
    throw badRequest(`Assign at most ${ASSIGN_QUESTIONS_MAX} questions at a time.`);
  }
  const validIds = await existingCatalogQuestionIds(requested);
  if (validIds.length === 0) throw badRequest('None of the selected questions could be found.');

  const catalog = await getQuestionCatalog();
  const titles = new Map(catalog.map((question) => [question.id, question.title]));
  const examTitle = assignmentTitle({
    questionCount: validIds.length,
    questionTitles: validIds.map((id) => titles.get(id) ?? ''),
    requested: title,
  });
  const timeLimitMin = assignmentTimeLimitMin(validIds.length);

  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      return await prisma.$transaction(async (tx) => {
        // Serialises concurrent quick-assigns (two tabs) so the duplicate check below holds.
        await repo.lockClass(classId, tx);
        const existing = await repo.listAssignmentQuestionIds(classId, tx);
        if (existing.some((row) => sameQuestionSet(row.exam.questions.map((q) => q.questionId), validIds))) {
          throw conflict('Those questions are already assigned to this class.', 'ALREADY_ASSIGNED');
        }
        const exam = await createExam({
          ownerId: userId,
          title: examTitle,
          description: null,
          timeLimitMin,
          shareCode: generateShareCode(),
          questionIds: validIds,
          isPublished: true,
        }, tx);
        const assignment = await repo.createAssignment({ classId, examId: exam.id, dueDate, dueTimeZone: dueDate ? dueTimeZone : null, timed }, tx);
        return {
          assignmentId: assignment.id,
          examId: exam.id,
          classId,
          joinCode: cls.joinCode,
          title: examTitle,
          questionCount: validIds.length,
          timed,
          timeLimitMin,
        };
      });
    } catch (err) {
      if (err instanceof HttpError) throw err;
      if (isUniqueViolation(err)) continue;
      throw err;
    }
  }
  throw new HttpError(500, 'Could not generate a unique share code. Please try again.');
}

/**
 * One easy question on an empty class, so a Classroom slip has work on it.
 * A class that already has an assignment keeps that work.
 */
export async function ensureStarterAssignment(classId: string, userId: string) {
  const cls = await requireOwnedClass(classId, userId);
  const existing = await repo.findLatestClassWork(classId);
  if (existing) {
    return {
      created: false as const,
      assignmentId: existing.id,
      classId,
      joinCode: cls.joinCode,
      title: existing.exam.title,
      questionTitle: existing.exam.questions[0]?.question.title ?? existing.exam.title,
    };
  }

  const [catalog, stats] = await Promise.all([getQuestionCatalog(), getQuestionSocialStats()]);
  const [pick] = recommendStarterQuestions(
    catalog,
    new Map(Object.entries(stats).map(([id, stat]) => [id, { solved: stat.solved, firstTryRate: stat.firstTryRate }])),
    1,
  );
  if (!pick) throw badRequest('No starter question is available right now.');

  try {
    const assigned = await assignQuestions(classId, userId, [pick.id], null, null, false, null);
    return { ...assigned, created: true as const, questionTitle: pick.title };
  } catch (err) {
    if (err instanceof HttpError && err.status === 409) {
      const again = await repo.findLatestClassWork(classId);
      if (again) {
        return {
          created: false as const,
          assignmentId: again.id,
          classId,
          joinCode: cls.joinCode,
          title: again.exam.title,
          questionTitle: again.exam.questions[0]?.question.title ?? again.exam.title,
        };
      }
    }
    throw err;
  }
}

/**
 * Rename the work students see, set or clear its due date, or switch its timer
 * on or off. Owner-only. Timing applies to attempts started after the change.
 */
export async function updateAssignment(
  classId: string,
  userId: string,
  assignmentId: string,
  data: { title?: string; dueDate?: Date | null; dueTimeZone?: string | null; timed?: boolean },
) {
  if (data.title === undefined && data.dueDate === undefined && data.timed === undefined) {
    throw badRequest('Nothing to update.');
  }
  if (data.title !== undefined && !data.title.trim()) throw badRequest('Give the assignment a name.');
  const assignment = await repo.findAssignmentOwnership(assignmentId);
  if (!assignment || assignment.classId !== classId || assignment.class.ownerId !== userId) throw notFound();
  if (data.title !== undefined && assignment.exam.ownerId !== userId) throw notFound();
  await repo.saveAssignmentEdits(assignmentId, assignment.examId, data);
}

/** Remove an assignment. Student attempts survive (assignmentId is set null). */
export async function unassignExam(classId: string, userId: string, assignmentId: string) {
  const assignment = await repo.findAssignmentOwnership(assignmentId);
  if (!assignment || assignment.classId !== classId || assignment.class.ownerId !== userId) throw notFound();
  await repo.deleteAssignment(assignmentId);
}

type MarkBookClass = NonNullable<Awaited<ReturnType<typeof repo.findClassMarkBook>>>;

function toMarkInput(cls: MarkBookClass) {
  return {
    students: cls.memberships.map((member) => ({
      userId: member.userId,
      name: member.user.name,
      email: member.user.email,
    })),
    assignments: cls.assignments.map((assignment) => ({
      id: assignment.id,
      title: assignment.exam.title,
      dueDate: assignment.dueDate,
      dueTimeZone: assignment.dueTimeZone,
    })),
    attempts: cls.assignments.flatMap((assignment) =>
      assignment.attempts.map((attempt) => ({
        userId: attempt.userId,
        assignmentId: assignment.id,
        status: attempt.status,
        score: attempt.score,
        totalTests: attempt.totalTests,
        createdAt: attempt.createdAt,
        completedAt: attempt.completedAt,
      })),
    ),
  };
}

async function loadOwnedMarkBook(classId: string, userId: string): Promise<MarkBookClass> {
  const cls = await repo.findClassMarkBook(classId);
  if (!cls || cls.archived || cls.ownerId !== userId) throw notFound();
  return cls;
}

/** Owner-only grid. Free tier gets a preview with every column after the first removed. */
export async function getClassMarkBook(classId: string, userId: string): Promise<{
  className: string;
  tier: string;
  exportAllowed: boolean;
  preview: MarkPreview;
}> {
  const cls = await loadOwnedMarkBook(classId, userId);
  const { tier } = await getEntitlements(userId);
  const exportAllowed = tier !== 'free';
  return {
    className: cls.name,
    tier,
    exportAllowed,
    preview: previewMarkBook(buildMarkBook(toMarkInput(cls)), exportAllowed),
  };
}

/** Owner-only CSV. Trial counts as paid; an unpaid teacher gets PLAN_REQUIRED. */
export async function buildClassMarksCsv(classId: string, userId: string): Promise<{ filename: string; body: string }> {
  const cls = await loadOwnedMarkBook(classId, userId);
  const { tier } = await getEntitlements(userId);
  if (tier === 'free') {
    throw new ClassRequestError(403, 'PLAN_REQUIRED', 'CSV export is included with any paid plan.');
  }
  const book = buildMarkBook(toMarkInput(cls));
  return { filename: marksCsvFilename(cls.name), body: serializeMarkBookCsv(book) };
}

// ── Student: joining and starting ──────────────────────────────────────────

export async function joinClass(userId: string, code: string, assignmentId?: string) {
  const joinCode = normalizeShareCode(code);
  const result = await prisma.$transaction(async (tx) => {
    // Every join locks the class before counting seats, including legacy join links.
    const classId = await repo.lockClassByJoinCode(joinCode, tx);
    if (!classId) throw new ClassRequestError(404, 'CLASS_NOT_FOUND', 'No class found for that code.');
    const cls = await repo.findClassForJoin(classId, tx);
    if (assignmentId && !(await repo.findJoinableAssignment(assignmentId, cls.id, tx))) throw unavailable();
    if (cls.ownerId === userId) {
      throw new ClassRequestError(400, 'OWN_CLASS', "That's your own class — you already manage it.");
    }
    if (await repo.findMembership(cls.id, userId, tx)) {
      return { classId: cls.id, name: cls.name, alreadyMember: true };
    }
    const [studentsInClass, studentsAcrossClasses] = await Promise.all([
      repo.countClassMembers(cls.id, tx),
      repo.countActiveStudents(cls.ownerId, tx),
    ]);
    if (isAtStudentCap({ limits: limitsForUser(entitledHolder(cls.owner)), studentsInClass, studentsAcrossClasses })) {
      throw new ClassRequestError(403, 'LIMIT_STUDENTS', 'This class is full. Ask your teacher to make room.');
    }
    await repo.addMember(cls.id, userId, tx);
    return { classId: cls.id, name: cls.name, alreadyMember: false };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
  // Joining a premium teacher's class grants entitlement; drop the cached
  // answer now rather than letting the student wait out the TTL.
  if (!result.alreadyMember) revalidatePremiumAccess(userId);
  return result;
}

export function startAssignment(userId: string, assignmentId: string) {
  return prisma.$transaction(async (tx) => {
    // Serialize duplicate launches across tabs/instances before looking for an attempt.
    if (!(await repo.lockAssignment(assignmentId, tx))) throw unavailable();
    const assignment = await repo.findAssignmentForStart(assignmentId, tx);
    const exam = assignment.exam;
    if (assignment.class.archived || !exam.isPublished || !exam.questions.length) throw unavailable();
    if (!(await repo.findMembership(assignment.classId, userId, tx))) {
      throw new ClassRequestError(403, 'NOT_ENROLLED', "You're not a member of this class.");
    }
    if (PREMIUM_GATING_ENABLED && exam.questions.some((q) => q.question.isPremium) && !await getPremiumAccess(userId, tx)) {
      throw new ClassRequestError(403, 'PREMIUM_REQUIRED', 'This assignment includes premium questions. Ask your teacher about class access.');
    }
    // Completed assignments lead to their results; sharing never creates a retake.
    const existing = await repo.findLatestAssignmentAttempt(userId, assignmentId, tx);
    if (existing) return { attemptId: existing.id, resumed: true, timed: existing.timeLimitMin != null };
    const attempt = await repo.createAssignmentAttempt({
      userId,
      assignmentId,
      examId: exam.id,
      timeLimitMin: assignment.timed ? exam.timeLimitMin : null,
      questionIds: exam.questions.map((q) => q.questionId),
    }, tx);
    return { attemptId: attempt.id, resumed: false, timed: assignment.timed };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
}

/** Read only invitation metadata and the current student's membership/attempt. */
export function getAssignmentInvitation(userId: string, code: string, assignmentId: string) {
  return repo.findAssignmentInvitation(userId, normalizeShareCode(code), assignmentId);
}

