# CLAUDE.md — IGCSE Pseudocode Online Compiler

## Stack

- **Next.js 16** (App Router) + TypeScript
- **Tailwind CSS** — editor/UI default is One Dark Pro (`#282C34` bg, `#61AFEF` primary). Brand identity (logo, OG, email, 404) lives in `src/shared/brand/` and uses examiner red `#E5533D` on ink `#111726` / paper `#F3EEE3`. Do not restyle the editor with brand colours.
- **CodeMirror 6** — editor with custom pseudocode language extension
- **antlr4ng v3** — ANTLR4 parser for pseudocode
- **Prisma** + **PostgreSQL** (Neon) — database ORM
- **NextAuth.js v5** — auth (Google OAuth, email/password; the GitHub provider is commented out)
- **Resend** — transactional email
- **PostHog** — analytics (project: `pseudocode-compiler.sherlemious.com`)
- **tsconfig**: `strict`, `noFallthroughCasesInSwitch`. Unused locals/params are an ESLint error (`@typescript-eslint/no-unused-vars`, `_`-prefix to opt out) rather than tsconfig flags, which would also hit the generated parser
- **CI** (`.github/workflows/ci.yml`): `tsc --noEmit`, `npm run lint`, `npm test` on every push to main and every PR. `next build` runs on Vercel

## Architecture

Modular monolith. `src/app/` is a thin routing layer (pages + API route handlers). Product code lives in `src/modules/<domain>/`. Cross-cutting UI and infra live in `src/shared/`. The interpreter is a language runtime, not a Next.js feature — it must not import PostHog, Prisma, auth, or billing.

