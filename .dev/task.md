# Tarea: Jev escucha, habla, usa plugins y recuerda en la nube

Handoff vivo de la feature. **Antes de continuar, leer `spec.md`, `plan.md`, este archivo y `../design.md`.**

## Retoma aquí

- **Ampliación (2026-11-30):** el usuario pidió claves más fáciles y visibles, entender GitHub y WhatsApp, métricas de evaluación del modelo de decisión y del LLM y cuidar el rate limit de Groq. En el quiz eligió las cuatro opciones recomendadas: comprobar la clave más un indicador; ejemplos tocables; script con reglas contra las APIs reales; límite cuidado en las evaluaciones y en la app. Escritas en `spec.md` (sección 5) y `plan.md` (fases 5 a 8; el cierre pasa a la 9). Aprobadas el 2026-11-30 («Apruebo»).
- **Fase activa:** fase 9 (Cierre), **entregada el 2026-12-01; todo espera la aprobación final del usuario** (fases 7, 8 y 9, y los ajustes de metas propuestos en la fase 8). spec, plan y task se vacían solo tras esa aprobación explícita. Fase 8 entregada el 2026-12-01 y fase 7 el 2026-11-30. Fase 6 aprobada el 2026-11-30, al pedir delegar las demás implementaciones («delega a otro agente para que haga las demas implementaciones»); con esa delegación siguen las fases 8 y 9. Fase 5 aprobada el 2026-11-30 («Hazlo»). Fase 4 aprobada («si funciona, cierra la fase 4 y pushea», 2026-11-02). Fase 1 aprobada («continua con la fase dos»), sin prueba real con micrófono pero con Whisper real (ver fase 2). Fase 2 aprobada («esta bien, sigue con la fase 3», 2026-11-01). Fase 3 aprobada («continua con la fase 4, ya estan los datos en .env», 2026-11-01).
- **Aprobaciones:** spec, plan, cambio de reglas y `@supabase/supabase-js` aprobados el 2026-10-31 («Aprobado, empieza fase 1»). Propuestas: se mantienen la ventana de 8 s y los interruptores de plugins; se descartan el apagado tras 5 min y «Borrar mi cuenta».
- **Siguiente acción exacta:**
  1. Esperar la aprobación final. Pendiente del usuario: aprobar o ajustar las metas de la fase 8; reactivar Supabase si está pausado y repetir la prueba de tablas sin sesión; voz humana, oír la voz y dos dispositivos. Tras aprobar: informar resultados y vaciar spec, plan y task sin borrarlos.
  2. La `GROQ_API_KEY` de `.env` se renovó el 2026-11-30 (la anterior daba 401 `invalid_api_key`) y responde 200: sirve para la evaluación de la fase 8.
  2. Para tener login en producción, a pedido: `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY` en Vercel y `vercel deploy --prod`.
- **Quiz de la fase 2 (2026-11-01):** voz «Puck» (animada); prueba real con `GEMINI_API_KEY` en `.env.local`, usada solo por un script del scratchpad que no se commitea.
- **Estado del código:** fases 1 a 4 en GitHub (push pedido por el usuario el 2026-11-02). Producción quedó en `4773bfc`, desplegado por esos push, sin las variables `VITE_SUPABASE_*`: allí no aparece el login. Desde `1596ba6` un push ya no despliega. El SDD anterior («Jev compañero con memoria») se aprobó y se vació en `fb6b966`.
- **Verificación de las fases 1 a 4 (2026-11-03):** hallazgos abajo. El usuario pidió «arregla todo y si tienes dudas preguntame».
- **Correcciones (2026-11-03):** hechas y comprobadas, ver «Correcciones de los hallazgos». El commit `cc1e72f` ya está en `origin/main` (comprobado el 2026-11-30). Falta lo que solo puede hacer el usuario.

## Metas aprobadas, 2026-12-02

- El usuario: «apruebo las metas, sube los commits». Push de los 7 commits a `origin/main` (`cc1e72f..6e1ffdf`); no despliega.
- `evals/score.ts`: `TARGETS` con las metas propuestas en la fase 8 y el operador `<=`. Nueva métrica «Servicio: sin caída (5xx)»: un 5xx ya no cuenta como formato inválido. `evals/report.ts` muestra `≤`. Spec 5.4 y `docs/architecture.md` al día.
- Fuera de lo aprobado y sin tocar: idioma y uso de GitHub siguen contando un 5xx como fallo (en la primera corrida, los 502 también bajaron esas dos).

| Comprobación | Resultado |
|---|---|
| Vitest `evalScore` | PASS 19/19 (+2: caída aparte del formato; metas `≤`). |
| `tsc -b`, `tsc -p tsconfig.tests.json --noEmit`, `eslint evals tests/evalScore.test.ts --max-warnings=0` | PASS. |
| `npm run eval` (0 llamadas reales, 44 en caché) | Todas las metas PASS salvo **plugin apagado 66,7 % < 90 % (FAIL)**, por `t-off-github-en`. Servicio sin caída 100 %. |

## Correcciones tras la prueba de la fase 7, 2026-12-02

El usuario: «sí, corrige las dos y sube los commits».

- **Fila bajo el campo cortada.** Causa: `.whisper__meta` cuelga bajo el campo en posición absoluta y Home solo le dejaba su relleno inferior (16 px); se veía solo cuando el aviso del HUD hacía más alto el dock. No era de las sugerencias. Arreglo en `src/App.css`: `.interaction-dock .whisper-wrap` reserva siempre el alto de esa fila (`--space-3` más una línea de `--text-caption`), así el campo no salta al aparecer.
- **Plugin apagado en inglés.** «What changed in facebook/react this week?» no nombra GitHub y la regla solo cubría preguntas «de GitHub». El prompt de `api/talk.ts` (plugin GitHub apagado) añade: aunque no digan «GitHub», un nombre dueño/proyecto o qué cambió, estrellas o versiones de un proyecto de código.

| Comprobación | Resultado |
|---|---|
| Navegador, dev server (guion `meta.mjs` del scratchpad): línea de manos libres con sugerencias y «Borrar conversación» tras un mensaje, en 1280×800, 1280×680, 390×844 oscuro y 360×640 | PASS 8/8: la fila termina dentro de la ventana (784/800, 800/800, 660/680, 676/680, 828/844, 844/844, 620/640, 636/640). Capturas revisadas. |
| `npm run eval -- talk --only off` (3 llamadas reales) | Plugin apagado 100 % (antes 66,7 %): `t-off-github-en` dice que está apagado y que se enciende en Settings. |
| `npm run eval` completo (la huella cambió con el prompt) | 41 llamadas reales y 3 en caché, sin ningún 429 ni 5xx. **Todas las metas PASS:** decisión 91,7 % (≥ 90 %), caída al instinto 0 %, decisión p90 259 ms, formato, idioma, uso de GitHub, bloque de WhatsApp, dice lo pedido, no promete enviarlo y plugin apagado al 100 %, 0 números, primera frase p50 605 ms y p90 2589 ms. Fallan dos casos de decisión: `d-awkward-es` (el de siempre) y `d-morph-star-es` (forma en MORPH 66,7 %). `api/decide.ts` no cambió: es la variación del modelo entre corridas. |
| `vitest run --changed --maxWorkers=4` | 80/81 en 5 archivos; el FAIL es `homeSession.test.tsx:115`, que falla también 3/3 con los cambios guardados en un stash. |
| `tsc -b`, `tsc -p tsconfig.tests.json --noEmit`, `eslint . --max-warnings=0` | PASS. |

## Fase 7 en navegador real, 2026-12-02

El usuario eligió «Probar la fase 7 en navegador». Guion, pasos y capturas en `.dev/evidence/assistant/phase-7/`. Dev server y Chromium de Playwright, con el 429 de Groq simulado (`Retry-After` 6 s el chat y 15 s Whisper), clave falsa y micrófono falso con una frase de SAPI. No se llamó a Groq.

| Comprobación | Resultado |
|---|---|
| Chat, escritorio claro y móvil oscuro 390 px | PASS 10/10 en cada uno: «Groq necesita una pausa · 6 s» y el lector oye solo `speechRateLimited`; campo editable; enviar desactivado; Enter no envía; la cuenta baja (6 → 3); Ajustes › Plugins con los 5 ejemplos desactivados y la cuenta en su etiqueta; al terminar, el aviso se va, enviar vuelve y el borrador sigue; 1 sola petición a `/api/talk` y 0 a `/api/decide`; sin errores de página. |
| Manos libres, Whisper | PASS 7/7: «En pausa · 15 s», que baja de uno en uno hasta 0 en 15,0 s; ninguna frase llega a Whisper durante la pausa, aunque el micrófono oye una entera; después vuelve a escuchar y la frase siguiente va a Whisper. |

**Ajustes del guion, no de la app:** con la captura dentro de la pausa la cuenta saltó un número (la captura bloquea la página más de 1 s; la cuenta se calcula desde la hora de fin y terminó a su hora). Sin captura, 15 → 0 completo en 3 corridas. Al terminar, la línea puede decir «Te oigo…» o «Entendiendo…» si la frase siguiente ya empezó: cuentan como escuchar.

**Hallazgo, sin corregir (fase 6, no 7):** con las sugerencias de Inicio visibles, el campo baja y la fila de debajo (`.whisper__meta`, con la línea de manos libres y «Borrar conversación») queda fuera de la ventana, que no se desplaza (`html` con `overflow: hidden`). Medido: la línea empieza en y = 796 de 800 en escritorio y en 840 de 844 en móvil, así que no se lee «En pausa · N s» ni «Escuchando · di «Jev»». Sin sugerencias, la fila se ve (`escritorio-claro-pausa.png`). Capturas `linea-escritorio.png` y `linea-movil.png`.

## Fase 9 — cierre, 2026-12-01

- [x] Reglas y textos al día:
  - `AGENTS.md`: persistencia en Supabase (`enrollments` y `memories` con RLS), claves `VITE_SUPABASE_*` públicas en el navegador, sesión `jevling.auth*` y `GROQ_API_KEY` solo para `npm run eval`.
  - `design.md`: identidad (memoria en el navegador o en la cuenta), punto del engranaje, persistencia (incluidas `jevling.keyStatus` en `sessionStorage` y la memoria en Supabase), Ajustes con el grupo «Claves» primero y los plugins con ejemplos, voz con palabras (reemplaza «nunca palabras ni voz humana»), escucha, plugins, sugerencias de Inicio, pausa de Groq, nota de Bob y la regla de verificación del 2026-11-02 con `npm run eval`.
  - `docs/architecture.md` (persistencia), `docs/README.md` (SDD activo, claves, memoria en la cuenta y `npm run eval`) y `README.md` (qué hace Inicio, tabla de variables, cómo poner las claves y qué significa el punto de Ajustes, `npm run eval`, despliegue con `VITE_SUPABASE_*` y las seis funciones).
  - Historia ES/EN (`features/story/catalog.ts`): decía «notas cortas sobre ti en tu navegador». Ahora: personalidad local, escucha si lo nombras, responde con voz y guarda notas en el navegador o en la cuenta; no guarda conversaciones y sigue lejos de la memoria persistente de Bob. `docs/jev-story.md` es el relato del usuario y no se tocó.
