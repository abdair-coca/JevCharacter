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

/** Jev's voice arrives as headerless 16-bit mono PCM at this rate. */
export const SPEECH_AUDIO_SAMPLE_RATE = 24_000;
