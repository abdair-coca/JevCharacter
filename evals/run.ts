// `npm run eval`: measures the decision model and the LLM through the real `api/decide.ts` and `api/talk.ts`,
// with rules that spend no tokens. Usage:
//   npm run eval                      both suites
//   npm run eval -- decide | talk     one suite
//   npm run eval -- --only github     one group (decide: reaction, answer, talk, morph; talk: chat, github, whatsapp, off, memory)
//   npm run eval -- --fresh           measure again even what the cache already holds
//   npm run eval -- --pace 30         seconds between talk cases (20 by default); --decide-pace for decisions (2)
// Keys come from .env and are never printed or written: not in the console, the cache or the results.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer, loadEnv } from "vite";
import { retryAfterSeconds } from "../src/creature/brain/speechProtocol.ts";
import { fingerprint, readCached, writeCached } from "./cache.ts";
import { failures, reportTable } from "./report.ts";
import {
  decideMetrics,
  talkMetrics,
  type DecideCase,
  type DecideObservation,
  type Metric,
  type SseEvent,
  type TalkCase,
  type TalkObservation,
} from "./score.ts";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const EVALS = join(ROOT, "evals");
const CACHE = join(EVALS, ".cache");
const RESULTS = join(EVALS, "results");
const GROQ_KEY_HEADER = "x-groq-api-key";

type Suite = "decide" | "talk";
type Options = { suites: Suite[]; only: string | null; fresh: boolean; talkPace: number; decidePace: number };

function parseArgs(argv: string[]): Options {
  const suites: Suite[] = [];
  const options: Options = { suites, only: null, fresh: false, talkPace: 20, decidePace: 2 };
  for (let index = 0; index < argv.length; index++) {
    const arg = argv[index];
    if (arg === "decide" || arg === "talk") suites.push(arg);
    else if (arg === "--fresh") options.fresh = true;
    else if (arg === "--only") options.only = argv[++index] ?? null;
    else if (arg === "--pace" || arg === "--decide-pace") {
      const seconds = Number(argv[++index]);
      if (!Number.isFinite(seconds) || seconds < 0) throw new Error(`${arg} needs a number of seconds`);
      if (arg === "--pace") options.talkPace = seconds;
      else options.decidePace = seconds;
    } else throw new Error(`Unknown argument: ${arg}`);
  }
  if (suites.length === 0) suites.push("decide", "talk");
  return options;
}

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
const readCases = <T>(name: string): T[] => JSON.parse(readFileSync(join(EVALS, "cases", name), "utf8")) as T[];

// The handlers' request and response, as Vercel and the Vite dev server give them.
type Handler = (request: unknown, response: unknown) => Promise<unknown>;
type Captured = { status: number; headers: Map<string, string>; body?: unknown; writes: { chunk: string; ms: number }[] };

function call(handler: Handler, body: unknown, headers: Record<string, string>) {
  const started = performance.now();
  const captured: Captured = { status: 200, headers: new Map(), writes: [] };
  let headersSent = false;
  let writableEnded = false;
  const response = {
    setHeader(name: string, value: string) { captured.headers.set(name.toLowerCase(), value); },
    status(code: number) { captured.status = code; return response; },
    json(value: unknown) { captured.body = value; writableEnded = true; return value; },
    write(chunk: string) { captured.writes.push({ chunk, ms: performance.now() - started }); return true; },
    end() { writableEnded = true; },
    on() { return response; },
    flushHeaders() { headersSent = true; },
    get headersSent() { return headersSent; },
    get writableEnded() { return writableEnded; },
  };
  const request = { method: "POST", body, headers, socket: { remoteAddress: "eval" }, on() {} };
  return handler(request, response).then(() => ({ captured, ms: Math.round(performance.now() - started) }));
}

/** Each write of `/api/talk` carries whole events; every event keeps the time its write arrived. */
function sseEvents(writes: Captured["writes"]): SseEvent[] {
  return writes.flatMap(({ chunk, ms }) => chunk.split("\n\n").flatMap((frame): SseEvent[] => {
    const name = /^event: (.+)$/m.exec(frame)?.[1];
    const data = /^data: (.*)$/m.exec(frame)?.[1];
    if (!name) return [];
    let parsed: unknown;
    try { parsed = data === undefined ? undefined : JSON.parse(data); } catch { parsed = undefined; }
    return [{ event: name, data: parsed, ms: Math.round(ms) }];
  }));
}

