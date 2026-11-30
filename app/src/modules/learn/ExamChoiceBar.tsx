'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { COURSE_CHOICES } from './courseChoice';
import { readExamChoice, writeExamChoice } from './examChoice';
import { flattenLessons } from './path';
import { isComplete, loadProgress } from './progress';
import { captureLearn } from './telemetry';
import type { LearnCourse } from './types';

/**
 * On the first lesson, before any progress, ask which exam. A Level students
 * were landing in OUTPUT and rating the lesson too easy.
 */
export default function ExamChoiceBar({ course, lessonId }: { course: LearnCourse; lessonId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const first = flattenLessons(course).find((item) => item.lesson.playable);
    if (!first || first.lesson.id !== lessonId) return;
    const progress = loadProgress(course.id);
    const started = flattenLessons(course).some(
      (item) => item.lesson.playable && isComplete(progress, item.lesson.id),
    );
    if (started) return;
    if (readExamChoice() === course.id) return;
    setOpen(true);
  }, [course, lessonId]);

  if (!open) return null;

  return (
    <div className="shrink-0 border-b border-border bg-surface px-4 py-3">
      <p className="text-sm font-medium text-light-text">Which exam are you sitting?</p>
      <p className="mt-1 text-xs text-dark-text">
        O Level starts by printing one line. A Level starts at records, so you are not sat in that first lesson.
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        {COURSE_CHOICES.map((choice) => {
          const here = choice.id === course.id;
          return (
            <button
              key={choice.id}
              type="button"
              onClick={() => {
                writeExamChoice(choice.id);
                if (here) {
                  setOpen(false);
                  return;
                }
                captureLearn('learn_course_switched', { from_course: course.id, to_course: choice.id, source: 'lesson_1' });
                router.push(`${choice.startHref}?from=exam_choice`);
              }}
              className={`rounded-lg px-3 py-2 text-left text-xs ${
                here
                  ? 'bg-primary text-on-primary font-semibold'
                  : 'border border-border text-light-text hover:border-primary/40'
              }`}
            >
              <span className="block">{choice.exam}</span>
              <span className={`block ${here ? 'text-on-primary/80' : 'text-dark-text'}`}>{choice.codes}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
