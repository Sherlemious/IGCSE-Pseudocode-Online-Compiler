import { parse } from '@/modules/interpreter/parser';
import { Interpreter } from '@/modules/interpreter/core/interpreter';
import { ServerVirtualFileSystem } from '@/modules/interpreter/core/serverFilesystem';
import type { TraceRow } from '@/modules/interpreter/core/types';

/** For tests. Run a program the way useInterpreter does: output is attached to the next trace row. */
export async function traceProgramRows(source: string, inputs: string[] = []): Promise<TraceRow[]> {
  const { tree, errors } = parse(source);
  if (errors.length > 0 || !tree) throw new Error(errors.map((e) => e.message).join('; '));
  const rows: TraceRow[] = [];
  let pending: string[] = [];
  const queue = [...inputs];
  const interpreter: Interpreter = new Interpreter(
    {
      onOutput: (text) => pending.push(text),
      onInputRequest: () => setTimeout(() => interpreter.provideInput(queue.shift() ?? ''), 0),
      onInputComplete: () => {},
      onComplete: () => {},
      onError: () => {},
      onTrace: (line, variables, writes) => {
        rows.push({ step: rows.length + 1, line, variables, writes, output: pending });
        pending = [];
      },
    },
    new AbortController().signal,
    new ServerVirtualFileSystem(),
  );
  interpreter.setTraceMode(true);
  await interpreter.execute(tree);
  return rows;
}
