import {
  isKeyProvider,
  KEY_HEADERS,
  parseGroqKey,
  type KeyCheckResult,
  type KeyProvider,
} from "../src/creature/brain/speechProtocol.js";

type ApiRequest = {
  method?: string;
  body?: unknown;
  headers: Record<string, string | string[] | undefined>;
  socket: { remoteAddress?: string };
};

type ApiResponse = {
  setHeader: (name: string, value: string) => void;
  status: (code: number) => ApiResponse;
  json: (body: unknown) => unknown;
};

type RateBucket = { startedAt: number; count: number };

const rateBuckets = new Map<string, RateBucket>();
const RATE_WINDOW_MS = 60_000;
const MAX_CHECKS_PER_WINDOW = 10;
const UPSTREAM_TIMEOUT_MS = 4_000;

// Listing models proves the key without spending tokens or voice phrases.
const CHECKS: Record<KeyProvider, { url: string; headers: (key: string) => Record<string, string>; rejected: number[] }> = {
  groq: {
    url: "https://api.groq.com/openai/v1/models",
    headers: key => ({ Authorization: `Bearer ${key}` }),
    rejected: [401, 403],
  },
  gemini: {
    // Google answers an unknown key with 400 API_KEY_INVALID and a blocked or leaked one with 403.
    url: "https://generativelanguage.googleapis.com/v1beta/models?pageSize=1",
    headers: key => ({ "x-goog-api-key": key }),
    rejected: [400, 401, 403],
  },
};

const STATUS_CODE: Record<KeyCheckResult, number> = { active: 200, rejected: 401, limited: 429, unknown: 502 };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

function clientKey(request: ApiRequest) {
  const forwarded = request.headers["x-forwarded-for"];
  if (typeof forwarded === "string") return forwarded.split(",")[0]?.trim() || "unknown";
  if (Array.isArray(forwarded)) return forwarded[0]?.split(",")[0]?.trim() || "unknown";
  return request.socket.remoteAddress || "unknown";
}

function isRateLimited(key: string) {
  const now = Date.now();
  if (rateBuckets.size > 500) {
    for (const [id, bucket] of rateBuckets) {
      if (now - bucket.startedAt >= RATE_WINDOW_MS) rateBuckets.delete(id);
    }
    if (rateBuckets.size > 1000) rateBuckets.clear();
  }
  const bucket = rateBuckets.get(key);
  if (!bucket || now - bucket.startedAt >= RATE_WINDOW_MS) {
    rateBuckets.set(key, { startedAt: now, count: 1 });
    return false;
  }
  bucket.count += 1;
  return bucket.count > MAX_CHECKS_PER_WINDOW;
}

async function checkUpstream(provider: KeyProvider, key: string): Promise<KeyCheckResult> {
  const check = CHECKS[provider];
  try {
    const upstream = await fetch(check.url, { headers: check.headers(key), signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS) });
    void upstream.body?.cancel().catch(() => undefined);
    if (upstream.ok) return "active";
    if (check.rejected.includes(upstream.status)) return "rejected";
    if (upstream.status === 429) return "limited";
    return "unknown";
  } catch {
    return "unknown";
  }
}

/** Tells the visitor whether a Groq or Google key works, without keeping or logging it. */
export default async function handler(request: ApiRequest, response: ApiResponse) {
  response.setHeader("Cache-Control", "no-store");
  response.setHeader("Allow", "POST");

  if (request.method !== "POST") {
    return response.status(405).json({ error: "Method not allowed" });
  }
  // This limit is the server's own, not the provider's: it carries no key status.
  if (isRateLimited(clientKey(request))) {
    return response.status(429).json({ error: "Key check rate exceeded" });
  }

  const body = request.body;
  if (!isRecord(body) || Object.keys(body).length !== 1 || !isKeyProvider(body.provider)) {
    return response.status(400).json({ error: "Invalid key check" });
  }

  // Both providers share the same shape check; a key that fails it never leaves the server.
  const key = parseGroqKey(request.headers[KEY_HEADERS[body.provider]]);
  if (!key) return response.status(401).json({ status: "rejected" });

  const status = await checkUpstream(body.provider, key);
  return response.status(STATUS_CODE[status]).json({ status });
}
