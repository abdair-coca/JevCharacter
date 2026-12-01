// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { clearGeminiKey, saveGeminiKey } from "../src/creature/brain/geminiKeyStore";
import { clearGroqKey, saveGroqKey } from "../src/creature/brain/groqKeyStore";
import { keyStatusStore } from "../src/creature/brain/keyStatusStore";
import { streamSpeechReply } from "../src/creature/brain/speechClient";
import { transcribePhrase } from "../src/creature/listen/transcribeClient";

const GROQ_KEY = "gsk_test_visible_key_1234567890";
const OTHER_GROQ_KEY = "gsk_other_visible_key_0987654321";
const GOOGLE_KEY = "AIza_test_visible_key_1234567890";

/** Answers /api/check-key with these results in order, then with the last one. */
function checksAnswer(...statuses: string[]) {
  let call = 0;
  const fetchMock = vi.fn((_url: RequestInfo | URL, _init?: RequestInit) => {
    const status = statuses[Math.min(call++, statuses.length - 1)];
    return Promise.resolve(new Response(JSON.stringify({ status }), { status: status === "active" ? 200 : 401 }));
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

/** Starts the store the way the header does: by listening to it. */
function listen() {
  const listener = vi.fn();
  const stop = keyStatusStore.subscribe(listener);
  return { listener, stop };
}

const settle = () => new Promise(resolve => setTimeout(resolve, 0));

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearGroqKey();
  clearGeminiKey();
  keyStatusStore.reset();
});
afterEach(() => keyStatusStore.reset());

describe("key status", () => {
  it("is missing without a key and never calls the server", () => {
    const fetchMock = checksAnswer("active");
    listen();
    expect(keyStatusStore.read("groq")).toBe("missing");
    expect(keyStatusStore.read("gemini")).toBe("missing");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("checks a key saved before, once per tab, and remembers only a hash of it", async () => {
    saveGroqKey(GROQ_KEY);
    const fetchMock = checksAnswer("active");
    const { stop } = listen();
    expect(keyStatusStore.read("groq")).toBe("checking");
    await settle();
    expect(keyStatusStore.read("groq")).toBe("active");
    expect(fetchMock).toHaveBeenCalledOnce();
    const remembered = window.sessionStorage.getItem("jevling.keyStatus")!;
    expect(remembered).not.toContain(GROQ_KEY);
    expect(JSON.parse(remembered)).toMatchObject({ groq: { status: "active" } });

    // A reload of the same tab: the earlier result, no new request.
    stop();
    keyStatusStore.reset();
    window.sessionStorage.setItem("jevling.keyStatus", remembered);
    listen();
    expect(keyStatusStore.read("groq")).toBe("active");
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("checks again when the tab remembers a different key", async () => {
    saveGroqKey(GROQ_KEY);
    const fetchMock = checksAnswer("active", "rejected");
    const { stop } = listen();
    await settle();
    const remembered = window.sessionStorage.getItem("jevling.keyStatus")!;
    stop();
    keyStatusStore.reset();
    window.sessionStorage.setItem("jevling.keyStatus", remembered);
    saveGroqKey(OTHER_GROQ_KEY);
    listen();
    expect(keyStatusStore.read("groq")).toBe("checking");
    await settle();
    expect(keyStatusStore.read("groq")).toBe("rejected");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("does not remember an unknown result, so the next visit tries again", async () => {
    saveGroqKey(GROQ_KEY);
    checksAnswer("unknown");
    listen();
    await settle();
    expect(keyStatusStore.read("groq")).toBe("unknown");
    expect(JSON.parse(window.sessionStorage.getItem("jevling.keyStatus")!)).toEqual({});
  });

  it("checks a key as soon as it is saved, and is missing again once removed", async () => {
    checksAnswer("active");
    listen();
    saveGeminiKey(GOOGLE_KEY);
    expect(keyStatusStore.read("gemini")).toBe("checking");
    await settle();
    expect(keyStatusStore.read("gemini")).toBe("active");
    clearGeminiKey();
    expect(keyStatusStore.read("gemini")).toBe("missing");
    expect(JSON.parse(window.sessionStorage.getItem("jevling.keyStatus")!)).toEqual({});
  });

  it("reuses a check already running for the same key", async () => {
    saveGroqKey(GROQ_KEY);
    const fetchMock = checksAnswer("active");
    listen();
    await Promise.all([keyStatusStore.check("groq"), keyStatusStore.check("groq")]);
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("lets a newer key's check win over an older one still running", async () => {
    let answerOld: (response: Response) => void = () => {};
    const fetchMock = vi.fn((_url: RequestInfo | URL, init?: RequestInit) => {
      const key = new Headers(init?.headers).get("x-groq-api-key");
      if (key === GROQ_KEY) return new Promise<Response>(resolve => { answerOld = resolve; });
      return Promise.resolve(new Response(JSON.stringify({ status: "active" })));
    });
    vi.stubGlobal("fetch", fetchMock);
    listen();
    saveGroqKey(GROQ_KEY);
    saveGroqKey(OTHER_GROQ_KEY);
    await settle();
    expect(keyStatusStore.read("groq")).toBe("active");
    answerOld(new Response(JSON.stringify({ status: "rejected" }), { status: 401 }));
    await settle();
    expect(keyStatusStore.read("groq")).toBe("active");
  });

  it("takes what a real request learned, but only about the key saved now", async () => {
    saveGroqKey(GROQ_KEY);
    checksAnswer("unknown");
    listen();
    await settle();
    keyStatusStore.report("groq", OTHER_GROQ_KEY, "rejected");
    expect(keyStatusStore.read("groq")).toBe("unknown");
    keyStatusStore.report("groq", GROQ_KEY, "rejected");
    expect(keyStatusStore.read("groq")).toBe("rejected");
  });
});

describe("real Groq requests report the key", () => {
  const reply = { message: "Hola", language: "es" as const, history: [], memory: [], onSpoken: () => {}, onBlock: () => {} };

  beforeEach(async () => {
    saveGroqKey(GROQ_KEY);
    checksAnswer("unknown");
    listen();
    await settle();
  });

  it("/api/talk refusing the key marks it rejected", async () => {
    vi.stubGlobal("fetch", vi.fn(() => Promise.resolve(new Response("{}", { status: 401 }))));
    await expect(streamSpeechReply({ ...reply, apiKey: GROQ_KEY, signal: new AbortController().signal })).rejects.toThrow();
    expect(keyStatusStore.read("groq")).toBe("rejected");
  });

  it("/api/talk answering marks it active, and a quota error says nothing about the key", async () => {
    vi.stubGlobal("fetch", vi.fn(() => Promise.resolve(new Response("{}", { status: 429 }))));
    await expect(streamSpeechReply({ ...reply, apiKey: GROQ_KEY, signal: new AbortController().signal })).rejects.toThrow();
    expect(keyStatusStore.read("groq")).toBe("unknown");
    vi.stubGlobal("fetch", vi.fn(() => Promise.resolve(new Response("", { status: 200, headers: { "Content-Type": "text/event-stream" } }))));
    await expect(streamSpeechReply({ ...reply, apiKey: GROQ_KEY, signal: new AbortController().signal })).rejects.toThrow("Incomplete speech stream");
    expect(keyStatusStore.read("groq")).toBe("active");
  });

  it("/api/transcribe refusing or accepting the key reports it", async () => {
    const phrase = { wav: new Uint8Array([1, 2]), language: "es" as const, apiKey: GROQ_KEY, signal: new AbortController().signal };
    vi.stubGlobal("fetch", vi.fn(() => Promise.resolve(new Response("{}", { status: 401 }))));
    await expect(transcribePhrase(phrase)).rejects.toThrow();
    expect(keyStatusStore.read("groq")).toBe("rejected");
    vi.stubGlobal("fetch", vi.fn(() => Promise.resolve(new Response(JSON.stringify({ text: "hola" })))));
    await expect(transcribePhrase(phrase)).resolves.toBe("hola");
    expect(keyStatusStore.read("groq")).toBe("active");
  });
});
