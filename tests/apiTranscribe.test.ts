import { afterEach, describe, expect, it, vi } from "vitest";

import handler from "../api/transcribe";
import { GROQ_KEY_HEADER } from "../src/creature/brain/speechProtocol";
import { LISTEN_SAMPLE_RATE, LISTEN_SEGMENT_MAX_MS } from "../src/creature/listen/listenProtocol";
import { encodeWav } from "../src/creature/listen/wav";

const TEST_GROQ_KEY = "gsk_test_visible_key_1234567890";
const phrase = (ms = 1000, sampleRate = LISTEN_SAMPLE_RATE) =>
  Buffer.from(encodeWav(new Float32Array(Math.round((sampleRate * ms) / 1000)).fill(0.2), sampleRate)).toString("base64");

function apiResponse() {
  const result = { statusCode: 200, body: undefined as unknown, headers: new Map<string, string>() };
  const response = {
    setHeader(name: string, value: string) { result.headers.set(name, value); },
    status(code: number) { result.statusCode = code; return response; },
    json(body: unknown) { result.body = body; return body; },
  };
  return { response, result };
}

function request(body: unknown, headers: Record<string, string> = { [GROQ_KEY_HEADER]: TEST_GROQ_KEY }, method = "POST") {
  return { method, body, headers, socket: { remoteAddress: `test-${crypto.randomUUID()}` } };
}

async function call(body: unknown, headers?: Record<string, string>, method?: string) {
  const { response, result } = apiResponse();
  await handler(request(body, headers, method), response);
  return result;
}

function groqReturns(body: unknown, status = 200) {
  const fetchMock = vi.fn(() => Promise.resolve(new Response(JSON.stringify(body), { status })));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => vi.unstubAllGlobals());

