import { useSyncExternalStore } from "react";
import { geminiKeyStore } from "./geminiKeyStore";
import { groqKeyStore } from "./groqKeyStore";
import type { KeyStore } from "./keyStore";
import { isKeyCheckResult, KEY_HEADERS, KEY_PROVIDERS, type KeyCheckResult, type KeyProvider } from "./speechProtocol";

/** What Ajustes, the header and hands-free know about each saved key. */
export type KeyStatus = "missing" | "checking" | KeyCheckResult;

const STORES: Record<KeyProvider, KeyStore> = { groq: groqKeyStore, gemini: geminiKeyStore };
// One check per tab: the result lives in sessionStorage, tied to a hash of the key it belongs to.
const SESSION_KEY = "jevling.keyStatus";
// `unknown` is not remembered, so the next visit tries again; a real reply settles it before that.
const REMEMBERED: readonly KeyCheckResult[] = ["active", "rejected", "limited"];

type Remembered = Partial<Record<KeyProvider, { key: string; status: KeyCheckResult }>>;
type Check = { key: string; controller: AbortController; done: Promise<void> };

const statuses: Record<KeyProvider, KeyStatus> = { groq: "missing", gemini: "missing" };
const checks = new Map<KeyProvider, Check>();
const listeners = new Set<() => void>();
const unsubscribers: (() => void)[] = [];
let started = false;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

/** FNV-1a: enough to tell keys apart, and the key itself never reaches sessionStorage. */
function fingerprint(key: string) {
  let hash = 0x811c9dc5;
  for (let index = 0; index < key.length; index += 1) {
    hash ^= key.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16);
}

function readRemembered(): Remembered {
  try {
    const value: unknown = JSON.parse(window.sessionStorage.getItem(SESSION_KEY) ?? "{}");
    if (!isRecord(value)) return {};
    const remembered: Remembered = {};
    for (const provider of KEY_PROVIDERS) {
      const entry = value[provider];
      if (isRecord(entry) && typeof entry.key === "string" && isKeyCheckResult(entry.status)) {
        remembered[provider] = { key: entry.key, status: entry.status };
      }
    }
    return remembered;
  } catch {
    return {};
  }
}

function remember(provider: KeyProvider, key: string | null, status: KeyStatus) {
  try {
    const remembered = readRemembered();
    if (key && isKeyCheckResult(status) && REMEMBERED.includes(status)) remembered[provider] = { key: fingerprint(key), status };
    else delete remembered[provider];
    window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(remembered));
  } catch {
    // Without session storage the key is checked again on the next visit.
  }
}

function set(provider: KeyProvider, status: KeyStatus) {
  if (statuses[provider] === status) return;
  statuses[provider] = status;
  for (const listener of listeners) listener();
}

function cancelCheck(provider: KeyProvider) {
  checks.get(provider)?.controller.abort();
  checks.delete(provider);
}

/** Asks `/api/check-key` whether the saved key works. A check already running for the same key is reused. */
function check(provider: KeyProvider): Promise<void> {
  const key = STORES[provider].read();
  const running = checks.get(provider);
  if (running?.key === key) return running.done;
  cancelCheck(provider);
  if (!key) {
    set(provider, "missing");
    remember(provider, null, "missing");
    return Promise.resolve();
  }
  const controller = new AbortController();
  set(provider, "checking");
  const done = (async () => {
    let result: KeyCheckResult = "unknown";
    try {
      const response = await fetch("/api/check-key", {
        method: "POST",
        headers: { "Content-Type": "application/json", [KEY_HEADERS[provider]]: key },
        body: JSON.stringify({ provider }),
        signal: controller.signal,
      });
      const body: unknown = await response.json().catch(() => null);
      if (isRecord(body) && isKeyCheckResult(body.status)) result = body.status;
    } catch {
      // Offline or cut: `unknown`, unless a newer check or a real reply took over.
    }
    if (controller.signal.aborted || checks.get(provider)?.controller !== controller) return;
    checks.delete(provider);
    set(provider, result);
    remember(provider, key, result);
  })();
  checks.set(provider, { key, controller, done });
  return done;
}

/** Each saved key, from this tab's earlier check or a new one; a key saved or removed later updates it. */
function start() {
  if (started || typeof window === "undefined") return;
  started = true;
  const remembered = readRemembered();
  for (const provider of KEY_PROVIDERS) {
    const key = STORES[provider].read();
    const earlier = remembered[provider];
    if (key && earlier?.key === fingerprint(key)) set(provider, earlier.status);
    else void check(provider);
    unsubscribers.push(STORES[provider].subscribe(() => { void check(provider); }));
  }
}

function subscribe(listener: () => void) {
  start();
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export const keyStatusStore = {
  read: (provider: KeyProvider) => statuses[provider],
  check,
  /**
   * What a real request learned about `key`: `/api/talk`, `/api/transcribe` or `/api/speak` either worked
   * or refused it. Ignored when the visitor has since saved another key or removed it.
   */
  report(provider: KeyProvider, key: string, status: Exclude<KeyCheckResult, "unknown">) {
    if (STORES[provider].read() !== key) return;
    cancelCheck(provider);
    set(provider, status);
    remember(provider, key, status);
  },
  subscribe,
  /** Tests only: forgets the statuses and this tab's checks. */
  reset() {
    for (const provider of KEY_PROVIDERS) {
      cancelCheck(provider);
      statuses[provider] = "missing";
    }
    for (const unsubscribe of unsubscribers.splice(0)) unsubscribe();
    started = false;
    try { window.sessionStorage.removeItem(SESSION_KEY); } catch { /* nothing to forget */ }
  },
};

export function useKeyStatus(provider: KeyProvider) {
  return useSyncExternalStore(subscribe, () => statuses[provider], () => statuses[provider]);
}
