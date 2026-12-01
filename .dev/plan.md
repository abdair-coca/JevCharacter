# Plan: Jev escucha, habla, usa plugins y recuerda en la nube

- **Base:** [spec.md](spec.md).
- **Contratos de UI/animación:** [design.md](../design.md).
- **Estado:** aprobado el 2026-10-31. Fases 1 a 4 aprobadas. Fases 5 a 8 (ampliación del 2026-11-30) aprobadas el mismo día («Apruebo»); el cierre pasa a la fase 9. Fases 5 y 6 aprobadas; fases 7, 8 y 9 entregadas (2026-11-30 y 2026-12-01) y a la espera de la aprobación final.

## Dependencias y orden

1. **Fase 1 — Escuchar:** micrófono manos libres, detector de voz, `/api/transcribe` y la palabra «Jev».
2. **Fase 2 — Voz:** `/api/speak` con Gemini TTS, clave en Ajustes, estilo, reproducción y plan B. Depende de la fase 1 para el turno de habla en manos libres.
3. **Fase 3 — Plugins:** registro de plugins, GitHub con herramientas, bloques `links` y `whatsapp` y Ajustes › Plugins.
4. **Fase 4 — Memoria en la nube:** Supabase Auth con Google, tabla `memories`, sincronización e importación.
5. **Fase 5 — Claves claras:** `/api/check-key`, estado de clave compartido, Ajustes más fácil y punto en la cabecera.
6. **Fase 6 — Plugins explicados:** qué hace, qué no y límite, ejemplos tocables en Ajustes y sugerencias en Home.
7. **Fase 7 — Límite de Groq en la app:** `Retry-After` y cuenta atrás para el chat y para Whisper. Va antes de las evaluaciones, que reutilizan ese `Retry-After`.
8. **Fase 8 — Evaluación:** `npm run eval`, casos, métricas, ritmo, caché y primera medición.
9. **Fase 9 — Cierre:** reglas y textos, listón de calidad con 20 casos reales y unit tests afectados.

Cada fase se entrega para revisión y se detiene hasta su aprobación.

## Fase 1 — Jev escucha

- `src/creature/listen/` (nuevo):
  - `voiceActivity.ts` (puro): detector por energía con umbral adaptable al ruido, inicio y fin de frase, pre-roll, mínimos y máximos.
  - `wav.ts` (puro): PCM → WAV mono de 16 kHz.
  - `wakeWord.ts` (puro): normaliza, encuentra «Jev» y sus variantes y devuelve el resto de la frase.
  - `micCapture.ts`: `getUserMedia` y un `AudioWorklet` que entrega PCM; se libera al apagar.
  - `useHandsFree.ts`: estado `off | requesting | listening | transcribing | denied`, apagado por pestaña oculta, salida de Home o clave borrada; ignorar lo oído mientras Jev piensa o habla, y ventana de 8 s sin «Jev» al terminar de hablar.
- `api/transcribe.ts`: valida el WAV (tamaño ≤ ~600 kB, ≤15 s, cabecera RIFF), idioma y clave; aplica límite de frecuencia; reenvía multipart a Groq `audio/transcriptions` (`whisper-large-v3-turbo`, `language` y una frase de contexto que nombra a Jev). Al empezar se confirma cómo entrega Vercel un cuerpo binario; si no lo entrega, el audio viaja en base64 dentro de JSON.
- `useCreatureBrain`: nueva entrada `submitSpoken(text)` que arranca el habla con una decisión TALK local, el mismo camino que la conversación abierta de `choices`.
- UI: botón de micrófono e indicador en `ContextWhisper`, ES/EN y avisos de permiso denegado, sin micrófono y sin clave.
- Tests:
  - Vitest de detector, WAV, palabra «Jev», API (validación, 401, reenvío) y `useHandsFree` (turnos y apagados).
  - Playwright con micrófono simulado en Chromium (`--use-fake-device-for-media-stream` y un WAV de prueba) y `/api/transcribe` simulado.
- **Verificación real:** frases ES/EN en dev con Groq, ruido de fondo sin «Jev» y tiempo de transcripción.

