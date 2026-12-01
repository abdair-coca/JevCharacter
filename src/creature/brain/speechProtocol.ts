export const SPEECH_MESSAGE_MAX_CHARS = 280;
export const SPEECH_HISTORY_LIMIT = 2;
export const SPEECH_REQUEST_TIMEOUT_MS = 12_000;
export type SpeechLanguage = "es" | "en";
export const isSpeechLanguage = (value: unknown): value is SpeechLanguage => value === "es" || value === "en";

/** Plugins the visitor can switch on or off in Ajustes; each message says which ones are on. */
export const SPEECH_PLUGINS = ["github", "whatsapp"] as const;
export type SpeechPlugin = (typeof SPEECH_PLUGINS)[number];
export const isSpeechPlugin = (value: unknown): value is SpeechPlugin => SPEECH_PLUGINS.some(plugin => plugin === value);

export type SpeechExchange = {
  user: string;
  assistant: string;
};

/** Carries the visitor's own Groq key to `/api/talk` and `/api/transcribe`; the server uses it for that request and never stores it. */
export const GROQ_KEY_HEADER = "x-groq-api-key";
/** Carries the visitor's own Google key to `/api/speak`, under the same rules. */
export const GEMINI_KEY_HEADER = "x-gemini-api-key";
const API_KEY_PATTERN = /^[\x21-\x7E]{20,200}$/;

/** The trimmed key when it is visible ASCII of plausible length, else null. Shared by the browser and the API. */
export function parseGroqKey(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const key = value.trim();
  return API_KEY_PATTERN.test(key) ? key : null;
}

/** Google keys pass the same shape check; the provider is the one that accepts or rejects them. */
export const parseGeminiKey = parseGroqKey;

/** The providers whose key the visitor keeps in Ajustes. */
export const KEY_PROVIDERS = ["groq", "gemini"] as const;
export type KeyProvider = (typeof KEY_PROVIDERS)[number];
export const isKeyProvider = (value: unknown): value is KeyProvider => KEY_PROVIDERS.some(provider => provider === value);
export const KEY_HEADERS: Record<KeyProvider, string> = { groq: GROQ_KEY_HEADER, gemini: GEMINI_KEY_HEADER };

/** What `/api/check-key` learned from the provider: the key works, was refused, works but is at its limit, or could not be told. */
export const KEY_CHECK_RESULTS = ["active", "rejected", "limited", "unknown"] as const;
export type KeyCheckResult = (typeof KEY_CHECK_RESULTS)[number];
export const isKeyCheckResult = (value: unknown): value is KeyCheckResult => KEY_CHECK_RESULTS.some(result => result === value);

/** Groq's wait when its 429 names none, and the longest wait passed on: one minute is its own window. */
export const GROQ_RETRY_AFTER_DEFAULT_S = 20;
export const GROQ_RETRY_AFTER_MAX_S = 60;

/**
 * Whole seconds to wait from a `Retry-After` header: Groq sends seconds, only on its 429. A missing or
 * unreadable value waits the default; any value waits at least 1 s and at most the cap. Shared by the API
 * (from Groq) and the browser (from `/api/talk` and `/api/transcribe`).
 */
export function retryAfterSeconds(value: string | null | undefined): number {
  const seconds = typeof value === "string" && value.trim() !== "" ? Number(value.trim()) : Number.NaN;
  if (!Number.isFinite(seconds) || seconds < 0) return GROQ_RETRY_AFTER_DEFAULT_S;
  return Math.min(GROQ_RETRY_AFTER_MAX_S, Math.max(1, Math.ceil(seconds)));
}

/** Jev's voice arrives as headerless 16-bit mono PCM at this rate. */
export const SPEECH_AUDIO_SAMPLE_RATE = 24_000;
