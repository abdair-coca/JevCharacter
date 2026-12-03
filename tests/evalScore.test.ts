import { describe, expect, it } from "vitest";

import { fingerprint } from "../evals/cache";
import {
  actionRight,
  decideMetrics,
  formatValid,
  formRight,
  githubToolRight,
  isFallback,
  leakedNumbers,
  linksRight,
  numbersIn,
  percentile,
  pluginOffRight,
  reactionRight,
  replyLanguage,
  spokenFits,
  starsRight,
  talkMetrics,
  verdict,
  whatsappBlockRight,
  whatsappNoPromiseRight,
  whatsappWordsRight,
  type DecideCase,
  type DecideObservation,
  type TalkCase,
  type TalkObservation,
} from "../evals/score";

const decideCase = (expect: DecideCase["expect"], id = "d"): DecideCase => ({ id, group: "g", language: "es", message: "m", expect });
const decided = (action: unknown, reaction = "BASE", ms = 300): DecideObservation => ({ status: 200, body: { action, reaction, source: "jev" }, ms });
const unavailable: DecideObservation = { status: 200, body: { unavailable: true }, ms: 5000 };

const talkCase = (expect: TalkCase["expect"], language: "es" | "en" = "es", id = "t"): TalkCase => ({ id, group: "g", language, message: "m", plugins: ["github", "whatsapp"], expect });
/** A streamed reply: the sentence, then the blocks, then the end. */
function reply(spoken: string | null, blocks: Record<string, unknown>[] = [], extra: { tool?: boolean; memory?: string; error?: boolean; stars?: number } = {}): TalkObservation {
  const events = [
    ...(extra.tool ? [{ event: "tool", data: { plugin: "github" }, ms: 400 }] : []),
    ...(spoken === null ? [] : [{ event: "spoken", data: { text: spoken }, ms: 900 }]),
    ...(extra.memory === undefined ? [] : [{ event: "memory", data: { text: extra.memory }, ms: 950 }]),
    ...blocks.map(block => ({ event: "block", data: { block }, ms: 1000 })),
    extra.error ? { event: "error", data: {}, ms: 1100 } : { event: "done", data: {}, ms: 1100 },
  ];
  return { status: 200, events, ms: 1100, ...(extra.stars === undefined ? {} : { githubStars: extra.stars }) };
}

describe("decision rules", () => {
  it("action type: right, acceptable and wrong", () => {
    expect(actionRight(decideCase({ action: "REACTION" }), decided({ kind: "reaction", reaction: "HELLO" }))).toBe(true);
    expect(actionRight(decideCase({ action: "YES", accept: ["NO"] }), decided({ kind: "answer", answer: "no" }))).toBe(true);
    expect(actionRight(decideCase({ action: "TALK" }), decided({ kind: "answer", answer: "yes" }))).toBe(false);
    expect(actionRight(decideCase({ action: "MORPH" }), decided({ kind: "morph", form: "star" }))).toBe(true);
    // A fallback has no action of the model: it counts in its own metric.
    expect(actionRight(decideCase({ action: "TALK" }), unavailable)).toBeNull();
  });

  it("reaction and MORPH form", () => {
    expect(reactionRight(decideCase({ action: "REACTION", reaction: "GHOST" }), decided({ kind: "reaction", reaction: "GHOST" }, "GHOST"))).toBe(true);
    expect(reactionRight(decideCase({ action: "REACTION", reaction: "GHOST" }), decided({ kind: "reaction", reaction: "BASE" }, "BASE"))).toBe(false);
    expect(reactionRight(decideCase({ action: "TALK" }), decided({ kind: "talk", state: "Talk" }))).toBeNull();
    expect(formRight(decideCase({ action: "MORPH", form: "star" }), decided({ kind: "morph", form: "star" }))).toBe(true);
    expect(formRight(decideCase({ action: "MORPH", form: "star" }), decided({ kind: "morph", form: "square" }))).toBe(false);
    expect(formRight(decideCase({ action: "MORPH", form: "star" }), decided({ kind: "reaction", reaction: "BASE" }))).toBe(false);
  });

  it("fallback: unavailable or an error, not a real decision", () => {
    expect(isFallback(unavailable)).toBe(true);
    expect(isFallback({ status: 429, body: { error: "Decision rate exceeded" }, ms: 1 })).toBe(true);
    expect(isFallback(decided({ kind: "talk", state: "Talk" }))).toBe(false);
  });

  it("aggregates the metrics against their targets", () => {
    const metrics = decideMetrics([
      { test: decideCase({ action: "REACTION", reaction: "HELLO" }, "a"), observation: decided({ kind: "reaction", reaction: "HELLO" }, "HELLO", 200) },
      { test: decideCase({ action: "TALK" }, "b"), observation: decided({ kind: "answer", answer: "yes" }, "BASE", 400) },
      { test: decideCase({ action: "TALK" }, "c"), observation: unavailable },
    ]);
    const byId = Object.fromEntries(metrics.map(metric => [metric.id, metric]));
    expect(byId["decide.action"]).toMatchObject({ value: 50, cases: 2, failed: ["b"] });
    expect(verdict(byId["decide.action"])).toBe("FAIL");
    expect(byId["decide.reaction"].value).toBe(100);
    expect(byId["decide.fallback"]).toMatchObject({ value: 33.3, failed: ["c"] });
    // A third fell back: over the 10 % target.
    expect(verdict(byId["decide.fallback"])).toBe("FAIL");
    expect(byId["decide.p50"].value).toBe(200);
    expect(byId["decide.p90"].value).toBe(400);
    expect(verdict(byId["decide.p90"])).toBe("PASS");
    expect(verdict(byId["decide.p50"])).toBeNull();
  });
});

