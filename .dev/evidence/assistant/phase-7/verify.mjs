// Phase 7 in a real browser: a simulated Groq 429 with Retry-After on /api/talk and /api/transcribe.
// Usage: node phase7.mjs <projectDir> <outDir> <wav>
import { createRequire } from "node:module";
import path from "node:path";

const [projectDir, outDir, wav] = process.argv.slice(2);
const require = createRequire(path.join(projectDir, "package.json"));
const { chromium } = require("playwright");
const BASE = "http://localhost:5179/";
const RETRY = 6;
const WHISPER_RETRY = 15;
const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok, detail }); console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function setup(browser, { viewport, colorScheme }) {
  const context = await browser.newContext({ viewport, colorScheme, permissions: ["microphone"] });
  await context.addInitScript(() => {
    localStorage.setItem("jevling.groqKey", JSON.stringify("gsk_" + "x".repeat(52)));
    localStorage.setItem("jevling.language", JSON.stringify("es"));
  });
  const counts = { talk: 0, decide: 0, transcribe: 0 };
  await context.route("**/api/check-key", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ status: "active" }) }));
  await context.route("**/api/talk", (route) => { counts.talk++; return route.fulfill({ status: 429, headers: { "Retry-After": String(RETRY) }, contentType: "application/json", body: JSON.stringify({ error: "Speech rate exceeded" }) }); });
  await context.route("**/api/decide", (route) => { counts.decide++; return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ unavailable: true }) }); });
  // Only the first sentence gets the 429; later ones are heard without «Jev» and dropped.
  await context.route("**/api/transcribe", (route) => { counts.transcribe++; return counts.transcribe === 1
    ? route.fulfill({ status: 429, headers: { "Retry-After": String(WHISPER_RETRY) }, contentType: "application/json", body: JSON.stringify({ error: "Transcription rate exceeded" }) })
    : route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ text: "Qué tal el día." }) }); });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(BASE);
  return { context, page, counts, errors };
}

const notice = (page) => page.locator(".brain-hud__notice").first();
const pausedSeconds = async (page) => {
  const text = (await notice(page).textContent().catch(() => "")) ?? "";
  const match = text.match(/Groq necesita una pausa · (\d+) s/);
  return match ? Number(match[1]) : null;
};

async function chatPause(browser, label, options) {
  const { context, page, counts, errors } = await setup(browser, options);
  const suggestion = page.getByRole("button", { name: /qué puedes hacer/i });
  await suggestion.waitFor({ timeout: 15000 });
  await suggestion.click();
  await page.waitForFunction(() => /Groq necesita una pausa · \d+ s/.test(document.querySelector(".brain-hud__notice")?.textContent ?? ""), null, { timeout: 8000 });
  const first = await pausedSeconds(page);
  check(`${label}: aviso con cuenta atrás tras el 429`, first !== null && first <= RETRY, `«${(await notice(page).textContent())?.trim()}»`);
  check(`${label}: el lector oye el texto de siempre, sin la cuenta`, (await notice(page).locator(".sr-only").textContent())?.includes("Groq llegó a su límite") ?? false);
  await page.screenshot({ path: path.join(outDir, `${label}-pausa.png`) });

  const input = page.locator("#creature-context");
  await input.fill("¿Qué hora es?");
  check(`${label}: el campo sigue editable`, (await input.inputValue()) === "¿Qué hora es?");
  const send = page.getByRole("button", { name: "Enviar a Jev" });
  check(`${label}: enviar desactivado`, await send.isDisabled());
  const before = { ...counts };
  await input.press("Enter");
  await sleep(600);
  check(`${label}: Enter no envía`, counts.talk === before.talk && counts.decide === before.decide && (await input.inputValue()) === "¿Qué hora es?", `talk ${counts.talk}, decide ${counts.decide}`);

  await sleep(1600);
  const later = await pausedSeconds(page);
  check(`${label}: la cuenta baja`, later !== null && first !== null && later < first, `${first} → ${later}`);

  // Settings › Plugins: the examples are off and show the same countdown.
  await page.locator(".settings-toggle").click();
  const dialog = page.getByRole("dialog");
  await dialog.waitFor();
  const label7 = dialog.locator(".settings__examples-label").first();
  await label7.waitFor({ timeout: 8000 });
  const labelText = (await label7.textContent())?.trim() ?? "";
  const exampleButtons = dialog.locator(".settings__examples button");
  const total = await exampleButtons.count();
  let disabled = 0;
  for (let i = 0; i < total; i++) if (await exampleButtons.nth(i).isDisabled()) disabled++;
  await label7.scrollIntoViewIfNeeded();
  await page.screenshot({ path: path.join(outDir, `${label}-ajustes.png`) });
  check(`${label}: ejemplos de Ajustes desactivados con la cuenta`, /Groq necesita una pausa · \d+ s/.test(labelText) && total > 0 && disabled === total, `«${labelText}», ${disabled}/${total} desactivados`);
  await page.keyboard.press("Escape");

  // End of the pause: the notice goes, sending comes back, the draft stays and nothing was sent by itself.
  await page.waitForFunction(() => !/Groq necesita una pausa/.test(document.querySelector(".brain-hud__notice")?.textContent ?? ""), null, { timeout: (RETRY + 3) * 1000 });
  await sleep(800);
  check(`${label}: al terminar, el aviso se va y enviar vuelve`, !(await send.isDisabled()) && (await input.inputValue()) === "¿Qué hora es?");
  check(`${label}: nada salió solo durante ni después de la pausa`, counts.talk === 1 && counts.decide === 0, `talk ${counts.talk}, decide ${counts.decide}`);
  await page.screenshot({ path: path.join(outDir, `${label}-fin.png`) });
  check(`${label}: sin errores de página`, errors.length === 0, errors.join(" | "));
  await context.close();
}