**Feature flags in server-rendered components** — use `useHydratedFlag` (`telemetry/useHydratedFlag.ts`), not posthog-js's `useFeatureFlagEnabled`: that one reads browser-cached flags on the first render, which the server HTML can't match (React #418).

**Client-side interpreter** — pseudocode is parsed and executed entirely in the browser. No server round-trip for running code. Parsing and execution run on the main thread (there is no Web Worker yet); the tree-walking interpreter is fully async and yields every ~16 ms so the page stays responsive and `INPUT` can pause it. The terminal keeps the first `MAX_TERMINAL_LINES` (10,000) output lines per run. Product telemetry is injected via `setInterpreterCapture`.

**Next.js backend** — API routes handle auth, practice/exam CRUD, AI grading, and nudge state. Database access goes through Prisma (`src/shared/db.ts`).

**Server layers** — every API route is a thin HTTP adapter; ESLint forbids `@/shared/db` in `src/app/api/**/route.ts`.
- **Route** (`app/api/**/route.ts`): `export const POST = route(async (req, { params }: RouteContext<'/api/...'>) => …)` — run a guard, parse input, call a service, return data. Never build error responses by hand.
- **HTTP** (`shared/http/`): `route()` turns a returned value into 200 JSON, an `HttpError` (`badRequest`, `notFound`, `tooManyRequests`, …) into `{ error, code? }` with its status, and anything else into a logged generic 500. `input.ts` reads JSON and caps/validates fields; `rateLimit.ts` has `enforceRateLimit` (throws 429 with `Retry-After`).
- **Auth** (`modules/auth/guards.ts`): `requireUser()`, `optionalUser()`, `requireAdmin()`. Auth is checked in each handler, not in `proxy.ts` (Next's guidance, and no extra function call per request on Vercel).
- **Service** (`modules/<domain>/service.ts`, `exams/definitions.ts`, `exams/attempts.ts`, `auth/signup.ts`, `billing/stripe/checkout.ts`, `billing/stripe/webhookHandlers.ts`): business rules — ownership, plan limits, premium gating — throwing `HttpError` subclasses (`ClassRequestError`, `ExamRequestError`).
- **Repository** (`modules/<domain>/repo.ts`, `auth/userRepo.ts`, `theme/repo.ts`, `compiler/playgroundRepo.ts`): Prisma only. Functions used inside a transaction take `db: Db` (the client or a `tx`), so services own the transaction and row locks.
- CI runs `next typegen` before `tsc` so `RouteContext` resolves. Pages under `app/` still query Prisma directly; move them to repos when you touch them.

**Crawlable Learn pages** — the path map and the lesson player draw only after progress loads in the browser, so `learn/LessonOutline.tsx` server-renders an `sr-only` copy: `CourseLessonIndex` (every playable lesson link, on `/learn` and `/learn/9618`) and `LessonOutline` (title, `why`, the lesson body for free levels only, sibling/prev/next links). Practice question pages link six others (`practice/relatedQuestions.ts`). The Cloudflare worker (`cloudflare-worker.ts`) 301s `http://` to `https://`; `next.config.ts` sends HSTS. PostHog `before_send` drops two noise exceptions (`telemetry/exceptionNoise.ts`: ResizeObserver loop warnings and the Outlook link scanner's "Object Not Found Matching Id").

**Caching / Vercel limits** — questions, examples and pricing tiers only change on seed, so catalog-derived ISR pages and routes revalidate daily (`revalidate = 86400`), not hourly. `shared/lib/catalogCache.ts` layers instance memory (5 min) → Data Cache (1 day, keyed per deployment) → Postgres, and loads a light list plus per-question entries — never the whole bank for one question. After seeding without a redeploy, `POST /api/admin/revalidate-catalog` (admin session) refreshes. `outputFileTracingExcludes` in `next.config.ts` keeps Prisma's unused wasm runtimes and sharp out of function bundles, since Hobby caps total deployment function storage (10 GB across retained deployments). Two Hyperdrive bindings: `HYPERDRIVE` caches SELECTs for 60 s (keeps Neon from waking) and never invalidates on write; `HYPERDRIVE_FRESH` has caching off. `prisma` uses the cached one; `freshPrisma` (`shared/db.ts`) the fresh one. Use `freshPrisma` for any read that must see a write just made: the JWT refresh in `auth.ts`, `/onboarding`, the admin pages. A cached JWT refresh once kept new signups bouncing through `/onboarding` after they picked a role (Nov 2026).

### Module map

| Module | Owns |
|--------|------|
| `modules/interpreter` | Grammar, generated parser, runtime, `useInterpreter` |
| `modules/compiler` | Playground UI + shared editor kit (`editor.ts`) |
| `modules/flowchart` | Flowchart builder (`/flowchart`), node shapes (shared with the playground's read-only view), `useFlowchartRun`, `FlowchartDiagram` |
| `modules/billing` | Stripe checkout/webhook, plans, entitlements, pricing page (`paddle/` = legacy provider + shared plan and pass definitions) |
| `modules/practice` | Practice UI + autograder |
| `modules/questions` | Teacher-authored autograded questions (`/questions`) — paid to create or edit; owned rows stay out of the catalog |
| `modules/learn` | Paper 2 Path (`/learn`) — sequenced levels, player, local progress |
| `modules/exams` | Exam take/author UI |
| `modules/classes` | Class/assignment UI |
| `modules/auth` | NextAuth config, session UI, transactional email |
| `modules/admin` | Admin gate (`isAdmin`) — pages stay under `app/admin` |
| `modules/progress` | Student progress dashboard widgets |
| `modules/telemetry` | PostHog provider / session identify |
| `shared/` | Layout chrome, UI primitives, Prisma, SEO, brand identity, rate limit, logger |
| `theme/` | Editor/UI themes + validation |

Dependency rules (enforced by ESLint):
- `interpreter` ↛ product modules, Prisma, PostHog, Next.js
- `billing` ↛ interpreter / compiler / practice
- `shared/ui` + `shared/lib` ↛ product modules (interpreter tokens are allowed). `shared/layout` may compose feature UI (Header → UserMenu).
- `practice` / `exams` / `learn` / `flowchart` / `questions` may import `compiler/editor` (CodeMirror + trace table), not `CompilerPage`. They may import `flowchart`

## Key Paths

| Path | Purpose |
|------|---------|
| `app/src/modules/interpreter/grammar/Pseudocode.g4` | ANTLR4 grammar — source of truth |
| `app/src/modules/interpreter/generated/` | Generated lexer/parser — **do not edit** |
| `app/src/modules/interpreter/core/interpreter.ts` | Tree-walking interpreter |
| `app/src/modules/interpreter/core/environment.ts` | Variable scoping / closures |
| `app/src/modules/interpreter/errorMessages.ts` | Human-friendly parse + runtime error messages |
| `app/src/modules/interpreter/useInterpreter.ts` | React hook wrapping the interpreter |
| `app/src/modules/interpreter/converters/flowchartToPseudocode.ts` | Drawn flowchart → structured pseudocode (+ line → box map) |
| `app/src/modules/interpreter/converters/flowchartDoc.ts` | `FlowchartDoc` format, validation, templates (blank boxes) |
| `app/src/modules/practice/autograder.ts` | Test-case grading |
| `app/src/modules/auth/auth.ts` | NextAuth config |
| `app/src/modules/billing/` | Pricing, Stripe, entitlements |
| `app/src/modules/learn/` | Paper 2 Path curriculum, player, progress |
| `app/prisma/schema.prisma` | Database schema |
| `app/src/shared/brand/` | Mark, palette, OG card, logo — never restyle the editor with these |

## Brand

Canonical names live in `src/shared/brand/brand.ts` and `src/shared/lib/seo.ts`:
- **Short:** `BRAND.shortName` — "Pseudocode Compiler" (header, manifest, casual share text)
- **Long:** `SITE_NAME` — "Cambridge IGCSE & A Level Pseudocode Compiler" (SEO, email subject/from, legal)
- **Maker:** "Sherlemious"

The logo is the **Examiner Owl**: a pair of braces for the face, ringed eyes, and the arrowhead as a red beak. It's drawn once in `mark.ts` and drives the header, favicon (`app/icon.tsx`), Apple icon and OG card. It blinks on first paint of the home header and on hover. After editing the mark, run `node docs/brand/render.cjs` with the dev server up to refresh `public/favicon.png` (manifest + email). One red accent per surface. Paper grain and answer-line patterns are for marketing surfaces (OG, 404, tutorial hero, email) only.

## ANTLR4 Quirks

- **antlr4ng v3** uses `BaseErrorListener`, not `ErrorListener`
- Grammar `op=TOKEN` labels generate `_op` (underscore prefix) on the parse tree node
- `NEWLINE` is a **significant token** — not skipped; the grammar uses it for statement separation
- Case-insensitive keywords are implemented via letter fragments (e.g. `D E C L A R E`)
- Generated files live in `src/modules/interpreter/generated/` — regenerate with `npm run antlr:generate` after editing the grammar

## Language Coverage

One **superset grammar** covers both Cambridge IGCSE (0478) and AS & A Level (9618) pseudocode — there is **no mode toggle**; all syntax is always available. A Level additions: `TYPE` definitions (records with dot notation, enums with ordinal arithmetic, pointers `^x`/`ptr^`, `SET OF` + `DEFINE`), `DATE` type with `dd/mm/yyyy` literals, CASE ranges (`1 TO 5 :`) and multi-value labels, `BYREF`/`BYVAL` (sticky across following params), random-access files (`OPENFILE ... FOR RANDOM`, `SEEK`, `GETRECORD`, `PUTRECORD`), and OOP (`CLASS`/`ENDCLASS`, `INHERITS`, `PUBLIC`/`PRIVATE` with runtime enforcement, constructor `NEW`, `SUPER`, `obj <- NEW ClassName(...)`).

Deliberate parse edges (documented in /docs — do not "fix"):
- Contiguous `dd/dd/dddd` lexes as a DATE_LITERAL; spaced division (`10 / 02 / 2005`) still works
- `p^ - 1` parses as pointer-deref-then-subtract; negative exponents on identifiers need parens: `x ^ (-1)`
- A Level keywords are **soft keywords**: the grammar's `identifier` rule accepts TYPE/SET/DATE/RANDOM/NEW/CLASS/SEEK/DEFINE/INHERITS/PUBLIC/PRIVATE/BYREF/BYVAL/GETRECORD/PUTRECORD in variable-name positions, so `DECLARE Date : STRING` keeps working. Only SUPER, ENDTYPE, ENDCLASS and the pre-existing IGCSE keywords are fully reserved. Type/class **names** stay hard IDENTIFIER.
- `block` may be empty — comment-only IF/loop bodies (common in starter scaffolds) parse and run as no-ops
- Some seed `starterCode` is deliberately incomplete (literal `...` placeholders referenced by hints); only `solution` blocks are parse-checked by the test suite, and `...` gets a friendly "replace the placeholder" parse hint

## Interpreter Design

- Fully **async** — every visitor method is `async` to support `INPUT` pausing and UI responsiveness
- **AbortController** for cancellation — checked at every loop iteration
- **ReturnSignal** is thrown (not returned) to unwind the call stack from `RETURN` statements
- **Lexical routine scope** — PROCEDURE/FUNCTION/method bodies get a fresh scope whose parent is the program scope (never the caller's), so callees can't read or clobber a caller's locals. An undeclared assignment auto-declares in the program scope; assigning to a CONSTANT from anywhere is an error. Calls nest at most `MAX_CALL_DEPTH` deep (`recursion_depth` hint)
- **Autograder** (`practice/autograder.ts`) — `gradeTestCases` runs tests one after another with a per-test timeout and a total budget; a timed-out, input-exhausted or output-flooding run always fails (`timeout` / `input_overflow` / `output_limit` categories) whatever it printed first
- **Designators** — lvalues (`x`, `arr[i,j]`, `rec.Field`, `ptr^`, chains thereof) resolve to `Reference` objects (`core/references.ts`); the same mechanism backs assignment, INPUT/READFILE/GETRECORD targets, BYREF parameters and pointers
- **Value semantics** — arrays and records deep-copy on assignment (`core/copy.ts`); objects stay references
- Record/class member names are **case-insensitive** (the Cambridge guide itself mixes `FirstName`/`Firstname`); variable names remain case-sensitive
- `core/filesystem.ts` = one VFS (OPENFILE / READFILE / WRITEFILE / RANDOM). Persistence is injected: `LocalStorageFileStore` in the playground, `MemoryFileStore` (`ServerVirtualFileSystem`) for grading and vitest. Random-access record encoding lives in `core/fileStore.ts`.
- New core modules: `records.ts`, `references.ts`, `classes.ts`, `copy.ts`, `serialize.ts` (record ↔ JSON for random files)

### INPUT syntax

INPUT targets any designator, with an optional prompt:
```
INPUT identifier                          // plain input
INPUT identifier, "prompt text"          // displays prompt before the input field
INPUT identifier[row, col]                // array element (1D or 2D)
INPUT record.Field, "prompt text"        // record field with prompt
```

The optional string literal is stripped of its quotes and passed to `onInputRequest(variableName, prompt?)` → stored in `OutputEntry.prompt?` → rendered in `OutputDisplay` as a `text-primary` line above the input field.

## Flowcharts

`FlowchartDoc` (`converters/flowchartDoc.ts`) is the converter's node/edge graph plus optional positions and template flags (`locked`, `blank`). It is the builder's state, a question's diagram or template, and a student's answer. `convertToFlowchart(code, { fullLabels: true })` makes one from code (labels are never truncated, so it round-trips).

`flowchartToPseudocode(doc)` structures the graph back into code, so a flowchart runs, debugs and grades through the ordinary interpreter and autograder:
- DFS back edges find loops, and dominators reject an arrow into the middle of a loop (`flowchart_jump_into_loop`). Only reducible drawings convert.
- A loop has exactly one way out (`flowchart_loop_exit`). If the header decision is the exit, it becomes `WHILE` (or `FOR` when it is `v ← a` / `v ≤ b` / `v ← v + k`, and the body changes neither `v` nor the bound). If the bottom decision arrows back to the top, it becomes `REPEAT … UNTIL`. A branch into a RETURN-only region is an early return, not an exit.
- Any other decision is `IF`, joined at its immediate post-dominator. A diamond labelled `CASE OF x` with value arrows is `CASE`. An extra START labelled `PROCEDURE …`/`FUNCTION …` is a routine, emitted first.
- Labels are normalised: `←`/`≤`/`≥`/`≠`, smart quotes, a trailing `?`, and `PRINT`/`READ` in I/O boxes. A box's parse error gets the editor's own hint (`humanizeParseError`), pinned to the box through `lineToNode`.
- `flowchartRoundTrip.test.ts` checks every seed solution and example survives code → flowchart → code.

Builder gotchas: React Flow runs in loose connection mode. The clipped shapes render their handles *after* the clip layers, or the dots can't be grabbed. A box with one way out moves its old arrow when a new one is drawn. A new decision starts with no arrows out (next box = Yes, then No). Drawing problems ring boxes only after a Run/Check.

Questions: `Question.answerFormat` (`CODE` | `FLOWCHART`) and `Question.flowchart`.
- **Draw it:** `FLOWCHART` with no flowchart.
- **Complete it:** `FLOWCHART` with a template. The grade route fills only `blank` boxes from `answers` into its own template.
- **Flowchart → pseudocode:** `CODE` with a diagram.

The grade route converts a flowchart answer and runs the same tests; a drawing problem fails every test without running. FLOWCHART questions are excluded from exams (`filterExamPool`, `/api/questions`). Seed them in `prisma/flowchartQuestions.ts` with `diagramOf(solution)` / `templateOf(solution, blankLabels)`, never hand-written JSON. Learn: `type: 'flowchart'` lessons (`flowchartBlanks` for a template) and `diagramCode` for a read-only diagram under the lesson text.

## Error Messages

`errorMessages.ts` converts raw ANTLR parse errors and runtime errors into student-friendly messages. Raw messages are still sent to PostHog for analysis.

Key maps:
- `SYNTAX_HINTS` — missing closing keywords (ENDIF, ENDWHILE, etc.) + missing `:` (colon in DECLARE/CASE)
- `WRONG_TOKENS` — non-IGCSE keywords (print, var, let, :=, `(` at line start, etc.)
- `PORTUGOL_TOKENS` — Portugol/VisualG keywords (escreval, leia, fimse, senao, etc.) — detects students writing Brazilian pseudocode and redirects them to the IGCSE equivalent

Additional patterns (based on PostHog top-error analysis, Apr 2026):
- `console.log(...)` now parses (dot notation is valid A Level syntax) and is caught at runtime → "Use OUTPUT instead"
- Keyword on same line as previous statement → "must be on its own line"
- `UNTIL` inside a FOR loop → directs to REPEAT or NEXT
- `ENDIF` where `THEN` expected → missing THEN hint
- `\nNEXT` at top level → missing FOR loop hint
- `,` inside `[...]` in non-2D context → array indexing hint
- Extraneous `]` → bracket-matching hint
- Newline token as expression → "line seems incomplete"

Source-line pattern detectors (added Sep 2026 from the offending-line telemetry, the two biggest resolve-rate holes were `no_viable_alternative`/`mismatched_input`). These key off the offending **source line** itself (like `closerSuggestion`), so they beat ANTLR's opaque message; each keys off syntax that is never valid IGCSE, and only runs on an already-flagged line. `sourceLineHint()` is shared by `humanizeParseError` and `categorizeParseError` so message and slug never drift. New slugs:
- `python_syntax` — `else:`/`elif …:`, `for … in range(…):`, `int(input(…))`/`input(…)`, `range(…)`, `if/while …:` colon headers → redirect to IGCSE (mirrors the Portugol detector)
- `basic_block_closer` — `END IF`→ENDIF (one word), `ENDFOR`/`END FOR`→`NEXT <var>`, bare `END`/`BEGIN` wrappers
- `for_loop_assignment` — `FOR count : 1 TO 3` / `FOR i = 1 TO 10` → counter is set with `<-`
- `output_missing_comma` — `OUTPUT "text" value` (with or without a space) → OUTPUT items need a comma between them

Second pass (Sept 2026, sized by replaying the `ErrorSample` table through the current rules; cut the unexplained share by about half). More single-line detectors: `input_prompt` (`INPUT "Enter name"`), `input_target` (`INPUT 10`), `set_assignment` (`SET x = 0`), `declare_array_syntax` (any array DECLARE that fails → canonical `ARRAY[1:n] OF T`), `procedure_returns`, `param_type_missing`, `call_missing` (`Stars(5)` without CALL), `call_in_expression` (`x <- CALL F(…)`), `case_comparison` (`>= 80 :`), `else_condition` (`ELSE x > 5 THEN`), `compare_with_arrow` / `while_as_for` (`<-` in a condition), `type_as_value` (`IF N = INTEGER`), `implicit_multiply` (`(9/5)C`), `value_missing_operator`, `power_operator` (`**`), `line_numbers` (pasted exam numbering), `misspelled_keyword` / `plain_english`. `=` assignment parses, so a flagged `x = …` line is about its value, not the operator.

Whole-program hints take a `ParseErrorContext` (`{ lines, line }`, passed from `useInterpreter`): an IF/FOR/WHILE/REPEAT/CASE left open is reported at the end of the program as "no viable alternative at '\n'" on a valid last line, so `unclosedBlockHint` names the opener line instead (reuses `missing_endif`/`missing_next`/… slugs); `misplaced_then` covers THEN after a WHILE or after an IF that already has a statement. Parameterless `PROCEDURE Name`, `FUNCTION Name RETURNS T` and `CALL Name` (no brackets) are valid, as in the Cambridge guide.

Third pass (Sept 2026, from sessions that never reached working code after a hint): some *specific* hints were misfiring. `OUTPUT "x" THEN` → `misplaced_then`; `OUTPUT ,"x"` → `output_leading_comma`; `OUTPUT "a" OR "b"` → `output_logic_word`; IF lines that ANTLR reported as "missing THEN" now get `missing_comparison` (`IF password "1234"`), `missing_operand` (`… OR "b"`), `if_range` (`IF Mark = 70 TO 79` → `>= … AND <= …`), `single_line_if` (`IF x = 1 , OUTPUT … ENDIF`) or `compare_operator` (`->`). `WHILE i = 1 TO 25` → `while_as_for`. INPUT hints reuse the student's own text (`INPUT "score"` → drop the quotes; `INPUT "Enter the passcode"` → `INPUT Passcode`; `INPUT 20` → assign instead). START/END/BEGIN say "Delete this line". Changes to detectors are regression-checked by replaying every `ErrorSample` row through the old and new `errorMessages.ts` and reading each category flip.

Fourth pass (Oct 2026, from replaying 30 days of `ErrorSample` rows): `space_in_name` (`INPUT Amount Spent`, `IF Exam Mark >= 50` — two plain names side by side on an INPUT/IF/WHILE/UNTIL line), `function_brackets` (`IF LENGTH Password <> 10`), `input_prompt` also for `INPUT enter two numbers`, `bare_line` (a line that is only a name, only words or only a "string"; `detail` `name`/`words`/`text`), `input_assignment` (`INPUT Name = ""`, `INPUT = Name`, `Sum = INPUT Score1`), and `declare_syntax` detail `value_as_type` (`DECLARE Password : "x"`). `stray_else` / `stray_endif` are now sampled into `ErrorSample` too (client `errorSampling.ts` + the route allowlist), because most of them get no context-aware diagnosis yet. Array diagnoses also read WHILE/REPEAT loops (`off_by_one_while`, `off_by_one_repeat`, …) and a FOR that starts at 0 (`index_zero_loop`); a FOR header may use `=`.

The autograder returns `error.hint` (same text as the Run button) and `error.category` alongside the raw `message`, so Learn Check and Practice results never show ANTLR jargon. Learn check messages name the failing test's input, say when the program printed nothing, flag an answer that repeats an earlier test's (a fixed value instead of INPUT), explain `=` vs `<-`, and point out a lowercase keyword instead of claiming it is missing.

**Context-aware diagnoses (Oct 2026).** `interpreter/errorDiagnosis.ts` explains the three hints students stayed stuck on longest using the whole program, not just the error text. `diagnoseRuntimeError(raw, { lines, line })` (what `humanizeRuntimeError` now wraps): `undeclared_variable` offers the nearest declared name (case mismatch → `case_mismatch`, a typo or swapped letters → `typo`, used above its DECLARE → `declared_later`) and, for the first two, a one-click rename of the identifier on that line (outside strings and field names; only when one name is clearly closest); `array_out_of_bounds` names the array, says IGCSE arrays start at 1 (`index_zero`) and points at the enclosing `FOR` whose bound overshoots (`off_by_one_loop`). `stray_else` / `stray_endif` say which block is still open (`inner_block_open`), an IF with no THEN (`missing_then`), an IF already closed (`already_closed`) or a second ELSE (`second_else`). Each diagnosis carries a `detail` slug. **Bump `HINT_VERSION` (`interpreter/analytics.ts`) whenever a hint's wording or detection changes**: it is stamped on `hint_shown`, `hint_resolved` and `code_run`, so a change is judged by comparing resolve rate and next-run outcome per `hint_id` / `hint_detail` before and after the version.

**Dec 2026 hints.** `for_start_missing` (`FOR j <- TO 3`), `chained_comparison` (`90<=Mark>=100`, rewritten as two comparisons by `interpreter/chainedComparison.ts`), `bare_condition` (`Mark<40` alone on a line; also names a chained comparison elsewhere in the program), `reserved_routine_name` (`PROCEDURE Div(…)`, detail = the keyword; soft keywords are allowed) and the `stray_else` detail `loop_else` (ELSE straight inside a WHILE/FOR/REPEAT).

**Other languages' syntax (25 Dec 2026).** `READ x` / `GET x` and `WRITE x` point at INPUT / OUTPUT (`wrong_language_keyword`, details `read` / `write`; READ, WRITE and APPEND are file modes, so using one as a variable is `reserved_name`), `==` says to compare with one `=` (`equality_operator_double`), `i++` / `x += 1` is `step_operator`, and `i <- 1 TO n` or `forcount<-1to 3` is `for_missing` (details `no_for` / `no_space`). A keyword in the wrong place is never answered with "did you mean" the same word. Quick fixes: `input_synonym`, `step_operator`, `add_for` (only with a NEXT further down).

**Tips after a clean run.** `interpreter/runNotices.ts` finds valid programs that probably didn't do what was meant: `never_called` (nothing was printed and a routine is never reached from the main program; names only the entry routine and gives a CALL that runs) and `chained_comparison` (it parses, since THEN is optional and TRUE/FALSE compares with a number, so there is no error to hang a hint on). They are `OutputEntry` kind `notice`: not output and not an error. Skipped in exams, on flowcharts and after Stop. The playground holds its save sheet and toasts until a run with no tip (`lastRunHadNotice`).

**What Run answers with.** Every run must visibly do something. `useInterpreter().runInfo` (`number`, `unchanged`, `outcome`) feeds `compiler/RunStatusLine.tsx`, which says when a run repeated the same code, and the `no_output` notice covers a clean run that printed nothing. An empty editor gets a toast. While a program waits for INPUT, Run on unchanged code flashes the input box instead of restarting, and a Stop click within 600 ms of Run is ignored as the tail of a double-click (the shortcut always stops). All terminals draw the waiting INPUT with `compiler/TerminalInput.tsx`.

**One prompt at a time.** Anything that asks for attention over the editor (tour, start card, save sheet, corner cards, toasts, survey) claims a slot in `shared/lib/promptGate.ts`: `canShowPrompt()` before showing or marking as shown, `openPrompt(id)`, then `closePrompt(id)`, which starts a 3-minute quiet gap. The save sheet, tour and start card claim it without asking. On phones the corner cards, the easy-question toast and the survey stay off the playground and practice questions. A new prompt must use the gate. `silencePrompts(id)` also closes a corner card that is already up (exam conditions use it).

**In-editor question (flag `editor-question`, `control` | `test`; a missing flag shows nothing).** After a new visitor's first clean playground run, the test arm shows one easy question under the output (`practice/editorQuestion/`). `pickEditorQuestion` chooses it: the mistake they just fixed, else the hardest construct their program uses, else Sum of Two Numbers. "Try it here" opens it as its own `question-*.pseudo` file, so the main tab is never replaced, and a panel docked under the output has the Check button (`POST /api/questions/[id]/grade`, found by title). The arm is read only for people who qualify (`isNewToPractice`) and stored in localStorage `editor_question`. The test arm never gets the `playground_practice` toast. Not for teachers. `?editor_question=1` or `=0` forces an arm.

**Exercises that teach, not only test (Dec 2026).** Four, all marked in the browser except the last:
- **Trace it by hand** (`compiler/traceQuiz.ts`, `TracePractice.tsx`): the exam trace table of the student's own last run, emptied. Marked per column with an alignment, so row placement doesn't matter, a missing value doesn't spoil the ones after it, and an unchanged value written again is not wrong. Refused for random numbers, files and programs with fewer than 3 values; cut to 12 rows. Opens from the Trace tab (playground and practice) and the playground's "Next:" row; that row leaves it out for browsers in the `editor-question` test, whose control half sees the row. Answers live as long as the run (`tracePracticeDraft.ts`).
- **Mistake review** (`interpreter/mistakeLog.ts`, `practice/mistakeReview/`, flag `mistake-review`, a missing flag shows nothing): playground hint ids and the days they happened are kept in localStorage `playground_mistake_log`, never code. On a later day the mistake made on most days (2+ times) comes back as one line to fix, in the empty terminal before the first run. Right → again after 3 and 10 days, then done; making it again restarts. Not for teachers. `?mistake_review=1` forces it.
- **Find the errors** (`/practice/find-errors`, `practice/findErrors/`): programs with planted errors. Each changed line is tried alone in the correct program, so any wording that works counts and one wrong fix never hides a right one.
- **Exam conditions** (`practice/examMode.ts`, `useExamMode.ts`): markable 15-mark questions with `exam-marking` on, signed in. Blank editor with its own undo history, no Run/Debug/Check/suggestions, hints and solution hidden (`ExamModeHide`), a 21-minute clock that ends nothing. Finish runs the tests and one examiner marking. The session is in localStorage `practice_exam:<id>`, survives a reload, and keeps the code that was there before. `/practice/<id>?exam=1` opens the start dialog.

`exercises.test.ts` and `findErrors.test.ts` run every exercise: the version shown must fail (with the hint it claims), and the answer must pass.

**Inline errors + quick fixes (Sept 2026).** Half of re-runs after an error used identical code, so the first error of a run is also shown as a block widget under its line in the editor (`compiler/errorWidget.ts`, fed by `useInterpreter().errorInfo`; hidden as soon as the student edits). `interpreter/quickFix.ts` proposes a mechanical edit for a parse error (`END IF`→`ENDIF`, `FOR i : 1`→`<-`, `!=`→`<>`, missing OUTPUT comma, `SET x = 0`, `CASE x OF`, missing ENDIF/NEXT after an indented body, …) and **only offers it if re-parsing with the edit clears every error up to that line** — a candidate that parses but changes meaning must be excluded in the candidate itself (see the `FOR robot ID = 1` and unindented-PROCEDURE cases in its tests). The "Fix it" button (editor widget + terminal) applies it as one undoable edit and refuses a stale fix. Practice/Learn show it too; exams don't. Before adding a candidate, replay `ErrorSample` rows through `findQuickFix` and eyeball the results.

## Database Schema (Prisma)

- `User` / `Account` / `Session` — NextAuth tables
- `Question` / `TestCase` — practice questions with test cases
- `Question.ownerId` — nullable owner (`User`, `onDelete: Cascade`, indexed). **Null is the public catalog.** A set owner is a teacher-authored question: those rows are excluded from `catalogCache` (and therefore `/practice`, `/api/questions`, the random exam pool, the sitemap, SEO and Learn). Creating or editing one requires `tierForUser !== 'free'` (`403 PLAN_REQUIRED`); a lapsed plan cannot create or edit, but questions already saved still run on exams that include them. Students receive no solution and no hidden tests. Deleting the teacher cascades to their questions (and their `ExamQuestion` rows), but `ExamAnswer` restricts, so a teacher whose question has been answered cannot be deleted until those answers are. **Additive column — `npx prisma db push` is required before deploy.** Do not ship this code until that push has run; `prisma migrate` is not used here (shadow-DB replay is broken).
- `Progress` — per-user question completion state
- `ExamAttempt` / `ExamAnswer` — a student's run of an exam. `examId` is null for the self-service random simulator; set when the attempt is a run of a shared `Exam`. `timeLimitMin` null = untimed (a class assignment set to no time limit).
- `Assignment.timed` (default true) — false = no time limit: the attempt has no countdown, can be left and resumed, and closes at the end of `dueDate` in the teacher's timezone or on submit (`exams/deadline.ts`). `Assignment.dueTimeZone` is the IANA zone the browser sends with the date (`shared/lib/dueDate.ts`; null = UTC, for dates set before it existed); the mark book's late/missing uses the same cut-off. **Additive — `npx prisma db push` before deploy.** Quick-assigned practice questions default to untimed; an assigned exam keeps its timer unless switched off. A change applies to attempts started afterwards. Nothing closes an expired attempt in the background: reopening it submits it. **Additive (`timed` column; `ExamAttempt.timeLimitMin` made nullable) — `npx prisma db push` before deploy.**
- `Exam` / `ExamQuestion` — instructor-authored, reusable, shareable exam **definitions** (fixed ordered question set, `shareCode`, `isPublished`). Any signed-in user can create one and share it via `/e/[code]`; taking it materializes an `ExamAttempt` (`api/exams/[examId]/start`) so the existing take→grade→results pipeline is reused unchanged.
- `Example` — built-in code examples (also seeded in `data/examples.ts`)
- `ExamAnswer.teacherFeedback` / `feedbackAt` / `feedbackById` / `feedbackSeenAt` — written teacher feedback on an assignment answer. Only the owner of the class the attempt's assignment belongs to writes it (`PUT /api/classes/[classId]/answers/[answerId]/feedback`, `classes/feedback.ts`, 5,000 chars, empty clears; any plan, with the plan check kept in `assertFeedbackAllowed`). The student sees it on `/exam/[id]/results`; `feedbackSeenAt` older than `feedbackAt` shows "New feedback" on their class page. `feedbackById` is a plain id, no relation. **Additive — `npx prisma db push` before deploy.**
- `Question.answerFormat` / `Question.flowchart` / `Progress.lastFlowchart` — flowchart questions (see Flowcharts). `lastCode` keeps the pseudocode a flowchart answer became
- `StripeEvent` — same job as `PaddleEvent` for Stripe. `User.stripeSubscriptionId` is set only while a subscription exists (cleared when it ends), so it answers "is there something to manage in the portal?"
- `PaddleEvent` — every handled Paddle webhook, keyed by event id (`billing/paddle/webhookEvents.ts`). A redelivery is skipped; a failed handler releases its claim so Paddle's retry runs. `User.planUpdatedAt` holds the event's `occurred_at`, so an older event for the current subscription is ignored, and a revoke/cancel of any other (replaced) subscription never downgrades the user
- `User.examSitting` / `examSittingAt` — which sitting a student is preparing for (`oct_nov_2026` \| `feb_mar_2027` \| `may_jun_2027` \| `later`, list in `onboarding/sittings.ts`). Set from the corner card (`SittingCard`, `POST /api/me/sitting`) and mirrored to the PostHog person property `exam_sitting` so reminder emails can be timed to the paper
- `User.emailVerified` — set by the welcome-email confirm link (`auth/emailVerification.ts`, `/api/auth/verify-email`) or by linking Google. Linking Google to an account whose password was never verified clears that password (pre-registration takeover guard)

> **DB workflow:** the migration history under `prisma/migrations/` is stale/incomplete — `prisma migrate dev` fails on shadow-DB replay of an older migration. Apply schema changes to the dev DB with `npx prisma db push` (schema-diff, no shadow replay). Purely additive changes are non-destructive.

## Dev Commands

```bash
cd app
npm run dev           # dev server → http://localhost:3000
npm run build         # production build (runs prisma generate first)
npm run db:migrate    # run Prisma migrations
npm run db:seed       # seed questions/examples
npm run db:studio     # Prisma Studio GUI
npm run lint          # ESLint
npm run antlr:generate  # regenerate parser from grammar
```

## Analytics Events (PostHog)

| Event | Properties |
|-------|-----------|
| `$pageview` | standard |
| `interpreter_error` | `error_type` (parse\|runtime), `error_message`, `line`, `code_lines` |
| `code_run` | `outcome` (success\|parse_error\|runtime_error\|aborted), `code_lines`, `char_count`, `duration_ms`, `feature_context`, … + `after_error`, `code_changed` (vs the previous run; null on the first), `error_streak` (errored runs in a row before this one), `prev_hint_id` / `prev_hint_detail` (the hint shown on the previous errored run), `hint_version` |
| `hint_shown` | `hint_id` (= error category), `hint_detail` (which explanation within it, e.g. `typo`, `off_by_one_loop`, `inner_block_open`), `hint_version`, `error_type`, `line`, `has_fix`, `fix_id`, `repeat` (same category+line as the last errored run), `unchanged` (re-ran identical code), `error_streak` |
| `run_notice_shown` | `notice` (`never_called`\|`chained_comparison`), `hint_version`: a tip under a run that finished without an error |
| `hint_resolved` | `hint_id` (error on the run before the success), `hint_detail`, `hint_version`, `runs_to_fix`, `secs_to_fix`, `used_fix` — once per error episode (first failed run → next success) |
| `error_fix_applied` | `hint_id`, `fix_id`, `error_type`, `surface` (`editor`\|`terminal`) |
| `error_help_clicked` | `hint_id`, `action` (`show_example`\|`jump_to_line`) |
| `$exception` | PostHog Error Tracking — app crashes, not student code errors. Unhandled errors/rejections are autocaptured (`capture_exceptions` in `PostHogProvider`); `app/error.tsx` + `app/global-error.tsx` add `boundary` (`segment`\|`global`), `digest`, `path`. Filter students with person `role` (set on identify; signed-out visitors have none) |
| `share_clicked` | `method`, `context` |
| `share_completed` | `method` |
| `sign_in_clicked` | `source` |
| `user_authenticated` | — |
| `user_signed_out` | — |
| `teacher_identified` | `plan` — once per browser when the session role is TEACHER (incl. right after the `/onboarding` role pick; `SessionIdentifier`). Triggers the PostHog workflow "Teacher onboarding: what you can do" (email 1 waits up to 2 minutes for `checkout_opened`, then until `checkout_closed`, `checkout_completed` or `subscription_plan_granted`, or 90 minutes; if no checkout opens it sends after those 2 minutes. Email 2 after 3 days unless `class_progress_viewed`; `utm_campaign=teacher_onboarding`). The Paddle webhook `$set`s person `plan` and `plan_tier` on grant, pass and revoke, because sign-in identify happens before the plan exists |
| `nudge_shown` | `nudge` |
| `nudge_clicked` | `nudge` |
| `nudge_dismissed` | `nudge` — timed corner cards (`onboarding/OnboardingNudges.tsx`): `flowchart` (90 s, maker not opened yet → `/flowchart?from=nudge_flowchart`), `learn` (15 min, no Learn progress → `/learn?from=nudge_learn`), `exam` (2nd session), `partner` (teachers only, right after sign-in once the DB nudge sync is in: The Learning Mate referral, also sends `partner_ad_*` with `surface: popup`; `?partner_nudge=1` forces it). One card at a time. The 90 s `signup` card was retired Oct 2026 when the save-program sheet won (`playground-save-prompt`); signed-out playground visitors get that sheet after their first successful run. `share` and the 15-min `practice` card were removed Sept 2026 (0.3% clicks / no solves). None show on `/learn`, `/flowchart`, `/pricing`, `/welcome`, `/onboarding`, `/auth`, `/exam`, `/e/` |
| `learn_first_start_shown` / `learn_first_start_clicked` | `choice` (`learn`\|`compiler`) on click — experiment `learn-first-start` (PostHog 467173), test arm only: a brand-new playground visitor (no autosave, tour not done, no Learn progress, no `?code`) gets a two-step start card instead of the tour: "Write my own code" or "Learn step by step", and only then which exam (→ that path's first lesson, `?from=first_visit`). `learn_first_start_step` (`step`: `start`\|`exam`) marks moving between them; `_shown` carries `steps: 2`. The `start-card-choices` flag (`START_CARD_FLAG`, read only for someone about to see the card) puts both exams and the compiler on one screen in its test arm, with `steps: 1`; a missing flag keeps the two steps. The `learn-first-start` flag is read only for eligible visitors, so `$feature_flag_called` is the exposure |
| `nudge_shown` / `nudge_clicked` / `nudge_dismissed` (`nudge: sitting`) + `exam_sitting_set` | `sitting`, `source` (`card`) — "Which exam are you preparing for?" card for signed-in students after 60 s of use, once; an answer `$set`s `exam_sitting`. `?sitting_nudge=1` forces it in dev |
| `nav_clicked` | `destination`, `from` |
| `feedback_submitted` | — |
| `bug_reported` | `category`, `has_code`, `page` |
| `paste_cleaned` | `looks_ai`, `stripped_prose`, `blocks` — fired when a pasted AI/Markdown answer is stripped to just its fenced code |
| `trace_view_changed` | `view` (`steps`\|`exam`), `row_count` — the trace table's layout toggle. `exam` lays it out like a Cambridge mark scheme (`examTraceTable` in `compiler/traceTableModel.ts`): a value only when assigned (`TraceRow.writes`, from `Environment.setWriteListener`), blank when unchanged, a new row only when a column is already taken. The choice is kept in localStorage `trace_view` |
| `trace_practice_started` / `trace_practice_unavailable` | `surface` (`playground`\|`practice`), `from` (`trace_tab`\|`post_run`); started adds `columns`, `values`, `truncated` |
| `trace_practice_checked` | `surface`, `right`, `total`, `solved`, `attempt` |
| `trace_practice_revealed` | `surface`, `attempts` — opened the answer |
| `mistake_review_shown` / `mistake_review_checked` / `mistake_review_dismissed` | `hint_id`, `exercise`; shown adds `days`, `count`; checked adds `ok`, `attempt`, `error_category`; dismissed adds `attempts` |
| `nudge_shown` / `nudge_clicked` / `nudge_dismissed` (Learn path) | `nudge` (`learn_path_practice`; `learn_path_playground` retired Nov 2026), `surface` — one-time toast after a passed practice question (`learn/learnNudge.tsx`); the link lands on `/learn?from=<nudge>` so `learn_opened.from` attributes it |
| `nudge_shown` / `nudge_clicked` / `nudge_dismissed` (`nudge: playground_practice`) | `surface: playground` — once per browser, on the day of the first successful playground run (`practice/playgroundPractice.tsx`), after the save sheet if that opened instead. Links to `/practice?from=playground_practice`, where the start-here card is the one easy question. The day-7 "random question" email is retired; this toast replaces it. A later playground success shows nothing (the playground Paper 2 Path toast was retired Nov 2026) |
| `nudge_shown` / `nudge_clicked` / `nudge_dismissed` (`nudge: playground_return`) | `surface: playground`, `signed_in`, `run_days` — once per browser, after a successful playground run on a later day than the first (`onboarding/returnPassToast.tsx`). The editor stays free; the button opens the May/June pass checkout (`from=playground_return`). Someone already on their 3rd session sees it on their next run. The page-load pass toast does not also fire on `/`. `?return_prompt=1` forces it |
| `nudge_shown` / `nudge_clicked` / `nudge_dismissed` (`nudge: session_pass`) | `source` (`sitting` right after a May/Jun 2027 sitting answer, `returning` from the 3rd session) — once per browser, small toast for free/lapsed students while May/June is the featured pass (`onboarding/passToast.tsx`). Links to `/pricing?view=student&from=pass_toast_<source>`. Stays until closed. On desktop it also shows a QR code (`phoneQrUrl`): signed in → student pricing (`from=pass_toast_phone`), signed out → sign up with a callback to the current page (`from=phone_qr_signup`); a phone landing with either fires `phone_qr_opened` (`from`). `nudge_shown` adds `signed_in`, `qr`. `?pass_nudge=1` forces it |
| `editor_question_offered` / `editor_question_opened` / `editor_question_dismissed` / `editor_question_next_clicked` | `question_title`; offered and opened add `picked_by` (`mistake`\|`program`\|`default`), dismissed adds `started`. Checks inside the editor send the usual `practice_opened` / `practice_graded` / `practice_solved` with `surface: playground` |
| `custom_question_created` | `test_count`, `hidden_count`, `difficulty` — a teacher saved an owned question. Never question text, starter, solution or test data |
| `custom_question_updated` | `test_count`, `hidden_count`, `difficulty` — same rule: counts only |
| `custom_question_solution_failed` | `failed_count` — the solution did not pass `gradeTestCases` on save or check |
| `nudge_shown` / `nudge_clicked` (`nudge: custom_questions_upgrade`) | free or lapsed teacher opened the question editor; the card links to `/pricing?from=custom_questions` |

Paywall follow-up: PostHog workflow "Nudge if they hit the Learn paywall and don't buy" emails anyone with an email one hour after their first `learn_gate_blocked` (`source: paywall`) unless they bought. A signed-out open of a paid lesson shows the account gate and does not record that event; the map click and the player both wait until the student is signed in. `SessionIdentifier` sets `person.email` at sign-in, and the paywall capture calls `identifyAccount` first and `$set`s `email`, because the workflow drops the event when the person has no email. Open/click tracking is on; links carry `utm_campaign=learn_paywall` (pricing) and `?from=paywall_email` (learn). The "Student conversion & checkout friction" dashboard tracks payment-method failures, school vs personal accounts at checkout, the weekly Learn funnel, and paywall hitters who haven't bought.

### Flowchart builder (`/flowchart`)

| Event | Properties |
|-------|-----------|
| `flowchart_opened` | `from`, `restored` (autosave), `imported` (playground hand-off) |
| `flowchart_node_added` | `shape`, `surface` (`builder`\|`practice`\|`learn`) |
| `flowchart_run` | `surface`, `debug`, `node_count`, `outcome` (`started`\|`drawing_error`), `error_category` |
| `flowchart_converted` | `direction` (`from_code`\|`to_code`), `source` (`playground`\|`paste`) or `action` (`copy`\|`open_editor`) |
| `flowchart_exported` | `surface`, `node_count` (PNG download) |
| `flowchart_example_loaded` | `example`, `category` — from the example browser (`flowchart/FlowchartExamplePicker.tsx`; examples in `flowchart/examples.ts`, each run by `examples.test.ts` against its `inputs`/`output`) |
| `flowchart_edit_clicked` | `from: playground` — "Edit as flowchart" on the editor's Flowchart tab (code handed over in sessionStorage `flowchart_import_code`) |
| `flowchart_survey_shown` | `from` — once per browser, ~20 s after the maker opens (`?flowchart_survey=1` skips the wait) |
| `flowchart_survey_dismissed` | `from` |
| `flowchart_survey_submitted` | `from`, `uses` (`draw_and_run` \| `from_code` \| `practice` \| `teach` \| `looking` \| `other`, multi), optional `comment` |

Runs from the builder send `code_run` with `feature_context: flowchart`. On flowchart questions, `practice_opened` / `practice_graded` / `practice_solved` and `learn_check_submitted` carry `answer_format: flowchart`.

### Practice retention (first solve + streak)

85% of practice visitors never solve a question (Sept 2026), so the list recommends one and the streak rewards coming back. The streak is per-browser localStorage (`practice/practiceStreak.ts`, key `practice_solve_days`); recommendations come from `practice/practiceNext.ts` (unsolved, unlocked, easiest, most-solved; EASY only when signed out).

| Event | Properties |
|-------|-----------|
| `practice_start_here_shown` | `question_id`, `kind` (`first`\|`next`), `difficulty`, `streak`, `solved_today` — card at the top of `/practice` when there's no in-progress question |
| `practice_start_here_clicked` | `question_id`, `kind`, `difficulty`, `streak` |
| `practice_streak_extended` | `question_id`, `streak` — first solve of the local day |
| `practice_next_clicked` | `question_id`, `streak` — "Next question" in the solved banner (→ `/practice?from=solved`) |
| `practice_hint_nudged` | `question_id`, `hint_count` — hint auto-opened after the first failed check (was the second) |
| `practice_hint_revealed` | `question_id`, `hint_number`, `source` (`nudge`\|`manual`) |
| `practice_graded` | `question_id`, `pass_count`, `total_count`, `solved`, `fail_kind` (`parse`\|`runtime`\|`timeout`\|`wrong_output`, first failing test), `error_category` (error slug of that test) |
| `practice_more_clicked` | `destination` (`find_errors`\|`exam_mode`) — the two cards above the question list |
| `find_errors_opened` | `task`, `from` |
| `find_errors_checked` | `task`, `fixed`, `total`, `false_alarms` (right lines the student broke), `attempt`, `solved` |
| `find_errors_revealed` | `task`, `attempts` |
| `practice_exam_started` / `practice_exam_left` / `practice_exam_finished` | `question_id`; left and finished add `minutes`. The marking after it is `exam_marking_clicked` with `source: exam` |

### Classes / teacher progress

Page-side events fire via `captureEvent` (same path as `class_joined` / `assignment_link_opened`). Never include student name, email, or `lastCode`.

| Event | Properties |
|-------|-----------|
| `class_joined` | `class_id`, optional assignment context |
| `assignment_link_opened` | `assignment_id`, `class_id`, `source` (`google_classroom`\|`direct`), `signed_in` |
| `assignment_link_copied` | `assignment_id`, `class_id` |
| `assignment_started` | `assignment_id`, `class_id`, `source`, `exam_id` (attempt id), `timed` |
| `assignment_quick_created` | `class_id`, `question_count`, `surface` (`practice_question`\|`practice_list`\|`class_quick_start`), `timed` — one-click assign of practice questions. No student names, emails, or `lastCode` |
| `class_auto_created` | `class_id`: server-side. A teacher who has never made a class gets "My class" on their first /classes visit and lands on its join link (`ensureFirstClass`); never recreated after an archive |
| `class_join_slip_printed` | `class_id` — teacher printed the join slip (class name, join URL, join code, QR) |
| `class_progress_viewed` | `class_id`, `roster_size`, `assignment_count`, `students_with_practice`, `students_active_7d` |
| `class_roster_sorted` | `class_id`, `sort` (`name`\|`solved`\|`last_active`) |
| `class_student_progress_clicked` | `class_id`, `source` (`roster`\|`assignment_results`\|`mark_book`) |
| `class_student_progress_viewed` | `class_id`, `solved_count`, `attempted_count`, `assignments_submitted`, `assignment_count`, `has_practice` |
| `class_student_code_expanded` | `class_id`, `surface` (`assigned_work`\|`practice`) |
| `class_marks_viewed` | `class_id`, `roster_size`, `assignment_count`, `tier` — mark book (`/classes/[classId]/marks`). No names, emails, or code |
| `class_marks_exported` | `class_id`, `row_count`, `assignment_count` — CSV download succeeded. Free tier is rejected server-side with 403 `PLAN_REQUIRED` |
| `class_feedback_saved` | `class_id`, `assignment_id`, `length_bucket` (`none`\|`short`\|`medium`\|`long`), `cleared` — server-side, a teacher saved or cleared written feedback on one answer (`classes/feedback.ts`). Never the text |
| `assignment_feedback_viewed` | `assignment_id` — a student opened results that carry teacher feedback (`FeedbackViewedTracker`); also clears their "New feedback" mark |
| `nudge_shown` / `nudge_clicked` (`nudge: mark_book_upgrade`) | `class_id` — free teachers on the mark book. The upgrade link is `/pricing?view=teacher&from=mark_book` |
| `nudge_shown` (`nudge: class_limit`) | `class_count`, `student_count`, `max_classes`, `tier` — locked “create a class” card (`CreateClassForm`). The later teacher email sends only when `tier` is `free` and `student_count` ≥ 1, and says the free plan is one class and five students |

### Stripe billing (Dec 2026)

Checkout is Stripe's hosted page: the browser posts a price key to `POST /api/stripe/checkout` and is redirected. There is no Stripe code in the browser and no publishable key. Sections below that describe the Paddle overlay (`checkout_loaded` … `checkout_error`, `pricing_prices_*`, regional prices, `?code=`, `discount_code`) are history: those events no longer fire.

- **Catalog** (`billing/stripe/catalog.ts`): amounts in USD cents, tax included. Prices are found by **lookup key** (`tier_small_year`, `pass_may_june`), the same in test and live, so no Stripe id is in code. `/pricing` renders from this file (no key, no DB). After changing an amount run `npx tsx prisma/seedStripe.ts` once per mode; the key decides the mode.
- **Regional prices** (`billing/ppp.ts`), student prices only: India pays in rupees (UPI only takes INR), 12 other countries a lower USD price, everyone else and every teacher plan the list price. Each is its own Stripe price under the list key plus `_in` / `_regional`. The server picks the region from the request's country (`shared/http/country.ts`: Cloudflare's `cf.country`; outside Cloudflare the `cf-ipcountry` header, so send that to try a country locally), and checkout refuses a regional key sent by the browser. Cached pages ask `GET /api/billing/region` through `usePriceRegion`, which is null until known: hold the price back rather than show one that changes. A region counts only once all its prices exist in Stripe (`chargedRegion` in `stripe/region.ts`, used by the page and by checkout); until then its countries pay the list price, so deploying before seeding is safe. A changed amount still needs **seeding before deploying**, because pages show the amounts in code. `price_region` is on `pass_clicked`, `subscribe_clicked`, `checkout_opened` and `parent_checkout_opened`.
- **Checkout** (`billing/stripe/checkout.ts`): Stripe Tax on, promotion codes allowed, one subscription per user (`409 ALREADY_SUBSCRIBED`). Metadata is written by our server, so the webhook trusts it. Sends `checkout_opened` / `parent_checkout_opened` with `billing_env` and `source` (the `from` the click came with).
- **Webhook** (`/api/stripe/webhook`): needs `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `customer.subscription.created` / `.updated` / `.deleted`. Subscriptions are re-read from Stripe, so event order does not matter. `incomplete` changes nothing, `past_due` keeps access, and only the subscription that granted a plan can revoke it. A running session pass is never cut short by a subscription (`billing/activePass.ts`).
- **Legacy Paddle:** the webhook stays for older plans and ignores anyone with a Stripe subscription. Those users see normal buy buttons, so they can subscribe again.
- `PAYMENTS_PAUSED` (`billing/paymentsPaused.ts`) also blocks the checkout route.
- Local webhook: `stripe listen --events checkout.session.completed,checkout.session.async_payment_succeeded,customer.subscription.created,customer.subscription.updated,customer.subscription.deleted --forward-to localhost:3000/api/stripe/webhook`.

### Pricing / subscription funnel (`/pricing`)

Page-side events fire from `PricingClient`; the `checkout_*` events are bridged from Paddle.js's own `eventCallback` in `PaddleProvider`. Every event carries `paddle_env` (`sandbox`\|`production`) so test traffic is filterable. Checkout amounts (`total`, `recurring_total`) are Paddle's raw integers (lowest denomination) — analytics only.

| Event | Properties |
|-------|-----------|
| `pricing_viewed` | `paddle_env`, `tier_count`, `pass_count`, `has_student_monthly`, `has_session_switcher`, `country`, `signed_in`, `audience` (`student`\|`teacher`) |
| `pricing_audience_clicked` | `audience` (`student`\|`teacher`\|`choose`), `paddle_env`, `source` (`gate` on I'm a student/teacher, `switch` on in-page links) |
| `pricing_session_changed` | `session` (`may_june`\|`oct_nov`), `paddle_env` |
| `pricing_teacher_seats_changed` | `seats`, `plan_tier`, `max_classes`, `paddle_env` |
| `pricing_prices_loaded` | `paddle_env`, `country`, `resolved_country`, `regional_pricing` (bool — resolved country has a per-country override, see `billing/ppp.ts`), `price_count`, `priced_count`, `currency` |
| `pricing_prices_error` | `paddle_env`, `country`, `error` |
| `pricing_interval_changed` | `interval`, `paddle_env` |
| `subscribe_clicked` | `tier`, `interval`, `price_id`, `paddle_env`, `sku_type` (`subscription`) |
| `pass_clicked` | `tier`, `interval` (`pass`), `price_id`, `paddle_env`, `sku_type` (`session_pass`) |
| `contact_sales_clicked` | `tier`, `paddle_env` |
| `checkout_loaded` | `paddle_env`, `checkout_id`, `price_id`, `product_name`, `interval`, `sku_type` (`subscription`\|`one_time`), `currency`, `total`, `recurring_total`, `status` |
| `checkout_payment_selected` | …base + `payment_method` — method picked (captured even if they abandon; surfaces payment-method friction) |
| `checkout_payment_initiated` | …base + `payment_method` |
| `checkout_payment_failed` | …base + `payment_method` (base merged from last-known checkout context) |
| `checkout_completed` | …base + `transaction_id` (the conversion) |
| `checkout_closed` | …base (abandonment) |
| `checkout_failed` | `paddle_env` + last-known context (terminal failure, distinct from a dismissed error dialog) |
| `checkout_error` | `paddle_env` + last-known context + `error_name`, `error_type`, `error_code`, `error_detail`. Error events carry no `data`, so price/tier come from the remembered context. |
| `checkout_success_viewed` | `transaction` (`_ptxn`) — fired on `/welcome` |
| `payments_paused_shown` / `payments_paused_email_left` | `plan`, `surface` (`from` param or `parent_pay`); shown adds `has_email`. While `PAYMENTS_PAUSED` (`billing/paymentsPaused.ts`) is on, buy buttons open `PaymentsPausedDialog` instead of Paddle, and the email is saved as a `ContactMessage` with subject `Payments paused: <plan>`. `subscribe_clicked` / `pass_clicked` / `parent_pay_clicked` carry `payments_paused` |
| `checkout_opened` | webhook (`transaction.created`, signed-in web checkouts only) — `transaction_id`, `price_id`, `tier`, `sku_type`, `currency`, `total`, `role`, `paddle_env`; `$set`s `email`/`name`. Server-side so ad-blocked buyers still count. Together with `subscribe_clicked` and `pass_clicked` (person email set), it triggers the "checkout not finished" follow-up (skipped once they buy; once per person per 30 days so a click and a later open don't double-send) |
| `subscription_plan_granted` | webhook — `plan`, `plan_tier`, `price_id`, `paddle_env`, `subscription_id`, `status` |
| `subscription_plan_revoked` | webhook — `reason` (Paddle status), `paddle_env`, `subscription_id` |
| `student_pass_granted` | webhook — `pass_kind`, `plan_tier`, `paddle_env`, `transaction_id`, `paid_by` (`self`\|`parent_link`) |
| `parent_link_created` / `parent_link_shared` | `surface` (`learn_paywall`\|`pricing`); shared adds `method` (`copy`\|`whatsapp`\|`native`) |
| `parent_pay_viewed` / `parent_pay_clicked` | `pass`, `early_bird` / `price_id`, `discount_code`: the parent on `/pay/<token>` (anonymous) |
| `parent_checkout_opened` | webhook, on the student: `transaction_id`, `price_id`, `currency`, `total`, `paddle_env` |

### Paper 2 Path (`/learn`)

Progress is localStorage; these fire from the path map and the lesson player. Interpreter runs inside a lesson also send `code_run` / `interpreter_error` with `feature_context: learn`.

| Event | Properties |
|-------|-----------|
| `learn_opened` | `course`, `from`, `signed_in`, `completed_count`, `playable_count`, `next_lesson` |
| `learn_continue_clicked` | lesson props + `source: continue` |
| `learn_lesson_clicked` | lesson props + `source: node` |
| `learn_gate_blocked` | lesson/level props + `source` (`node` on a gated map node, `roadmap` on a coming-level row, `paywall` in the player or on a paywalled map node). A paywall hit `$set`s `email` (when the session has one) plus `learn_paywall_level` / `_level_name` / `_topics` / `_path` (level-start URL) and stores the level in localStorage `learn_paywall_level` (`learn/paywallLevel.ts`). `identifyAccount` runs first so the person email exists before the workflow evaluates |
| `learn_gate_viewed` | landed on a locked/unplayable lesson URL |
| `learn_lesson_started` | lesson props + `already_complete` |
| `learn_check_submitted` | lesson props + `ok`, `reason` (`passed`\|`must_contain`\|`forbidden`\|`runtime`\|`wrong_output`\|…), `error_category` (error slug when `reason: runtime`), `attempts`, `message`, `strict`, `lenient_pass` (passed only because capitals/spaces were let off), `own_program` |
| `learn_open_in_compiler_clicked` | lesson props + `reason`, `error_category`: a failed check on what looks like the student's own program (`looksLikeOwnProgram` in `learn/programHandoff.ts`: INPUT in a lesson with none, or far longer than the answer) offers the compiler. The program opens there as its own `my-program.pseudo` file, so the main tab is never replaced |
| `learn_quiz_submitted` | lesson props + `ok`, `attempts`, `correct_count`, `total` |
| `learn_lesson_completed` | lesson props + `attempts`, `$set` `learn_level` / `learn_completed_count` |
| `learn_level_completed` | `level`, `level_name` |
| `learn_path_completed` | all currently playable lessons done |
| `learn_path_clicked` | back to `/learn` — `source` `header`\|`gate` |
| `learn_next_clicked` | `destination` `lesson`\|`path` |
| `learn_prev_clicked` | `prev_lesson` |
| `learn_docs_clicked` | `docs_anchor` |
| `learn_pane_changed` | mobile `pane` `lesson`\|`editor`, `source` `tab`\|`cta` |
| `learn_signup_gate_shown` | lesson props + `gate: account` — signed-out student opened a level-3+ free lesson (`ACCOUNT_REQUIRED_FROM_LEVEL` in `learn/progress.ts`) or any paid lesson; the in-page sheet auto-opens. The paywall event waits until they are signed in |
| `learn_signup_gate_opened` | lesson props + `gate` (`account`\|`paywall`) — sheet opened from the gate button |
| `learn_signup_gate_dismissed` | lesson props + `gate` |
| `learn_signup_gate_completed` | lesson props + `gate`, `method` (`email`\|`google`; Google is detected on return via sessionStorage `learn_pending_auth`) |
| `learn_upgrade_clicked` | lesson props + `source` (`paywall` → auto-opens student checkout, `paywall_compare` → plain student pricing) |
| `nudge_shown` / `nudge_clicked` / `nudge_dismissed` (`nudge: learn_upgrade_level_complete`) | `level` — toast when the last free level is finished; links to the auto-opening student checkout |

**Lenient checks.** `checkLessonCode` ignores capitals and spaces by default, in the output and in `mustContain`; line breaks, words and a space between two digits still count, and a lenient pass says what the paper would want. Settings → Learn lessons → "Strict checks" (localStorage `learn_strict_checks`, `learn/strictChecks.ts`) makes them exact. Lessons with `exactOutput` (drill D1) are always exact, and lessons whose solution uses UCASE/LCASE always compare capitals. Practice and exams are not affected.

Unlock rule: a lesson opens once every earlier playable lesson **in its own level** is done, so each level's first lesson is always open (paid levels still need access).

After checkout, `/welcome` shows students (non-TEACHER) every paid level at its first lesson, with the stored `learn_paywall_level` as the main button (`LearnUnlockedLevels`). Teachers keep the classes CTA.

| Event | Properties |
|-------|-----------|
| `welcome_cta_clicked` | `destination` (`learn_level`\|`learn_path`\|`editor`), `level`, `recommended` (the level they hit the paywall on) |

**Pay without an account (Oct 2026).** The sign-in sheet before checkout (and the "Sign in first" banner) also offers "Pay without an account" (`pricing_guest_checkout_chosen`). Paddle then opens with custom data `{ guest: true, intended_role }` and `successUrl` `/welcome?guest=1`. In the webhook, `resolveOrCreateUser` (`billing/paddle/webhookHandlers.ts`) first matches the payer as before (customer, app_user_id, email), and only for a guest checkout with no account on the payer email creates one (`repo.createBillingUserForPayer`: no password, `roleChosen`), fires `account_created_from_checkout`, and sends the set-password email (`auth/accountClaim.ts`, `auth/emails/claim.ts`). The link (`/auth/claim`, hashed `claim-account:` VerificationToken, 7 days) sets the password and marks the email verified; `POST /api/auth/claim` with `{ resend: true }` mails a fresh link without revealing whether the account exists. Google sign-in on the same address also works (email linking). So a plan still always lands on a user.

**Examiner marking (PostHog flag `exam-marking`).** On 15-mark code questions, "Mark it like an examiner" (`practice/ExamMarkingPanel.tsx` under the test results; signed-out visitors get a sign-in card instead) calls `POST /api/questions/[id]/mark` (`practice/examMarking/service.ts`). It runs the tests free on our interpreter, then makes one model call on **Cloudflare Workers AI only** (`examMarking/providers.ts`, the Worker's `AI` binding in `wrangler.jsonc`, no key): free accounts get `@cf/openai/gpt-oss-20b`, paying ones `@cf/openai/gpt-oss-120b` (both gave the same totals on full and half-done answers; the 120b takes about twice the neurons, 110–160 a marking). There is no paid-API fallback, so it can never bill. The Workers AI free allowance is 10,000 neurons a day for the whole account, tracked from the real `usage.neurons` stored on each `ExamMarking` row: free accounts stop at `FREE_NEURON_BUDGET` (5,000) so the rest stays for paying ones, and everyone stops at `NEURON_BUDGET` (8,000) or on Cloudflare's own refusal (error 4006). Then the route answers 429 `AI_DONE_FOR_TODAY` and the panel shows "done for today" until 00:00 UTC. The call marks the answer against that question's 15-point scheme in `examMarking/markSchemes.ts`, keyed by title: our own schemes, written from the model solutions, with a test that every 15-mark seed has one. The total is recomputed from the points and never taken from the model. Cost guards, in order:
- an identical answer (sha256 of the trimmed code, by anyone) reuses the stored `ExamMarking` row with no call;
- free accounts get `FREE_MARKINGS` (3) in total, paid ones `PAID_DAILY` (20) a day;
- a global `EXAM_MARKING_DAILY_CAP` (default 500) stops everyone;
- 5 markings a minute per user.

Who sees it is the PostHog feature flag `exam-marking`. The browser checks it to show the button and the "Examiner marking" chip on the /practice list (`useFeatureFlagEnabled`). The route checks it again for the signed-in user through PostHog's `/flags` endpoint (`telemetry/serverFlags.ts`): cached for a minute, and an error reads as off. Optional env: `EXAM_MARKING_FREE_MODEL`, `EXAM_MARKING_PREMIUM_MODEL`, `EXAM_MARKING_DAILY_CAP`, `EXAM_MARKING_NEURON_BUDGET`, `EXAM_MARKING_FREE_NEURON_BUDGET`. Events: `exam_marking_clicked`, `exam_marking_signup_clicked`, `exam_marking_upgrade_clicked`, `exam_marking_done_shown` (client), `exam_marking_completed`, `exam_marking_done_for_today` (server: `total`, `cached`, `plan`, `model`, token and neuron counts).

**Ask a parent to pay (Oct 2026).** Many students have no card. "No card? Ask a parent to pay" (`billing/AskParentButton.tsx`, on the Learn paywall and the featured pass card for signed-in students) calls `POST /api/me/parent-link` for `/pay/<token>`. The token is the student id plus an expiry 30 days out, HMAC-signed with `AUTH_SECRET` (`billing/parentPay.ts`). The page (`app/pay/[token]`, noindex, no nudges) sells only the featured pass, with the early bird applied. Its checkout carries custom data `pay_for: <token>` and no prefilled email. In the webhook, `applyPassPurchase` trusts a `pay_for` that verifies **before** any customer or email match, because the payer's email is the parent's. It does not link the parent's Paddle customer to the student, since a parent may pay for two children. `recordCheckoutOpened` sends `parent_checkout_opened` on the student with no `$set`, so the checkout follow-up email never fires for it. Subscriptions ignore `pay_for`.

**May/June early bird.** `EARLY_BIRD` / `earlyBirdFor()` in `billing/paddle/passes.ts` mirrors the Paddle discount `EARLYBIRD20` (20%, restricted to the May/June pass price, expires 2026-10-31 23:59 UTC; to extend, move the Paddle expiry, `endsAt` and `endsLabel` together). Checkout passes `discountCode` automatically for that pass; the pass card and the Learn paywall price line say so. A personal code in `/pricing?checkout=<slug>&code=<CODE>` replaces it for that plan (Paddle validates it). `pass_clicked` carries `discount_code`.

**One-tap sitting links.** `GET /api/me/sitting/[choice]` saves the sitting for the signed-in user (signed out → sign-in, then back), sends `exam_sitting_set` server-side (`source: email` with `?from=sitting_email`), and lands on `/sitting`, which pitches the early bird to May/June answers.

**Email buy links (Nov 2026).** Buy links in our own emails add `&email={{ person.properties.email | url_encode }}` to `/pricing?checkout=<slug>`. People read email on a phone where they aren't signed in, and the sign-in sheet lost every one of them. With `email`, a signed-out visitor skips the sheet, Paddle opens as a guest checkout with that email filled in, and the webhook's email match puts the plan on their existing account (`/welcome?guest=1&linked=1`). The param is dropped from the URL after it is read. `pass_clicked` / `subscribe_clicked` carry `email_link`. A signed-in student who closes checkout without paying sees "No card? A parent can pay" (`nudge_shown` `nudge: ask_parent_after_close`, then `parent_link_created` `surface: checkout_closed`), fed by the `paddle-checkout-closed` window event from `PaddleProvider`.

Checkout needs an account, made before (sign in) or after (pay without an account) payment. `/pricing?checkout=<slug>&from=<source>` (plus `&interval=year` for a yearly teacher plan) auto-opens that plan's Paddle checkout once signed in with no current plan; `checkout=student` is the Learn paywall hand-off (Student monthly, $1.99/mo, never for teachers), and student products never auto-open for a teacher. A signed-out click on any Subscribe / Buy pass button sets the same params instead of opening Paddle, so the in-page auth sheet opens first (`role` preset to TEACHER for teacher plans, STUDENT otherwise; `pricing_signin_prompt_shown` / `_clicked` / `_dismissed` / `_completed`, all with `source`, `_shown` also `tier`) and checkout opens on that account. The purchase then carries `app_user_id` and a prefilled email; signed-out buyers sent straight to Paddle never got past its email step. `subscribe_clicked` / `pass_clicked` carry `source` (the `from` param, default `pricing`), `auto_opened` and `signed_in` (false = sent to sign-in, not Paddle).

### Compare (`/compare`)

Page-side events fire via `captureEvent` from `CompareAnalytics`. `$pageview` still fires automatically; these are the conversion funnel.

| Event | Properties |
|-------|-----------|
| `compare_viewed` | `signed_in`, `from` (query `from`, internal pathname, or referrer host), `question_count` |
| `compare_cta_clicked` | `destination` (`compiler`\|`practice`\|`exam`\|`pricing`\|`teacher_pricing`\|`classes`\|`faq`\|`docs`), `source` (`hero`\|`plans`\|`teachers`\|`pricing`\|`faq`) |
| `compare_section_clicked` | `section` (`why`\|`plans`\|`teachers`\|`usage`\|`pricing`\|`faq`) |

### Blog (`/blog`)

Posts are typed data in `modules/content/blog/posts/` (blocks: p, h2, code, list, stats, callout, table; inline `code`, **bold**, [link](/path)); add one to `BLOG_POSTS` in `content/blog/index.ts` and the index, pagination (`/blog/page/N`, 9 per page), sitemap and JSON-LD follow. `blog.test.ts` runs every example: `variant: 'right'` must parse, run and match `output`; `'wrong'` must fail to parse (or fail at runtime with `failsAtRuntime`); /docs anchors and /learn links must exist. Figures in posts are percentages only, and examples are written for the post, never copied from student code.

| Event | Properties |
|-------|-----------|
| `blog_viewed` | `slug` (post, or `index` + `page`), `signed_in`, `from` |
| `blog_cta_clicked` | `slug`, `destination`, `source` (`inline`\|`footer`\|`more`) |
| `blog_try_it_clicked` | `slug`, `variant` (`wrong`\|`right`\|`plain`), `snippet_first_line` |

### Tutorial (`/tutorial`)

Page-side events fire via `captureEvent` from `TutorialAnalytics`. `$pageview` still fires automatically.

| Event | Properties |
|-------|-----------|
| `tutorial_viewed` | `signed_in`, `from` (query `from`, internal pathname, or referrer host) |
| `tutorial_cta_clicked` | `destination` (`learn`\|`compiler`\|`docs`\|`practice`\|`faq`), `source` (`hero`\|`who`\|`first-program`\|`routines`\|`trace`\|`path`\|`path-cta`\|`faq`) |

## Environment Variables

Copy `app/.env.example` → `app/.env`. Required:
- `DATABASE_URL`, `DIRECT_URL` — Neon PostgreSQL
- `AUTH_SECRET`, `BETTER_AUTH_SECRET` — session signing
- `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET` — Google OAuth
- `AUTH_GITHUB_ID` / `AUTH_GITHUB_SECRET` — GitHub OAuth (unused while the provider is commented out)
- `RESEND_API_KEY` — email (optional in dev)
- `NEXT_PUBLIC_POSTHOG_KEY` — analytics (leave blank in dev to disable)