// Groq's answers to the handler, seen from outside it: a 429 in a tool round reaches the reply only as an
// `error` event, so the runner reads Groq's status and `retry-after` here (never a request header or key).
const groqAnswers: { status: number; retryAfter: string | null }[] = [];
const realFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const response = await realFetch(input, init);
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  if (url.startsWith("https://api.groq.com/")) groqAnswers.push({ status: response.status, retryAfter: response.headers.get("retry-after") });
  return response;
};

/** Seconds to wait when this attempt hit a limit, or null when it did not. */
function limitWait(status: number, headers: Map<string, string>, groqFrom: number) {
  if (status === 429) return retryAfterSeconds(headers.get("retry-after"));
  const limited = groqAnswers.slice(groqFrom).find(answer => answer.status === 429);
  return limited ? retryAfterSeconds(limited.retryAfter) : null;
}

class StoppedByLimit extends Error {}

/** One real call with the pace before it; a limit waits its Retry-After and tries once more, a second one stops the run. */
async function measure<T>(attempt: () => Promise<{ observation: T; wait: number | null }>, label: string): Promise<T> {
  const first = await attempt();
  if (first.wait === null) return first.observation;
  console.log(`  ${label}: límite alcanzado, espero ${first.wait} s y reintento una vez…`);
  await sleep(first.wait * 1000);
  const second = await attempt();
  if (second.wait === null) return second.observation;
  throw new StoppedByLimit(`${label}: límite otra vez tras esperar; paro y guardo lo medido`);
}

/** A neutral moment in Home: Jev rested, default personality, the message is the only signal. */
function worldState(message: string) {
  return {
    state: {
      userContext: message,
      interaction: { idleSeconds: 2, returnedAfterAbsence: false, absenceSeconds: 0 },
      creature: { previousReaction: "BASE", secondsSinceReaction: 10, personality: { energy: 70, trust: 50, curiosity: 80 } },
      session: { secondsAlive: 60 },
    },
  };
}

