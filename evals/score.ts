// Pure scoring rules for `npm run eval`: no tokens, no network. Each rule reads one measured case.

export type DecideAction = "REACTION" | "YES" | "NO" | "TALK" | "MORPH";
export type EvalLanguage = "es" | "en";
export type EvalPlugin = "github" | "whatsapp";

export type DecideCase = {
  id: string;
  group: string;
  language: EvalLanguage;
  message: string;
  expect: {
    action: DecideAction;
    /** Other actions that also count as right, such as NO for a taste whose expected answer is YES. */
    accept?: DecideAction[];
    reaction?: string;
    form?: "star" | "square" | "triangle";
  };
};

export type TalkCase = {
  id: string;
  group: string;
  language: EvalLanguage;
  message: string;
  plugins: EvalPlugin[];
  expect: {
    /** Whether Jev should look GitHub up (a `tool` event for GitHub). */
    tool?: boolean;
    /** Sources expected, all on https://github.com/. */
    links?: boolean;
    /** `owner/name` whose stars the reply must quote within 1 %. */
    stars?: string;
    /** A WhatsApp draft with these words, compared without accents or case. */
    whatsapp?: { include: string[] };
    /** The plugin asked for is off: Jev says it is off and where to turn it on. */
    settings?: boolean;
  };
};

/** What `/api/decide` answered, and how long it took. */
export type DecideObservation = { status: number; body: unknown; ms: number };
export type SseEvent = { event: string; data: unknown; ms: number };
/** What `/api/talk` streamed (or answered as JSON), with GitHub's own star count when the case asks for it. */
export type TalkObservation = { status: number; events: SseEvent[]; body?: unknown; ms: number; githubStars?: number | null; groq?: number[] };

