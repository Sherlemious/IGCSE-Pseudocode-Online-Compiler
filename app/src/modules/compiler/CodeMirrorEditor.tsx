'use client';

import React, { useEffect, useRef, useCallback } from 'react';
import { useTheme } from '@/theme/ThemeContext';
import {
  EditorView,
  keymap,
  lineNumbers,
  highlightActiveLineGutter,
  highlightSpecialChars,
  drawSelection,
  rectangularSelection,
  crosshairCursor,
  highlightActiveLine,
  Decoration,
  DecorationSet,
} from '@codemirror/view';
import { EditorState, Compartment, StateField, StateEffect, RangeSetBuilder, Transaction } from '@codemirror/state';
import { defaultKeymap, indentWithTab, history, historyKeymap, undo, redo, undoDepth, redoDepth } from '@codemirror/commands';
import type { EditorActions, EditorHistoryState } from './editorHistory';
import { bracketMatching, foldGutter, indentOnInput } from '@codemirror/language';
import { searchKeymap, highlightSelectionMatches } from '@codemirror/search';
import { autocompletion, completionKeymap } from '@codemirror/autocomplete';
import { pseudocodeAutoIndent, pseudocodeLanguage } from '@/modules/interpreter/pseudocode-lang';
import { formatPseudocode } from '@/modules/interpreter/formatter';
import { cleanPaste, type PasteCleanup } from './pasteCleanup';
import { inlineErrorField, inlineErrorTheme, quickFixAnnotation, setInlineError } from './errorWidget';
import { quickFixChange } from '@/modules/interpreter/quickFix';
import type { ErrorInfo } from '@/modules/interpreter/useInterpreter';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { tags as t } from '@lezer/highlight';

const readOnlyCompartment = new Compartment();
const gutterCompartment = new Compartment();
const ariaLabelCompartment = new Compartment();
const wrapCompartment = new Compartment();
const fontSizeCompartment = new Compartment();
const autocompleteCompartment = new Compartment();
const autoIndentCompartment = new Compartment();

function autocompleteExtensions(enabled: boolean) {
  return enabled ? [autocompletion(), keymap.of(completionKeymap)] : [];
}

// Define StateEffect for line highlighting
const setLineHighlight = StateEffect.define<{ debugLine: number | null; errorLine: number | null }>();

// Define StateEffect for breakpoints
const setBreakpoints = StateEffect.define<Set<number>>();

// Define StateField for breakpoint decorations
const breakpointField = StateField.define<Set<number>>({
  create() {
    return new Set();
  },
  update(breakpoints, tr) {
    for (const e of tr.effects) {
      if (e.is(setBreakpoints)) {
        return e.value;
      }
    }
    return breakpoints;
  },
});

// Define StateField for line decorations
const lineHighlightField = StateField.define<DecorationSet>({
  create() {
    return Decoration.none;
  },
  update(decorations, tr) {
    decorations = decorations.map(tr.changes);
    for (const e of tr.effects) {
      if (e.is(setLineHighlight)) {
        const { debugLine, errorLine } = e.value;
        const builder = new RangeSetBuilder<Decoration>();
        if (debugLine && debugLine <= tr.state.doc.lines) {
          const line = tr.state.doc.line(debugLine);
          builder.add(line.from, line.from, Decoration.line({ class: 'cm-line-debug' }));
        }
        if (errorLine && errorLine <= tr.state.doc.lines) {
          const line = tr.state.doc.line(errorLine);
          builder.add(line.from, line.from, Decoration.line({ class: 'cm-line-error' }));
        }
        return builder.finish();
      }
    }
    return decorations;
  },
  provide: (f) => EditorView.decorations.from(f),
});

