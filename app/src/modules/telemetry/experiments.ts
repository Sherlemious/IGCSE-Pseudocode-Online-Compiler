/** Practice list solve-counts + first-solve share. Variants: `control` | `test`. */
export const PRACTICE_SOCIAL_PROOF_FLAG = 'practice-social-proof';

/**
 * Practice check results: one sentence on a wrong output, and Fix it on a syntax error.
 * Variants: `control` | `test`. A missing flag ships the change.
 */
export const PRACTICE_CHECK_HELP_FLAG = 'practice-check-help';

/**
 * Which question the playground toast and the start-here card open.
 * Variants: `control` | `test`. A missing flag ships the change.
 */
export const PRACTICE_QUESTION_MATCH_FLAG = 'practice-question-match';

/** First-visit playground: offer the Paper 2 Path as the default start. Variants: `control` | `test`. */
export const LEARN_FIRST_START_FLAG = 'learn-first-start';

/**
 * What the first-visit card asks. `control`: code or lessons, then which exam. `test`: all on one screen.
 * A missing flag keeps control.
 */
export const START_CARD_FLAG = 'start-card-choices';

/**
 * A question to solve inside the playground, offered after a new visitor's first clean run.
 * Variants: `control` | `test`. A missing flag shows nothing.
 */
export const EDITOR_QUESTION_FLAG = 'editor-question';

/**
 * On a later day, a short exercise for the mistake a student keeps making in the playground.
 * Variants: `control` | `test`. A missing flag shows nothing.
 */
export const MISTAKE_REVIEW_FLAG = 'mistake-review';
