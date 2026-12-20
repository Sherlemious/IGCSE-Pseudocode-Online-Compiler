'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { ArrowLeft, ArrowRight, BookOpen, Check, Code2, Crown, Lock, UserPlus } from 'lucide-react';
import ExamChoiceBar from './ExamChoiceBar';
import LearnEditorPane from './LearnEditorPane';
import LearnFlowchartPane from './LearnFlowchartPane';
import FlowchartDiagram from '@/modules/flowchart/FlowchartDiagram';
import { promptLearnUpgrade } from './learnNudge';
import { paywallPersonProps, rememberPaywallLevel } from './paywallLevel';
import { identifyAccount } from '@/modules/telemetry/identifyAccount';
import LearnAccountSheet, { LEARN_PENDING_AUTH_KEY, type LearnAuthGate } from './LearnAccountSheet';
import { flattenLessons, lessonHref, nextLesson, previousLesson } from './path';
import {
  isComplete,
  isLessonUnlocked,
  levelNeedsAccount,
  loadProgress,
  markAttempt,
  markComplete,
  repairMisplacedAttempts,
  type ProgressMap,
} from './progress';
import { hydrateLearnProgress, persistLearnProgress } from './progressSync';
import { featuredPassOffer, studentCheckoutHref, studentCheckoutLabel, studentUnlockPitch } from '@/modules/billing/paddle/passes';
import PassPriceLine from '@/modules/billing/PassPriceLine';
import AskParentButton from '@/modules/billing/AskParentButton';
import { captureLearn, learnCourseProps, learnLessonProps, learnLevelProps } from './telemetry';
import { ALEVEL_COURSE_ID, type LearnCourse, type LearnLesson, type LearnLevel, type QuizItem } from './types';
import { levelTitle } from './pathTheme';

type Props = {
  course: LearnCourse;
  level: LearnLevel;
  lesson: LearnLesson;
  premiumAccess: boolean;
};

