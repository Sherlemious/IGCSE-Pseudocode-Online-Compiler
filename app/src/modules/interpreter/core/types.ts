export type OutputEntry =
  | { kind: 'output'; text: string }
  | { kind: 'input'; variableName: string; prompt?: string; value: string; submitted: boolean }
  | { kind: 'error'; text: string }
  /** A tip after a clean run that probably didn't do what was meant. Not program output. */
  | { kind: 'notice'; text: string };

export interface DebugVariable {
  name: string;
  value: string;
  type: string;
  constant: boolean;
}

/** Maximum number of rows a trace ("dry run") will record before stopping. */
export const MAX_TRACE_ROWS = 1000;

/** A single recorded step in a trace ("dry run") table. */
export interface TraceRow {
  /** 1-based execution order. */
  step: number;
  /** Source line of the statement that executed. */
  line: number;
  /** Variable state immediately after the statement executed. */
  variables: DebugVariable[];
  /**
   * Assignments made since the previous row, in order (last value per name).
   * Unlike a diff of `variables`, this includes assigning the value a variable
   * already had, which a Cambridge trace table still writes down.
   */
  writes: TraceWrite[];
  /** Output emitted by this statement (if any). */
  output: string[];
}

/** One assignment recorded for the trace table. */
export interface TraceWrite {
  name: string;
  value: string;
  type: string;
}

export interface InterpreterCallbacks {
  /** Optional work budget for non-interactive runs. May abort the run. */
  onExecutionStep?(): void;
  onOutput(text: string): void;
  onInputRequest(variableName: string, prompt?: string): void;
  onInputComplete(): void;
  /**
   * Optional interactive retry hook for scalar INPUT type mismatches (e.g. typing
   * text into an INTEGER). When provided, the interpreter shows the retry notice
   * and re-prompts instead of aborting the run. Omitted by the autograder/tests.
   */
  onInputRetry?(variableName: string, expectedType: string, message: string, attempt: number): void;
  /** Called when a student recovers after one or more inline INPUT re-prompts. */
  onInputRecovered?(expectedType: string, attempts: number): void;
  onComplete(): void;
  onError(error: PseudocodeError): void;
  /** Called before each statement in step mode. */
  onBeforeStep?(line: number, variables: DebugVariable[]): void;
  /** Called when a breakpoint is hit during normal execution. */
  onBreakpoint?(line: number, variables: DebugVariable[]): void;
  /** Called after each statement executes in trace mode (for the trace table). */
  onTrace?(line: number, variables: DebugVariable[], writes: TraceWrite[]): void;
}

export class PseudocodeError extends Error {
  constructor(
    message: string,
    public line?: number,
    public column?: number
  ) {
    super(message);
    this.name = 'PseudocodeError';
  }
}

export class RuntimeError extends PseudocodeError {
  constructor(message: string, line?: number, column?: number) {
    super(message, line, column);
    this.name = 'RuntimeError';
  }
}

export class ExecutionCancelledError extends PseudocodeError {
  constructor() {
    super('Execution cancelled');
    this.name = 'ExecutionCancelledError';
  }
}
