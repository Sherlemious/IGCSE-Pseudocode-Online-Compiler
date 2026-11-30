'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { GraduationCap, Loader2 } from 'lucide-react';
import { captureEvent } from '@/modules/interpreter/analytics';

/** Assigns one easy question when the class has none, then opens the printable slip. */
export default function ClassroomSlipButton({ classId }: { classId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function open() {
    if (busy) return;
    setBusy(true);
    setError('');
    const res = await fetch(`/api/classes/${classId}/starter`, { method: 'POST' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setBusy(false);
      setError(typeof data.error === 'string' ? data.error : 'Could not prepare the slip.');
      return;
    }
    if (data.created) {
      captureEvent('assignment_quick_created', {
        class_id: classId,
        question_count: 1,
        surface: 'classroom_slip',
        timed: false,
      });
    }
    router.push(`/classes/${classId}/slip`);
  }

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button
        type="button"
        onClick={open}
        disabled={busy}
        className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2.5 rounded-lg bg-primary text-xs font-semibold text-on-primary hover:opacity-90 transition-opacity disabled:opacity-50"
      >
        {busy ? <Loader2 size={13} className="animate-spin" aria-hidden="true" /> : <GraduationCap size={13} aria-hidden="true" />}
        Classroom slip
      </button>
      {error && <span className="text-[11px] text-error">{error}</span>}
    </span>
  );
}