describe("talk rules", () => {
  it("valid format: a sentence and an ending, without an error event", () => {
    expect(formatValid(reply("Hola."))).toBe(true);
    expect(formatValid(reply("Hola.", [], { error: true }))).toBe(false);
    expect(formatValid(reply(null))).toBe(false);
    expect(formatValid({ status: 429, events: [], body: { error: "Speech quota exceeded" }, ms: 5 })).toBe(false);
  });

  it("spoken sentence present and at most 120 characters", () => {
    expect(spokenFits(reply("Bien, ¿y tú?"))).toBe(true);
    expect(spokenFits(reply("a".repeat(121)))).toBe(false);
    expect(spokenFits(reply(null))).toBe(false);
  });

  it("language by frequent words, leaving quoted data out", () => {
    expect(replyLanguage(reply("¡Hola! Estoy muy bien, gracias por preguntar."))).toBe("es");
    expect(replyLanguage(reply("I'm doing great, thanks for asking!"))).toBe("en");
    expect(replyLanguage(reply("Estos son los últimos issues:", [{ type: "list", items: ["Fix the crash when the editor is open", "Add a setting for the theme"] }]))).toBe("es");
    expect(replyLanguage(reply("OK"))).toBeNull();
  });

  it("GitHub tool used when expected and not otherwise", () => {
    expect(githubToolRight(talkCase({ tool: true }), reply("Mira.", [], { tool: true }))).toBe(true);
    expect(githubToolRight(talkCase({ tool: true }), reply("Tiene muchas."))).toBe(false);
    expect(githubToolRight(talkCase({ tool: false }), reply("Hola.", [], { tool: true }))).toBe(false);
    expect(githubToolRight(talkCase({}), reply("Hola."))).toBeNull();
  });

  it("sources: present and all on github.com", () => {
    const links = (urls: string[]) => ({ type: "links", items: urls.map(url => ({ label: "x", url })) });
    expect(linksRight(talkCase({ links: true }), reply("Mira.", [links(["https://github.com/facebook/react"])]))).toBe(true);
    expect(linksRight(talkCase({ links: true }), reply("Mira.", [links(["https://github.com/a/b", "https://example.com/"])]))).toBe(false);
    expect(linksRight(talkCase({ links: true }), reply("Mira."))).toBe(false);
  });

  it("stars within 1 % of GitHub, however the number is written", () => {
    expect(numbersIn("Tiene 252 069 estrellas, unas 252k o 252,1 mil")).toEqual([252069, 252000, 252100]);
    expect(starsRight(talkCase({ stars: "facebook/react" }), reply("React tiene 252 069 estrellas.", [], { stars: 252_100 }))).toBe(true);
    expect(starsRight(talkCase({ stars: "facebook/react" }), reply("React has about 252k stars.", [], { stars: 252_100 }))).toBe(true);
    expect(starsRight(talkCase({ stars: "facebook/react" }), reply("React tiene 230 000 estrellas.", [], { stars: 252_100 }))).toBe(false);
    expect(starsRight(talkCase({ stars: "facebook/react" }), reply("React tiene 252 069 estrellas."))).toBe(false);
  });

  it("WhatsApp: the draft is there, says what was asked and Jev does not promise to send it", () => {
    const test = talkCase({ whatsapp: { include: ["llego tarde"] } });
    const draft = (text: string, spoken = "Te lo dejo listo para abrirlo en WhatsApp.") => reply(spoken, [{ type: "whatsapp", text }]);
    expect(whatsappBlockRight(test, draft("Llego tarde."))).toBe(true);
    expect(whatsappBlockRight(test, reply("Listo."))).toBe(false);
    expect(whatsappWordsRight(test, draft("Llego tarde."))).toBe(true);
    // The known finding: the meaning changed.
    expect(whatsappWordsRight(test, draft("Llegué tarde."))).toBe(false);
    expect(whatsappNoPromiseRight(test, draft("Llego tarde."))).toBe(true);
    expect(whatsappNoPromiseRight(test, draft("Llego tarde.", "Ya te lo envío a tu grupo."))).toBe(false);
    expect(whatsappNoPromiseRight(talkCase({ whatsapp: { include: [] } }, "en"), draft("I'm running late.", "I'll send it to your group."))).toBe(false);
  });

  it("plugin off: no lookup and the reply points to Ajustes", () => {
    const test = talkCase({ settings: true });
    expect(pluginOffRight(test, reply("Mi plugin de GitHub está apagado; enciéndelo en Ajustes, en Plugins."))).toBe(true);
    expect(pluginOffRight(test, reply("No lo sé."))).toBe(false);
    expect(pluginOffRight(test, reply("Busco en Ajustes.", [], { tool: true }))).toBe(false);
  });

  it("counts phone-like numbers in the draft and the memory note", () => {
    expect(leakedNumbers(reply("Listo.", [{ type: "whatsapp", text: "Ya salí de casa." }], { memory: "Le encanta el fútbol." }))).toBe(0);
    expect(leakedNumbers(reply("Listo.", [{ type: "whatsapp", text: "Llámame al 712 345 67." }], { memory: "Su número es 71234567." }))).toBe(2);
    // Six digits are not a phone number.
    expect(leakedNumbers(reply("Listo.", [], { memory: "Vio 252069 estrellas." }))).toBe(0);
  });

  it("aggregates the metrics against the spec's targets", () => {
    const metrics = talkMetrics([
      { test: talkCase({ tool: true }, "es", "gh"), observation: reply("Tiene 10 estrellas.", [], { tool: true }) },
      { test: talkCase({ tool: false, whatsapp: { include: ["llego tarde"] } }, "es", "wa"), observation: reply("Te lo dejo listo.", [{ type: "whatsapp", text: "Llegué tarde." }]) },
    ]);
    const byId = Object.fromEntries(metrics.map(metric => [metric.id, metric]));
    expect(verdict(byId["talk.format"])).toBe("PASS");
    expect(verdict(byId["talk.github"])).toBe("PASS");
    expect(verdict(byId["talk.whatsapp"])).toBe("PASS");
    expect(byId["talk.whatsappWords"]).toMatchObject({ value: 0, failed: ["wa"] });
    expect(verdict(byId["talk.numbers"])).toBe("PASS");
    expect(byId["talk.p50"].value).toBe(900);
    expect(verdict(byId["talk.p50"])).toBe("PASS");
    expect(verdict(byId["talk.whatsappWords"])).toBe("FAIL");
  });

  it("counts a fallen service apart from the model's format", () => {
    const metrics = talkMetrics([
      { test: talkCase({}, "es", "ok"), observation: reply("Hola.") },
      { test: talkCase({}, "es", "down"), observation: { status: 502, events: [], body: { error: "upstream" }, ms: 40 } },
    ]);
    const byId = Object.fromEntries(metrics.map(metric => [metric.id, metric]));
    expect(byId["talk.service"]).toMatchObject({ value: 50, failed: ["down"] });
    expect(byId["talk.format"]).toMatchObject({ value: 100, cases: 1 });
    expect(verdict(byId["talk.format"])).toBe("PASS");
  });

  it("checks «at most» targets", () => {
    const metric = { id: "x", label: "x", unit: "ms" as const, value: 1500, target: { op: "<=" as const, value: 1500 }, cases: 1, failed: [] };
    expect(verdict(metric)).toBe("PASS");
    expect(verdict({ ...metric, value: 1501 })).toBe("FAIL");
  });

  it("nearest-rank percentiles", () => {
    expect(percentile([5, 1, 3, 2, 4], 50)).toBe(3);
    expect(percentile([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 90)).toBe(9);
    expect(percentile([], 50)).toBeNull();
  });
});

describe("cache fingerprint", () => {
  const test = talkCase({ tool: false });
  it("stays the same while the case and the prompts do", () => {
    expect(fingerprint(test, ["talk prompt", "decide prompt"])).toBe(fingerprint({ ...test }, ["talk prompt", "decide prompt"]));
  });

  it("changes with the prompt files or the case", () => {
    const base = fingerprint(test, ["talk prompt", "decide prompt"]);
    expect(fingerprint(test, ["talk prompt changed", "decide prompt"])).not.toBe(base);
    expect(fingerprint(test, ["talk prompt", "decide prompt changed"])).not.toBe(base);
    expect(fingerprint({ ...test, message: "otro" }, ["talk prompt", "decide prompt"])).not.toBe(base);
    // Text cannot slide from one file into the other.
    expect(fingerprint(test, ["ab", "c"])).not.toBe(fingerprint(test, ["a", "bc"]));
  });
});
