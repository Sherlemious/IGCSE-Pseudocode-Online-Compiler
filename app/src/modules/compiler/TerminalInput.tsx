'use client';

import { useEffect, useRef, useState } from 'react';
import { CornerDownLeft } from 'lucide-react';

interface Props {
  /** The variable (or array element, field) being read. */
  variableName: string;
  prompt?: string;
  onSubmit: (value: string) => void;
  /**
   * Changes with every INPUT the program reaches, so the box takes the cursor
   * again when two INPUTs follow each other.
   */
  requestKey?: number;
  /** Bumped when the student presses Run while the program waits here: focus the box and flash it. */
  nudgeKey?: number;
}

/**
 * The live INPUT row in a terminal. It is a real box with a button and one line
 * of help: as a bare underline students didn't notice it, and pressed Run again.
 */
export default function TerminalInput({ variableName, prompt, onSubmit, requestKey = 0, nudgeKey = 0 }: Props) {
  const [value, setValue] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const rowRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, [requestKey]);

  // A nudge from an earlier INPUT must not flash this one.
  const [startNudge] = useState(nudgeKey);
  const nudged = nudgeKey !== startNudge;
  useEffect(() => {
    if (!nudged) return;
    inputRef.current?.focus();
    rowRef.current?.scrollIntoView({ block: 'nearest' });
  }, [nudged, nudgeKey]);

  return (
    <div ref={rowRef} className="my-1.5 min-w-0">
      {prompt && (
        <div className="text-primary whitespace-pre-wrap" translate="no">{prompt}</div>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit(value);
          setValue('');
        }}
        className="flex min-w-0 items-center gap-2"
      >
        <span className="max-w-[40%] shrink-0 truncate text-dark-text/80" translate="no">{variableName}:</span>
        <input
          key={nudgeKey}
          ref={inputRef}
          type="text"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Type a value"
          aria-label={`Value for ${variableName}`}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          className={`min-w-0 max-w-md flex-1 rounded border border-info/60 bg-surface px-2 py-1 font-mono text-info outline-none
            placeholder:text-dark-text/50 focus:border-info focus:ring-1 focus:ring-info/40 ${nudged ? 'input-nudge' : ''}`}
          style={{ fontSize: 'inherit' }}
          autoFocus
        />
        <button
          type="submit"
          className="inline-flex shrink-0 items-center gap-1 rounded border border-info/50 bg-info/10 px-2 py-1 font-sans text-xs font-semibold text-info hover:bg-info/20 transition-colors"
        >
          Enter
          <CornerDownLeft size={12} aria-hidden="true" />
        </button>
      </form>
      <p className="mt-1 font-sans text-[11px] text-dark-text">
        Your program is waiting for you. Type a value and press Enter.
      </p>
    </div>
  );
}
