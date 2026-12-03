# JEVLING

**Tiny creature. Big decisions.**

JEVLING is a digital creature that watches cursor, touch, activity, absence, and user-provided context. Jev turns that compact world state into structured behavior instead of chat text.

## Rediseño y documentación

Home y Features fueron aceptadas para avanzar. `/features` presenta ocho escenas deterministas ES/EN, sin IA ni cambios en la sesión de Home. `/about` presenta el recorrido de Abdair Coca: Bob, TitiEdu, machine learning y JEV/visión futura, con partículas 2D y lectura lineal adaptada a móvil/movimiento reducido. `/abdair` es la presentación de su autor: retrato de partículas, intereses, proyectos y contacto. En Inicio, «quiero inscribirme» abre la inscripción UATF, que guarda cada registro en Supabase. También en Inicio, Jev te escucha en manos libres si lo nombras, te responde con voz, consulta GitHub (solo lectura) y te deja un mensaje listo para WhatsApp, y recuerda notas cortas en el navegador o, si inicias sesión con Google, en tu cuenta. Las entregas de About y UATF esperan revisión visual.

- [Spec de producto](.dev/spec.md), [plan por fases](.dev/plan.md) y [tarea/handoff activo](.dev/task.md).
- [Contrato de diseño y tokens](design.md).
- [Instrucciones para agentes](AGENTS.md).
- [Índice de arquitectura e interacción](docs/README.md).
- [Historia y creador de JEV](docs/jev-story.md).

## Run locally

Requires Node.js 20.19+, 22.12+, or 24+.

```bash
npm install
npm run dev
```

Vite reads the server variables from the root `.env` on the server only, then runs the real `api/*` handlers locally (`decide`, `talk`, `transcribe`, `speak`, `check-key` and `enroll`). Copy [`.env.example`](.env.example) to `.env`:

| Variable | Where | What for |
|---|---|---|
| `TYPESAFE_API_KEY`, `JEV_MODEL` | Server | Jev's decisions (`/api/decide`). Without the key, Jev uses his local instinct. |
| `GROQ_MODEL`, `GROQ_TOOL_MODEL` | Server, optional | The chat model and the one that writes replies built on GitHub data. |
| `GEMINI_TTS_MODEL`, `GEMINI_TTS_VOICE` | Server, optional | Jev's spoken voice (Gemini TTS, Puck by default). |
| `GITHUB_TOKEN` | Server, optional | Read-only token for the GitHub plugin; without it GitHub allows 60 lookups per hour for the whole server. |
| `SUPABASE_URL`, `SUPABASE_SECRET_KEY` | Server | UATF enrollments. |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` | Browser, public by design | Sign in with Google and Jev's notes in the visitor's account (RLS keeps each one to their own). Without them, notes stay in the browser and there is no sign-in. |
| `GROQ_API_KEY` | Development only | Read only by `npm run eval`. The app never uses it. |

Credentials are never exposed to the browser bundle; only the two `VITE_SUPABASE_*` values, which are public by design, reach it.

### Keys in Ajustes

Jev speaks and listens with the visitor's own keys, saved only in their browser and sent only in a request header; the server never stores or logs them.

1. Open **Ajustes** (the gear in the header). The **Claves** group comes first.
2. **Groq** (needed to speak and listen): follow «¿Cómo consigo mi clave?» to `console.groq.com/keys`, paste the `gsk_…` key and press **Guardar y probar**. The key is tested at once against Groq's model list, which spends no tokens.
3. **Google** (optional, Jev's voice): the same steps at `aistudio.google.com/apikey`. Without it, Jev speaks with his beeps. The free tier gives few voice phrases a day, and Google may use that text to improve its products.

Each key shows its state: Sin clave, Comprobando…, Activa, Rechazada, En su límite or «No pude comprobarla ahora». **The dot on the gear** turns on while the Groq key is missing or rejected, that is, while Jev cannot speak or listen; its name says why («Ajustes: falta la clave de Groq»). The Google key never turns it on. When Groq hits its rate limit, Home counts its pause down («Groq necesita una pausa · N s») and sends nothing until it ends.

### Supabase (UATF enrollments)

1. In the Supabase project, open **SQL Editor** and run [`supabase/migrations/20261026000000_enrollments.sql`](supabase/migrations/20261026000000_enrollments.sql). It creates `enrollments` with RLS and no policies, so browsers can neither read nor write it.
2. From **Project Settings › API Keys**, copy the project URL and a **secret** key (`sb_secret_…`) into `.env` as `SUPABASE_URL` and `SUPABASE_SECRET_KEY`. Never the publishable key, and never with a `VITE_` prefix.
3. Read the enrollments in **Table Editor › enrollments**. Without these variables, `/api/enroll` answers 503 and the form asks the visitor to try again.

Use `npm run dev` to try real API-backed interaction locally. `npm run preview` serves the production frontend only; the automated browser harness supplies its own local HTTP/SSE fixtures for API tests.

To use Vercel's local function runtime instead, link the project and run:

```bash
npx vercel dev
```

Never use a `VITE_` prefix for credentials. `TYPESAFE_API_KEY` must remain server-side. The app never reads a Groq or Google key from the environment: visitors enter their own in Ajustes. Only `npm run eval` reads `GROQ_API_KEY`.

### Evaluate the decision model and the LLM

```bash
npm run eval                    # both suites: 24 decisions and 20 replies, ES/EN
npm run eval -- decide          # or: talk
npm run eval -- --only github   # one group: reaction, answer, talk, morph, chat, github, whatsapp, off, memory
npm run eval -- --fresh         # measure again what the cache already holds
npm run eval -- --pace 30       # seconds between replies (20 by default); --decide-pace for decisions (2)
```

It loads the real `api/decide.ts` and `api/talk.ts` with Vite and scores each answer with rules that spend no tokens (no LLM judge, no CI). It needs `TYPESAFE_API_KEY` and `GROQ_API_KEY` in `.env`, never prints them and caches each case in `evals/.cache/`: a second run without changes calls no API. To respect Groq's free tier (about 8000 tokens a minute), replies go one every 20 s; a 429 waits its `Retry-After` and retries once, and a second one stops the run and keeps what was measured. The console shows each metric with its target, PASS/FAIL and the change since the last run; each run is saved in `evals/results/`.

Optional model pinning:

```text
JEV_MODEL=jev-latest
```

## Architecture

```text
Rive              = body
Pointer sensors   = perception
Jev               = instinct
Local personality = memory
```

Rive follow behavior stays local and immediate. Summarized behavior reaches `/api/decide` only after meaningful activity, with cooldown, deduplication, caching, and client rate limits. Network or configuration failures automatically use `fallbackBrain.ts`.

Press `D` outside the context input to open diagnostics and manually test supported reactions, yes/no, and talk animation states. Morph remains automatic and is not exposed as a control.

## Why Jev?

JEVLING separates behavior from generated conversation. Jev selects one validated action (reaction, visual yes/no, talk animation, or explicit morph) plus ambient intensity and attention intent through `choice`, `score`, and `noul`. Only a contextual talk action proceeds to server-side Groq streaming; other actions never request text.

## Checks

```bash
npm run typecheck
npm run typecheck:tests
npm run lint
npm test
npm run test:e2e
npm run build
```

`test:e2e` levanta el build con `vite preview` y ejecuta Playwright sin llamar a proveedores: la suite entera en Chromium de escritorio y, emulando un Pixel 7 (Chromium) y un iPhone 14 (WebKit), las rutas, la navegación, el movimiento reducido y el rendimiento de las partículas de Historia (`story-performance.spec.ts`: cuánto tarda cada fotograma y si aligera la densidad con la CPU 6× más lenta; WebKit lo omite). Es emulación, no un teléfono físico. Las suites e2e se corren solo a mano: `.github/workflows/ci.yml` repite lint, typecheck y Vitest en cada push a `main` y en cada PR, sin Playwright (tardaba de 14 a 30 min). `npx playwright install chromium webkit` prepara los navegadores en local.

`lint` ejecuta ESLint sin advertencias; `lint:ox` conserva el verificador previo. TypeScript strict está habilitado en los cuatro proyectos. Tailwind v4 consume `src/styles/tokens.css`; el Button de shadcn/ui, Motion y Zustand cubren controles, feedback y preferencias. Features carga XState de forma diferida; Features/About comparten GSAP/ScrollTrigger y un manager global Lenis, que Home no descarga inicialmente. Historial del rediseño en git (`.dev/task.md` se vació tras la aprobación de la fase 5); evidencia de [fase 1](.dev/evidence/phase-1/README.md), [fase 2](.dev/evidence/phase-2/README.md), [fase 3](.dev/evidence/phase-3/README.md), [fase 4 con comandos cortos](.dev/evidence/phase-4/README.md) y [fase 5: integración, accesibilidad, rendimiento y voz](.dev/evidence/phase-5/README.md). La voz de Jev y la música de Historia usan Web Audio sin dependencias nuevas.

## Deploy to Vercel

### API-backed deployment (current publication)

Published at **[jev-bot-sigma.vercel.app](https://jev-bot-sigma.vercel.app)** with a verified real remote decision. [Production checks and screenshot](.dev/evidence/decision-production/README.md).

1. Add `TYPESAFE_API_KEY` to the project's Production environment. `JEV_MODEL` defaults to `jev-latest`.
2. Generated speech needs no server key: each visitor adds a Groq key in Ajustes. `GROQ_MODEL` remains optional.
3. For UATF enrollments, add `SUPABASE_URL` and `SUPABASE_SECRET_KEY` to the Production environment as well. For sign-in with Google and notes in the visitor's account, add `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` (read at build time). `GITHUB_TOKEN`, `GEMINI_TTS_MODEL` and `GEMINI_TTS_VOICE` are optional. Never add `GROQ_API_KEY`.
4. Pushing to GitHub does not deploy (`git.deploymentEnabled` is off in `vercel.json`). Use the regular build (`npm run build`, output `dist`) and create a new deployment:

```bash
vercel deploy --prod
```

Vercel serves the six files of `api/` as functions (`decide`, `talk`, `transcribe`, `speak`, `check-key` and `enroll`; `api/_plugins/` is not published). `api/tsconfig.json` supplies NodeNext/Node types to the function compiler; server ESM imports use explicit `.js` extensions. The root tsconfig remains a project-reference entrypoint. Provider credentials stay server-side. The only database is Supabase, with two tables: `enrollments` and `memories`; no separate server is required.

### Frontend-only alternative (previous publication)

[Previous static deployment checks](.dev/evidence/deployment/README.md).

Home uses local reactions; Features and Story work without APIs. AI-generated speech and UATF enrollments are unavailable in this build: the form opens, but sending fails with its retry notice. No provider keys are needed.

```bash
vercel link --project jev-bot
npm run build:frontend
vercel deploy --prebuilt --prod
```

`build:frontend` selects Vite's `frontend` mode and generates `.vercel/output` with static files and direct-route support for `/features`, `/about` and `/abdair`. The prebuilt deployment uploads only that artifact, without `api/*` or serverless functions. Use `--prebuilt` only for that alternative. To activate APIs or use changed server environment variables, create a regular new deployment instead of trying to redeploy the prebuilt artifact.