## Fase 2 — Jev habla

- **Antes de codificar:** confirmar en la doc de Gemini la forma REST exacta (streaming, `speech_metadata`, `response_format`) y elegir la voz oyendo 2 o 3 candidatas con el usuario.
- `api/speak.ts`: valida `{text ≤120, language}` y `X-Gemini-Api-Key`; llama a Gemini con `fetch` y estilo fijo; reenvía PCM en streaming; 401, 429 y 502 se distinguen para el plan B. Sin logs de texto ni clave.
- `src/creature/brain/geminiKeyStore.ts`: copia del patrón de `groqKeyStore` (`jevling.geminiKey`, `parseGeminiKey`).
- `src/creature/voice/speechAudio.ts`: reproduce PCM por fragmentos en el bus de voz de `appAudio`, con cancelación, firma de pitidos previa y aviso de fin.
- `useSpeechVoice`: elige voz Gemini o pitidos; la animación termina con el audio; con timeout de 3 s pasa a pitidos.
- `SettingsPanel`: sección «Voz de Jev» con guía, estado y aviso de privacidad de Google.
- Tests:
  - Vitest de API, key store, reproducción con streaming falso, plan B (401, 429 y timeout) y fin de animación.
  - Playwright de Ajustes (matriz) y respuesta con `/api/speak` simulado.
- **Verificación real:** respuestas ES/EN con clave real, latencia de voz y escucha de la voz elegida.

## Fase 3 — Plugins

- `api/_plugins/registry.ts` (tipos de plugin, esquemas de herramientas y límites) y `api/_plugins/github.ts` (con `_`: Vercel publica como función todo archivo de `api/` salvo las carpetas que empiezan por `_`) (5 herramientas, recorte de resultados, timeout y `GITHUB_TOKEN` opcional).
- `api/talk.ts`: el cuerpo acepta `plugins`; añade `tools` a la llamada en streaming; ejecuta `tool_calls` (≤2) y abre la segunda llamada; emite `tool`; revisa `UPSTREAM_TIMEOUT_MS` y `MAX_COMPLETION_TOKENS` con medición; actualiza el prompt (cuándo usar GitHub y cuándo redactar para WhatsApp).
- `speechBlocks.ts`: bloques `links` (solo URLs vistas en los resultados) y `whatsapp` (≤500, sin 7 o más dígitos).
- `ReplyBlocks.tsx` y `reply.css`: enlaces de fuente y tarjeta de WhatsApp; Home muestra «Buscando en GitHub…» con el evento `tool`.
- `src/features/settings`: sección Plugins y `pluginStore` (`jevling.plugins`).
- Tests:
  - Vitest de cada herramienta con `fetch` simulado, ciclo de `tool_calls`, URLs no vistas rechazadas, bloque `whatsapp` y plugins apagados.
  - Playwright de enlaces, WhatsApp y Ajustes.
- **Verificación real:** 6 preguntas de GitHub contrastadas con la API y 3 pedidos de WhatsApp.

## Fase 4 — Memoria en la nube

- **Antes de codificar:** el usuario configura Google OAuth en Supabase (`@supabase/supabase-js` ya está aprobada).
- `supabase/migrations/…_memories.sql`: tabla, CHECK de longitud y dígitos, disparador de 40 notas y políticas RLS de select, insert y delete propias.
- `src/lib/supabaseClient.ts` (carga diferida) y `src/features/account/` (estado de sesión, login y logout).
- `memoryStore.ts`: dos fuentes tras la misma interfaz (navegador y cuenta), cambio de fuente al iniciar o cerrar sesión e importación ofrecida.
- `MemoryPanel.tsx`: texto según la fuente, login e importación.
- Tests:
  - Vitest de la fuente de cuenta (cliente simulado), importación y caída sin conexión.
  - Prueba SQL/RLS contra el proyecto: sin sesión no se lee nada y un usuario no lee notas ajenas.
  - Playwright con sesión simulada.
- **Verificación real:** dos navegadores con la misma cuenta.

