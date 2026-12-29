'use client';

import { useEffect, useRef } from 'react';

export interface LineNote {
  tone: 'good' | 'bad' | 'plain';
  text: string;
}

const TONE = {
  good: { row: 'bg-success/10', text: 'text-success' },
  bad: { row: 'bg-error/10', text: 'text-error' },
  plain: { row: '', text: 'text-dark-text' },
};

/**
 * A short program drawn line by line, with one line at a time open for editing.
 * Used where the student fixes a given program instead of writing their own.
 */
export default function ProgramLines({
  lines,
  editing,
  onEdit,
  onChange,
  onSubmit,
  changed,
  notes = {},
  locked = false,
  autoFocus = true,
}: {
  lines: readonly string[];
  /** The open line, 1-based. */
  editing: number | null;
  /** Lines can be opened by clicking them. Left out when only one line may change. */
  onEdit?: (line: number | null) => void;
  onChange: (line: number, text: string) => void;
  onSubmit?: () => void;
  changed?: (line: number) => boolean;
  notes?: Record<number, LineNote>;
  locked?: boolean;
  autoFocus?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const focusOnOpen = useRef(autoFocus);
  useEffect(() => {
    if (editing !== null && focusOnOpen.current) inputRef.current?.focus();
    focusOnOpen.current = true;
  }, [editing]);

  return (
    <ol className="overflow-hidden rounded-lg border border-border bg-background py-1 font-mono text-[13px] leading-6" translate="no">
      {lines.map((text, i) => {
        const line = i + 1;
        const note = notes[line];
        const open = editing === line && !locked;
        return (
          <li key={line} className={note ? TONE[note.tone].row : undefined}>
            <div className="flex items-center">
              <span className="w-9 shrink-0 select-none pr-3 text-right text-dark-text" aria-hidden="true">
                {line}
              </span>
              {open ? (
                <input
                  ref={inputRef}
                  value={text}
                  onChange={(e) => onChange(line, e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      onSubmit?.();
                    } else if (e.key === 'Escape') onEdit?.(null);
                  }}
                  aria-label={`Line ${line}`}
                  autoComplete="off"
                  autoCapitalize="off"
                  autoCorrect="off"
                  spellCheck={false}
                  className="mr-1 min-w-0 flex-1 rounded border border-primary bg-surface px-1.5 text-light-text outline-none focus:ring-1 focus:ring-primary"
                />
              ) : onEdit && !locked ? (
                <button
                  type="button"
                  onClick={() => onEdit(line)}
                  aria-label={`Edit line ${line}: ${text.trim() || 'empty'}`}
                  className={`mr-1 min-w-0 flex-1 overflow-x-auto whitespace-pre rounded border border-transparent px-1.5 text-left transition-colors hover:border-border hover:bg-surface ${
                    changed?.(line) ? 'text-info' : 'text-light-text'
                  }`}
                >
                  {text || ' '}
                </button>
              ) : (
                <span className="mr-1 min-w-0 flex-1 overflow-x-auto whitespace-pre border border-transparent px-1.5 text-light-text">
                  {text || ' '}
                </span>
              )}
            </div>
            {note && (
              <p className={`pb-1 pl-[2.875rem] pr-3 font-sans text-xs leading-snug ${TONE[note.tone].text}`} translate="yes">
                {note.text}
              </p>
            )}
          </li>
        );
      })}
    </ol>
  );
}