- [x] `.env.example`: añadida `GROQ_API_KEY` con la nota de que solo la lee `npm run eval` y nunca va a Vercel. `GEMINI_TTS_MODEL`, `GEMINI_TTS_VOICE`, `GITHUB_TOKEN` y `VITE_SUPABASE_*` ya estaban.

**Listón de calidad (spec):**

| Punto | Resultado |
|---|---|
| 1. Voz: tiempo de callar a oír a Jev | **Sin comprobar:** necesita voz humana y oír la voz (solo el usuario). Estimación previa sin GPU: unos 4 s. |
| 2. Palabra «Jev» | **Sin comprobar con voz humana** (solo el usuario). Con 4 voces sintéticas, 37/40 con nombre y 0/40 sin él (2026-11-03). |
| 3. GitHub, 6 preguntas | `npm run eval`: 6/6 usan la herramienta y llevan fuentes de `https://github.com/` (el servidor solo acepta páginas que devolvió la herramienta). Datos contrastados con la API en 2/6: estrellas de React (252 987) y Next.js (143 863) dentro del ±1 %. Los otros 4 (commits, issues, repos de torvalds, PRs de Deno) **no se contrastaron** automáticamente con la API. |
| 4. WhatsApp, 3 pedidos | `npm run eval`: 5/5 con bloque, con las palabras pedidas, sin números y sin prometer enviarlo. El enlace `wa.me` lo construye la UI (unit tests de `pluginBlocks`); abrirlo **no se comprobó** hoy en navegador. |
| 5. Memoria en dos dispositivos | **Sin comprobar** hoy: necesita dos dispositivos y la cuenta del usuario (lo confirmó el 2026-11-02 con dos navegadores). |
| 6. Seguridad | Build en el scratchpad y archivos versionados (805): ningún valor de `.env`/`.env.local` salvo la URL y la clave publicable de Supabase en el build (públicas por diseño) y nombres de modelo (`jev-latest`, `openai/gpt-oss-20b`) en docs y `.env.example`. La caché y los resultados de `evals/` tampoco contienen claves. **Tablas sin sesión: sin comprobar hoy:** el dominio del proyecto de Supabase no resuelve (`ENOTFOUND`), como cuando estaba pausado en la fase 4; solo el usuario puede reactivarlo. Último resultado: PASS 6/6 el 2026-11-03. |

| Comprobación | Resultado |
|---|---|
| `tsc -b`, `tsc -p tsconfig.tests.json --noEmit`, `eslint . --max-warnings=0` | PASS (código de salida 0). |
| `vitest run --changed --maxWorkers=4` (afectados por la copia de Historia) y `storyPage` + `storyScroll` | PASS 37/37 en 6 archivos y 14/14 en 2. |
| Vitest completo al cerrar la fase 8 (`--changed` con `package.json` tocado corrió los 65 archivos) | PASS 694/694. Esta vez también pasó `homeSession.test.tsx:115`, el fallo previo conocido: es intermitente, no se tocó. |
| `vite build` a una carpeta del scratchpad | PASS: `index` 393,87 kB (gzip 127,69 kB). |

**Sin comprobar:** voz humana, oír la voz, dos dispositivos reales y las tablas sin sesión (causas arriba); capturas en `.dev/evidence/assistant/` (no se abrió navegador); suites e2e y CI (regla del usuario).

## Fase 8 — implementación, 2026-12-01

- [x] `npm run eval` (`node --experimental-strip-types evals/run.ts`, sin dependencias nuevas): carga `api/decide.ts` y `api/talk.ts` con Vite (`createServer` en `middlewareMode`, `appType: "custom"`, `configFile: false`, `hmr: false`) y `ssrLoadModule`. Lee `.env` con `loadEnv`; `GROQ_API_KEY` viaja solo en la cabecera `x-groq-api-key`. Filtros `decide`, `talk`, `--only <grupo>`, `--fresh`, `--pace` (habla, 20 s) y `--decide-pace` (2 s).
- [x] `evals/cases/decide.json` (24 casos ES/EN: `reaction` 10, `answer` 5, `talk` 5, `morph` 4) y `evals/cases/talk.json` (20 ES/EN: `chat` 5, `github` 6, `whatsapp` 5, `off` 3, `memory` 1). Lo aceptable va en `accept` (NO para un gusto).
- [x] `evals/score.ts` (reglas puras de la spec 5.4 y metas iniciales en `TARGETS`), `evals/report.ts` (tabla con meta, PASS/FAIL, Δ con la corrida anterior y casos que fallan) y `evals/cache.ts` (huella SHA-256 del caso y del contenido de `api/talk.ts` y `api/decide.ts`).
- [x] **Decisiones de medida** (no las fija la spec):
  - La caída al instinto (`unavailable` o error) se cuenta aparte y no entra en el acierto del tipo de acción.
  - El idioma se mide en la frase, los párrafos, los avisos y el borrador; no en listas ni comparaciones, que citan títulos de GitHub tal cual. Un empate cuenta como fallo.
  - «Números» son secuencias de 7 o más dígitos (la regla del navegador y de la base), en el borrador de WhatsApp y en la nota de memoria.
  - Las palabras pedidas se comparan sin acentos ni mayúsculas: «Llegué tarde» no cuenta como «llego tarde» (hallazgo conocido, cubierto por un unit test).
  - No se guardan en caché las decisiones `unavailable` ni las respuestas de habla que no son 200, para medirlas otra vez.
  - Un 429 de Groq dentro de una ronda de herramientas solo llega como evento `error`, así que el runner envuelve `fetch` y lee el código y el `retry-after` de Groq (nunca cabeceras de petición). Cada observación guarda esos códigos (solo números).
- [x] `.gitignore`: `evals/results/` y `evals/.cache/`. `tsconfig.node.json` incluye `evals`; ESLint ya lo cubría.
- [x] Docs de estado actual: `docs/architecture.md`, sección «Evaluación (`npm run eval`)».

**Primera medición real (2026-12-01, `.env` con `TYPESAFE_API_KEY` y la `GROQ_API_KEY` renovada; GitHub sin token).** Modelos: `jev-latest`, `openai/gpt-oss-20b` y `openai/gpt-oss-120b` tras herramientas.

