import type { RunInfo } from '@/modules/interpreter/useInterpreter';

/**
 * The line under a finished run. From the second run on it numbers the run and
 * says when the code hasn't changed, so pressing Run again never looks dead.
 */
export default function RunStatusLine({ runInfo, hadError }: { runInfo: RunInfo; hadError: boolean }) {
  if (runInfo.number === 0) return null;
  const stopped = runInfo.outcome === 'aborted';
  const status = hadError ? 'Process exited with errors' : stopped ? 'Stopped' : 'Process finished';
  const again =
    runInfo.number > 1 && !stopped
      ? `Run ${runInfo.number}${runInfo.unchanged ? ': same code as last time' : ''}`
      : null;
  const tone = hadError ? 'text-error/80' : stopped ? 'text-dark-text' : 'text-success/80';
  const dot = hadError ? 'bg-error/60' : stopped ? 'bg-dark-text/60' : 'bg-success/60';
  return (
    <div
      role="status"
      className={`terminal-line mt-3 pt-2 border-t border-border/50 text-xs flex flex-wrap items-center gap-x-1.5 ${tone}`}
    >
      <span className={`inline-block w-1.5 h-1.5 rounded-full ${dot}`} />
      {status}
      {again && <span className="text-dark-text">· {again}</span>}
    </div>
  );
}
