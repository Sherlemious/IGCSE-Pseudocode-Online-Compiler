'use client';

import { useMemo, type ReactNode } from 'react';
import Link from '@/shared/ui/HoverPrefetchLink';
import { SearchX, Timer } from 'lucide-react';
import { captureEvent } from '@/modules/interpreter/analytics';
import { EXAM_MINUTES } from './examMode';
import type { PracticeListQuestion } from './filterUtils';

/** The two ways to practise that aren't a question from the list. */
export default function MorePractice({
  questions,
  solved,
  hasFullAccess,
  examMarkingOn,
}: {
  questions: PracticeListQuestion[];
  solved: (id: string) => boolean;
  hasFullAccess: boolean;
  examMarkingOn: boolean;
}) {
  const examQuestion = useMemo(() => {
    if (!examMarkingOn) return null;
    const open = questions.filter(
      (q) => q.marks === 15 && q.answerFormat !== 'FLOWCHART' && (hasFullAccess || !q.isPremium),
    );
    return open.find((q) => !solved(q.id)) ?? open[0] ?? null;
  }, [questions, solved, hasFullAccess, examMarkingOn]);

  return (
    <div className={`mb-5 grid gap-2 ${examQuestion ? 'sm:grid-cols-2' : ''}`}>
      <Item
        href="/practice/find-errors?from=practice_list"
        destination="find_errors"
        icon={<SearchX className="h-4 w-4" aria-hidden="true" />}
        title="Find the errors"
        text="Correct the mistakes in a short program"
      />
      {examQuestion && (
        <Item
          href={`/practice/${examQuestion.id}?exam=1`}
          destination="exam_mode"
          icon={<Timer className="h-4 w-4" aria-hidden="true" />}
          title="15 marks, exam conditions"
          text={`${EXAM_MINUTES} minutes without Run, then marked`}
        />
      )}
    </div>
  );
}

function Item({ href, destination, icon, title, text }: { href: string; destination: string; icon: ReactNode; title: string; text: string }) {
  return (
    <Link
      href={href}
      onClick={() => captureEvent('practice_more_clicked', { destination })}
      className="flex items-center gap-3 rounded-lg border border-border bg-surface px-3.5 py-2.5 transition-colors hover:border-primary/40"
    >
      <span className="shrink-0 text-primary">{icon}</span>
      <span className="min-w-0">
        <span className="block text-sm font-medium text-light-text">{title}</span>
        <span className="block text-xs text-dark-text">{text}</span>
      </span>
    </Link>
  );
}