async function githubStars(repo: string, token: string | undefined): Promise<number | null> {
  try {
    const response = await realFetch(`https://api.github.com/repos/${repo}`, {
      headers: { Accept: "application/vnd.github+json", "User-Agent": "jevling-eval", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      signal: AbortSignal.timeout(8000),
    });
    const body = await response.json() as { stargazers_count?: unknown };
    return typeof body.stargazers_count === "number" ? body.stargazers_count : null;
  } catch {
    return null;
  }
}

function previousMetrics(): Metric[] {
  if (!existsSync(RESULTS)) return [];
  const last = readdirSync(RESULTS).filter(name => /^run-.+\.json$/.test(name)).sort().at(-1);
  if (!last) return [];
  try {
    return (JSON.parse(readFileSync(join(RESULTS, last), "utf8")) as { metrics: Metric[] }).metrics;
  } catch {
    return [];
  }
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const env = loadEnv("development", ROOT, "");
  // The server-side names the handlers read; the Groq key is not among them: it travels as a visitor's would.
  for (const name of ["TYPESAFE_API_KEY", "JEV_MODEL", "GROQ_MODEL", "GROQ_TOOL_MODEL", "GITHUB_TOKEN"]) {
    if (env[name]) process.env[name] = env[name];
  }
  const groqKey = env.GROQ_API_KEY?.trim();
  if (options.suites.includes("talk") && !groqKey) throw new Error("GROQ_API_KEY is missing in .env: the talk suite needs it");
  if (options.suites.includes("decide") && !env.TYPESAFE_API_KEY) throw new Error("TYPESAFE_API_KEY is missing in .env: the decide suite needs it");

  const promptSources = ["api/talk.ts", "api/decide.ts"].map(path => readFileSync(join(ROOT, path), "utf8"));
  const pick = <T extends { group: string }>(cases: T[]) => options.only ? cases.filter(test => test.group === options.only) : cases;
  const decideCases = options.suites.includes("decide") ? pick(readCases<DecideCase>("decide.json")) : [];
  const talkCases = options.suites.includes("talk") ? pick(readCases<TalkCase>("talk.json")) : [];

  // No HMR: the runner only loads modules, so it opens no port of its own.
  const server = await createServer({ root: ROOT, configFile: false, server: { middlewareMode: true, hmr: false }, appType: "custom", logLevel: "error" });
  const decideRuns: { test: DecideCase; observation: DecideObservation }[] = [];
  const talkRuns: { test: TalkCase; observation: TalkObservation }[] = [];
  let stopped: string | null = null;
  let calls = 0;
  try {
    const decide = (await server.ssrLoadModule("/api/decide.ts")).default as Handler;
    const talk = (await server.ssrLoadModule("/api/talk.ts")).default as Handler;
    let lastStart = 0;
    const pace = async (seconds: number) => {
      const wait = lastStart + seconds * 1000 - Date.now();
      if (lastStart > 0 && wait > 0) await sleep(wait);
      lastStart = Date.now();
    };

    for (const test of decideCases) {
      const print = fingerprint(test, promptSources);
      const path = join(CACHE, "decide", `${test.id}.json`);
      let observation = options.fresh ? null : readCached<DecideObservation>(path, print);
      if (!observation) {
        observation = await measure(async () => {
          await pace(options.decidePace);
          calls++;
          const { captured, ms } = await call(decide, worldState(test.message), {});
          const wait = captured.status === 429 ? retryAfterSeconds(captured.headers.get("retry-after")) : null;
          return { observation: { status: captured.status, body: captured.body, ms }, wait };
        }, test.id);
        // A fallback is a passing failure of the provider: it is measured again next run instead of kept.
        const body = observation.body as { unavailable?: boolean } | undefined;
        if (observation.status === 200 && !body?.unavailable) writeCached(path, { fingerprint: print, observation });
      }
      decideRuns.push({ test, observation });
      console.log(`decide ${test.id}: ${observation.status} ${JSON.stringify((observation.body as { action?: unknown })?.action ?? observation.body)} (${observation.ms} ms)`);
    }

    lastStart = 0;
    for (const test of talkCases) {
      const print = fingerprint(test, promptSources);
      const path = join(CACHE, "talk", `${test.id}.json`);
      let observation = options.fresh ? null : readCached<TalkObservation>(path, print);
      if (!observation) {
        observation = await measure(async () => {
          await pace(options.talkPace);
          calls++;
          const groqFrom = groqAnswers.length;
          const { captured, ms } = await call(talk, { message: test.message, language: test.language, history: [], memory: [], plugins: test.plugins }, { [GROQ_KEY_HEADER]: groqKey ?? "" });
          // Groq's own status codes for this case (numbers only) explain a 502 or an `error` event.
          const groq = groqAnswers.slice(groqFrom).map(answer => answer.status);
          const measured: TalkObservation = { status: captured.status, events: sseEvents(captured.writes), ms, groq, ...(captured.body === undefined ? {} : { body: captured.body }) };
          return { observation: measured, wait: limitWait(captured.status, captured.headers, groqFrom) };
        }, test.id);
        if (test.expect.stars) observation.githubStars = await githubStars(test.expect.stars, env.GITHUB_TOKEN);
        if (observation.status === 200) writeCached(path, { fingerprint: print, observation });
      }
      talkRuns.push({ test, observation });
      const spoken = observation.events.find(event => event.event === "spoken")?.data as { text?: string } | undefined;
      console.log(`talk ${test.id}: ${observation.status} ${spoken?.text ?? observation.events.map(event => event.event).join(",")} (Groq: ${observation.groq?.join(",") || "—"})`);
    }
  } catch (error) {
    if (!(error instanceof StoppedByLimit)) throw error;
    stopped = error.message;
    console.log(stopped);
  } finally {
    await server.close();
  }

  const metrics = [...decideMetrics(decideRuns), ...talkMetrics(talkRuns)];
  const previous = previousMetrics();
  console.log(`\n${reportTable(metrics, previous)}`);
  const failed = failures(metrics);
  if (failed) console.log(`\nCasos que fallan:\n${failed}`);
  console.log(`\nLlamadas reales: ${calls} · en caché: ${decideRuns.length + talkRuns.length - calls}${stopped ? ` · PARADA: ${stopped}` : ""}`);

  mkdirSync(RESULTS, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const result = {
    date: new Date().toISOString(),
    options: { ...options },
    models: { decide: env.JEV_MODEL || "jev-latest", chat: env.GROQ_MODEL || "openai/gpt-oss-20b", afterTools: env.GROQ_TOOL_MODEL || "openai/gpt-oss-120b" },
    calls, stopped, metrics,
    cases: { decide: decideRuns, talk: talkRuns },
  };
  writeFileSync(join(RESULTS, `run-${stamp}.json`), `${JSON.stringify(result, null, 2)}\n`);
  console.log(`Resultados: evals/results/run-${stamp}.json`);
}

main().catch((error: unknown) => {
  // Only the name and our own message: an error from a provider could quote what it received.
  console.error(error instanceof Error && !(error.cause) && error.message.length < 200 ? error.message : "Evaluation failed");
  process.exitCode = 1;
});