describe("/api/transcribe", () => {
  it("forwards the phrase to Groq Whisper with the visitor's key, language and Jev's name as a hint", async () => {
    const fetchMock = groqReturns({ text: " Jev, ¿qué carreras puedo estudiar? " });
    const result = await call({ audio: phrase(), language: "es" });

    expect(result).toMatchObject({ statusCode: 200, body: { text: "Jev, ¿qué carreras puedo estudiar?" } });
    expect(result.headers.get("Cache-Control")).toBe("no-store");
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.groq.com/openai/v1/audio/transcriptions");
    expect(init.headers).toEqual({ Authorization: `Bearer ${TEST_GROQ_KEY}` });
    const form = init.body as FormData;
    expect(form.get("model")).toBe("whisper-large-v3-turbo");
    expect(form.get("language")).toBe("es");
    // A full sentence: the bare name made Whisper invent «Jev,» at the start of phrases.
    expect(form.get("prompt")).toBe("Jev es una criatura digital.");
    expect(form.get("response_format")).toBe("verbose_json");
    const file = form.get("file") as File;
    expect(file.type).toBe("audio/wav");
    expect(file.size).toBe(Buffer.from(phrase(), "base64").length);
  });

  it("drops the segments Whisper rates as silence", async () => {
    groqReturns({
      text: " Jev, hola. Gracias por ver el video.",
      segments: [{ text: " Jev, hola.", no_speech_prob: 0.05 }, { text: " Gracias por ver el video.", no_speech_prob: 0.93 }],
    });
    expect((await call({ audio: phrase(), language: "es" })).body).toEqual({ text: "Jev, hola." });
  });

  it.each([
    "Jev es una criatura digital.", "El Jev es una criatura digital.", "Soy una criatura digital.", "Jev is a digital creature.", "I'm a digital creature.", "It is a digital creature.",
    "¡Gracias por ver el video!", "¡Suscríbete al canal!", "Thanks for watching!", "Thank you for watching.",
    "Subtítulos por la comunidad de Amara.org", "Música", ".", "...", " ",
  ])("drops «%s», which Whisper invents from noise", async (text) => {
    groqReturns({ text, segments: [{ text, no_speech_prob: 0, avg_logprob: -0.2 }] });
    expect((await call({ audio: phrase(), language: "es" })).body).toEqual({ text: "" });
    groqReturns({ text });
    expect((await call({ audio: phrase(), language: "es" })).body).toEqual({ text: "" });
  });

  it.each(["Gracias.", "Thank you.", "¿Eres una criatura digital?", "Jev, ¿qué música me recomiendas?", "Sí."])("keeps «%s», which a person says", async (text) => {
    groqReturns({ text, segments: [{ text, no_speech_prob: 0, avg_logprob: -0.5 }] });
    expect((await call({ audio: phrase(), language: "es" })).body).toEqual({ text });
  });

  it("drops the segments Whisper barely believes and keeps the rest", async () => {
    groqReturns({
      text: " Jev, hola. En ég er enn.",
      segments: [{ text: " Jev, hola.", no_speech_prob: 0, avg_logprob: -0.3 }, { text: " En ég er enn.", no_speech_prob: 0, avg_logprob: -1.36 }],
    });
    expect((await call({ audio: phrase(), language: "es" })).body).toEqual({ text: "Jev, hola." });
  });

  it("asks for a key before calling Groq", async () => {
    const fetchMock = groqReturns({ text: "hola" });
    expect((await call({ audio: phrase(), language: "es" }, {})).statusCode).toBe(401);
    expect((await call({ audio: phrase(), language: "es" }, { [GROQ_KEY_HEADER]: "short" })).statusCode).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    ["no audio", { language: "es" }],
    ["an unknown language", { audio: phrase(), language: "fr" }],
    ["an extra field", { audio: phrase(), language: "es", model: "whisper-large-v3" }],
    ["text that is not base64", { audio: "not base64!", language: "es" }],
    ["too short a phrase", { audio: phrase(100), language: "es" }],
    ["too long a phrase", { audio: phrase(LISTEN_SEGMENT_MAX_MS + 500), language: "es" }],
    ["another sample rate", { audio: phrase(1000, 44_100), language: "es" }],
    ["a file that is not WAV", { audio: Buffer.from("ID3".padEnd(20_000, "x")).toString("base64"), language: "es" }],
  ])("rejects %s", async (_case, body) => {
    const fetchMock = groqReturns({ text: "hola" });
    expect((await call(body)).statusCode).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("only accepts POST", async () => {
    expect((await call({}, undefined, "GET")).statusCode).toBe(405);
  });

  it("names Jev in an English sentence for English phrases", async () => {
    const fetchMock = groqReturns({ text: "Hi Jev" });
    await call({ audio: phrase(), language: "en" });
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect((init.body as FormData).get("prompt")).toBe("Jev is a digital creature.");
  });

  it.each([[401, 401], [429, 429], [500, 502]])("maps a Groq %i to %i", async (upstream, status) => {
    groqReturns({ error: "nope" }, upstream);
    expect((await call({ audio: phrase(), language: "en" })).statusCode).toBe(status);
  });

  it.each([[undefined, "20"], ["12", "12"], ["0.4", "1"], ["90", "60"]])("passes Groq's retry-after %s on as Retry-After %s", async (upstream, forwarded) => {
    const headers: Record<string, string> = upstream === undefined ? {} : { "retry-after": upstream };
    vi.stubGlobal("fetch", vi.fn(() => Promise.resolve(new Response("{}", { status: 429, headers }))));
    const result = await call({ audio: phrase(), language: "es" });
    expect(result.statusCode).toBe(429);
    expect(result.headers.get("Retry-After")).toBe(forwarded);
  });

  it("tells how long its own limit lasts: the rest of the client's window", async () => {
    const clock = vi.spyOn(Date, "now").mockReturnValue(500_000);
    groqReturns({ text: "hola" });
    const client = { [GROQ_KEY_HEADER]: TEST_GROQ_KEY };
    const send = async () => {
      const { response, result } = apiResponse();
      await handler({ method: "POST", body: { audio: phrase(), language: "es" }, headers: client, socket: { remoteAddress: "retry-window" } }, response);
      return result;
    };
    for (let index = 0; index < 30; index++) await send();
    clock.mockReturnValue(530_200);
    const limited = await send();
    expect(limited.statusCode).toBe(429);
    expect(limited.headers.get("Retry-After")).toBe("30");
  });

  it("answers 502 when Groq cannot be reached", async () => {
    vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new Error("offline"))));
    expect((await call({ audio: phrase(), language: "en" })).statusCode).toBe(502);
  });
});