interface CodeMirrorEditorProps {
  value: string;
  onChange: (value: string) => void;
  onCursorChange?: (line: number, col: number) => void;
  onRun?: () => void;
  onStop?: () => void;
  isRunning?: boolean;
  /** Let Ctrl+Enter through while the program is paused on INPUT; `onRun` decides what it means. */
  canRunWhileWaiting?: boolean;
  readOnly?: boolean;
  debugLine?: number | null;
  errorLine?: number | null;
  breakpoints?: Set<number>;
  onBreakpointToggle?: (line: number) => void;
  ariaLabel?: string;
  wordWrap?: boolean;
  jumpToLine?: number | null;
  onJumpToLineConsumed?: () => void;
  /** Increments on every parse/runtime error so re-running the same line still scrolls. */
  errorFocusKey?: number;
  /** Fires when a pasted AI/Markdown answer was stripped down to just its code. */
  onPasteCleaned?: (info: PasteCleanup) => void;
  /** The last run's first error, shown under its line (with a quick fix when there is one). */
  inlineError?: ErrorInfo | null;
  /** Increment to apply `inlineError.fix` from outside the editor (the terminal's Fix button). */
  applyFixKey?: number;
  /** The quick fix was applied to the document. */
  onFixApplied?: (surface: 'editor' | 'terminal') => void;
  /** The student opened the inline error's example. */
  onErrorExample?: () => void;
  /** The student edited the code, so the inline error no longer applies. */
  onInlineErrorDismissed?: () => void;
  /** Called with undo/redo so a toolbar button can drive this editor. */
  actionsRef?: React.RefObject<EditorActions | null>;
  /** Fires when the undo or redo stack becomes empty or non-empty. */
  onHistoryChange?: (history: EditorHistoryState) => void;
  /**
   * Identity of the buffer (tab, lesson, question). Changing it rebuilds the
   * editor so undo from the previous buffer cannot land on this one.
   */
  historyScope?: string;
  /** Never suggest keywords, whatever the student's setting (exam conditions). */
  noSuggestions?: boolean;
}

