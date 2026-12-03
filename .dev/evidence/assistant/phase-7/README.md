# Fase 7 — pausa de Groq en navegador real

Evidencia del 2026-12-02 con el dev server (`npx vite --port 5179 --strictPort`) y el Chromium de Playwright, sin GPU. `/api/talk` y `/api/transcribe` responden un 429 simulado con `Retry-After` (6 s el chat, 15 s Whisper); `/api/check-key` responde `active`. La clave guardada es falsa: no se llama a Groq. El micrófono es el falso de Chromium con una frase de Windows SAPI («Oye Jev, ¿qué carreras puedo estudiar en la universidad?», con 2 s de silencio antes y después) que se repite.

## Cómo repetir

```powershell
npx vite --port 5179 --strictPort
# speech-padded.wav: WAV mono de 48 kHz de cualquier frase hablada, con silencio alrededor
node .dev/evidence/assistant/phase-7/verify.mjs <proyecto> <carpeta de salida> <speech-padded.wav>
```

`NO_SHOT=1` evita la captura de manos libres: la captura bloquea la página más de 1 s y la cuenta salta un número, aunque termina a su hora (la cuenta se calcula desde la hora de fin). `ONLY_WHISPER=1` corre solo manos libres.

## Resultado

27/27 PASS con `NO_SHOT=1`: escritorio claro y móvil oscuro de 390 px (aviso con cuenta, lector sin la cuenta, campo editable, enviar desactivado, Enter no envía, la cuenta baja, ejemplos de Ajustes desactivados con la cuenta, al terminar vuelve enviar con el borrador, una sola petición a `/api/talk` y ninguna a `/api/decide`, sin errores de página) y manos libres (15 → 0 de uno en uno en 15,0 s, ninguna frase a Whisper durante la pausa, después escucha y la frase siguiente sí va a Whisper).

`linea-*.png`: con las sugerencias de Inicio visibles, la línea de manos libres queda bajo el borde de la ventana (ver `task.md`).
