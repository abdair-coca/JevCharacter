import { useSyncExternalStore } from "react";

/** Groq limits the chat and Whisper apart: a pause in one leaves the other free. */
export type GroqLimit = "chat" | "whisper";
const LIMITS: readonly GroqLimit[] = ["chat", "whisper"];

// When each pause ends, and the whole seconds left that Home shows; the second changes on a timer.
const endsAt: Record<GroqLimit, number> = { chat: 0, whisper: 0 };
const secondsLeft: Record<GroqLimit, number> = { chat: 0, whisper: 0 };
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | null = null;

/** Updates the seconds left and wakes again when the soonest of them changes; stops once both pauses end. */
function tick() {
  timer = null;
  const now = Date.now();
  let changed = false;
  for (const limit of LIMITS) {
    const left = Math.max(0, Math.ceil((endsAt[limit] - now) / 1000));
    if (left !== secondsLeft[limit]) {
      secondsLeft[limit] = left;
      changed = true;
    }
  }
  if (changed) for (const listener of listeners) listener();
  const waits = LIMITS.filter(limit => secondsLeft[limit] > 0).map(limit => (endsAt[limit] - now) % 1000 || 1000);
  if (waits.length > 0) timer = setTimeout(tick, Math.min(...waits));
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export const groqCooldown = {
  /** Groq asked to wait `seconds` on this limit. A longer pause already running is kept. */
  start(limit: GroqLimit, seconds: number) {
    endsAt[limit] = Math.max(endsAt[limit], Date.now() + seconds * 1000);
    if (timer !== null) clearTimeout(timer);
    tick();
  },
  /** Whole seconds left on this limit; 0 when Jev may ask Groq again. */
  read: (limit: GroqLimit) => secondsLeft[limit],
  subscribe,
  /** Tests only: ends both pauses. */
  reset() {
    if (timer !== null) clearTimeout(timer);
    timer = null;
    for (const limit of LIMITS) {
      endsAt[limit] = 0;
      secondsLeft[limit] = 0;
    }
    for (const listener of listeners) listener();
  },
};

/** Seconds left on a Groq pause, counting down once a second; 0 when there is none. */
export function useGroqPause(limit: GroqLimit) {
  return useSyncExternalStore(subscribe, () => secondsLeft[limit], () => secondsLeft[limit]);
}