export default function LearnPlayer({ course, level, lesson, premiumAccess: initialPremium }: Props) {
  const router = useRouter();
  const { data: session, status, update: updateSession } = useSession();
  // Read inside the start effect without re-running it when the session object changes.
  const sessionRef = useRef(session);
  useEffect(() => {
    sessionRef.current = session;
  }, [session]);
  const [progress, setProgress] = useState<ProgressMap>({});
  const [premiumAccess, setPremiumAccess] = useState(initialPremium);
  const [mobilePane, setMobilePane] = useState<'lesson' | 'editor'>('lesson');
  const startedFor = useRef<string | null>(null);
  const [authGate, setAuthGate] = useState<LearnAuthGate | null>(null);
  // Which gate (if any) this tab showed, so a sign-in right after it counts as that gate's conversion.
  const gateShown = useRef<LearnAuthGate | null>(null);
  const isQuiz = lesson.type === 'quiz';
  const isFlowchart = lesson.type === 'flowchart';
  const hasEditor = Boolean(lesson.starterCode) || isFlowchart;
  const access = { premium: premiumAccess };
  const gateReason = level.free ? 'free_level_3' : 'paid_lesson';
  const completedCount = useMemo(
    () =>
      flattenLessons(course).filter((item) => item.lesson.playable && isComplete(progress, item.lesson.id)).length,
    [course, progress],
  );
  const firstFreeLesson = useMemo(
    () => flattenLessons(course).find((item) => item.level.free && item.lesson.playable) ?? null,
    [course],
  );

  useEffect(() => {
    setPremiumAccess(initialPremium);
  }, [initialPremium]);

  useEffect(() => {
    if (status === 'loading') return;
    repairMisplacedAttempts();
    let cancelled = false;
    setMobilePane('lesson');
    if (status === 'authenticated') {
      let viaGoogle: string | null = null;
      try {
        viaGoogle = sessionStorage.getItem(LEARN_PENDING_AUTH_KEY);
        sessionStorage.removeItem(LEARN_PENDING_AUTH_KEY);
      } catch {
        /* unavailable */
      }
      const gate = (viaGoogle as LearnAuthGate | null) ?? gateShown.current;
      if (gate) {
        const localMap = loadProgress(course.id);
        const localCompleted = flattenLessons(course).filter(
          (item) => item.lesson.playable && isComplete(localMap, item.lesson.id),
        ).length;
        captureLearn(
          'learn_signup_gate_completed',
          learnLessonProps(level, lesson, {
            gate,
            gate_reason: gateReason,
            completed_count: localCompleted,
            method: viaGoogle ? 'google' : 'email',
          }),
        );
        gateShown.current = null;
        setAuthGate(null);
      }
    }
    void (async () => {
      const local = loadProgress(course.id);
      if (!cancelled) setProgress(local);
      const hydrated = status === 'authenticated' ? await hydrateLearnProgress(course) : null;
      if (cancelled) return;
      const map = hydrated?.progress ?? local;
      setProgress(map);
      if (typeof hydrated?.premiumAccess === 'boolean') setPremiumAccess(hydrated.premiumAccess);
      if (startedFor.current === lesson.id) return;
      const open = isLessonUnlocked(course, lesson, map, {
        premium: hydrated?.premiumAccess ?? initialPremium,
      });
      const entitled = hydrated?.premiumAccess ?? initialPremium;
      const paywalled = lesson.playable && !level.free && !entitled;
      // Account first, including a paid lesson. The paywall event is what the
      // email workflow sends on, so it must not fire until they are signed in.
      const accountFirst =
        status !== 'authenticated' && ((open && level.free && levelNeedsAccount(level)) || paywalled);
      if (accountFirst) {
        const localCompleted = flattenLessons(course).filter(
          (item) => item.lesson.playable && isComplete(map, item.lesson.id),
        ).length;
        // Free Level 3+ learners and returning learners with progress get the
        // sheet right away. Cold visitors landing straight on a paid lesson see
        // an honest preview + "Try Level 1 free" first instead of a modal wall.
        const shouldAutoOpen = level.free || localCompleted > 0;
        // Not marked started: once they sign in this effect re-runs and continues.
        if (gateShown.current !== 'account') {
          gateShown.current = 'account';
          captureLearn(
            'learn_signup_gate_shown',
            learnLessonProps(level, lesson, {
              gate: 'account',
              gate_reason: gateReason,
              completed_count: localCompleted,
              auto_opened: shouldAutoOpen,
            }),
          );
        }
        if (shouldAutoOpen) setAuthGate('account');
        return;
      }
      startedFor.current = lesson.id;
      if (!lesson.playable || !open) {
        captureLearn(
          'learn_gate_viewed',
          learnLessonProps(level, lesson, {
            unlocked: open,
            source: paywalled ? 'paywall' : 'player',
          }),
        );
        if (paywalled) {
          rememberPaywallLevel(level, course.id);
          const account = sessionRef.current?.user;
          // Identify first so the paywall workflow sees person.email on this event.
          identifyAccount(account);
          captureLearn('learn_gate_blocked', {
            ...learnLessonProps(level, lesson, { unlocked: false, source: 'paywall' }),
            $set: {
              ...paywallPersonProps(level, course.basePath),
              ...(account?.email ? { email: account.email } : {}),
            },
          });
        }
        return;
      }
      let fromSource: string | null = null;
      try {
        fromSource = new URLSearchParams(window.location.search).get('from');
      } catch {
        /* ignore */
      }
      captureLearn(
        'learn_lesson_started',
        learnLessonProps(level, lesson, {
          already_complete: isComplete(map, lesson.id),
          ...(fromSource ? { from: fromSource } : {}),
        }),
      );
    })();
    return () => {
      cancelled = true;
    };
  }, [course, level, lesson, status, initialPremium, gateReason]);

  const unlocked = isLessonUnlocked(course, lesson, progress, access);
  const done = isComplete(progress, lesson.id);
  const prev = previousLesson(course, lesson.id);
  const next = nextLesson(course, lesson.id);
  const playableIndex = level.lessons.filter((item) => item.playable).findIndex((item) => item.id === lesson.id);

  const goNext = useCallback(() => {
    const toLesson = Boolean(next?.lesson.playable);
    captureLearn(
      'learn_next_clicked',
      learnLessonProps(level, lesson, {
        destination: toLesson ? 'lesson' : 'path',
        next_lesson: toLesson && next ? `${next.level.slug}/${next.lesson.slug}` : null,
      }),
    );
    if (toLesson && next) {
      router.push(lessonHref(next.level, next.lesson, course.basePath));
      return;
    }
    router.push(course.basePath);
  }, [course.basePath, lesson, level, next, router]);

  const syncLesson = useCallback((map: ProgressMap) => {
    const entry = map[lesson.id];
    if (status === 'authenticated' && entry) void persistLearnProgress({ [lesson.id]: entry }, course.id);
  }, [course.id, lesson.id, status]);

  const handlePassed = useCallback(
    (attempts: number) => {
      const already = isComplete(loadProgress(course.id), lesson.id);
      const map = markComplete(lesson.id, attempts, course.id);
      setProgress(map);
      syncLesson(map);
      if (already) return;
      const courseProps = learnCourseProps(map, course);
      const completedCount = courseProps.completed_count;
      captureLearn('learn_lesson_completed', {
        ...learnLessonProps(level, lesson, { attempts }),
        ...courseProps,
        $set:
          course.id === ALEVEL_COURSE_ID
            ? { learn_9618_level: level.number, learn_9618_completed_count: completedCount }
            : { learn_level: level.number, learn_completed_count: completedCount },
        $set_once: { learn_started_at: new Date().toISOString() },
      });
      const remainingOnLevel = level.lessons.filter((item) => item.playable && !isComplete(map, item.id));
      if (remainingOnLevel.length === 0) {
        captureLearn('learn_level_completed', learnLevelProps(level, courseProps, course));
        // Finishing the last free level is the moment to sell the rest.
        const at = course.levels.findIndex((item) => item.slug === level.slug);
        const upcoming = course.levels[at + 1];
        if (upcoming && !upcoming.free && !premiumAccess) {
          promptLearnUpgrade(level.number, upcoming.number);
        }
      }
      const remainingPlayable = flattenLessons(course).filter(
        (item) => item.lesson.playable && !isComplete(map, item.lesson.id),
      );
      if (remainingPlayable.length === 0) {
        captureLearn('learn_path_completed', courseProps);
      }
    },
    [course, lesson, level, premiumAccess, syncLesson],
  );

  function openAuth(gate: LearnAuthGate) {
    gateShown.current = gate;
    captureLearn(
      'learn_signup_gate_opened',
      learnLessonProps(level, lesson, {
        gate,
        gate_reason: gateReason,
        completed_count: completedCount,
      }),
    );
    setAuthGate(gate);
  }

  function authSheet(returnPath: string) {
    if (!authGate || status === 'authenticated') return null;
    const gate = authGate;
    const lessonsWord = completedCount === 1 ? 'lesson' : 'lessons';
    let copy: { header: string; title: string; description: string } | undefined;
    if (gate === 'account' && !level.free) {
      copy = {
        header: `${levelTitle(level)} · Paper 2 Pass`,
        title: `Sign in to unlock ${levelTitle(level)}`,
        description:
          completedCount > 0
            ? `Your ${completedCount} completed ${lessonsWord} come with you. Sign in first so student pricing and your pass land on your account.`
            : `Levels 4–10 are part of the Paper 2 Pass. Sign in first so student pricing and your pass land on your account.`,
      };
    } else if (gate === 'account' && completedCount > 0) {
      copy = {
        header: `${completedCount} ${lessonsWord} done · Free`,
        title: `Save your ${completedCount} completed ${lessonsWord} & start ${levelTitle(level)}`,
        description: `${levelTitle(level)} is free. Create a free account in 10 seconds so your progress stays saved across devices and you pick up right here.`,
      };
    }
    return (
      <LearnAccountSheet
        gate={gate}
        copy={copy}
        returnPath={returnPath}
        onClose={() => {
          captureLearn(
            'learn_signup_gate_dismissed',
            learnLessonProps(level, lesson, {
              gate,
              gate_reason: gateReason,
              completed_count: completedCount,
            }),
          );
          setAuthGate(null);
        }}
        onAuthenticated={async () => {
          await updateSession({});
        }}
      />
    );
  }

  function accountGate(isPaidPreview: boolean) {
    const lessonPath = lessonHref(level, lesson, course.basePath);
    const lessonsWord = completedCount === 1 ? 'lesson' : 'lessons';
    const tryFreeHref = firstFreeLesson
      ? `${lessonHref(firstFreeLesson.level, firstFreeLesson.lesson, course.basePath)}?from=paid_gate_try_free`
      : null;

    return (
      <div className="flex-1 min-h-0 overflow-y-auto bg-background bg-dot-grid px-4 py-8 sm:py-10">
        <div className="max-w-lg mx-auto rounded-2xl border border-border bg-surface p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2 mb-3">
            <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${isPaidPreview ? 'text-warning' : 'text-primary'}`}>
              {isPaidPreview ? <Crown className="h-4 w-4" /> : <UserPlus className="h-4 w-4" />}
              {isPaidPreview ? `${levelTitle(level)} · Paper 2 Pass` : `${levelTitle(level)} · Free with account`}
            </span>
            {completedCount > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full border border-success/30 bg-success/10 px-2.5 py-0.5 text-[11px] font-medium text-success">
                <Check className="h-3 w-3" />
                {completedCount} {lessonsWord} done
              </span>
            )}
          </div>

          <h1 className="display-serif text-xl font-semibold text-light-text mb-2">{lesson.title}</h1>
          <p className="text-sm text-light-text/90 mb-3">{lesson.why}</p>

          <div className="mb-4 rounded-xl border border-border bg-background/60 p-3 text-xs text-dark-text space-y-1.5">
            <p>
              <strong className="text-light-text">{levelTitle(level)} outcome:</strong> {level.leaveWith}
            </p>
            {isPaidPreview && offer && (
              <div className="pt-1.5 border-t border-border/60">
                <PassPriceLine offer={offer} />
              </div>
            )}
          </div>

          <p className="text-xs text-dark-text mb-4 leading-relaxed">
            {isPaidPreview
              ? 'Levels 4–10 are part of the Paper 2 Pass. One payment opens them through the exam. Signing in keeps the progress on your account.'
              : completedCount > 0
                ? `Level 3 is completely free. Create a free account so your ${completedCount} completed ${lessonsWord} stay saved across devices and you continue right here.`
                : 'Levels 1 and 2 are open to everyone. From level 3 you need a free account so your progress saves across devices.'}
          </p>

          <div className="flex flex-wrap items-center gap-2.5 mb-4">
            {isPaidPreview ? (
              <Link
                href={studentCheckoutHref('learn_signed_out_gate')}
                onClick={() =>
                  captureLearn('learn_upgrade_clicked', learnLessonProps(level, lesson, { source: 'paywall' }))
                }
                className="inline-flex items-center gap-1.5 min-h-11 px-4 rounded-lg bg-primary text-sm font-semibold text-white hover:bg-primary-hover"
              >
                <Crown size={14} />
                {studentCheckoutLabel()}
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => openAuth('account')}
                className="inline-flex items-center gap-1.5 min-h-10 px-4 rounded-lg bg-primary text-on-primary text-sm font-semibold hover:bg-primary/90 transition-colors"
              >
                <UserPlus size={14} />
                {completedCount > 0
                  ? `Save progress & start ${levelTitle(level)}`
                  : `Create free account for ${levelTitle(level)}`}
              </button>
            )}
            {isPaidPreview && (
              <button
                type="button"
                onClick={() => openAuth('account')}
                className="inline-flex items-center gap-1.5 min-h-10 px-3.5 rounded-lg border border-border bg-background text-light-text text-sm font-medium hover:border-primary/40 transition-colors"
              >
                <UserPlus size={14} />
                Sign in
              </button>
            )}

            {isPaidPreview && tryFreeHref && completedCount === 0 && (
              <Link
                href={tryFreeHref}
                onClick={() =>
                  captureLearn(
                    'learn_gate_try_free_clicked',
                    learnLessonProps(level, lesson, { completed_count: completedCount }),
                  )
                }
                className="inline-flex items-center gap-1.5 min-h-10 px-3.5 rounded-lg border border-border bg-background text-light-text text-sm font-medium hover:border-primary/40 transition-colors"
              >
                Try Level 1 free
                <ArrowRight size={13} />
              </Link>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs">
            <Link
              href={course.basePath}
              className="text-primary hover:underline"
              onClick={() =>
                captureLearn('learn_path_clicked', learnLessonProps(level, lesson, { source: 'account_gate' }))
              }
            >
              Back to the path
            </Link>
            {isPaidPreview && (
              <Link
                href="/pricing?view=student&from=learn_signed_out_gate"
                className="text-dark-text hover:text-light-text hover:underline"
                onClick={() =>
                  captureLearn(
                    'learn_gate_pricing_clicked',
                    learnLessonProps(level, lesson, { completed_count: completedCount }),
                  )
                }
              >
                Compare plans and passes
              </Link>
            )}
          </div>
        </div>
        {authSheet(lessonPath)}
      </div>
    );
  }

  const paywalled = lesson.playable && !premiumAccess && !level.free;
  const offer = featuredPassOffer();
  if (paywalled && status !== 'authenticated') {
    if (status === 'loading') {
      return <div className="flex-1 min-h-0 bg-background bg-dot-grid" />;
    }
    return accountGate(true);
  }

  if (!lesson.playable || !unlocked) {
    const lessonPath = lessonHref(level, lesson, course.basePath);
    return (
      <div className="flex-1 min-h-0 overflow-y-auto bg-background bg-dot-grid px-4 py-8 sm:py-10">
        <div className="max-w-lg mx-auto rounded-2xl border border-border bg-surface p-5 sm:p-6">
          {paywalled ? (
            <Crown className="h-5 w-5 text-warning mb-3" />
          ) : (
            <Lock className="h-5 w-5 text-dark-text mb-3" />
          )}
          <h1 className="display-serif text-xl font-semibold text-light-text mb-2">{lesson.title}</h1>
          <p className="text-sm text-dark-text mb-4">
            {paywalled
              ? `Levels 4–10 are what Paper 2 actually tests: IF and CASE, loops, string handling, arrays, procedures and functions, files, and full exam-style problems. ${studentUnlockPitch()}`
              : 'Complete the previous lesson to unlock this one.'}
          </p>
          {paywalled && offer && (
            <div className="mb-4 rounded-xl border border-warning/30 bg-warning/5 p-3 text-sm">
              <PassPriceLine offer={offer} />
              <p className="mt-1.5 text-dark-text">
                {levelTitle(level)} ends with: {level.leaveWith}. No subscription to cancel, and you can ask for a
                full refund within 14 days.
              </p>
            </div>
          )}
          {paywalled && (
            <div className="flex flex-wrap items-center gap-3 mb-4">
              <Link
                href={studentCheckoutHref('learn_paywall')}
                onClick={() =>
                  captureLearn('learn_upgrade_clicked', learnLessonProps(level, lesson, { source: 'paywall' }))
                }
                className="inline-flex items-center gap-1.5 min-h-11 px-4 rounded-lg bg-primary text-sm font-semibold text-white hover:bg-primary-hover"
              >
                <Crown size={14} />
                {studentCheckoutLabel()}
              </Link>
              <Link
                href="/pricing?view=student&from=learn_paywall"
                onClick={() =>
                  captureLearn('learn_upgrade_clicked', learnLessonProps(level, lesson, { source: 'paywall_compare' }))
                }
                className="text-sm text-dark-text hover:text-light-text hover:underline"
              >
                Compare plans and passes
              </Link>
              <AskParentButton surface="learn_paywall" until={offer?.until} />
            </div>
          )}
          <Link
            href={course.basePath}
            className="text-sm text-primary hover:underline"
            onClick={() =>
              captureLearn('learn_path_clicked', learnLessonProps(level, lesson, { source: 'gate' }))
            }
          >
            Back to the path
          </Link>
        </div>
        {authSheet(lessonPath)}
      </div>
    );
  }

  if (level.free && levelNeedsAccount(level) && status === 'unauthenticated') {
    return accountGate(false);
  }

  const showLesson = mobilePane === 'lesson' || (isQuiz && !hasEditor);
  const showEditor = hasEditor && mobilePane === 'editor';
  const nextLabel = next?.lesson.playable ? 'Next' : 'Path';

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-background min-w-0">
      <div className="shrink-0 border-b border-border px-2 sm:px-4 py-2 flex items-center gap-2 min-w-0">
        <Link
          href={course.basePath}
          className="text-dark-text hover:text-primary flex items-center gap-1 text-xs shrink-0 min-h-9 px-1"
          aria-label="Back to the path"
          onClick={() =>
            captureLearn('learn_path_clicked', learnLessonProps(level, lesson, { source: 'header' }))
          }
        >
          <ArrowLeft size={14} />
          <span className="hidden sm:inline">Path</span>
        </Link>
        <span className="hidden md:inline text-[10px] uppercase tracking-wider text-primary/80 shrink-0">
          {levelTitle(level)} · {level.name}
        </span>
        <span className="md:hidden font-mono text-[10px] text-primary/80 shrink-0 tabular-nums">
          {level.code ?? level.number}.{playableIndex >= 0 ? playableIndex + 1 : 0}
        </span>
        <h1 className="text-sm font-medium text-light-text truncate min-w-0 flex-1">{lesson.title}</h1>
        {done && <Check size={14} className="text-success shrink-0 hidden sm:block" />}
        <span className="text-[10px] font-mono text-dark-text tabular-nums shrink-0">
          {playableIndex >= 0 ? playableIndex + 1 : 0}/{level.lessons.filter((item) => item.playable).length}
        </span>
        {done && (
          <button
            type="button"
            onClick={goNext}
            className="shrink-0 inline-flex items-center gap-1 min-h-9 px-2 text-xs font-semibold text-primary hover:underline"
          >
            {nextLabel}
            <ArrowRight size={12} />
          </button>
        )}
      </div>

      <ExamChoiceBar course={course} lessonId={lesson.id} />

      {!isQuiz || hasEditor ? (
        <div className="lg:hidden flex shrink-0 border-b border-border bg-surface">
          <button
            type="button"
            onClick={() => {
              setMobilePane('lesson');
              captureLearn('learn_pane_changed', learnLessonProps(level, lesson, { pane: 'lesson' }));
            }}
            className={`flex-1 flex items-center justify-center gap-1.5 min-h-10 py-1.5 text-xs font-medium transition-colors ${
              showLesson ? 'text-light-text border-b-2 border-primary' : 'text-dark-text'
            }`}
          >
            <BookOpen className="h-3 w-3" />
            Lesson
          </button>
          <button
            type="button"
            onClick={() => {
              setMobilePane('editor');
              captureLearn('learn_pane_changed', learnLessonProps(level, lesson, { pane: 'editor', source: 'tab' }));
            }}
            className={`flex-1 flex items-center justify-center gap-1.5 min-h-10 py-1.5 text-xs font-medium transition-colors ${
              showEditor ? 'text-light-text border-b-2 border-primary' : 'text-dark-text'
            }`}
          >
            <Code2 className="h-3 w-3" />
            Editor
            {done && <Check size={12} className="text-success" />}
          </button>
        </div>
      ) : null}

      <div className="flex-1 min-h-0 min-w-0 flex flex-col lg:grid lg:grid-cols-[minmax(16rem,22rem)_minmax(0,1fr)] lg:grid-rows-1">
        <aside
          className={`min-h-0 overflow-y-auto overflow-x-hidden border-b lg:border-b-0 lg:border-r border-border p-4 scrollbar-pretty lg:h-full ${
            showLesson ? 'flex-1 lg:flex-none' : 'hidden lg:block'
          }`}
        >
          <p className="mono-label text-primary/70 mb-2">Why this is on Paper 2</p>
          <p className="text-sm text-light-text mb-4">{lesson.why}</p>
          <div className="text-sm text-dark-text leading-relaxed">
            <ReactMarkdown
              remarkPlugins={[remarkGfm]}
              components={{
                p: (props) => <p className="mb-3" {...props} />,
                strong: (props) => <strong className="text-light-text font-semibold" {...props} />,
                ul: (props) => <ul className="list-disc pl-5 mb-3 space-y-1" {...props} />,
                li: (props) => <li {...props} />,
                table: (props) => (
                  <table className="w-full text-xs border-collapse my-3 font-mono" {...props} />
                ),
                th: (props) => (
                  <th className="border border-border bg-surface px-2 py-1 text-left text-light-text" {...props} />
                ),
                td: (props) => <td className="border border-border px-2 py-1" {...props} />,
                code: ({ className, children, ...props }) => {
                  const content = String(children);
                  const isInline = !className && !content.includes('\n');
                  if (isInline) {
                    return (
                      <code className="font-mono text-[0.82em] px-1 py-0.5 rounded bg-surface border border-border text-info break-all" {...props}>
                        {children}
                      </code>
                    );
                  }
                  return (
                    <code className="font-mono text-xs text-light-text" {...props}>
                      {children}
                    </code>
                  );
                },
                pre: (props) => (
                  <pre className="my-3 p-3 rounded-md border border-border bg-code-bg overflow-x-auto text-xs" {...props} />
                ),
              }}
            >
              {lesson.body}
            </ReactMarkdown>
          </div>
          {lesson.diagramCode && (
            <FlowchartDiagram code={lesson.diagramCode} className="h-80 mb-3" ariaLabel={`${lesson.title} diagram`} />
          )}
          {lesson.trap && (
            <p className="mt-3 text-xs text-warning border border-warning/25 bg-warning/5 rounded-lg px-3 py-2">
              {lesson.trap}
            </p>
          )}
          {lesson.docsAnchor && (
            <Link
              href={`/docs#${lesson.docsAnchor}`}
              className="inline-block mt-3 text-xs text-primary hover:underline"
              onClick={() =>
                captureLearn(
                  'learn_docs_clicked',
                  learnLessonProps(level, lesson, { docs_anchor: lesson.docsAnchor }),
                )
              }
            >
              Docs: {lesson.docsAnchor}
            </Link>
          )}

          {lesson.type === 'quiz' && lesson.quiz && (
            <QuizBlock
              items={lesson.quiz}
              alreadyDone={done}
              syncLesson={syncLesson}
              onPassed={handlePassed}
              level={level}
              lesson={lesson}
              courseId={course.id}
            />
          )}

          {!isQuiz || hasEditor ? (
            <button
              type="button"
              onClick={() => {
                setMobilePane('editor');
                captureLearn(
                  'learn_pane_changed',
                  learnLessonProps(level, lesson, { pane: 'editor', source: 'cta' }),
                );
              }}
              className="lg:hidden mt-5 w-full min-h-11 rounded-lg bg-primary text-on-primary text-sm font-semibold"
            >
              Open editor
            </button>
          ) : null}

          {(prev || done) && (
            <div className="flex items-center gap-3 mt-6 pt-4 border-t border-border">
              {prev ? (
                <Link
                  href={lessonHref(prev.level, prev.lesson, course.basePath)}
                  className="text-xs text-dark-text hover:text-primary min-h-9 inline-flex items-center"
                  onClick={() =>
                    captureLearn(
                      'learn_prev_clicked',
                      learnLessonProps(level, lesson, {
                        prev_lesson: `${prev.level.slug}/${prev.lesson.slug}`,
                      }),
                    )
                  }
                >
                  Previous
                </Link>
              ) : (
                <span />
              )}
              {done && (
                <button
                  type="button"
                  onClick={goNext}
                  className="ml-auto inline-flex items-center gap-1 min-h-9 text-xs font-semibold text-primary hover:underline"
                >
                  {next?.lesson.playable ? 'Next lesson' : 'Back to path'}
                  <ArrowRight size={12} />
                </button>
              )}
            </div>
          )}

          {level.number === 1 && lesson.slug === 'output' && (
            <div className="mt-5 pt-3 border-t border-border/60 text-xs text-dark-text/75">
              Just want a blank editor for your own code?{' '}
              <Link
                href="/?from=learn_escape"
                onClick={() => {
                  let fromSource: string | null = null;
                  try {
                    fromSource = new URLSearchParams(window.location.search).get('from');
                  } catch {
                    /* ignore */
                  }
                  captureLearn(
                    'learn_playground_escape_clicked',
                    learnLessonProps(level, lesson, { ...(fromSource ? { from: fromSource } : {}) }),
                  );
                }}
                className="text-primary hover:underline font-medium"
              >
                Open Playground
              </Link>
            </div>
          )}
        </aside>

        <div
          className={`min-h-0 min-w-0 p-2 sm:p-3 lg:p-4 lg:h-full flex-col ${
            hasEditor ? (showEditor ? 'flex flex-1' : 'hidden lg:flex') : 'hidden lg:flex'
          }`}
        >
          {isFlowchart ? (
            <LearnFlowchartPane
              courseId={course.id}
              syncLesson={syncLesson}
              level={level}
              lesson={lesson}
              onPassed={(attempts) => {
                handlePassed(attempts);
                setMobilePane('editor');
              }}
            />
          ) : hasEditor ? (
            <LearnEditorPane
              courseId={course.id}
              syncLesson={syncLesson}
              level={level}
              lesson={lesson}
              onPassed={(attempts) => {
                handlePassed(attempts);
                setMobilePane('editor');
              }}
            />
          ) : (
            <div className="h-full min-h-[160px] w-full rounded-xl border border-dashed border-border bg-surface/40 flex items-center justify-center text-sm text-dark-text px-6 text-center">
              Answer the questions on the left. No editor for this one.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function QuizBlock({
  syncLesson,
  items,
  alreadyDone,
  onPassed,
  level,
  lesson,
  courseId,
}: {
  items: QuizItem[];
  syncLesson: (map: ProgressMap) => void;
  alreadyDone: boolean;
  onPassed: (attempts: number) => void;
  level: LearnLevel;
  lesson: LearnLesson;
  courseId: string;
}) {
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [submitted, setSubmitted] = useState(alreadyDone);
  const [attempts, setAttempts] = useState(alreadyDone ? 1 : 0);

  const allCorrect = useMemo(() => {
    return items.every((item, i) => answers[i] === item.correctId);
  }, [answers, items]);

  const handleSubmit = () => {
    const nextAttempts = attempts + 1;
    setAttempts(nextAttempts);
    setSubmitted(true);
    const correctCount = items.filter((item, i) => answers[i] === item.correctId).length;
    const ok = correctCount === items.length;
    captureLearn(
      'learn_quiz_submitted',
      learnLessonProps(level, lesson, {
        ok,
        attempts: nextAttempts,
        correct_count: correctCount,
        total: items.length,
        already_done: alreadyDone,
      }),
    );
    if (ok) {
      onPassed(nextAttempts);
    } else {
      const map = markAttempt(lesson.id, { lastOk: false, lastReason: 'quiz' }, courseId);
      syncLesson(map);
    }
  };

  return (
    <div className="mt-5 space-y-4">
      {items.map((item, i) => {
        const picked = answers[i];
        return (
          <fieldset key={item.prompt} className="space-y-2">
            <legend className="text-sm font-medium text-light-text mb-2">
              {i + 1}. {item.prompt}
            </legend>
            {item.options.map((option) => {
              const selected = picked === option.id;
              const showMark = submitted && selected;
              const correct = option.id === item.correctId;
              return (
                <label
                  key={option.id}
                  className={`flex items-start gap-2 px-3 py-2.5 min-h-11 rounded-lg border text-sm cursor-pointer ${
                    showMark && correct
                      ? 'border-success/40 bg-success/10 text-success'
                      : showMark && !correct
                        ? 'border-error/40 bg-error/10 text-error'
                        : selected
                          ? 'border-primary/40 bg-primary/5 text-light-text'
                          : 'border-border text-dark-text hover:border-primary/30'
                  }`}
                >
                  <input
                    type="radio"
                    name={`q-${i}`}
                    className="accent-[var(--color-primary)] mt-0.5 shrink-0"
                    checked={selected}
                    onChange={() => {
                      setSubmitted(false);
                      setAnswers((prev) => ({ ...prev, [i]: option.id }));
                    }}
                  />
                  <span className="min-w-0 break-words">{option.label}</span>
                </label>
              );
            })}
            {submitted && picked && (
              <p className="text-xs text-dark-text">{item.explanation}</p>
            )}
          </fieldset>
        );
      })}
      <button
        type="button"
        onClick={handleSubmit}
        disabled={Object.keys(answers).length < items.length}
        className="px-3 py-2.5 min-h-11 sm:min-h-0 sm:py-1.5 rounded-md bg-primary text-on-primary text-sm sm:text-xs font-semibold disabled:opacity-40 w-full sm:w-auto"
      >
        Check answers
      </button>
      {submitted && !allCorrect && !alreadyDone && (
        <p className="text-xs text-error">Not all correct — read the notes and try again.</p>
      )}
      {alreadyDone && (
        <p className="text-xs text-success">Already completed. You can still change answers to review.</p>
      )}
    </div>
  );
}