## Fase 5 — Claves claras

- **Antes de codificar:** confirmar en la doc de Groq y de Gemini la petición de listar modelos, que no gasta tokens ni frases de voz, y sus códigos ante una clave inválida.
- `api/check-key.ts`:
  - valida `{provider}` y la clave con `parseGroqKey`/`parseGeminiKey`;
  - llama a la lista de modelos con 4 s de timeout;
  - responde `active`, `rejected`, `limited` o `unknown`, con un límite de 10 por minuto por IP y sin logs;
  - Vite lo monta en desarrollo y `vercel.json` le da 10 s.
- `src/creature/brain/keyStatusStore.ts` (nuevo):
  - estado por proveedor;
  - `checkKey` con deduplicación y una comprobación por pestaña (`sessionStorage`);
  - `reportKeyResult(provider, status)` para el uso real.
  - Lo usan `speechClient`, `transcribeClient` y `geminiVoice`, que pasa `voiceProblem` a este estado.
- `KeySection`:
  - estado con color y texto, «Guardar y probar» y guía abierta sin clave;
  - aviso de prefijo del otro proveedor.
  - `SettingsPanel` sube el grupo «Claves» al principio.
- `SiteHeader`: punto ámbar en Ajustes y su nombre accesible. Textos ES/EN y tokens de `design.md`.
- Tests: Vitest de la API (proveedores, 200/401/403/429/500, timeout, cuerpo inválido y límite), del store (transiciones, una comprobación por pestaña y uso real), de `KeySection` y del punto de la cabecera.
- **Verificación real:** una clave buena y una mala de cada proveedor contra la API real, comprobando que Gemini no gasta frases de voz.

## Fase 6 — Plugins explicados

- `PLUGIN_TEXT` pasa a un catálogo `src/features/settings/pluginGuide.ts`: qué hace, qué no hace, límite y ejemplos ES/EN por plugin, compartido por Ajustes y Home.
- Ajustes › Plugins: los textos y los ejemplos tocables, desactivados con el plugin apagado. Tocar un ejemplo cierra Ajustes y llama a `submitContext(text, { direct: true })`.
- Home: sugerencias bajo el campo (hasta 3) con el campo vacío y sin mensajes en la sesión, solo de plugins encendidos, que se ocultan al enviar. Se aplica `design.md` (Home, `ContextWhisper`, teclado y movimiento reducido).
- Tests: Vitest del catálogo (ES y EN completos), de Ajustes (ejemplo desactivado o enviado) y de las sugerencias (visibles, ocultas tras enviar, filtradas por plugin, sin clave → aviso).

## Fase 7 — Límite de Groq en la app

- `api/talk.ts` y `api/transcribe.ts`: el 429 lleva `Retry-After` (de Groq, con tope de 60 s; sin él, 20).
- `src/creature/brain/groqCooldown.ts` (nuevo): espera separada para `chat` y `whisper`, con cuenta atrás.
- `speechClient` y `transcribeClient` leen la cabecera.
- Home desactiva enviar con «Groq necesita una pausa · N s»; `useHandsFree` descarta lo oído antes de transcribirlo y muestra «En pausa · N s».
- Tests: Vitest de las APIs (cabecera con y sin `retry-after`, tope), del cooldown (cuenta y fin), de Home (enviar desactivado y campo editable) y de manos libres (sin transcribir durante la pausa).

## Fase 8 — Evaluación

- `evals/run.ts`: carga los handlers con `ssrLoadModule` de Vite y lee `.env`. Filtros `decide`, `talk` y `--only`, más `--fresh` y `--pace`.
- `evals/cases/decide.json` y `evals/cases/talk.json`, con los casos y lo esperado. `evals/score.ts` tiene las reglas puras de la sección 5.4 y `evals/report.ts`, la tabla, las metas y la diferencia con la corrida anterior.
- Ritmo: 20 s por caso de habla y 2 s por decisión. Ante un 429, espera `Retry-After` y un reintento; si falla de nuevo, para y guarda lo medido.
- Caché en `evals/.cache/`, con la huella del caso y de `api/talk.ts` y `api/decide.ts`.
- `.gitignore`: `evals/results/` y `evals/.cache/`. `package.json`: script `eval`. Typecheck y ESLint cubren `evals/` con el tsconfig que corresponda.
- Tests: Vitest de `score.ts` (cada métrica con casos que pasan y que fallan) y de la caché (huella que cambia con el prompt).
- **Verificación real:** primera corrida completa con sus métricas en `task.md`, y metas ajustadas con aprobación. Una segunda corrida sin cambios no llama a ninguna API.