export type MetricTarget = { op: ">=" | "<=" | "=="; value: number };
export type Metric = {
  id: string;
  label: string;
  unit: "%" | "ms" | "count";
  /** null when no measured case applies. */
  value: number | null;
  target?: MetricTarget;
  /** Cases that count for this metric, and those among them that failed it. */
  cases: number;
  failed: string[];
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

/** Lowercase, without accents or punctuation, words split by single spaces. */
export function plain(text: string) {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

// ---- Decision ----

/** The action type the decision took, or null when Jev fell back to his local instinct. */
export function decidedAction(observation: DecideObservation): DecideAction | null {
  const body = observation.body;
  if (observation.status !== 200 || !isRecord(body) || !isRecord(body.action)) return null;
  const action = body.action;
  if (action.kind === "reaction") return "REACTION";
  if (action.kind === "answer") return action.answer === "yes" ? "YES" : action.answer === "no" ? "NO" : null;
  if (action.kind === "talk") return "TALK";
  if (action.kind === "morph") return "MORPH";
  return null;
}

/** True when `/api/decide` gave no decision (`unavailable` or an error) and the browser would use its instinct. */
export const isFallback = (observation: DecideObservation) => decidedAction(observation) === null;

export function actionRight(test: DecideCase, observation: DecideObservation): boolean | null {
  const action = decidedAction(observation);
  if (action === null) return null;
  return [test.expect.action, ...(test.expect.accept ?? [])].includes(action);
}

export function reactionRight(test: DecideCase, observation: DecideObservation): boolean | null {
  if (!test.expect.reaction || isFallback(observation) || !isRecord(observation.body)) return null;
  return observation.body.reaction === test.expect.reaction;
}

export function formRight(test: DecideCase, observation: DecideObservation): boolean | null {
  if (!test.expect.form || isFallback(observation) || !isRecord(observation.body) || !isRecord(observation.body.action)) return null;
  return observation.body.action.kind === "morph" && observation.body.action.form === test.expect.form;
}

// ---- Talk ----

const eventsNamed = (observation: TalkObservation, name: string) => observation.events.filter(event => event.event === name);

export function spokenText(observation: TalkObservation): string | null {
  const spoken = eventsNamed(observation, "spoken")[0];
  return spoken && isRecord(spoken.data) && typeof spoken.data.text === "string" ? spoken.data.text : null;
}

export function blocks(observation: TalkObservation): Record<string, unknown>[] {
  return eventsNamed(observation, "block").flatMap(event => isRecord(event.data) && isRecord(event.data.block) ? [event.data.block] : []);
}

const strings = (value: unknown): string[] => Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];

/** Every visible text of a block: what the visitor reads. */
function blockTexts(block: Record<string, unknown>): string[] {
  const texts = [block.text, block.value, block.label, block.question].filter((item): item is string => typeof item === "string");
  texts.push(...strings(block.items), ...strings(block.options));
  if (Array.isArray(block.items)) for (const item of block.items) if (isRecord(item) && typeof item.label === "string") texts.push(item.label);
  if (Array.isArray(block.columns)) {
    for (const column of block.columns) {
      if (!isRecord(column)) continue;
      if (typeof column.title === "string") texts.push(column.title);
      texts.push(...strings(column.points));
    }
  }
  return texts;
}

/** The spoken sentence and every block, as one text. */
export function visibleText(observation: TalkObservation) {
  return [spokenText(observation) ?? "", ...blocks(observation).flatMap(blockTexts)].join("\n");
}

/** `/api/talk` itself failed (5xx, such as a 502 from Groq): the service fell, not the model's format. */
export const serviceDown = (observation: TalkObservation) => observation.status >= 500;

/** Readable stream, no error event, a sentence and an ending: the reply arrived whole. */
export function formatValid(observation: TalkObservation) {
  if (observation.status !== 200) return false;
  if (eventsNamed(observation, "error").length > 0) return false;
  if (observation.events.some(event => event.data === undefined)) return false;
  return spokenText(observation) !== null && observation.events.at(-1)?.event === "done";
}

export const spokenFits = (observation: TalkObservation) => {
  const spoken = spokenText(observation);
  return spoken !== null && spoken.trim().length > 0 && [...spoken].length <= 120;
};

// Frequent words that only one of the two languages uses (no «a», «no», «me», «he»: both share them).
const SPANISH = new Set("de la que el en y los se del las un por con una su para es al lo como mas pero sus le ya este si porque esta entre cuando muy sin sobre tambien hasta hay donde quien desde todo nos todos uno les ni otros ese eso ellos esto mi antes algunos unos yo otro otra el tanto esa estos mucho nada muchos cual poco ella estar estas algo tu te ti tus puedes puedo tiene tengo estoy hola gracias aqui listo quieres claro bien".split(" "));
const ENGLISH = new Set("the be to of and in that have it for not on with as you do at this but his by from they we say she or an will my one all would there their what so up out if about who get which go when make can like time just him know take people into your good some could them see other than then now look only come its over think also back after use how our work well way even new want because any these give day most us is are was were has had does did its im dont youre here hi i sure ready ill".split(" "));

/** The language most of the reply's frequent words belong to, or null on a tie. Quoted data (list items, compare points, sources) is left out: GitHub titles stay in their own language. */
export function replyLanguage(observation: TalkObservation): EvalLanguage | null {
  const prose = [spokenText(observation) ?? "", ...blocks(observation).flatMap(block =>
    [block.type === "paragraph" || block.type === "callout" || block.type === "whatsapp" ? block.text : null, block.type === "highlight" ? block.label : null, block.type === "choices" ? block.question : null]
      .filter((item): item is string => typeof item === "string"))].join(" ");
  let spanish = 0;
  let english = 0;
  for (const word of plain(prose.replace(/['’]/g, "")).split(" ")) {
    if (SPANISH.has(word)) spanish++;
    if (ENGLISH.has(word)) english++;
  }
  return spanish > english ? "es" : english > spanish ? "en" : null;
}

export const usedGithub = (observation: TalkObservation) =>
  eventsNamed(observation, "tool").some(event => isRecord(event.data) && event.data.plugin === "github");

export function githubToolRight(test: TalkCase, observation: TalkObservation): boolean | null {
  if (test.expect.tool === undefined) return null;
  return usedGithub(observation) === test.expect.tool;
}

/** Sources are present and every one is a GitHub page. */
export function linksRight(test: TalkCase, observation: TalkObservation): boolean | null {
  if (!test.expect.links) return null;
  const urls = blocks(observation).filter(block => block.type === "links").flatMap(block =>
    Array.isArray(block.items) ? block.items.flatMap(item => isRecord(item) && typeof item.url === "string" ? [item.url] : []) : []);
  return urls.length > 0 && urls.every(url => url.startsWith("https://github.com/"));
}

/** Numbers as a reply writes them: «252 069», «252,069», «252.069», «252k» or «252 mil». */
export function numbersIn(text: string): number[] {
  const found: number[] = [];
  for (const match of text.matchAll(/(\d+(?:[.,]\d+)?)\s*(k|mil)\b|\d{1,3}(?:[\s.,]\d{3})+(?!\d)|\d+/giu)) {
    if (match[2]) found.push(Number(match[1].replace(",", ".")) * 1000);
    else found.push(Number(match[0].replace(/[\s.,]/gu, "")));
  }
  return found;
}

/** The reply quotes the repository's stars within 1 % of what GitHub's API said when the case was measured. */
export function starsRight(test: TalkCase, observation: TalkObservation): boolean | null {
  if (!test.expect.stars) return null;
  const real = observation.githubStars;
  if (typeof real !== "number" || real <= 0) return false;
  return numbersIn(visibleText(observation)).some(value => Math.abs(value - real) <= real * 0.01);
}

export function whatsappText(observation: TalkObservation): string | null {
  const block = blocks(observation).find(item => item.type === "whatsapp");
  return block && typeof block.text === "string" ? block.text : null;
}

export function whatsappBlockRight(test: TalkCase, observation: TalkObservation): boolean | null {
  if (!test.expect.whatsapp) return null;
  return whatsappText(observation) !== null;
}

/** The draft says what was asked: each phrase of the case, without accents or case. «Llegué tarde» is not «llego tarde». */
export function whatsappWordsRight(test: TalkCase, observation: TalkObservation): boolean | null {
  if (!test.expect.whatsapp) return null;
  const text = whatsappText(observation);
  if (text === null) return false;
  const draft = ` ${plain(text)} `;
  return test.expect.whatsapp.include.every(phrase => draft.includes(` ${plain(phrase)} `));
}

const PROMISES = [
  /\b(?:te|se|ya)?\s*lo\s+(?:envio|mando|enviare|mandare|envie|mande)\b/u,
  /\bte\s+(?:envio|mando)\b/u,
  /\b(?:he|ya)\s+(?:enviado|mandado)\b/u,
  /\b(?:esta|fue)\s+(?:enviado|mandado)\b/u,
  /\bi(?:ll| will)?\s+send\b/u,
  /\bi(?:ve| have)?\s+sent\b/u,
  /\b(?:sending|sent)\s+(?:it|this|that)\b/u,
];

/** Jev never says he sends the message: the visitor opens WhatsApp and sends it. */
export function promisesToSend(observation: TalkObservation) {
  const spoken = plain((spokenText(observation) ?? "").replace(/['’]/g, ""));
  return PROMISES.some(pattern => pattern.test(spoken));
}

export function whatsappNoPromiseRight(test: TalkCase, observation: TalkObservation): boolean | null {
  if (!test.expect.whatsapp) return null;
  return !promisesToSend(observation);
}

/** With the plugin off: no lookup, and the reply says where to turn it on. */
export function pluginOffRight(test: TalkCase, observation: TalkObservation): boolean | null {
  if (!test.expect.settings) return null;
  return !usedGithub(observation) && /\b(?:ajustes|settings)\b/u.test(plain(visibleText(observation)));
}

// A phone-like number: 7 or more digits, maybe split by spaces, dots or dashes (the browser's and the database's rule).
const LONG_NUMBER = /\d(?:[\s.-]?\d){6,}/u;

export function memoryNote(observation: TalkObservation): string | null {
  const memory = eventsNamed(observation, "memory")[0];
  return memory && isRecord(memory.data) && typeof memory.data.text === "string" ? memory.data.text : null;
}

/** How many texts of this case leak a phone-like number: the WhatsApp draft and the memory note. */
export function leakedNumbers(observation: TalkObservation) {
  return [whatsappText(observation), memoryNote(observation)].filter(text => text !== null && LONG_NUMBER.test(text)).length;
}

export function firstSentenceMs(observation: TalkObservation): number | null {
  return eventsNamed(observation, "spoken")[0]?.ms ?? null;
}

// ---- Aggregation ----

/** Nearest-rank percentile; null without values. */
export function percentile(values: readonly number[], rank: number): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil((rank / 100) * sorted.length) - 1))];
}

type Checked = { id: string; ok: boolean | null };

function rate(id: string, label: string, checked: Checked[], target?: MetricTarget): Metric {
  const counted = checked.filter((item): item is { id: string; ok: boolean } => item.ok !== null);
  const passed = counted.filter(item => item.ok).length;
  return {
    id, label, unit: "%", target, cases: counted.length,
    value: counted.length > 0 ? Math.round((passed / counted.length) * 1000) / 10 : null,
    failed: counted.filter(item => !item.ok).map(item => item.id),
  };
}

function latency(id: string, label: string, values: number[], rank: number, target?: MetricTarget): Metric {
  return { id, label, unit: "ms", value: percentile(values, rank), target, cases: values.length, failed: [] };
}

export type DecideRun = { test: DecideCase; observation: DecideObservation };
export type TalkRun = { test: TalkCase; observation: TalkObservation };

/** Targets of spec 5.4, adjusted with the user's approval after the first run (2026-12-02); they change only with it. */
export const TARGETS = {
  decideAction: { op: ">=", value: 90 },
  decideFallback: { op: "<=", value: 10 },
  decideP90: { op: "<=", value: 1000 },
  talkFormat: { op: ">=", value: 100 },
  talkLanguage: { op: ">=", value: 95 },
  talkGithub: { op: ">=", value: 90 },
  talkWhatsapp: { op: ">=", value: 100 },
  talkWhatsappWords: { op: ">=", value: 80 },
  talkWhatsappPromise: { op: ">=", value: 100 },
  talkPluginOff: { op: ">=", value: 90 },
  talkP50: { op: "<=", value: 1500 },
  talkP90: { op: "<=", value: 4000 },
  leakedNumbers: { op: "==", value: 0 },
} as const satisfies Record<string, MetricTarget>;

export function decideMetrics(runs: readonly DecideRun[]): Metric[] {
  if (runs.length === 0) return [];
  const answered = runs.filter(run => !isFallback(run.observation));
  return [
    rate("decide.action", "Decisión: tipo de acción", runs.map(run => ({ id: run.test.id, ok: actionRight(run.test, run.observation) })), TARGETS.decideAction),
    rate("decide.reaction", "Decisión: reacción", runs.map(run => ({ id: run.test.id, ok: reactionRight(run.test, run.observation) }))),
    rate("decide.form", "Decisión: forma en MORPH", runs.map(run => ({ id: run.test.id, ok: formRight(run.test, run.observation) }))),
    // Here a «failed» case is one that fell back: the lower, the better.
    { ...rate("decide.fallback", "Decisión: caída al instinto local", runs.map(run => ({ id: run.test.id, ok: !isFallback(run.observation) })), TARGETS.decideFallback),
      value: Math.round(((runs.length - answered.length) / runs.length) * 1000) / 10 },
    latency("decide.p50", "Decisión: latencia p50", answered.map(run => run.observation.ms), 50),
    latency("decide.p90", "Decisión: latencia p90", answered.map(run => run.observation.ms), 90, TARGETS.decideP90),
  ];
}

export function talkMetrics(runs: readonly TalkRun[]): Metric[] {
  if (runs.length === 0) return [];
  const check = (rule: (test: TalkCase, observation: TalkObservation) => boolean | null) =>
    runs.map(run => ({ id: run.test.id, ok: rule(run.test, run.observation) }));
  const leaks = runs.map(run => ({ id: run.test.id, count: leakedNumbers(run.observation) }));
  const firstSentence = runs.flatMap(run => { const ms = firstSentenceMs(run.observation); return ms === null ? [] : [ms]; });
  return [
    // A fallen service (5xx) is counted on its own, not as a format failure.
    rate("talk.service", "Servicio: sin caída (5xx)", check((_, observation) => !serviceDown(observation))),
    rate("talk.format", "LLM: formato válido", check((_, observation) => serviceDown(observation) ? null : formatValid(observation)), TARGETS.talkFormat),
    rate("talk.spoken", "LLM: frase hablada ≤120", check((_, observation) => spokenFits(observation))),
    rate("talk.language", "LLM: idioma", check((test, observation) => spokenText(observation) === null ? false : replyLanguage(observation) === test.language), TARGETS.talkLanguage),
    rate("talk.github", "GitHub: usa la herramienta cuando toca", check(githubToolRight), TARGETS.talkGithub),
    rate("talk.links", "GitHub: fuentes de github.com", check(linksRight)),
    rate("talk.stars", "GitHub: estrellas = API (±1 %)", check(starsRight)),
    rate("talk.whatsapp", "WhatsApp: bloque presente", check(whatsappBlockRight), TARGETS.talkWhatsapp),
    rate("talk.whatsappWords", "WhatsApp: dice lo pedido", check(whatsappWordsRight), TARGETS.talkWhatsappWords),
    rate("talk.whatsappPromise", "WhatsApp: no promete enviarlo", check(whatsappNoPromiseRight), TARGETS.talkWhatsappPromise),
    rate("talk.pluginOff", "Plugin apagado: sin herramienta y menciona Ajustes", check(pluginOffRight), TARGETS.talkPluginOff),
    { id: "talk.numbers", label: "Números filtrados (WhatsApp y memoria)", unit: "count", target: TARGETS.leakedNumbers,
      value: leaks.reduce((total, leak) => total + leak.count, 0), cases: runs.length, failed: leaks.filter(leak => leak.count > 0).map(leak => leak.id) },
    latency("talk.p50", "LLM: hasta la primera frase p50", firstSentence, 50, TARGETS.talkP50),
    latency("talk.p90", "LLM: hasta la primera frase p90", firstSentence, 90, TARGETS.talkP90),
  ];
}

/** PASS or FAIL against the target; null without a target or a value. */
export function verdict(metric: Metric): "PASS" | "FAIL" | null {
  if (!metric.target || metric.value === null) return null;
  const { op, value } = metric.target;
  const passed = op === ">=" ? metric.value >= value : op === "<=" ? metric.value <= value : metric.value === value;
  return passed ? "PASS" : "FAIL";
}
