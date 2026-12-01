import { afterEach, describe, expect, it, vi } from "vitest";

import handler from "../api/check-key";
import { GEMINI_KEY_HEADER, GROQ_KEY_HEADER } from "../src/creature/brain/speechProtocol";

const GROQ_KEY = "gsk_test_visible_key_1234567890";
const GOOGLE_KEY = "AIza_test_visible_key_1234567890";

function apiResponse() {
  const result = { statusCode: 200, body: undefined as unknown, headers: new Map<string, string>() };
  const response = {
    setHeader(name: string, value: string) { result.headers.set(name, value); },
    status(code: number) { result.statusCode = code; return response; },
    json(body: unknown) { result.body = body; return body; },
  };
  return { response, result };
}

async function call(body: unknown, headers: Record<string, string>, { method = "POST", client = `test-${crypto.randomUUID()}` } = {}) {
  const { response, result } = apiResponse();
  await handler({ method, body, headers, socket: { remoteAddress: client } }, response);
  return result;
}

const groq = (client?: string) => call({ provider: "groq" }, { [GROQ_KEY_HEADER]: GROQ_KEY }, { client });
const gemini = () => call({ provider: "gemini" }, { [GEMINI_KEY_HEADER]: GOOGLE_KEY });

function providerAnswers(status: number) {
  const fetchMock = vi.fn((_url: RequestInfo | URL, _init?: RequestInit) => Promise.resolve(new Response("{}", { status })));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => vi.unstubAllGlobals());

describe("/api/check-key", () => {
  it("lists Groq's models with the key as a bearer token, and says the key is active", async () => {
    const fetchMock = providerAnswers(200);
    const result = await groq();
    expect(result.statusCode).toBe(200);
    expect(result.body).toEqual({ status: "active" });
    expect(result.headers.get("Cache-Control")).toBe("no-store");
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toBe("https://api.groq.com/openai/v1/models");
    expect(init?.method).toBeUndefined();
    expect(new Headers(init?.headers).get("Authorization")).toBe(`Bearer ${GROQ_KEY}`);
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it("lists one Gemini model with the key in Google's header", async () => {
    const fetchMock = providerAnswers(200);
    const result = await gemini();
    expect(result.body).toEqual({ status: "active" });
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toBe("https://generativelanguage.googleapis.com/v1beta/models?pageSize=1");
    expect(new Headers(init?.headers).get("x-goog-api-key")).toBe(GOOGLE_KEY);
  });

  it.each([
    ["groq", 401, 401, "rejected"],
    ["groq", 403, 401, "rejected"],
    ["groq", 429, 429, "limited"],
    ["groq", 500, 502, "unknown"],
    // Measured on 2026-11-30: Google answers an unknown key with 400 API_KEY_INVALID.
    ["gemini", 400, 401, "rejected"],
    ["gemini", 403, 401, "rejected"],
    ["gemini", 429, 429, "limited"],
    ["gemini", 503, 502, "unknown"],
  ] as const)("%s answering %i becomes %i %s", async (provider, upstream, code, status) => {
    providerAnswers(upstream);
    const result = provider === "groq" ? await groq() : await gemini();
    expect(result.statusCode).toBe(code);
    expect(result.body).toEqual({ status });
  });

  it("says unknown when the provider cannot be reached or is too slow", async () => {
    vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new DOMException("The operation timed out.", "TimeoutError"))));
    const result = await groq();
    expect(result.statusCode).toBe(502);
    expect(result.body).toEqual({ status: "unknown" });
  });

  it("rejects a malformed or missing key without calling the provider", async () => {
    const fetchMock = providerAnswers(200);
    const variants: Record<string, string>[] = [{}, { [GROQ_KEY_HEADER]: "corta" }, { [GROQ_KEY_HEADER]: "gsk_con espacios_1234567890" }];
    for (const headers of variants) {
      const result = await call({ provider: "groq" }, headers);
      expect(result.statusCode).toBe(401);
      expect(result.body).toEqual({ status: "rejected" });
    }
    // The Google key travels only in its own header.
    expect((await call({ provider: "gemini" }, { [GROQ_KEY_HEADER]: GOOGLE_KEY })).body).toEqual({ status: "rejected" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    ["no body", undefined],
    ["an unknown provider", { provider: "openai" }],
    ["extra fields", { provider: "groq", key: GROQ_KEY }],
    ["a list", ["groq"]],
  ])("refuses %s", async (_label, body) => {
    const fetchMock = providerAnswers(200);
    const result = await call(body, { [GROQ_KEY_HEADER]: GROQ_KEY });
    expect(result.statusCode).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("answers only POST", async () => {
    const result = await call({ provider: "groq" }, { [GROQ_KEY_HEADER]: GROQ_KEY }, { method: "GET" });
    expect(result.statusCode).toBe(405);
    expect(result.headers.get("Allow")).toBe("POST");
  });

  it("allows 10 checks a minute per client, and its own limit carries no key status", async () => {
    const fetchMock = providerAnswers(200);
    const client = `limit-${crypto.randomUUID()}`;
    for (let index = 0; index < 10; index++) expect((await groq(client)).statusCode).toBe(200);
    const limited = await groq(client);
    expect(limited.statusCode).toBe(429);
    expect(limited.body).toEqual({ error: "Key check rate exceeded" });
    expect(fetchMock).toHaveBeenCalledTimes(10);
  });

  it("never echoes the key back", async () => {
    providerAnswers(401);
    const result = await groq();
    expect(JSON.stringify(result.body)).not.toContain(GROQ_KEY);
  });
});
