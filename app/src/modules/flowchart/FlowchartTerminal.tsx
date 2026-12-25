'use client';

import { useEffect, useRef } from 'react';
import { TerminalInput } from '@/modules/compiler/editor';
import type { OutputEntry } from '@/modules/interpreter/core/types';
import type { RunInfo } from '@/modules/interpreter/useInterpreter';

type Props = {
  entries: OutputEntry[];
  isRunning: boolean;
  runInfo: RunInfo;
  onInput: (value: string) => void;
  emptyText?: string;
};

/** Compact program output with an inline INPUT field. */
export default function FlowchartTerminal({ entries, isRunning, runInfo, onInput, emptyText }: Props) {
  const hadError = entries.some((e) => e.kind === 'error');
  const printedNothing = runInfo.outcome === 'success' && !entries.some((e) => e.kind === 'output');
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'nearest' });
  }, [entries.length]);

  return (
    <div className="font-mono text-xs p-3 min-w-0">
      {entries.length === 0 && !isRunning && runInfo.number === 0 && (
        <p className="text-dark-text/60">{emptyText ?? 'Run the flowchart to see its output here.'}</p>
      )}
      {entries.map((entry, i) => {
        if (entry.kind === 'output') {
          return (
            <div key={i} className="whitespace-pre-wrap text-light-text">
              {entry.text}
            </div>
          );
        }
        if (entry.kind === 'error') {
          return (
            <div key={i} className="whitespace-pre-wrap text-error">
              {entry.text}
            </div>
          );
        }
        if (entry.kind === 'notice') return null; // written for typed code; see printedNothing
        if (entry.submitted) {
          return (
            <div key={i} className="text-info/80">
              {entry.prompt || entry.variableName}: {entry.value}
            </div>
          );
        }
        return (
          <TerminalInput
            key={i}
            variableName={entry.variableName}
            prompt={entry.prompt}
            onSubmit={onInput}
            requestKey={i}
          />
        );
      })}
      {!isRunning && printedNothing && (
        <p className="text-warning">It ran, but nothing was printed. Add an input/output box such as OUTPUT Total.</p>
      )}
      {!isRunning && runInfo.number > 0 && (
        <div
          className={`mt-2 text-[10px] uppercase tracking-wider ${
            hadError ? 'text-error/70' : 'text-success/70'
          }`}
        >
          {hadError ? 'Stopped with an error' : runInfo.outcome === 'aborted' ? 'Stopped' : 'Finished'}
          {runInfo.number > 1 && ` · run ${runInfo.number}`}
        </div>
      )}
      <div ref={endRef} />
    </div>
  );
}
