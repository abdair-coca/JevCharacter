import { useSyncExternalStore } from "react";

// A sentence asked from outside Home (an example in Ajustes), waiting for Home to send it to Jev.
let pending: string | null = null;
const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) listener();
}

/** Queues a sentence for Home; a newer one replaces one not yet sent. */
export function askJev(text: string) {
  pending = text;
  notify();
}

/** Hands the waiting sentence to Home, once. */
export function takeAskedJev(): string | null {
  const text = pending;
  pending = null;
  if (text !== null) notify();
  return text;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function useAskedJev() {
  return useSyncExternalStore(subscribe, () => pending, () => pending);
}