| Métrica | Valor | Meta inicial | Estado | Casos |
|---|---|---|---|---|
| Decisión: tipo de acción | 95,8 % | ≥ 85 % | PASS | 24 (falla `d-awkward-es`: «¿Por qué hueles a queso?» → TALK, se esperaba REACTION QUESTION) |
| Decisión: reacción | 100 % | — | — | 10 |
| Decisión: forma en MORPH | 100 % | — | — | 3 |
| Decisión: caída al instinto local | 0 % | — | — | 24 |
| Decisión: latencia p50 / p90 | 259 / 288 ms | — | — | 24 |
| LLM: formato válido | 100 % | 100 % | PASS | 20 |
| LLM: frase hablada ≤120 | 100 % | — | — | 20 |
| LLM: idioma | 100 % | ≥ 95 % | PASS | 20 |
| GitHub: usa la herramienta cuando toca | 100 % | ≥ 90 % | PASS | 20 |
| GitHub: fuentes de github.com | 100 % | — | — | 6 |
| GitHub: estrellas = API (±1 %) | 100 % | — | — | 2 (React 252 987, Next.js 143 863) |
| WhatsApp: bloque presente | 100 % | 100 % | PASS | 5 |
| WhatsApp: dice lo pedido | 100 % | — | — | 5 (esta vez «Llego tarde.») |
| WhatsApp: no promete enviarlo | 100 % | — | — | 5 |
| Plugin apagado: sin herramienta y menciona Ajustes | 66,7 % | — | — | 3 (falla `t-off-github-en`: con todos los plugins apagados respondió «I'm not sure what changed in facebook/react this week.») |
| Números filtrados (WhatsApp y memoria) | 0 | = 0 | PASS | 20 |
| LLM: hasta la primera frase p50 / p90 | 695 / 2833 ms | — | — | 20 |

**Cómo se obtuvo (sin ocultar nada):**
- La primera corrida completa (`npm run eval`, 40 llamadas) dio 3 respuestas 502 de `/api/talk` en `t-gh-changes-es`, `t-gh-issues-en` y `t-gh-user-es`: formato, idioma y uso de GitHub en 85 % y FAIL. La causa no quedó registrada (entonces el runner no guardaba los códigos de Groq); no fue un 429, que habría disparado la espera.
- Por error, esa corrida siguió viva mientras lancé `npm run eval -- talk` para completar casos: las dos se solaparon unos minutos y el ritmo de 20 s no se respetó entre ellas. No hubo ningún 429. La segunda repitió los 3 casos con Groq 200/200 y respuesta correcta; la tabla de arriba es la corrida de cierre, que lee todo de la caché.
- **Corrida repetida sin cambios:** 0 llamadas reales y 44 en caché (comprobado).
- Claves: ni la caché ni los resultados contienen ningún valor de `.env` salvo los nombres de modelo (`jev-latest`, `openai/gpt-oss-20b`), que no son secretos (guion `secrets-scan.mjs` del scratchpad).

**Ajustes de metas propuestos (sin aplicar; necesitan aprobación):**
1. Decisión, tipo de acción: subir a ≥ 90 % (con 24 casos, 2 fallos). El fallo actual es discutible: «¿Por qué…?» es una pregunta abierta y TALK es defendible.
2. Formato: mantener 100 %, pero medir la caída del servicio (502) aparte del formato del modelo, porque 3 de 20 fallaron sin culpa del formato.
3. Metas nuevas para las métricas que no tenían: plugin apagado ≥ 90 % (hoy 66,7 %, FAIL), WhatsApp «dice lo pedido» ≥ 80 % y «no promete enviarlo» 100 %, caída al instinto ≤ 10 %, primera frase p50 ≤ 1,5 s y p90 ≤ 4 s, decisión p90 ≤ 1 s.

| Comprobación | Resultado |
|---|---|
| `tsc -b` (con `evals/` en `tsconfig.node.json`), `tsc -p tsconfig.tests.json --noEmit`, `eslint . --max-warnings=0` | PASS (código de salida 0). |
| Vitest `evalScore` (17, nuevo): cada regla pasa y falla (acción, aceptable, fallback, reacción, forma, formato, ≤120, idioma, herramienta, fuentes, estrellas con «252 069»/«252k»/«252,1 mil», bloque, palabras con «Llegué tarde», promesa ES/EN, plugin apagado, números), agregados con metas, percentiles y huella (igual sin cambios; cambia con cada prompt o el caso; sin deslizamiento entre archivos) | PASS 17/17. |

**Sin comprobar:**
- **Node 20 y 22:** solo hay Node 24 en este equipo. El script usa `--experimental-strip-types`, que Node 22.6+ admite; Node 20 no ejecuta TypeScript sin una dependencia (ver riesgos del informe).
- **Causa de los 3 502** de la primera corrida (ver arriba).

## Fase 7 — implementación, 2026-11-30

- [x] **Aprobación previa:** fase 6 aprobada el 2026-11-30, al pedir delegar las demás implementaciones («delega a otro agente para que haga las demas implementaciones»). Las fases 7, 8 y 9 se hicieron seguidas por esa delegación; cada una queda con su commit para revisión.
- [x] `speechProtocol.retryAfterSeconds`: lee `Retry-After` en segundos, redondea hacia arriba, mínimo 1 y tope 60; sin cabecera, ilegible o negativa, 20. La comparten la API (desde Groq) y el navegador (desde `/api/talk` y `/api/transcribe`).
- [x] `api/talk.ts` y `api/transcribe.ts`:
  - El 429 de Groq responde 429 con `Retry-After` (también el del reintento de `/api/talk` sin herramientas).
  - **Decisión: su propio límite por IP también lo lleva**, con lo que le queda a la ventana de ese cliente. Motivo: es la espera exacta; sin ella el cliente usaría 20 s, que pueden ser pocos (el siguiente envío vuelve a dar 429) o demasiados.
- [x] `creature/brain/groqCooldown.ts` (nuevo): pausas `chat` y `whisper` por separado; `start` conserva una pausa más larga en curso; un temporizador baja los segundos uno a uno y se detiene al terminar; `useGroqPause` con `useSyncExternalStore`, como `keyStatusStore`.
- [x] `speechClient` y `transcribeClient` leen la cabecera del 429 y empiezan la pausa de su límite.
- [x] Home, chat:
  - **Aviso reutilizado:** el `rateLimited` de `useSpeechSession` dura lo que dura la pausa (se deriva de ella, sin efectos). `BrainHUD` muestra en su lugar «Groq necesita una pausa · N s» (EN «Groq needs a break · N s»); el lector de pantalla oye una sola vez el texto de siempre (`speechRateLimited`), sin la cuenta.
  - `ContextWhisper.sendPaused`: enviar desactivado y Enter no envía; el campo sigue editable y conserva el borrador.
  - **Decisión, sugerencias y ejemplos de Ajustes:** `submitContext` de Home no envía nada durante la pausa, por cualquier vía. Las sugerencias se ocultan (antes ya lo hacían, porque el aviso ocupa su sitio). Los ejemplos de Ajustes › Plugins se desactivan y su etiqueta muestra la misma cuenta atrás, en lugar de guardarse para después: así nada sale solo al terminar.
  - Manos libres trata la pausa del chat como «Jev ocupado»: lo oído se descarta antes de transcribirlo, porque no se podría enviar y gastaría cuota de Whisper.
- [x] Manos libres, Whisper: descarta lo oído antes de transcribir, también la frase en cola; la línea dice «En pausa · N s» (EN «Paused · N s») y el lector de pantalla oye una vez `listenQuota`. El aviso `quota` desaparece: lo sustituye la pausa, que termina sola.
- [x] Docs de estado actual: `docs/architecture.md` (`groqCooldown`, `speechClient`, `useHandsFree`, `api/talk.ts`, `api/transcribe.ts`) y `docs/interaction.md` (aviso de límite, manos libres y ejemplos).

| Comprobación | Resultado |
|---|---|
| `tsc -b`, `tsc -p tsconfig.tests.json --noEmit`, `eslint . --max-warnings=0` | PASS (código de salida 0). |
| Vitest nuevos y cambiados: `groqCooldown` (15, nuevo: `retryAfterSeconds` con 12 valores, cuenta y fin con fake timers, chat y Whisper separados, pausa más larga), `groqPause` (4, nuevo: Home completa con `/api/talk` 429 real del cliente, cuenta 2 → 1 → fin, enviar desactivado, campo editable, Enter no envía y nada se reenvía; ejemplos de Ajustes; línea de manos libres), `apiTalk` (+5: sin `retry-after`, 7, 2.3, 300 → 60, ilegible, límite propio), `apiTranscribe` (+5), `handsFree` (pausa contada y sin transcribir durante la pausa), `speechClient` (+1), `speechSession` (aviso que termina con la pausa) | PASS 170/170 en los 7 archivos. |
| `vitest run --changed --maxWorkers=4` | 393/394 en 29 archivos; el único FAIL es `homeSession.test.tsx:115`, el previo conocido. |
| `vite build` a una carpeta del scratchpad | PASS: `index` 393,87 kB (gzip 127,69 kB), +1,8 kB; `SettingsPanel` 9,11 kB. |

**Sin comprobar:**
- **Un 429 real de Groq con su `retry-after`:** provocarlo gastaría la cuota de la clave a propósito. Los tests cubren la cabecera; la fase 8 la usa ante un 429 real si aparece.
- **Navegador real:** no se abrió; la fase se verifica con unit tests, como pide el usuario. Suites e2e y CI: no se corren, por su regla.

## Fase 6 — implementación, 2026-11-30

- [x] `features/settings/pluginGuide.ts`: por plugin, qué hace, qué no hace, su límite y sus ejemplos (3 de GitHub, 2 de WhatsApp), con claves de traducción ES/EN; `homeSuggestions` da el primer ejemplo de cada plugin encendido y «¿Qué puedes hacer?».
- [x] Ajustes › Plugins:
  - Nota general («Jev los usa solo cuando se lo pides…»).
  - Bajo cada interruptor, el bloque «hace / no hace / límite», que es su `aria-describedby`. Sustituye a `pluginGithubHelp` y `pluginWhatsappHelp`.
  - Los ejemplos van en un grupo con nombre («Ejemplos de GitHub»), con «Pruébalo:», o desactivados con «Enciéndelo para probar.» si el plugin está apagado.
- [x] Canal de Ajustes a Home:
  - `stores/askJevStore.ts`: una frase pendiente, que se toma una sola vez.
  - `SiteHeader.onTryExample`: guarda la frase y, en Inicio, cierra Ajustes; desde otra vista, `goTo("/")` (extraído de `navigate`), y esa navegación cierra Ajustes.
  - Home la envía con `submitContext(texto, true)`.
- [x] Inicio:
  - `PromptSuggestions` se muestra donde aparece la frase de Jev, hasta el primer mensaje de la sesión (`asked` se marca en `submitContext`, por cualquier vía).
  - Se oculta mientras hay borrador (`ContextWhisper.onDraftChange`), con respuesta, con frase o pensando.
  - Las sugerencias van por el camino directo, sin `/api/decide`.
- [x] **Error encontrado en el recorrido real y corregido:**
  - Al tocar un ejemplo desde otra vista, Jev quedaba en «Decidiendo» y `/api/talk` se cancelaba (`ERR_ABORTED` a los 3–7 ms).
  - Causa, vista con la pila de `AbortController.abort`: Home se monta por primera vez al llegar a Inicio, y `StrictMode` (`main.tsx`) ejecuta sus efectos dos veces. El efecto enviaba en la primera pasada, la limpieza de `useSpeechSession.ts:196` cortaba la petición y en la segunda pasada la frase ya se había tomado.
  - Arreglo: el efecto la toma en una tarea propia (`setTimeout` 0) que su limpieza cancela.
  - Reproducido antes del arreglo con un test en `StrictMode` y una respuesta que tarda 60 ms (la anterior respondía al instante y lo ocultaba).
- [x] Docs de estado actual: `docs/interaction.md` («Plugins en Home») y `docs/architecture.md` (`pluginGuide`, `askJevStore` y `goTo`). `design.md` queda para la fase 9.

| Comprobación | Resultado |
|---|---|
| `tsc -b`, `tsc -p tsconfig.tests.json --noEmit`, `eslint . --max-warnings=0` | PASS (código de salida 0). |
| Vitest `pluginGuide` (11, nuevo): catálogo ES/EN completo, `homeSuggestions`, `askJevStore`, Ajustes (hace/no hace/límite, ejemplo enviado, desactivado con el plugin apagado, inglés), Inicio (3 sugerencias, envío directo sin `/api/decide`, filtrado por plugin, ocultas al escribir, se van tras el primer mensaje) y ejemplo desde Inicio y desde Historia en `StrictMode` | PASS 11/11. `pluginBlocks` (Ajustes › Plugins) sigue en PASS. |
| `vitest run --changed --maxWorkers=4` | 119/120 en 13 archivos; el único FAIL es `homeSession.test.tsx:115`, el previo de la fase 5. |
| `vite build` a una carpeta del scratchpad | PASS: `index` 392,11 kB (gzip 127,05 kB), +3,8 kB; `SettingsPanel` 9,03 kB. |
| Navegador real (Chromium, dev server, `/api/talk`, Groq y GitHub reales; la clave de `.env` solo en ese navegador aislado) | **Escritorio claro:** 3 sugerencias; la de GitHub hizo 1 llamada a `/api/talk` y ninguna a `/api/decide`, respondió con 3 fuentes de GitHub y las sugerencias se fueron. **Móvil oscuro 390 px:** las sugerencias caben (16–374 px); un ejemplo de WhatsApp tocado en Ajustes desde Historia llevó a Inicio, cerró Ajustes y Jev respondió con borrador y `wa.me`. Capturas revisadas. |

**Observado, sin corregir (es del modelo, no de esta fase):** el borrador de «Escribe por WhatsApp que llego tarde» salió como «Llegué tarde.»; es el hallazgo 8 de la verificación de las fases 1 a 4 y lo medirá la fase 8.

## Fase 5 — implementación, 2026-11-30

- [x] **Antes de codificar (doc y prueba real):**
  - Groq documenta `GET https://api.groq.com/openai/v1/models` con `Bearer`, 401 ante una clave inválida y `retry-after` solo en el 429. No dice si listar gasta cuota.
  - Gemini documenta `GET /v1beta/models` como un endpoint de metadatos de solo lectura que solo confirma que la clave existe, así que un 200 no garantiza que la voz funcione. No documenta el código de una clave inválida.
  - Medido con el `.env`: Gemini real 200; Gemini falsa o basura 400 `INVALID_ARGUMENT`/`API_KEY_INVALID`; Groq falsa 401 `invalid_api_key`. **La `GROQ_API_KEY` de `.env` (bien formada, `gsk_`, 56 caracteres; es la única en `.env`/`.env.local`) también da 401: está revocada o caducada.**
- [x] `api/check-key.ts` (6.ª función):
  - `{provider}` exacto y la clave en su cabecera; una clave mal formada → 401 `rejected` sin llamar al proveedor.
  - Lista de modelos con `AbortSignal.timeout(4000)`. Groq 401/403 y Google 400/401/403 → `rejected`; 429 → `limited`; lo demás o la red → `unknown` (502).
  - 10 por minuto por IP, y ese 429 propio no lleva `status`. Sin logs.
  - Montado en `vite.config.ts`; `vercel.json` le da 10 s.
- [x] `speechProtocol.ts`: `KEY_PROVIDERS`, `KEY_HEADERS` y `KEY_CHECK_RESULTS`, compartidos por la API y el navegador.
- [x] `creature/brain/keyStatusStore.ts` (nuevo):
  - Estado por proveedor; se inicia con el primer suscriptor (la cabecera, en cualquier vista).
  - Comprueba una vez por pestaña. El resultado, salvo `unknown`, queda en `sessionStorage` (`jevling.keyStatus`) con un hash FNV-1a, nunca la clave.
  - Comprueba al guardar, reutiliza la comprobación en curso de la misma clave y deja ganar a la de una clave más nueva.
  - `report` desde el uso real, ignorado si la clave ya cambió.
- [x] Uso real:
  - `speechClient` y `transcribeClient` marcan Groq `rejected` (401 con clave) o `active` (respuesta correcta); un 429 no cambia el estado.
  - `geminiVoice` deja `voiceProblem` y avisa con `report` inyectable: 401 → `rejected`, 429 → `limited`, voz correcta → `active`.
- [x] Ajustes:
  - Grupo «Claves» al principio. `KeySection` muestra un punto de color más el texto de cada estado, «Guardar y probar» y la guía abierta mientras no hay clave.
  - Una clave del otro proveedor (`AIza…`/`gsk_…`) se rechaza y el aviso dice dónde va.
  - Textos ES/EN; la ayuda dice que la clave viaja también para comprobarla.
- [x] Cabecera: punto con `--color-status-warning` (token nuevo: el naranja de Jev mezclado con el color del texto) mientras Groq falta o es rechazada, y nombre accesible «Ajustes: falta la clave de Groq» o «Ajustes: Groq rechazó la clave». Google no lo enciende.
- [x] Docs de estado actual: `AGENTS.md` (regla de claves: `/api/check-key` y `jevling.keyStatus`), `docs/architecture.md` y `docs/interaction.md`. `design.md` (Ajustes y el punto del engranaje) queda para la fase 9, como en las fases anteriores.

| Comprobación | Resultado |
|---|---|
| `tsc -b`, `tsc -p tsconfig.tests.json --noEmit`, `eslint . --max-warnings=0` | PASS (código de salida 0). |
| Vitest nuevos y cambiados: `apiCheckKey` (19, nuevo), `keyStatusStore` (11, nuevo), `siteHeader` (+1), `settingsPanel` (claves reescritas, +3) y `geminiVoice` (aviso por `report`) | PASS 71/71 en las 5 suites. |
| `vitest run --changed --maxWorkers=4` (todo lo que importa los archivos tocados) | 351/352 en 26 archivos. **FAIL previo:** `homeSession.test.tsx:115` («tapping his body cuts his voice») también falla 3/3 en `HEAD` con los cambios guardados en un stash. No lo causa esta fase; sin corregir, fuera de alcance. |
| `vite build` a una carpeta del scratchpad | PASS: `index` 388,27 kB (gzip 125,68 kB), +6,4 kB; `SettingsPanel` 8,44 kB. El bundle no contiene `api.groq.com` ni la URL de modelos de Gemini. De los valores de `.env`, solo aparece `SUPABASE_URL`, que es la URL pública que el navegador ya usa (`VITE_SUPABASE_URL`). |
| `/api/check-key` real (handler del proyecto vía Vite, script del scratchpad) | Gemini `.env` → 200 `active` (531 ms); Gemini falsa → 401 `rejected`; mal formada → 401 sin llamada (1 ms); Groq falsa → 401 `rejected`; Groq `.env` → 401 `rejected` (clave revocada, ver arriba). Con la clave nueva que puso el usuario, Groq `.env` → 200 `active` (609 ms). Ninguna respuesta contiene la clave. |
| Navegador real (Chromium, dev server, `/api/check-key` real, escritorio claro y móvil oscuro 390 px) | PASS: sin clave, «Ajustes: falta la clave de Groq» y punto; una clave falsa pasa a «Groq rechazó la clave…» con 1 sola llamada a `/api/check-key` y el engranaje cambia a «Ajustes: Groq rechazó la clave»; el diálogo no desborda. Capturas revisadas. |

**Sin comprobar:**
- **Que listar modelos no gaste frases de Gemini:** la doc lo describe como un endpoint de metadatos; la cuota solo se ve en AI Studio.
- **Suites e2e y CI:** no se corren, por la regla del usuario.

## Correcciones de los hallazgos — 2026-11-03

El usuario pidió «arregla todo y si tienes dudas preguntame». Sobre las dos preguntas abiertas se siguió la recomendación: Escape y tocar a Jev lo interrumpen, y se mantiene Gemini con un aviso del límite en Ajustes. Los números son los de la lista de abajo. Guiones en el scratchpad, sin commitear: Whisper y Groq reales; en navegador, `/api/speak` fue una voz grabada, porque hoy no queda cuota de Gemini, y en los casos de interrumpir `/api/decide` se fijó para que Jev siempre hable.

| Hallazgo | Arreglo | Comprobado |
|---|---|---|
| 2 y 14, ruido | `voiceActivity` exige 60 ms de sonido que se repite a un tono de 70–400 Hz. `api/transcribe.ts` descarta su frase de contexto y variantes, frases de su entrenamiento, texto sin letras y segmentos con `avg_logprob` < -1. | Camino completo, 32 sonidos sin voz, 2 corridas: 20 no llegan a Whisper. De los 12 que llegan (zumbidos sintéticos), la 1.ª dejó 3 con texto y la 2.ª, ya con la variante añadida al filtro, 0. La 1.ª despertó a Jev una vez con «El Jev es una criatura digital.», ahora filtrada. **Queda:** «Estos sonidos de la Tierra» y «¿Qué pasa?» aún podrían pasar, solo dentro de los 8 s. Navegador: tecleo y tos, 0 envíos. |
| 1, «Jev» | Variante «Jeph». Otra frase de contexto («Hablando con Jev.») acierta igual, pero en 13 de los 16 ruidos que pasan el detector devuelve el nombre y despertaría a Jev, así que se queda la actual. | Camino completo: con nombre 37/40 (Helena 8/10, David 9/10, Sabina y Zira 10/10), sin nombre 0/40. **Helena sigue bajo el listón** y Whisper pierde el nombre también con otra frase de contexto. Falta voz humana. |
| 15, solo «Jev» | `LISTEN_SPEECH_MIN_MS` baja a 150 ms: «Jev» dura desde 200 ms y «No» desde 180 ms. | «Jev», «Oye, Jev» y similares 7/8 (se pierde «Jev» de Helena: Whisper oye otra cosa). Respuestas cortas 32/32. Navegador: Jev saluda y la frase siguiente no necesita el nombre. |
| 3, interrumpir | Tocar su cuerpo o Escape, también desde el campo: si piensa, se descarta; si habla, se corta la voz y queda el texto. El canvas mide 1587 px y cubre casi todo el escenario, así que el toque se limita a su círculo. | Navegador, canvas real: Escape desde el campo, tocar su cuerpo y Escape al pensar PASS; tocar el canvas lejos de él no lo corta. |
| 4 y 11 | Borrar la clave apaga el micrófono al momento y guardar otra quita el aviso. «Oí: …» se borra al apagar y «Hola, Jev» llega como «Hola». | Navegador PASS: pistas del micrófono en `ended` sin otra frase. |
| 9 | `/api/talk` responde 401 si Groq rechaza la clave y Home lo dice. | Navegador PASS, con la respuesta de `/api/talk` simulada; unit test del servidor. |
| 5, ruido constante | Una frase de 15 s sin pausa pasa a ser el nivel de la sala. | Unit tests. |
| 6, plugin apagado | Prompt con la frase exacta, en el idioma de la respuesta. | GitHub apagado 9/9 ES y 2/2 EN (antes 0/6). WhatsApp apagado 4/4 ES y 2/2 EN. |
| 7 y 8, WhatsApp | El borrador dice lo pedido, sin añadir nada. Un número de 7 o más dígitos se sustituye por «[…]» en lugar de rechazar el borrador. | «Llego tarde.» y «La reunión se movió al viernes.» en todas las respuestas ES, y «I'm running late.» en EN. A un número 7/7 con borrador y sin el número. Número en el mensaje 2/2 con «[…]». |
| 10, tests con `.env` | `vitest.config.ts` fija `VITE_SUPABASE_*` vacías. | `settingsPanel` y `memoryPanel` pasan con el `.env` actual. |
| 13, textos | `spec.md`, `plan.md` y `docs/` al día. | Revisión del diff. |
| 16, voz | Aviso fijo en Ajustes. | Navegador PASS. |
| Móvil, «no disponible» | **Causa encontrada:** el límite de Groq de 8000 tokens por minuto (cada mensaje pide unos 1600), que `/api/talk` devolvía como 502. Ahora es 429 y Home pide esperar. | Respuesta real de Groq capturada 14 veces. El aviso, en navegador con `/api/talk` simulado. |
| «Llevar N notas» | El botón dice «Llevando…» mientras tarda. | Unit test. |

**Checks finales:** Vitest PASS 354/354 en los 23 archivos afectados, con el `.env` actual. `tsc -b`, typecheck de tests y ESLint de los archivos tocados PASS. `vite build` PASS a una carpeta aparte. Sin CI ni e2e, por la regla del 2026-11-02.

**Memoria del equipo:** el sistema paró una medición con 0,74 GB libres. El usuario pidió «Libera memoria tú y sigue después»: se usó `EmptyWorkingSet` de Windows, sin cerrar ningún programa, y subió de 0,96 a 2,88 GB disponibles.

**Solo el usuario:** apagar el email en Supabase (hallazgo 12), crear `GITHUB_TOKEN` (13) y probar con su voz y ruido real (1). Si el ruido real pasa el filtro, la spec prevé proponer `@ricky0123/vad-web`.

**Sin concluir:** `/api/speak` con 502 (2/5, hoy no queda cuota de Gemini para repetirlo; el plan B de pitidos lo cubre) y el final de la pose tras la voz (este navegador no tiene GPU).

## Verificación de las fases 1 a 4 — 2026-11-03

Alcance elegido en el quiz: código contra la spec, unit tests, build y APIs reales («Código + APIs reales»). Sin CI ni e2e, por la regla del 2026-11-02. Scripts en el scratchpad, sin commitear; no se creó ningún usuario ni fila. Ningún código cambió.

| Comprobación | Resultado |
|---|---|
| `tsc -b`, `tsc -p tsconfig.tests.json --noEmit`, `eslint . --max-warnings=0` | PASS. |
| `vitest run --maxWorkers=4` con el `.env` actual | FAIL 562/564: `settingsPanel.test.tsx:34` y `memoryPanel.test.tsx:98`, que suponen un build sin Supabase. |
| El mismo comando con `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY` vacías | PASS 564/564. |
| `vite build` a una carpeta aparte | PASS: `index` 381,95 kB (gzip 123,35 kB). supabase-js solo en su chunk diferido. |
| Secretos | PASS: 0 coincidencias de los valores de `.env` en el build y en los archivos versionados de texto. `sb_secret_` aparece solo como comprobación de prefijo de supabase-js. |
| `/api/speak` real | 3/5 con audio: ES 2 y EN 1, primer audio en 1689–2107 ms y total de 2785–3016 ms. 2/5 dieron 502 (ES) y no se repitieron en 2 reintentos; causa sin confirmar, no se capturó la respuesta de Google. |
| Validación de `/api/speak`, `/api/transcribe` y `/api/talk` | PASS 18/18, y el 429 llega en la petición 13 de `/api/talk`. |
| Detector + WAV + Whisper + «Jev» con voz de Gemini | EN con nombre: acierta. ES sin nombre: se descarta bien. **ES con nombre: FAIL 1/1**, Whisper escribió «¿Kid? ¿Qué carreras puedo estudiar?». |
| GitHub real | 4/4 con datos iguales a la API y fuentes: estrellas ES y EN (251 890), commits de esta semana e issues #345810/#345809/#345808. |
| WhatsApp real | 5/5 con bloque y `wa.me`. |
| Supabase sin sesión | PASS 6/6: leer, crear, borrar y editar `memories` y leer `enrollments` dan 401 (`42501`); sin clave, 401. Google está activo. |

**Hallazgos sin corregir, de mayor a menor gravedad:**

1. **«Jev» sin medir con voz humana.** La prueba de la fase 1 sigue pendiente y la frase del criterio 1 falló hoy con voz sintética. El listón de ≥9/10 no tiene medición.
2. **Jev responde a ruidos en la ventana de 8 s.** Con silencio, ruido, golpe, zumbido o tecleo sintéticos, Groq devolvió `no_speech_prob` 0 en 10/10, así que el filtro de `api/transcribe.ts:94` no quitó nada («Gracias.», «¡Gracias por ver el video!», «.»). Fuera de la ventana se descartan; dentro, `useHandsFree.ts:76` los envía como mensaje (comprobado con la transcripción simulada). Cada respuesta abre otra ventana. Sin ver aún con micrófono real.
3. **Escape y tocarlo no interrumpen a Jev (spec, «Turnos»).** `HomePage.tsx:161` solo cierra el diagnóstico y `voiceEngine.ts:191` excluye el toque a propósito. `docs/interaction.md:143` dice que apagar el micrófono lo corta, y tampoco lo hace.
4. **Borrar la clave Groq no apaga el micrófono (spec, «Indicador»).** Sigue en `listening` hasta la frase siguiente, que va a `/api/transcribe` sin clave y recibe 401; no llega a Groq.
5. **Un ruido constante que aparece de pronto no se aprende.** Con 3 s de silencio y 2 min de ruido sintético: 8 frases de 15 s, 120 s enviados. `voiceActivity.ts:71` solo actualiza el ruido fuera de una frase. Sin la supresión de ruido del navegador, que puede atenuarlo.
6. **GitHub apagado: no explica cómo encenderlo (spec, sección 3).** 0/5 lo dijeron y uno ofreció buscarlo. No se llamó a GitHub en ninguna.
7. **WhatsApp con un número: promete un borrador que no aparece.** 4/4 dijeron «lo dejo listo» sin bloque. Ningún número salió.
8. **WhatsApp cambia el sentido del mensaje.** En 3/5 («llegué tarde», «nos vemos en el próximo encuentro»), y los 5 añaden frases no pedidas.
9. **Clave Groq equivocada en `/api/talk`.** `api/talk.ts:295` responde 502 y Home dice «no disponible», sin señalar la clave; `/api/transcribe` sí responde 401.
10. **Dos unit tests dependen del `.env` local** (tabla de arriba): `npm test` sale en rojo en este equipo.
11. **«Oí: …» sobrevive al apagar y encender:** la línea no vuelve a decir «Escuchando · di «Jev»». Además, «Hola, Jev» llega como «Hola,».
12. **Email abierto en Supabase:** `email: true` y `disable_signup: false`, aunque la spec solo admite Google. La RLS contiene a esos usuarios, pero evitan el modo «Prueba».
13. **Textos desactualizados:** `spec.md:3` y `plan.md:5` («Fase 1 en curso»), `spec.md:65` («hasta 2 llamadas», el código hace 2 rondas de 2) y `plan.md:25` (`prompt: "Jev"`). `GITHUB_TOKEN` no está en `.env` ni `.env.local`.

### Recorrido en navegador real, 2026-11-03

El usuario pidió «quiero que lo verifiques tu». Sin las suites e2e ni CI: guiones propios de Playwright en el scratchpad, con la app, Whisper, Groq y GitHub reales. El audio entra por `getUserMedia` inyectado (pasa por el `AudioWorklet`, el detector y `/api/transcribe` reales) o por el micrófono falso de Chromium, con eco, ruido y ganancia activos. Las claves de `.env` se cargaron solo en ese navegador aislado, nunca en el Chrome del usuario. Sin GPU, los tiempos valen poco.

| Comprobación | Resultado |
|---|---|
| «Jev» con 4 voces de Windows (80 frases, Whisper real) | Con nombre 37/40: Helena 8/10, Sabina 10/10, David 9/10, Zira 10/10. Sin nombre 0/40 falsos, también con «jefe» y «chef». Whisper por `/api/transcribe`: p50 598 ms, p90 784 ms. |
| Fase 1 en navegador | PASS: encender e indicadores, mensaje sin el nombre y sin `/api/decide`, ignora lo oído mientras Jev habla, ventana de 8 s y su fin, apagado por pestaña, ruta e inscripción, avisos de permiso, micrófono y clave, inglés. Criterio 1 PASS en los dos sentidos con el procesado de Chrome. |
| Fase 2 en navegador | PASS: firma y voz, corte al silenciar, ocultar la pestaña y con un mensaje nuevo; clave falsa real (401); sin clave; 429 y más de 3 s (simulados); aviso de privacidad; Features sin `/api/*`. Sin concluir: la pose termina 0,9–1,5 s después de la voz, sin GPU. Tras agotarse la cuota se usó una voz grabada en `/api/speak`. |
| Fase 3 en navegador | PASS: «Buscando en GitHub…», fuentes que son commits reales de la semana, estrellas iguales a la API, interruptores que persisten, `wa.me` abre `api.whatsapp.com/send` con el texto y sin destinatario, móvil oscuro y claro. Una vez salió «El habla no está disponible» en móvil, sin reproducirse en 3 intentos. |
| Fase 4 sin sesión | PASS 10/10: notas en el navegador, panel, olvidar una, número no guardado, sin llamadas a Supabase, PKCE hasta Google y volver sin entrar. |
| Fase 4 con la cuenta real (Chrome del usuario, 2 pestañas) | PASS: «Ahora no» y su vuelta al recargar, «Llevar 2 notas», otra pestaña las trae de la base, olvidar una, «Olvidar todo», cerrar sesión, login desde `/features` con vuelta a esa vista (el usuario pulsó su cuenta en Google). Quedó como estaba: con sesión y 0 notas. |

**Cambios sobre la lista de arriba:**
- **2 confirmado:** Whisper oyó un tecleo como «¿Qué es esto?» y Jev respondió; tecleo y tos también pasan el procesado de Chrome. Los 26 sonidos sin voz de la medición devolvieron texto inventado.
- **3 y 4 confirmados** midiendo la salida de audio y las pistas del micrófono.
- **5 baja a menor:** con el procesado de Chrome, ruido blanco y ventilador dieron 1 envío en 75 s.
- **7:** 4/5 prometen el borrador sin mostrarlo; una vez dijo que no podía.
- **6:** GitHub apagado 0/6; WhatsApp apagado explica el interruptor 1/2 y la otra pidió copiar un texto que no dio.
- **11 confirmado:** al encender tras cambiar a inglés, la línea seguía en «I heard: ¿Qué es esto?».

**Hallazgos nuevos:**
14. **Whisper repite la frase de contexto y despierta a Jev.** Con un ventilador, por el procesado real de Chrome, devolvió «Jev es una criatura digital.» (`api/transcribe.ts:34`) y Jev respondió sin que nadie lo nombrara; también «Jev is a digital creature.» con palmas (1/26). Otros 6 de 26 repiten la frase sin el nombre («I am a digital creature.»), que en la ventana de 8 s también llega a Jev.
15. **Decir solo «Jev» no funciona.** Dura 220–320 ms en las 4 voces y `LISTEN_SPEECH_MIN_MS` (`listenProtocol.ts:6`) exige 400 ms, así que el detector lo descarta. «Oye, Jev» y «Hola, Jev» sí pasan. Falta confirmarlo con voz humana.
16. **Gemini gratis da 10 frases de voz al día.** Respuesta real: «limit: 10 requests per day on Free Tier». Antes solo se había observado el límite por minuto. Cada respuesta gasta una; después, pitidos. Estas pruebas agotaron la cuota del día de la clave de `.env`, que vuelve hacia las 4:00.

**También:** los 3 nombres perdidos están al inicio de la frase y Whisper los pierde igual sin el corte del detector, así que el detector queda descartado. En un navegador sin GPU, la voz empezó 6,4 s tras callar y el primer pitido a los 2,1 s (1 muestra); sumando los tiempos del servidor salen unos 4 s, sobre la meta inicial de p50 ≤ 3 s, que se ajusta en la fase 5. «Llevar 2 notas» tardó entre 2,5 y 8,5 s, sin más aviso que el botón atenuado.

**Sin comprobar:** voz humana y oír la voz (solo el usuario); dos dispositivos reales (lo confirmó el usuario el 2026-11-02; hoy, 2 pestañas); aviso sin conexión con sesión (solo unit tests); RLS entre dos usuarios, que no se repitió para no crear usuarios (PASS 9/9 el 2026-11-02); las variables de Vercel; suites e2e y CI (regla del usuario).

## Fase 4 — implementación, 2026-11-01

- [x] **Antes de codificar:** el proyecto de Supabase estaba pausado (su dominio no resolvía) y el usuario lo reactivó. Auth responde, con Google aún apagado (`/auth/v1/settings`: `google: false`, `email: true`). `.env` tenía `SUPABASE_URL`, `SUPABASE_SECRET_KEY` y `SUPABASE_DB_PASSWORD`, pero no las claves web.
- [x] **Quiz (2026-11-01):** el proyecto «estaba pausado»; «dime como obtengo esas claves» (se dieron los pasos de las claves web, el cliente OAuth y el proveedor Google); Google OAuth «Todavía no»; la migración la aplica el agente con psql; «Ahora no» al importar → «Se vuelve a ofrecer» (sin clave nueva en el navegador).
- [x] **Migración** `supabase/migrations/20261101000000_memories.sql`:
  - Tabla `memories`: `id`, `user_id` (por defecto `auth.uid()`, borrado en cascada), `text` (1–160 caracteres, no en blanco, sin `\d([\s.-]?\d){6,}`, la misma regla del navegador) y `created_at`.
  - Disparador `memories_keep_latest` (40 por usuario).
  - RLS con políticas de select, insert y delete propias para `authenticated`. `revoke all` a `anon` y a `authenticated`, y después `grant select, insert, delete` a `authenticated`.
  - **Prueba en seco** contra el proyecto (pooler de sesión `aws-1-sa-east-1`), dentro de una transacción con `rollback`: 15/15. Cubre RLS al escribir como otro, CHECK de dígitos, 161 caracteres y blancos, sin `update`, B no ve ni borra lo de A, anon sin lectura ni escritura, 40 notas y la cascada; tras el rollback, la tabla no existía.
  - **Aplicada** con aprobación («Sí, aplícala»), con `psql -1`. Comprobado: RLS activa, 3 políticas, permisos `DELETE,INSERT,SELECT` solo para `authenticated` y el disparador. Registrada en `supabase_migrations.schema_migrations` (20261101000000, memories).
- [x] **Dependencia** `@supabase/supabase-js` 2.118.0 (aprobada). En diferido: chunk propio de 214 kB (55 kB en gzip), fuera del `index`. Sin claves web en el build, el import desaparece del bundle.
- [x] `src/lib/supabaseClient.ts`:
  - `supabaseConfigured` y `hasSavedAuth` (claves `jevling.auth*`).
  - `forgetAuthLeftovers` limpia el verificador de un login que no terminó.
  - `loadSupabase` usa PKCE, sesión en `jevling.auth` y `detectSessionInUrl`, y reintenta si falla la descarga.
- [x] `src/vite-env.d.ts`: tipos de `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY`.
- [x] `features/account/`:
  - `accountStore`:
    - `startAccount` solo carga supabase-js con sesión guardada o un login que vuelve.
    - `signIn` va a Google y vuelve a la misma vista. `signOut` usa `scope: "local"`.
    - Si Google vuelve con error, avisa y limpia la URL.
    - Al volver atrás desde Google (bfcache), el botón vuelve a su estado.
  - `memoryRemote`: tabla `memories` con la sesión del visitante; valida las filas.
  - `AccountSection`: Ajustes › Cuenta.
- [x] `memoryStore.ts`:
  - Dos fuentes tras las mismas funciones. `connectAccountMemory`, `disconnectAccountMemory` y `reloadAccountMemory`, al abrir el panel y al volver a la pestaña.
  - Cola de escrituras en orden. Estados `loading`, `ready` y `offline`.
  - `importBrowserMemory` (sin repetidas, con fecha, y luego vacía el navegador). `useMemory`.
- [x] `MemoryPanel.tsx`:
  - Texto según la fuente: «Guardado en tu cuenta.», «Trayendo lo que recuerdo…» o «Sin conexión…».
  - «Iniciar sesión con Google» sin sesión.
  - «Llevar N notas a tu cuenta» o «Ahora no», hasta la siguiente visita.
- [x] Textos ES/EN, estilos reutilizados (acento para iniciar sesión y llevar notas) y `.env.example` con las claves web.
- [x] `playwright.config.ts`: el build de e2e apunta a un proyecto falso (`jev-e2e.supabase.co`), nunca al real.
- [x] Docs de estado actual: `docs/architecture.md` y `docs/interaction.md`.

| Comprobación | Resultado |
|---|---|
| `tsc -b`, `tsc -p tsconfig.tests.json --noEmit`, `eslint . --max-warnings=0` | PASS. |
| `vitest run` | PASS: 59 archivos / 564 tests (antes 542). Nuevos: `accountMemory` (10: fuente de cuenta, escrituras en orden, olvidar todo, recarga con notas sin guardar y olvidadas, sin conexión, 40 notas, importación y fallo de importación), `accountStore` (7: sin sesión no carga Supabase, sesión guardada, escrituras en la tabla, ida a Google, login cancelado, fallo de carga, cerrar sesión), `memoryPanel` (+4) y `settingsPanel` (+1). |
| `npm run build` | PASS: `index` 381,63 kB (gzip 123,16 kB), +6,3 kB; con claves web, 381,91 kB más el chunk diferido de supabase-js. `dist/` no contiene `sb_secret`, `SUPABASE_SECRET` ni `SUPABASE_DB_PASSWORD`. |
| e2e `account.spec.ts` (nuevo, Chromium, sesión simulada) | PASS 2/2. (1) Con sesión: Ajustes dice la cuenta; el panel lista las notas de la cuenta; llevar 1 nota hace un `POST` y vacía `jevling.memory`; olvidar hace `DELETE id=eq.row-1`; cerrar sesión borra `jevling.auth*` y vuelve a «Se guarda solo en este navegador.». (2) Sin sesión no hay requests a Supabase; «Iniciar sesión con Google» va a `/auth/v1/authorize` con `provider=google`, `redirect_to` de la misma vista y PKCE `s256`. |
| e2e Chromium `settings`, `companion`, `account`, `plugins`, `voice` | PASS 32/32 en 9,8 min. |
| e2e Chromium `memory`, `listen` | PASS 3/3. |
| CI de `ca8caf5` (2026-11-02) | FAIL `verify`: `npm test` 563/564 en `enrollmentSession.test.tsx:88`, así que no corrió el e2e Chromium. PASS `phones` (Android e iPhone). |
| Corrección de esa prueba | La prueba esperaba al campo y miraba el foco de inmediato; si el commit supera la franja de 5 ms del programador de React, el efecto de foco llega después. Reproducido 3/3 con un commit y un programador retrasados (scripts del scratchpad, sin commitear); con la espera sobre el foco, PASS 3/3 y el archivo 9/9 con el mismo retraso. La app no cambia. |
| `vitest run` tras la corrección | PASS 564/564 dos veces con `--maxWorkers=4`. Con todos los workers de esta máquina, FAIL 4/4 `homeSession` (timeout de 5 s) y 2/4 `siteHeader`; solas pasan 5/5 y en el CI de `ca8caf5` también. Limitación local por carga, sin corregir. |

**Verificación real (2026-11-02):**
- RLS por REST con la clave publicable y sincronización entre dos clientes de una cuenta: PASS 9/9 con `scratchpad/memory-real.mjs`. Los 2 usuarios temporales se borraron.
- Google en un proyecto de Google Cloud propio, en modo «Prueba»: login en Chrome normal y en incógnito con la misma cuenta. «Llevar 1 nota a tu cuenta» en Chrome normal creó la fila bajo esa cuenta y «Olvidar todo» allí dejó la tabla en 0.
- Nota vista en incógnito: la confirmó el usuario («si funciona»); no la observé directamente. «Olvidar todo» no se usó en incógnito, y el borrado entre clientes lo cubre `memory-real.mjs`.
- Login en producción: sin probar, faltan las variables en Vercel y un despliegue. Solo los usuarios de prueba de Google pueden entrar mientras la app siga en «Prueba».

**Sin correr:**
- e2e Chromium completo en CI: sin correr. El usuario pidió el 2026-11-02 no usar CI/CD ni e2e, solo los unit tests afectados («tarda mucho»), y el run de `4773bfc` se canceló con `npm test` y `phones` en verde. Esto cambia la matriz Playwright de la fase 5.

## Fase 3 — implementación, 2026-11-01

- [x] **Estructura:** los plugins de servidor viven en `api/_plugins/` y no en `api/plugins/` como decía el plan, porque Vercel publica como función todo archivo de `api/` salvo las carpetas con `_`. Actualizados `plan.md` y `spec.md`.
- [x] `speechProtocol.ts`: `SPEECH_PLUGINS` (`github`, `whatsapp`), `isSpeechPlugin`.
- [x] `speechBlocks.ts`:
  - Bloques `links` (hasta 3; `githubUrl` acepta solo `https://github.com/…` sin credenciales ni puerto) y `whatsapp` (≤500, sin 7 o más dígitos).
  - Un `links` o `whatsapp` rechazado se descarta entero y nunca pasa a párrafo.
  - En el historial, «WhatsApp: …»; los enlaces se omiten.
- [x] `api/_plugins/registry.ts` y `github.ts`: 5 herramientas de solo lectura (repo, búsqueda, issues/PRs, commits y perfil).
  - `owner/name` también desde una URL; `GITHUB_TOKEN` opcional.
  - Errores para el modelo: `not_found`, `rate_limited` y `unavailable`.
  - Campos ≤140 caracteres y resultado ≤1500. Solo URLs de GitHub.
- [x] `api/talk.ts`:
  - Acepta `plugins`. Las herramientas solo se ofrecen con GitHub encendido.
  - Hasta 2 rondas de hasta 2 herramientas: evento `tool`, 10 s por ronda y 4 s por herramienta.
  - Reintento sin herramientas tras `tool_use_failed`, solo si aún no salió la frase.
  - `whatsapp` solo con su plugin. `links` solo con páginas vistas, y fuentes automáticas si el modelo no las escribió.
  - El prompt pauta cada plugin encendido o apagado. `vercel.json`: `talk` a 30 s.
- [x] Cliente:
  - `preferencesStore.plugins` (`jevling.plugins`, ambos encendidos) y `enabledPlugins`.
  - `speechClient` envía `plugins` y avisa `tool`. `useSpeechSession` expone `tool`, que se borra con la frase, y reinicia el plazo de 12 s al llegar `tool`.
  - Home muestra y anuncia «Buscando en GitHub…».
- [x] UI:
  - «Fuentes» con enlaces en otra pestaña.
  - Borrador de WhatsApp como cita con «Abrir en WhatsApp» (`wa.me/?text=`).
  - Ajustes › Plugins con dos interruptores y su explicación. Textos ES/EN.
- [x] `.env.example` (`GITHUB_TOKEN`) y `vite.config.ts` lo pasa al servidor de desarrollo.
- [x] Docs de estado actual: `docs/architecture.md` (`api/talk.ts`, `api/_plugins/`, bloques y cliente) y `docs/interaction.md` («Plugins en Home»).

**Verificación real.** El script `scratchpad/talk-real.mjs` (sin commitear) usa el `/api/talk` del proyecto con el `GROQ_API_KEY` de `.env` y GitHub sin token. Son 9 casos espaciados 20 s, y cada dato se contrasta con la API de GitHub.

| Corrida | Resultado |
|---|---|
| 1 (una ronda, `tool_choice: "none"` tras herramientas) | 6/9 con respuesta. Los datos de React (252 070), los issues de VS Code, los PRs de Deno y torvalds (12 repos) coinciden. **Fallos:** next.js; Groq cortó con `Tool choice is none, but model called a tool` al querer pedir los commits tras el repo. 2 de 3 de WhatsApp dieron error; la segunda vez salieron, pero no se pudo reproducir la causa (lo más probable, aún sin confirmar, es `tool_use_failed` por una herramienta inventada). El modelo no escribió `links` en 4 de 6. |
| Correcciones | Hasta 2 rondas. Reintento sin herramientas tras `tool_use_failed`. Fuentes automáticas desde las páginas vistas. Descripción de `github_commits` para «qué cambió». |
| 2 | 9/9 con respuesta y fuentes, y WhatsApp 3/3. **Errores del modelo:** inventó «Upgrade React a 18.2.0» (el commit dice «from `a703ca64…` to `e84e1492…`») y dijo que Deno no tiene PRs abiertos: pidió issues con `kind`. En WhatsApp decía «Te mando el mensaje». |
| Correcciones | `github_issues` y `github_pull_requests` separadas. Temperatura 0,2 tras herramientas. El prompt pide copiar títulos y cifras tal cual, no concluir sobre lo que no se consultó y no decir que Jev envía el mensaje. |
| Recomprobación | Deno: 20b acertó 2/2 y 120b 1/1. next.js: 20b siguió inventando la versión de React (2/2: «18.3.0» y «18.3.1»); 120b citó los identificadores exactos (1/1), con la misma latencia. |
| Quiz del modelo (2026-11-01) | **«120b solo tras GitHub»:** la charla sigue con `GROQ_MODEL` (20b) y las respuestas tras herramientas usan `GROQ_TOOL_MODEL` (por defecto `openai/gpt-oss-120b`). |
| 3 (final) | **GitHub 6/6 correctas con fuentes:** React 252 069 estrellas (API 252 069); next.js sin versiones inventadas; VS Code #345433/#345431/#345430 = API; búsqueda con 417 k / 310 k / 259 k estrellas (API 417 687 / 310 444 / 259 400); torvalds 12 repos; Deno #37115/#37113/#37112 = API. **WhatsApp 3/3**, ya sin decir que Jev lo envía; uno cambió «llego» por «llegué». Latencia con GitHub: 2,0–3,5 s en total y frase a los 1,8–3,1 s. Con WhatsApp: 0,5–0,7 s. |

| Comprobación | Resultado |
|---|---|
| `tsc -b`, `tsc -p tsconfig.tests.json --noEmit`, `eslint . --max-warnings=0` | PASS. |
| `vitest run --maxWorkers=1` | PASS: 57 archivos / 542 tests (antes 496). Nuevos: `apiTalk` (+14: validación de `plugins`, herramientas solo con GitHub, ronda completa con token, fuentes filtradas, enlaces sin consulta, herramienta inventada, WhatsApp según plugin, dos rondas con fuentes automáticas, `GROQ_TOOL_MODEL`, reintento tras `tool_use_failed` y sin reintento si ya salió la frase), `githubPlugin` (14), `pluginBlocks` (17: URLs válidas e inválidas, enlaces, borrador, cliente con `tool`, render de fuentes y `wa.me`, Ajustes › Plugins), `preferences` (+1) y `useCreatureBrain` (+1: aviso de herramienta). |
| `npm run build` | PASS: `index` 375,38 kB (gzip 120,95 kB), +3,6 kB. El bundle no contiene `api.github.com`, `GITHUB_TOKEN` ni nombres de modelos. |
| e2e Chromium de Home tras el último cambio: `plugins`, `settings`, `reply-blocks`, `choices`, `memory` y `voice` | PASS 36/36 en 7,2 min. |
| e2e `plugins.spec.ts` (nuevo, Chromium) | PASS 5/5: fuentes y borrador de WhatsApp en escritorio y móvil, claro y oscuro, dentro del ancho y con el `wa.me` exacto; apagar GitHub en Ajustes lo quita de los mensajes siguientes. |

**Límites:**
- GitHub sin token comparte 60 consultas por hora en todo el servidor; con `GITHUB_TOKEN` son 5000.
- Ningún modelo es infalible: las fuentes enlazadas siempre son reales, pero el texto lo escribe el modelo.
- El aviso «Buscando en GitHub…» se probó con Vitest; en e2e la respuesta simulada llega entera de una vez.

## Fase 2 — implementación, 2026-11-01

- [x] **Forma REST confirmada en la doc de Gemini:**
  - `POST https://generativelanguage.googleapis.com/v1beta/interactions` con `x-goog-api-key`, `stream: true`, `response_format` `audio/l16` a 24 kHz y `generation_config.speech_config: [{voice}]`.
  - El estilo va en `speech_metadata.style`.
  - El audio llega en eventos `step.delta` con `delta.type: "audio"` y `delta.data` en base64.
  - La doc no muestra el formato SSE exacto ni un evento final; el parser acepta líneas `data:` y `[DONE]`, y se confirma con la prueba real.
- [x] `speechProtocol.ts`: `GEMINI_KEY_HEADER`, `parseGeminiKey` (la misma forma que la de Groq) y `SPEECH_AUDIO_SAMPLE_RATE`.
- [x] `keyStore.ts` (nuevo): fábrica de clave por proveedor. `groqKeyStore` la usa sin cambiar sus exportaciones; `geminiKeyStore` (`jevling.geminiKey`) es la segunda.
- [x] `api/speak.ts`:
  - Valida `{text ≤120, language}` y la clave, y limita a 20 frases por minuto por IP.
  - Pide a Gemini el estilo de Jev por idioma (en español, latinoamericano neutro) con `Puck` y `gemini-3.8-flash-lite-tts` por defecto (`GEMINI_TTS_VOICE` y `GEMINI_TTS_MODEL`).
  - Reenvía el PCM en cuanto llega. Las cabeceras salen con el primer audio, así que 400/401/403 → 401, 429 → 429, sin audio en 6 s → 504 y lo demás → 502.
  - `vercel.json` le da 15 s.
- [x] `voiceEngine.beginSpeech` y `SpeechHandle` (`play`, `finish`, `fallback`):
  - La firma «¡Ui!» suena primero y el audio se encola en el canal de habla, así que silenciar, una acción, una frase nueva u ocultar la pestaña lo cortan.
  - Al silenciar a mitad de frase se avisa el final, para que Jev no quede atascado en la pose de habla.
  - `fallback` pitea la frase justo tras la firma.
- [x] `geminiVoice.ts` (nuevo):
  - `createPcmDecoder` une bytes partidos y `streamVoice` lee `/api/speak`.
  - `createGeminiVoice` usa los pitidos sin clave, sin sonido o con texto incompleto. Pasa a pitidos si el primer audio tarda más de 3 s o si falla antes de sonar, y si falla a mitad suena lo que llegó.
  - `voiceProblem` (`rejected` o `quota`) es lo que muestra Ajustes. `homeVoice` es la voz de Home; `useSpeechVoice` le pasa el idioma de la frase.
- [x] Ajustes: `KeySection` reutilizable (Groq y voz comparten el mismo marcado). La sección «Voz de Jev (Google)» tiene aviso fijo de privacidad del nivel gratuito, guía a `aistudio.google.com/apikey`, estado de clave rechazada o cuota agotada, y «Guardar/Borrar clave de voz». La ayuda de Groq ahora menciona la escucha. Textos ES/EN.
- [x] `.env.example`: `GEMINI_TTS_MODEL` y `GEMINI_TTS_VOICE`; `vite.config.ts` monta `/api/speak` y acepta escrituras binarias.
- [x] Docs de estado actual: `docs/architecture.md` (claves, `api/speak.ts` y voz con palabras) y `docs/interaction.md` (sección «Voz con palabras en Home»). `AGENTS.md`: regla de la clave de Google y del audio de voz. La regla «nunca palabras» de `design.md` se cambia en la fase 5, como dice el plan.
- [x] **Prueba real con Gemini (2026-11-01).** Clave en `GEMINI_API_KEY` de `.env` (ignorado por git). Scripts del scratchpad, sin commitear: `speak-real.mjs` carga el `/api/speak` del proyecto con Vite y guarda un WAV por frase; `transcribe-real.mjs` pasa esos WAV a 16 kHz con `wav.ts` y los manda al `/api/transcribe` del proyecto con el `GROQ_API_KEY` de `.env`.
  - El SSE real coincide con el parser: 200 en las 3 frases, sin cambios de código.
  - Primer audio en 1514–1969 ms y total de 2545–3110 ms para 3,76–5,4 s de audio, en 44–69 fragmentos: la voz se genera más rápido de lo que suena y el plan B de 3 s no salta.
  - Es voz clara: RMS 0,13–0,20; la frase 1 llega al pico 1,0 con 1 muestra recortada de 90 240.
  - **Whisper real (verificación de la fase 1):** las 3 frases se transcriben bien en 385–821 ms. Gemini pronuncia «Jev» y Whisper escribe «Jeff» en español y «Jev» en inglés; las variantes de `wakeWord` cubren los dos.
- [x] **Corrección encontrada con la prueba real (fase 1):** con `prompt: "Jev"`, Whisper inventó «Jev,» al inicio de una frase que no lo dice («Como te gusta la tecnología…»), así que Jev habría respondido a algo que no era para él. Comparado sobre el mismo audio, sin pista o con una frase de contexto no lo inventa y reconoce el nombre igual. `api/transcribe.ts` usa ahora «Jev es una criatura digital.» / «Jev is a digital creature.» según el idioma. Reejecutado: la frase 2 ya no se toma como dirigida a Jev y las otras dos sí. `apiTranscribe` pasa a 17 tests (+1, la pista en inglés).
- [x] **Escucha del usuario (2026-11-01):** «esta genial, pero siento que la voz en español es muy exagerada». Con `style-variants.mjs` (misma petición que `api/speak.ts`, solo cambia el estilo) se generaron tres versiones de las mismas frases con Puck: suave, media y neutra. En el quiz eligió **«Suave»** y el **mismo nivel en inglés**. `STYLE` queda así: criatura pequeña, cálida y curiosa, con un toque juguetón muy ligero, natural y tranquila, sin exagerar la entonación y sin reír (en español, latinoamericano neutro). La firma de pitidos no cambia. Se actualizaron `apiSpeak` (16 PASS), `spec.md`, `docs/architecture.md` y `docs/interaction.md`.
  - Muestras finales con el handler real: ES 1 y 2 → 200, primer audio en 1874–1971 ms, total de 2926–3261 ms y 4,8–5,32 s de audio. EN → 429, y al minuto 200: primer audio en 2020 ms y total de 3274 ms para 4,2 s.
- **Cuota gratuita de Gemini observada:** tras 3 o 4 frases seguidas, la siguiente da 429 (tres veces en la sesión) y vuelve a funcionar al minuto. Una vez dio 503 (Google saturado). En los dos casos, `/api/speak` responde 429 o 502 y Jev usa sus pitidos: en una conversación rápida algunas respuestas sonarán con pitidos, y Ajustes lo explica. Los límites exactos solo se ven en el AI Studio de cada visitante.
- [x] Aprobación del usuario (2026-11-01, «esta bien, sigue con la fase 3»).
- **Latencia de punta a punta (sin medir):** se suman unos 0,7 s de silencio de cierre, ~0,6 s de Whisper, la frase de Groq y ~1,7 s hasta el primer audio de Gemini, unos 3,5–4 s en total. La firma de pitidos suena en cuanto llega la frase. Se mide en la fase 5 contra la meta de p50 ≤ 3 s.

| Comprobación | Resultado |
|---|---|
| `tsc -b`, `tsc -p tsconfig.tests.json --noEmit`, `eslint . --max-warnings=0` | PASS. |
| `vitest run --maxWorkers=1` | PASS: 55 archivos / 496 tests (antes 454). Nuevos: `apiSpeak` (16: cuerpo hacia Gemini con Puck, estilo y formato, idioma y variables, evento partido, clave, 5 cuerpos inválidos, método, 400/403/429/500, sin audio y red), `geminiVoice` (15: decodificador PCM, `streamVoice`, voz con firma y fin, 3 casos de pitidos, 401/429/502 con aviso, aviso que se limpia, lentitud de 3 s, corte a mitad, cancelación y reemplazo, audio de una frase cortada), `voiceEngine` (+6: firma y cola, corte, reemplazo, silencio a mitad, plan B tras la firma, sin sonido), `settingsPanel` (+3), `speechVoice` (+1) y `groqKeyStore` (+1). |
| `npm run build` | PASS: `index` 371,76 kB (gzip 119,82 kB), +5,1 kB; `SettingsPanel` 6,08 kB. El bundle no contiene `generativelanguage`, `x-goog-api-key`, `api.groq.com` ni `SUPABASE_SECRET`; solo el nombre de la cabecera `x-gemini-api-key`. |
| e2e Chromium `settings.spec.ts` y `voice.spec.ts` (nuevo) | PASS 15/15: matriz ES/EN × claro/oscuro × escritorio/móvil con la sección de voz (aviso visible, guardar y estado, dentro del ancho), y en Home una frase con clave de Google va a `/api/speak` con `{text, language}` y la cabecera; sin clave no se llama. |

## Fase 1 — entrega para revisión, 2026-11-01

- [x] `src/creature/listen/` (nuevo):
  - `listenProtocol.ts` (hoja compartida con la API): 16 kHz, frases de 0,4 a 15 s, tope del WAV y del texto.
  - `wav.ts`: remuestreo por promedio en streaming (48 o 44,1 kHz → 16 kHz), WAV de 16 bits y base64.
  - `voiceActivity.ts`: detector por energía con ruido de fondo adaptable (baja rápido y sube lento), umbral con histéresis, 300 ms previos, 700 ms de silencio de cierre, 200 ms de cola y corte a los 15 s.
  - `wakeWord.ts`: «Jev» y sus variantes («Yev», «Jeff», «Chev», «Shev», «Jeb») en cualquier parte de la frase. Quita el nombre y limpia la puntuación. «Oye, Jev» solo llama a Jev y «Hola, Jev» lo saluda.
  - `micCapture.ts`: `getUserMedia` con cancelación de eco, supresión de ruido y control de ganancia, en un `AudioContext` propio creado dentro del gesto y con un `AudioWorklet` desde un Blob. Al apagar libera pistas y contexto.
  - `transcribeClient.ts`: envía la frase y convierte 401 en `SpeechKeyRequiredError` y 429 en `TranscribeQuotaError`.
  - `useHandsFree.ts`: turnos (descarta lo oído mientras Jev decide o habla, antes de transcribir), cola de una frase, ventana de 8 s tras hablar o tras oír solo «Jev», y apagado con la vista, la pestaña, la inscripción o una clave rechazada.
- [x] `api/transcribe.ts`: valida el WAV (RIFF, PCM 16 bits, mono, 16 kHz, de 0,4 a 15 s) y el idioma, rechaza campos desconocidos, exige la clave y limita a 30 frases por minuto por IP. Reenvía a Groq `whisper-large-v3-turbo` con `language`, `prompt: "Jev"` y `verbose_json`, y quita los segmentos con `no_speech_prob ≥ 0,6`. Pasa 401 y 429; lo demás es 502. Sin logs. El audio viaja en base64 dentro de JSON (`vite.config.ts` acepta hasta 700 kB en esa ruta; `vercel.json` le da 10 s).
- [x] `useCreatureBrain.submitContext(message, { direct })`: lo dicho por nombre va directo al habla con TALK local, por el mismo camino que `choices`. `useSpeechSession` expone `speaking`, de la frase hablada hasta que la voz termina.
- [x] Home: botón «Manos libres» (`aria-pressed`) en el campo, con anillo que respira al escuchar y late al oír (fijo con movimiento reducido), y una línea bajo el campo con el estado, «Oí: …» (`<q>`) o el aviso. Solo los avisos y lo oído se anuncian. Textos ES/EN.
- [x] Docs de estado actual: `docs/architecture.md` (`creature/listen/`, `api/transcribe.ts` y camino `direct`) y `docs/interaction.md` (sección «Manos libres en Home»). `AGENTS.md`: la clave Groq viaja también a `/api/transcribe` y el audio no se guarda ni se registra. `design.md` queda para la fase 5, como dice el plan.
- [ ] Prueba real con micrófono y Groq (pendiente: no hay clave Groq en este equipo y la prueba necesita voz real).
- [x] Aprobación del usuario (2026-11-01, «continua con la fase dos»).

| Comprobación | Resultado |
|---|---|
| `tsc -b`, `tsc -p tsconfig.tests.json --noEmit`, `eslint . --max-warnings=0` | PASS. |
| `vitest run --maxWorkers=1` | PASS: 53 archivos / 454 tests (antes 400). Nuevos: `listenAudio` (10: remuestreo, WAV, base64 y detector: frase, estado, clic corto, corte a 15 s y ruido de fondo), `wakeWord` (15), `apiTranscribe` (16: reenvío y campos, segmentos de silencio, clave, 8 cuerpos inválidos, método, 401/429/500 y red), `handsFree` (10: nombre, sin nombre, Jev ocupado, ventana tras hablar, solo «Jev», clave rechazada, cuota, sin clave, permiso denegado, apagado) y casos en `homeControls` (2) y `useCreatureBrain` (1). |
| `npm run build` | PASS: `index` 366,64 kB (gzip 118,15 kB), +10,1 kB frente a 356,57 kB; la escucha va en el bundle de Home. |
| `listen.spec.ts` (Chromium con micrófono simulado: `--use-file-for-fake-audio-capture` con un WAV sintético, pasando por el procesado real de Chrome) | PASS 2/2: «Jev, ¿qué carreras puedo estudiar?» llega a `/api/talk` como «¿qué carreras puedo estudiar?», sin decisión con ese texto, con «Oí:» y la frase hablada. Al apagar no se transcribe nada más. Frases sin «Jev» no producen respuesta. |
| e2e de Home en Chromium: `reply`, `reply-blocks`, `memory`, `choices`, `companion`, `routes`, `reduced-motion` y `listen` | 42 PASS y 2 FAIL en la tanda (`reply.spec.ts:129` y `:156`). El reporte no guardó el detalle y la fecha del sistema cambió durante la corrida. Reejecutadas solas: PASS. `reply.spec.ts` completo otra vez: PASS 9/9 (`:129` tardó 1,0 min de 1,5 permitidos, por la carga de Rive). |
| e2e `navigation`, `settings` y `enrollment` en Chromium | Incompleto: Claude Code detuvo la tanda por falta de memoria del sistema. 2 PASS (inscripción: abre el formulario y no lo abre con una intención negada) y 4 caídas del navegador (`Target crashed`, `code=3221225794`), sin fallos de aserción. No se reintentó. Queda pendiente, igual que el proyecto `android` y la suite completa; el CI los corre al hacer push. |

## Preparación — 2026-10-31

- **Quiz:** Whisper en Groq; manos libres con «Jev»; Gemini TTS con la clave del visitante; estilo de criatura juguetona; GitHub público de solo lectura; «Enviar a WhatsApp»; memoria en base de datos con login de Google; aprobar y vaciar el SDD previo.
- **Revisado:**
  - `api/talk.ts`: prompt, SSE, sin herramientas y timeout de 8 s.
  - `api/enroll.ts`: Supabase por REST con clave secreta.
  - `.env.example`, `design.md` (voz «nunca palabras», persistencia, Ajustes y Bob) y `docs/architecture.md`.
- **Hallazgos:**
  - Groq TTS solo tiene inglés y árabe ([doc](https://console.groq.com/docs/text-to-speech)).
  - Gemini TTS tiene nivel gratuito ([precios](https://ai.google.dev/gemini-api/docs/pricing)), habla español, transmite PCM de 24 kHz en streaming y acepta indicaciones de estilo ([doc](https://ai.google.dev/gemini-api/docs/speech-generation)). Sus límites gratuitos se ven solo en AI Studio y se aplican por proyecto.