const CodeMirrorEditor: React.FC<CodeMirrorEditorProps> = ({
  value,
  onChange,
  onCursorChange,
  onRun,
  onStop,
  isRunning = false,
  canRunWhileWaiting = false,
  readOnly = false,
  debugLine = null,
  errorLine = null,
  breakpoints = new Set(),
  onBreakpointToggle,
  ariaLabel,
  wordWrap = true,
  jumpToLine = null,
  onJumpToLineConsumed,
  errorFocusKey = 0,
  onPasteCleaned,
  inlineError = null,
  applyFixKey = 0,
  onFixApplied,
  onErrorExample,
  onInlineErrorDismissed,
  actionsRef,
  onHistoryChange,
  historyScope = 'default',
  noSuggestions = false,
}) => {
  const { fontSize, dyslexicFont, fontLigatures, autocomplete: autocompleteSetting, autoIndent } = useTheme();
  const autocomplete = autocompleteSetting && !noSuggestions;
  const editorRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const onChangeRef = useRef(onChange);
  const onCursorChangeRef = useRef(onCursorChange);
  const onRunRef = useRef(onRun);
  const onStopRef = useRef(onStop);
  const isRunningRef = useRef(isRunning);
  const canRunWhileWaitingRef = useRef(canRunWhileWaiting);
  const debugLineRef = useRef(debugLine);
  const errorLineRef = useRef(errorLine);
  const breakpointsRef = useRef(breakpoints);
  const onBreakpointToggleRef = useRef(onBreakpointToggle);
  const onPasteCleanedRef = useRef(onPasteCleaned);

  // Update refs when props change
  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    onCursorChangeRef.current = onCursorChange;
  }, [onCursorChange]);

  useEffect(() => {
    onRunRef.current = onRun;
  }, [onRun]);

  useEffect(() => {
    onStopRef.current = onStop;
  }, [onStop]);

  useEffect(() => {
    isRunningRef.current = isRunning;
    canRunWhileWaitingRef.current = canRunWhileWaiting;
  }, [isRunning, canRunWhileWaiting]);

  useEffect(() => {
    onBreakpointToggleRef.current = onBreakpointToggle;
  }, [onBreakpointToggle]);

  useEffect(() => {
    onPasteCleanedRef.current = onPasteCleaned;
  }, [onPasteCleaned]);

  const inlineErrorRef = useRef(inlineError);
  const onFixAppliedRef = useRef(onFixApplied);
  const onErrorExampleRef = useRef(onErrorExample);
  const onInlineErrorDismissedRef = useRef(onInlineErrorDismissed);
  const onHistoryChangeRef = useRef(onHistoryChange);
  const historySnap = useRef<EditorHistoryState>({ canUndo: false, canRedo: false });
  useEffect(() => {
    onFixAppliedRef.current = onFixApplied;
    onErrorExampleRef.current = onErrorExample;
    onInlineErrorDismissedRef.current = onInlineErrorDismissed;
    onHistoryChangeRef.current = onHistoryChange;
  }, [onFixApplied, onErrorExample, onInlineErrorDismissed, onHistoryChange]);

  const publishHistory = useCallback((view: EditorView) => {
    const next = { canUndo: undoDepth(view.state) > 0, canRedo: redoDepth(view.state) > 0 };
    const prev = historySnap.current;
    if (prev.canUndo === next.canUndo && prev.canRedo === next.canRedo) return;
    historySnap.current = next;
    onHistoryChangeRef.current?.(next);
  }, []);
  const publishHistoryRef = useRef(publishHistory);
  publishHistoryRef.current = publishHistory;

  // Apply the current error's quick fix as one undoable edit. Refuses a stale fix
  // (the line was edited since the run) rather than guessing.
  const applyQuickFix = useCallback((surface: 'editor' | 'terminal') => {
    const view = viewRef.current;
    const fix = inlineErrorRef.current?.fix;
    if (!view || !fix || inlineErrorRef.current?.fixApplied) return;
    const doc = view.state.doc;
    if (fix.line > doc.lines || doc.line(fix.line).text !== fix.original) return;
    const change = quickFixChange(doc.toString(), fix);
    if (!change) return;
    view.dispatch({
      changes: change,
      selection: { anchor: change.from + change.insert.length },
      annotations: quickFixAnnotation.of(true),
      userEvent: 'input.quickfix',
      scrollIntoView: true,
    });
    view.focus();
    onFixAppliedRef.current?.(surface);
  }, []);

  // Helper function to create aria-label attributes
  const createAriaLabelAttributes = useCallback(
    (label?: string) => EditorView.contentAttributes.of({ 'aria-label': label || 'Code Editor' }),
    []
  );

  // Centralized gutter creation logic
  const createGutter = useCallback(
    () =>
      lineNumbers({
        formatNumber: (lineNo) => {
          if (debugLineRef.current === lineNo) return '▶';
          if (errorLineRef.current === lineNo) return '⚠';
          if (breakpointsRef.current.has(lineNo)) return '⬤';
          return lineNo.toString();
        },
        domEventHandlers: {
          click: (view, block) => {
            const lineNo = view.state.doc.lineAt(block.from).number;
            if (onBreakpointToggleRef.current && !isRunningRef.current) {
              onBreakpointToggleRef.current(lineNo);
              return true;
            }
            return false;
          },
        },
      }),
    [] // Refs are stable and don't need to be in the dependency array
  );

  useEffect(() => {
    breakpointsRef.current = breakpoints;

    if (viewRef.current) {
      // Update breakpoint state
      viewRef.current.dispatch({
        effects: setBreakpoints.of(breakpoints),
      });

      // Reconfigure gutter to show updated breakpoints
      viewRef.current.dispatch({
        effects: gutterCompartment.reconfigure([createGutter(), highlightActiveLineGutter()]),
      });
    }
  }, [breakpoints, createGutter]);

  useEffect(() => {
    debugLineRef.current = debugLine;
    errorLineRef.current = errorLine;

    if (viewRef.current) {
      viewRef.current.dispatch({
        effects: setLineHighlight.of({ debugLine, errorLine }),
      });

      // Reconfigure gutter to show updated debug/error markers
      viewRef.current.dispatch({
        effects: gutterCompartment.reconfigure([createGutter(), highlightActiveLineGutter()]),
      });
    }
  }, [debugLine, errorLine, createGutter]);

  const onJumpToLineConsumedRef = useRef(onJumpToLineConsumed);
  useEffect(() => { onJumpToLineConsumedRef.current = onJumpToLineConsumed; }, [onJumpToLineConsumed]);

  const focusLine = useCallback((lineNo: number) => {
    const view = viewRef.current;
    if (!view) return;
    if (lineNo < 1 || lineNo > view.state.doc.lines) return;
    const pos = view.state.doc.line(lineNo).from;
    view.dispatch({
      selection: { anchor: pos },
      effects: EditorView.scrollIntoView(pos, { y: 'center' }),
    });
    view.focus();
  }, []);

  useEffect(() => {
    if (!jumpToLine) return;
    focusLine(jumpToLine);
    onJumpToLineConsumedRef.current?.();
  }, [jumpToLine, focusLine]);

  useEffect(() => {
    if (!errorFocusKey || !errorLine) return;
    focusLine(errorLine);
  }, [errorFocusKey, errorLine, focusLine]);

  useEffect(() => {
    if (!editorRef.current) return;

    // Custom theme
    const customTheme = EditorView.theme({
      '&': {
        height: '100%',
        maxHeight: '100%',
        width: '100%',
        overflow: 'hidden',
        backgroundColor: 'var(--color-background)',
      },
      '&.cm-editor': {
        minWidth: '0',
      },
      '.cm-content': {
        fontFamily: 'var(--editor-font-family)',
        padding: '1rem 0',
        caretColor: 'var(--color-primary)',
        color: 'var(--color-light-text)',
        letterSpacing: 'var(--editor-letter-spacing)',
        lineHeight: 'var(--editor-line-height)',
        fontVariantLigatures: 'var(--editor-font-ligatures)',
        fontFeatureSettings: 'var(--editor-font-features)',
      },
      '.cm-gutters': {
        backgroundColor: 'var(--color-surface)',
        borderRight: '1px solid var(--color-border)',
        color: 'var(--color-dark-text)',
        paddingLeft: '0.5rem',
        paddingRight: '0.75rem',
      },
      '.cm-activeLineGutter': {
        backgroundColor: 'transparent',
        color: 'var(--color-primary)',
      },
      '.cm-lineNumbers .cm-gutterElement': {
        minWidth: '2.5rem',
        textAlign: 'right',
        fontVariantNumeric: 'tabular-nums',
        cursor: 'pointer',
      },
      '.cm-activeLine': {
        backgroundColor: 'rgba(var(--color-primary-rgb), 0.05)',
      },
      '.cm-selectionBackground': {
        backgroundColor: 'rgba(var(--color-primary-rgb), 0.15) !important',
      },
      '.cm-focused .cm-selectionBackground': {
        backgroundColor: 'rgba(var(--color-primary-rgb), 0.2) !important',
      },
      '.cm-cursor': {
        borderLeftColor: 'var(--color-primary)',
        borderLeftWidth: '2px',
      },
      '.cm-scroller': {
        minHeight: '0',
        overflow: 'auto',
        overscrollBehavior: 'contain',
        scrollbarWidth: 'thin',
        scrollbarColor: 'color-mix(in srgb, var(--color-dark-text) 35%, transparent) transparent',
      },
      '.cm-scroller::-webkit-scrollbar': {
        width: '8px',
        height: '8px',
      },
      '.cm-scroller::-webkit-scrollbar-track': {
        background: 'transparent',
      },
      '.cm-scroller::-webkit-scrollbar-thumb': {
        background: 'color-mix(in srgb, var(--color-dark-text) 35%, transparent)',
        borderRadius: '10px',
      },
      '.cm-scroller::-webkit-scrollbar-thumb:hover': {
        background: 'color-mix(in srgb, var(--color-primary) 55%, transparent)',
      },
      '&.cm-focused': {
        outline: 'none',
      },
      '.cm-line': {
        padding: '0 0.75rem',
      },
      // Debug line highlight
      '.cm-line-debug': {
        backgroundColor: 'rgba(var(--color-warning-rgb), 0.1)',
        borderLeft: '2px solid var(--color-warning)',
      },
      // Error line highlight
      '.cm-line-error': {
        backgroundColor: 'rgba(var(--color-error-rgb), 0.1)',
        borderLeft: '2px solid var(--color-error)',
      },
      '.cm-tooltip': {
        backgroundColor: 'var(--color-surface)',
        border: '1px solid var(--color-border)',
        borderRadius: '8px',
        color: 'var(--color-light-text)',
        boxShadow: '0 8px 24px rgba(0, 0, 0, 0.35)',
      },
      '.cm-tooltip.cm-tooltip-autocomplete': {
        overflow: 'hidden',
      },
      '.cm-tooltip-autocomplete ul': {
        fontFamily: 'var(--editor-font-family)',
        fontSize: '0.85em',
        fontVariantLigatures: 'var(--editor-font-ligatures)',
        fontFeatureSettings: 'var(--editor-font-features)',
      },
      '.cm-tooltip-autocomplete ul li': {
        padding: '4px 10px',
      },
      '.cm-tooltip-autocomplete ul li[aria-selected]': {
        backgroundColor: 'rgba(var(--color-primary-rgb), 0.18)',
        color: 'var(--color-light-text)',
      },
      '.cm-completionLabel': {
        color: 'var(--color-light-text)',
      },
      '.cm-completionDetail': {
        color: 'var(--color-dark-text)',
        fontStyle: 'italic',
        marginLeft: '0.6em',
      },
      '.cm-completionMatchedText': {
        color: 'var(--color-primary)',
        textDecoration: 'none',
        fontWeight: 600,
      },
      '.cm-completionInfo': {
        backgroundColor: 'var(--color-surface)',
        border: '1px solid var(--color-border)',
        color: 'var(--color-dark-text)',
        padding: '6px 10px',
        maxWidth: '22rem',
      },
    });

    // Custom syntax highlighting using CSS variables
    const highlightStyle = HighlightStyle.define([
      { tag: t.keyword, color: 'var(--color-syntax-keyword)', fontWeight: '600' },
      { tag: t.typeName, color: 'var(--color-syntax-type)', fontWeight: '500' },
      { tag: t.variableName, color: 'var(--color-syntax-variable)' },
      { tag: t.string, color: 'var(--color-syntax-string)' },
      { tag: t.number, color: 'var(--color-syntax-number)' },
      { tag: t.bool, color: 'var(--color-syntax-boolean)', fontWeight: '600' },
      { tag: t.operator, color: 'var(--color-syntax-operator)' },
      { tag: t.lineComment, color: 'var(--color-syntax-comment)', fontStyle: 'italic' },
      { tag: t.comment, color: 'var(--color-syntax-comment)', fontStyle: 'italic' },
    ]);

    const highlightTheme = syntaxHighlighting(highlightStyle);

    // Comment toggle helper
    const toggleLineCommentCmd = (view: EditorView): boolean => {
      const { from, to } = view.state.selection.main;
      const startLine = view.state.doc.lineAt(from).number;
      const endLine = view.state.doc.lineAt(to).number;
      const lines = [];
      for (let i = startLine; i <= endLine; i++) lines.push(view.state.doc.line(i));
      const allCommented = lines.every((l) => l.text.trimStart().startsWith('//'));
      const changes = lines.map((line) => {
        if (allCommented) {
          const idx = line.text.indexOf('//');
          const removeLen = line.text[idx + 2] === ' ' ? 3 : 2;
          return { from: line.from + idx, to: line.from + idx + removeLen, insert: '' };
        }
        const indent = line.text.match(/^\s*/)?.[0] ?? '';
        return { from: line.from + indent.length, to: line.from + indent.length, insert: '// ' };
      });
      view.dispatch({ changes });
      return true;
    };

    // Custom keyboard shortcuts
    const customKeymap = keymap.of([
      {
        key: 'Ctrl-Enter',
        mac: 'Cmd-Enter',
        run: () => {
          if ((!isRunningRef.current || canRunWhileWaitingRef.current) && onRunRef.current) {
            onRunRef.current();
            return true;
          }
          return false;
        },
      },
      {
        key: 'Ctrl-Shift-k',
        mac: 'Cmd-Shift-k',
        run: () => {
          if (isRunningRef.current && onStopRef.current) {
            onStopRef.current();
            return true;
          }
          return false;
        },
      },
      {
        key: 'Ctrl-/',
        mac: 'Cmd-/',
        run: toggleLineCommentCmd,
      },
      {
        key: 'Shift-Alt-f',
        run: (view) => {
          const current = view.state.doc.toString();
          const formatted = formatPseudocode(current);
          if (formatted !== current) {
            view.dispatch({
              changes: { from: 0, to: view.state.doc.length, insert: formatted },
            });
          }
          return true;
        },
      },
      indentWithTab,
      ...defaultKeymap,
      ...historyKeymap,
      ...searchKeymap,
    ]);

    // When a student pastes a whole AI/Markdown answer (```fences``` + prose),
    // keep just the code inside the fences and drop the chatter.
    const pasteHandler = EditorView.domEventHandlers({
      paste(event, view) {
        const clip = event.clipboardData?.getData('text/plain');
        if (!clip || !clip.includes('```')) return false;
        const cleaned = cleanPaste(clip);
        if (!cleaned.changed) return false;
        event.preventDefault();
        view.dispatch(view.state.replaceSelection(cleaned.text));
        onPasteCleanedRef.current?.(cleaned);
        return true;
      },
    });

    // Create editor state
    const startState = EditorState.create({
      doc: value,
      extensions: [
        ariaLabelCompartment.of(createAriaLabelAttributes(ariaLabel)),
        gutterCompartment.of([createGutter(), highlightActiveLineGutter()]),
        highlightSpecialChars(),
        history(),
        foldGutter(),
        drawSelection(),
        EditorState.allowMultipleSelections.of(true),
        indentOnInput(),
        bracketMatching(),
        autocompleteCompartment.of(autocompleteExtensions(autocomplete)),
        // Before customKeymap so its Enter binding runs ahead of the default Enter.
        autoIndentCompartment.of(autoIndent ? pseudocodeAutoIndent() : []),
        rectangularSelection(),
        crosshairCursor(),
        highlightActiveLine(),
        highlightSelectionMatches(),
        customKeymap,
        pasteHandler,
        pseudocodeLanguage(),
        highlightTheme,
        customTheme,
        lineHighlightField,
        breakpointField,
        inlineErrorField,
        inlineErrorTheme,
        readOnlyCompartment.of(EditorState.readOnly.of(readOnly)),
        wrapCompartment.of(wordWrap ? EditorView.lineWrapping : []),
        fontSizeCompartment.of(EditorView.theme({ '&': { fontSize: `${fontSize}px` } })),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            onChangeRef.current(update.state.doc.toString());
            const byFix = update.transactions.some((tr) => tr.annotation(quickFixAnnotation));
            if (!byFix && inlineErrorRef.current) onInlineErrorDismissedRef.current?.();
            publishHistoryRef.current(update.view);
          }
          if (update.selectionSet && onCursorChangeRef.current) {
            const pos = update.state.selection.main.head;
            const line = update.state.doc.lineAt(pos);
            const col = pos - line.from + 1;
            onCursorChangeRef.current(line.number, col);
          }
        }),
      ],
    });

    // Create editor view
    const view = new EditorView({
      state: startState,
      parent: editorRef.current,
    });

    viewRef.current = view;
    // Force a publish even when the new buffer also has nothing to undo,
    // so a button left enabled by the previous buffer turns off.
    historySnap.current = { canUndo: true, canRedo: true };
    publishHistoryRef.current(view);

    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // historyScope rebuilds the view so a new tab, lesson, or question
    // starts with an empty undo stack. `value` is read from this render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [createGutter, historyScope]);

  useEffect(() => {
    const ref = actionsRef;
    if (!ref) return;
    ref.current = {
      undo: () => {
        const view = viewRef.current;
        if (!view) return;
        undo(view);
        view.focus();
      },
      redo: () => {
        const view = viewRef.current;
        if (!view) return;
        redo(view);
        view.focus();
      },
    };
    return () => {
      ref.current = null;
    };
  }, [actionsRef]);

  // Parent replaced the buffer (example, reset, another tab's content).
  // Keep it out of the undo stack: that stack belongs to edits the student typed.
  useEffect(() => {
    if (!viewRef.current) return;
    const currentDoc = viewRef.current.state.doc.toString();
    if (currentDoc !== value) {
      viewRef.current.dispatch({
        changes: {
          from: 0,
          to: currentDoc.length,
          insert: value,
        },
        annotations: Transaction.addToHistory.of(false),
      });
    }
  }, [value]);

  // Update read-only state
  useEffect(() => {
    if (!viewRef.current) return;
    viewRef.current.dispatch({
      effects: readOnlyCompartment.reconfigure(EditorState.readOnly.of(readOnly)),
    });
  }, [readOnly]);

  // Update aria-label
  useEffect(() => {
    if (!viewRef.current) return;
    viewRef.current.dispatch({
      effects: ariaLabelCompartment.reconfigure(createAriaLabelAttributes(ariaLabel)),
    });
  }, [ariaLabel, createAriaLabelAttributes]);

  // Update word wrap
  useEffect(() => {
    if (!viewRef.current) return;
    viewRef.current.dispatch({
      effects: wrapCompartment.reconfigure(wordWrap ? EditorView.lineWrapping : []),
    });
  }, [wordWrap]);

  useEffect(() => {
    if (!viewRef.current) return;
    viewRef.current.dispatch({
      effects: autocompleteCompartment.reconfigure(autocompleteExtensions(autocomplete)),
    });
  }, [autocomplete]);

  useEffect(() => {
    if (!viewRef.current) return;
    viewRef.current.dispatch({
      effects: autoIndentCompartment.reconfigure(autoIndent ? pseudocodeAutoIndent() : []),
    });
  }, [autoIndent]);

  // Reconfigure typography so CodeMirror remeasures (font size, spacing, ligatures)
  useEffect(() => {
    if (!viewRef.current) return;
    viewRef.current.dispatch({
      effects: fontSizeCompartment.reconfigure(
        EditorView.theme({
          '&': { fontSize: `${fontSize}px` },
          '.cm-content': {
            letterSpacing: 'var(--editor-letter-spacing)',
            lineHeight: 'var(--editor-line-height)',
            fontVariantLigatures: 'var(--editor-font-ligatures)',
            fontFeatureSettings: 'var(--editor-font-features)',
          },
        })
      ),
    });
  }, [fontSize, dyslexicFont, fontLigatures]);

  // Show (or clear) the inline error for the last run.
  useEffect(() => {
    inlineErrorRef.current = inlineError;
    viewRef.current?.dispatch({
      effects: setInlineError.of(
        inlineError
          ? {
              info: inlineError,
              onFix: () => applyQuickFix('editor'),
              onShowExample: () => onErrorExampleRef.current?.(),
            }
          : null,
      ),
    });
  }, [inlineError, applyQuickFix]);

  useEffect(() => {
    if (applyFixKey) applyQuickFix('terminal');
  }, [applyFixKey, applyQuickFix]);

  // Scroll debug line into view
  useEffect(() => {
    if (debugLine === null || !viewRef.current) return;
    const view = viewRef.current;
    const line = view.state.doc.line(Math.min(debugLine, view.state.doc.lines));
    view.dispatch({
      selection: { anchor: line.from },
      effects: EditorView.scrollIntoView(line.from, { y: 'center' }),
    });
  }, [debugLine]);

  return <div ref={editorRef} className="h-full min-h-0 min-w-0 flex-1 overflow-hidden" />;
};

export default CodeMirrorEditor;