## Fase 9 — Cierre

- Reglas y textos: `AGENTS.md` (claves, persistencia en servidor y Supabase en el navegador), `design.md` (voz con palabras, escucha, plugins, persistencia y nota de Bob), `docs/architecture.md`, `docs/interaction.md`, `docs/README.md`, `README.md` (variables y pasos de configuración) y la copia de Historia ES/EN.
- `.env.example`: `GEMINI_TTS_MODEL`, `GITHUB_TOKEN`, `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY`.
- Listón de calidad: los 20 casos reales con resultados en `task.md`. Los puntos de GitHub y WhatsApp salen de `npm run eval`.
- `README.md`: cómo poner las claves, qué significa el punto de Ajustes y cómo correr `npm run eval`.
- Unit tests afectados, sin CI/CD ni e2e (cambio pedido por el usuario el 2026-11-02), y capturas en `.dev/evidence/assistant/`. Se comprueba que `dist/` no contiene secretos.

## Riesgos

- **Privacidad del micrófono:** manos libres envía a Groq cada frase que oye, aunque no diga «Jev». Se mitiga con un indicador siempre visible, apagado automático, frases sin «Jev» descartadas sin mostrarse y audio nunca guardado.
- **Cuota de Groq:** Whisper y el chat comparten la clave del visitante (chat: 8000 TPM, unos 5 mensajes por minuto, medido el 2026-11-03; Home avisa que espere). Cada frase oída consume cuota de Whisper, así que se descartan las frases muy cortas o sin voz antes de enviarlas.
- **Eco:** Jev podría oírse a sí mismo. Se mitiga con cancelación de eco e ignorando lo oído mientras piensa y habla.
- **Detector de voz por energía:** puede fallar con ruido. Si falla, se propone `@ricky0123/vad-web` con aprobación.
- **Gemini TTS:** la cuota gratuita es del proyecto de Google de cada visitante: 10 frases al día, medidas el 2026-11-03. El nivel gratuito usa el texto para mejorar productos de Google. Se mitiga con el plan B de pitidos y avisos fijos.
- **Herramientas con `gpt-oss-20b`:** puede elegir mal la herramienta o no usarla. Se mitiga con un prompt con ejemplos, y `GROQ_MODEL` permite probar `gpt-oss-120b`. Se mide en la fase 3.
- **Tiempo de función en Vercel:** dos llamadas a Groq y una a GitHub en el mismo pedido. Se miden los tiempos y se ajustan el timeout y `maxDuration`.
- **Autenticación:** errores en las URLs de retorno o en la RLS exponen datos. Se mitiga con migración revisada, prueba RLS real y ningún secreto en el navegador.
- **Evaluación y cuota:** una corrida completa gasta unas 20 respuestas de Groq (más si hay reintentos) y puede agotar el límite por minuto del visitante que comparte la clave. Se mitiga con el ritmo, la caché, la parada ante un segundo 429 y los filtros por grupo. Las reglas no miden tono ni utilidad: eso queda para la escucha del usuario.
- **Comprobar claves:** la clave viaja al servidor también al comprobarla. Se mitiga con una comprobación por pestaña, sin logs, y con el texto de Ajustes actualizado.
- **Muchos archivos:** las cinco fases tocan API, cerebro, voz, Ajustes, Home y Supabase. Cada fase se revisa por separado.
- **Carácter de Jev:** pasa de criatura de pitidos a hablar con palabras. La firma de pitidos y el estilo juguetón conservan su identidad, y Features mantiene los pitidos.
