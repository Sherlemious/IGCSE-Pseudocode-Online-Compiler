/**
 * One prompt at a time. The playground can ask for several things after a run
 * (save the program, a practice question, the pass, feedback) while the corner
 * cards run on their own timers. Each used to check only itself, so three could
 * land within seconds, on top of the output the student was reading.
 *
 * A prompt asks `canShowPrompt()` first. If the answer is no it must not mark
 * itself as shown: it gets another chance on a later run or tick.
 */

/** Quiet time after a prompt closes before another may open. */
export const PROMPT_GAP_MS = 3 * 60_000;
const LAST_KEY = 'prompt_last_at';

let active: string | null = null;

function lastAt(): number {
  try {
    return Number(sessionStorage.getItem(LAST_KEY)) || 0;
  } catch {
    return 0;
  }
}

function stamp(now: number) {
  try {
    sessionStorage.setItem(LAST_KEY, String(now));
  } catch {
    /* storage blocked: only the one-at-a-time rule applies */
  }
}

export function canShowPrompt(now = Date.now()): boolean {
  if (active) return false;
  const last = lastAt();
  return !last || now - last >= PROMPT_GAP_MS || now < last;
}

/** Take the slot. A prompt that must show (the save sheet) may call this without asking. */
export function openPrompt(id: string, now = Date.now()): void {
  active = id;
  stamp(now);
}

/** Free the slot and start the quiet time. Ignored unless `id` holds the slot. */
export function closePrompt(id: string, now = Date.now()): void {
  if (active !== id) return;
  active = null;
  stamp(now);
}

/** Sent when something needs the screen to itself: a card that is already up closes. */
export const PROMPTS_OFF_EVENT = 'prompts:off';

/** Take the slot from whatever holds it, and keep it until `closePrompt(id)`. */
export function silencePrompts(id: string): void {
  openPrompt(id);
  window.dispatchEvent(new Event(PROMPTS_OFF_EVENT));
}

/** Phone-sized window: a corner card there covers the editor or the output. */
export function isPhoneViewport(): boolean {
  return typeof window !== 'undefined' && window.innerWidth < 768;
}