async function whisperPause(browser, label, options) {
  const { context, page, counts, errors } = await setup(browser, options);
  await page.getByRole("button", { name: "Manos libres" }).click();
  const line = page.locator(".whisper-wrap");
  // The fake microphone loops the sentence; the first one reaches /api/transcribe and gets the 429.
  await page.waitForFunction(() => /En pausa · \d+ s/.test(document.querySelector(".whisper-wrap")?.textContent ?? ""), null, { timeout: 30000 }).catch(() => {});
  const pauseSeenAt = Date.now();
  // Every value the line shows, timed inside the page so slow polling cannot skip any.
  await page.evaluate(() => {
    const log = (window.__pauseLog = []);
    const read = () => { const m = (document.querySelector(".whisper-wrap")?.textContent ?? "").match(/En pausa · (\d+) s/); const v = m ? Number(m[1]) : 0; if (log.at(-1)?.v !== v) log.push({ v, t: performance.now() }); };
    read(); new MutationObserver(read).observe(document.querySelector(".whisper-wrap"), { subtree: true, childList: true, characterData: true });
  });
  const text = (await line.textContent()) ?? "";
  const match = text.match(/En pausa · (\d+) s/);
  check(`${label}: manos libres muestra «En pausa · N s»`, Boolean(match), match ? match[0] : `transcribe ${counts.transcribe}`);
  if (!process.env.NO_SHOT) await page.screenshot({ path: path.join(outDir, `${label}-manos-libres.png`) });
  const during = counts.transcribe;
  // The sentence loops every ~7.8 s and the pause lasts 15 s: at least one whole sentence is heard inside it and must not reach Whisper.
  const started = pauseSeenAt;
  let maxDuring = during;
  const seen = new Set();
  while (/En pausa/.test((await line.textContent()) ?? "")) {
    maxDuring = Math.max(maxDuring, counts.transcribe);
    const m = ((await line.textContent()) ?? "").match(/En pausa · (\d+) s/); if (m) seen.add(Number(m[1]));
    if (Date.now() - started > (WHISPER_RETRY + 3) * 1000) break;
    await sleep(250);
  }
  const lasted = (Date.now() - started) / 1000;
  const log = await page.evaluate(() => window.__pauseLog);
  const values = log.map(e => e.v);
  const span = log.length > 1 ? (log.at(-1).t - log[0].t) / 1000 : 0;
  check(`${label}: en la página la cuenta baja de uno en uno hasta 0`, values.join(",") === Array.from({ length: values[0] + 1 }, (_, i) => values[0] - i).join(","), `${values.join(",")} en ${span.toFixed(1)} s`);
  check(`${label}: la pausa de Whisper cuenta y dura lo pedido`, lasted >= WHISPER_RETRY - 2 && seen.size >= 10, `${lasted.toFixed(1)} s, valores ${[...seen].sort((a, b) => b - a).join(",")}`);
  check(`${label}: nada llega a Whisper durante la pausa`, maxDuring === during && during === 1, `transcribe ${during} → ${maxDuring}`);
  const after = (await line.textContent()) ?? "";
  check(`${label}: al terminar vuelve a escuchar`, /Escuchando|Te oigo|Entendiendo/.test(after), after.replace(/\s+/g, " ").trim().slice(0, 80));
  await page.waitForFunction(() => true, null);
  const resumeBy = Date.now() + 12000;
  while (counts.transcribe === during && Date.now() < resumeBy) await sleep(250);
  check(`${label}: la frase siguiente vuelve a ir a Whisper`, counts.transcribe === during + 1, `transcribe ${counts.transcribe}`);
  check(`${label}: sin errores de página`, errors.length === 0, errors.join(" | "));
  await context.close();
}

const browser = await chromium.launch({ args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-audio-capture=${wav}`, "--autoplay-policy=no-user-gesture-required"] });
try {
  if (!process.env.ONLY_WHISPER) await chatPause(browser, "escritorio-claro", { viewport: { width: 1280, height: 800 }, colorScheme: "light" });
  if (!process.env.ONLY_WHISPER) await chatPause(browser, "movil-oscuro", { viewport: { width: 390, height: 844 }, colorScheme: "dark" });
  await whisperPause(browser, "whisper", { viewport: { width: 1280, height: 800 }, colorScheme: "light" });
} finally {
  await browser.close();
}
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} PASS`);
process.exit(failed ? 1 : 0);
