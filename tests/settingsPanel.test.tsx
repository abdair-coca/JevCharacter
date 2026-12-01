// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import SettingsPanel from "../src/features/settings/SettingsPanel";
import { clearGroqKey, readGroqKey } from "../src/creature/brain/groqKeyStore";
import { clearGeminiKey, readGeminiKey } from "../src/creature/brain/geminiKeyStore";
import { keyStatusStore } from "../src/creature/brain/keyStatusStore";
import { accountStore } from "../src/features/account/accountStore";
import { preferencesStore } from "../src/stores/preferencesStore";

vi.mock("../src/lib/motionTokens", () => ({ useUiMotion: () => ({ duration: 0 }), useOrganicMotion: () => ({ spring: { duration: 0 } }) }));

const KEY = "gsk_test_visible_key_1234567890";
const NO_KEY = "Sin clave, Jev no puede generar respuestas habladas.";
const GOOGLE_KEY = "AIza_test_visible_key_1234567890";
const CHECKING = "Comprobando la clave…";
const GROQ_ACTIVE = "Activa: Jev puede hablar y escucharte.";
const VOICE_ACTIVE = "Activa: Jev habla con su voz.";
const groq = () => within(screen.getByRole("region", { name: "Clave de Groq" }));
const voice = () => within(screen.getByRole("region", { name: "Voz de Jev (Google)" }));

afterEach(() => {
  cleanup();
  accountStore.setState({ status: "unavailable", email: null, failed: false });
});
beforeEach(() => {
  window.localStorage.clear();
  clearGroqKey();
  clearGeminiKey();
  keyStatusStore.reset();
  window.sessionStorage.clear();
  preferencesStore.setState({ language: "es", theme: "light", themePreference: "system", sound: true, jevColor: "violet" });
});

describe("settings panel", () => {
  it("shows the account only when login exists: sign in, or who is signed in and sign out", () => {
    const { unmount } = render(<SettingsPanel onClose={vi.fn()} onOpenMemory={vi.fn()} />);
    expect(screen.queryByRole("region", { name: "Cuenta" })).toBeNull();
    unmount();

    act(() => accountStore.setState({ status: "signedOut" }));
    render(<SettingsPanel onClose={vi.fn()} onOpenMemory={vi.fn()} />);
    const account = () => within(screen.getByRole("region", { name: "Cuenta" }));
    expect(account().getByRole("button", { name: "Iniciar sesión con Google" })).toBeTruthy();
    act(() => accountStore.setState({ status: "connecting" }));
    expect((account().getByRole("button", { name: "Conectando…" }) as HTMLButtonElement).disabled).toBe(true);
    act(() => accountStore.setState({ status: "signedIn", email: "ana@example.com" }));
    expect(account().getByRole("status").textContent).toBe("Sesión iniciada como ana@example.com");
    expect(account().getByRole("button", { name: "Cerrar sesión" })).toBeTruthy();
  });

  it("is a modal dialog named Ajustes, focuses its title and closes with Escape", () => {
    const onClose = vi.fn();
    render(<SettingsPanel onClose={onClose} onOpenMemory={vi.fn()} />);
    expect(screen.getByRole("dialog", { name: "Ajustes" }).getAttribute("aria-modal")).toBe("true");
    expect(document.activeElement?.textContent).toBe("Ajustes");
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("turns Jev's sound off and on without changing the other preferences", () => {
    render(<SettingsPanel onClose={vi.fn()} onOpenMemory={vi.fn()} />);
    const sound = screen.getByRole("button", { name: "Sonido de Jev" });
    expect(sound.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(sound);
    expect(sound.getAttribute("aria-pressed")).toBe("false");
    expect(preferencesStore.getState()).toMatchObject({ sound: false, theme: "light", language: "es" });
    fireEvent.click(sound);
    expect(preferencesStore.getState().sound).toBe(true);
  });

  it("picks Jev's color from the fixed palette and remembers it in this browser", () => {
    render(<SettingsPanel onClose={vi.fn()} onOpenMemory={vi.fn()} />);
    const group = screen.getByRole("group", { name: "Color de Jev" });
    expect(group.querySelectorAll("button")).toHaveLength(6);
    expect(screen.getByRole("button", { name: "Morado" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Cian" }));
    expect(screen.getByRole("button", { name: "Cian" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "Morado" }).getAttribute("aria-pressed")).toBe("false");
    expect(preferencesStore.getState()).toMatchObject({ jevColor: "cyan", sound: true, language: "es" });
    expect(window.localStorage.getItem("jevling.jevColor")).toBe(JSON.stringify("cyan"));
  });

  it("opens Jev's memory from Ajustes", () => {
    const onOpenMemory = vi.fn();
    render(<SettingsPanel onClose={vi.fn()} onOpenMemory={onOpenMemory} />);
    const memory = screen.getByRole("button", { name: "Memoria" });
    expect(memory.getAttribute("aria-haspopup")).toBe("dialog");
    fireEvent.click(memory);
    expect(onOpenMemory).toHaveBeenCalledOnce();
  });

  it("offers diagnostics only where there are signals to show, as a toggle", () => {
    const { rerender } = render(<SettingsPanel onClose={vi.fn()} onOpenMemory={vi.fn()} />);
    expect(screen.queryByRole("button", { name: "Diagnóstico" })).toBeNull();
    const onToggle = vi.fn();
    rerender(<SettingsPanel onClose={vi.fn()} onOpenMemory={vi.fn()} diagnostics={{ active: true, onToggle }} />);
    const diagnostics = screen.getByRole("button", { name: "Diagnóstico" });
    expect(diagnostics.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(diagnostics);
    expect(onToggle).toHaveBeenCalledOnce();
  });

  it("changes the interface language and the dialog follows it", () => {
    render(<SettingsPanel onClose={vi.fn()} onOpenMemory={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "English" }));
    expect(screen.getByRole("button", { name: "English" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "Español" }).getAttribute("aria-pressed")).toBe("false");
    expect(screen.getByRole("dialog", { name: "Settings" })).toBeTruthy();
    expect(preferencesStore.getState()).toMatchObject({ language: "en", theme: "light" });
  });

  it("puts the keys first, in their own group that says which one Jev needs", () => {
    render(<SettingsPanel onClose={vi.fn()} onOpenMemory={vi.fn()} />);
    const regions = screen.getAllByRole("region");
    expect(regions[0].getAttribute("aria-labelledby")).toBe(screen.getByRole("heading", { name: "Claves" }).id);
    expect(within(regions[0]).getByText("Con la clave de Groq, Jev habla y te escucha. La de Google es opcional: le da su voz.")).toBeTruthy();
    expect(within(regions[0]).getByRole("region", { name: "Clave de Groq" })).toBeTruthy();
    expect(within(regions[0]).getByRole("region", { name: "Voz de Jev (Google)" })).toBeTruthy();
  });

  it("saves a well-formed Groq key, tests it with /api/check-key and says it is active", async () => {
    const fetchMock = answerChecks({ groq: "active" });
    render(<SettingsPanel onClose={vi.fn()} onOpenMemory={vi.fn()} />);
    expect(groq().getByRole("status").textContent).toBe(NO_KEY);
    const input = screen.getByLabelText("Clave API") as HTMLInputElement;
    expect(input.type).toBe("password");
    fireEvent.change(input, { target: { value: `  ${KEY}  ` } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar y probar" }));
    expect(readGroqKey()).toBe(KEY);
    expect(window.localStorage.getItem("jevling.groqKey")).toBe(JSON.stringify(KEY));
    expect(input.value).toBe("");
    expect(groq().getByRole("status").textContent).toBe(CHECKING);
    await waitFor(() => expect(groq().getByRole("status").textContent).toBe(GROQ_ACTIVE));
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/check-key");
    expect(init?.method).toBe("POST");
    expect(new Headers(init?.headers).get("x-groq-api-key")).toBe(KEY);
    expect(JSON.parse(String(init?.body))).toEqual({ provider: "groq" });
    expect(screen.getByRole("button", { name: "Borrar clave" })).toBeTruthy();
    // The save button is disabled now; focus must not fall back to the page, or Escape stops working.
    await waitFor(() => expect(document.activeElement).toBe(input));
  });

  it("says when Groq rejects the key, or when it could not be checked", async () => {
    answerChecks({ groq: "rejected" });
    render(<SettingsPanel onClose={vi.fn()} onOpenMemory={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("Clave API"), { target: { value: KEY } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar y probar" }));
    await waitFor(() => expect(groq().getByRole("status").textContent).toBe("Groq rechazó la clave. Revisa que la copiaste entera o crea otra."));
    expect(groq().getByRole("status").getAttribute("data-status")).toBe("rejected");

    // Offline: the key stays saved and the next real reply settles it.
    vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new Error("offline"))));
    fireEvent.change(screen.getByLabelText("Clave API"), { target: { value: `${KEY}x` } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar y probar" }));
    await waitFor(() => expect(groq().getByRole("status").textContent).toBe("Clave guardada. No pude comprobarla ahora; se confirmará cuando Jev la use."));
    expect(readGroqKey()).toBe(`${KEY}x`);
  });

  it("opens the guide while there is no key, linking to Groq's console in a new tab", async () => {
    answerChecks({ groq: "active" });
    render(<SettingsPanel onClose={vi.fn()} onOpenMemory={vi.fn()} />);
    const guide = screen.getByText("¿Cómo consigo mi clave?").closest("details")!;
    expect(guide.open).toBe(true);
    expect([...guide.querySelectorAll("li")].map(step => step.textContent)).toEqual([
      "Abre la consola de Groq (se abre en otra pestaña) ↗ e inicia sesión. Crear la cuenta es gratis.",
      "En «API Keys», pulsa «Create API Key».",
      "Ponle un nombre, como «Jev», y copia la clave. Empieza con gsk_ y Groq solo la muestra una vez.",
      "Pégala en el campo de abajo y pulsa «Guardar y probar».",
    ]);
    const link = guide.querySelector("a")!;
    expect(link.href).toBe("https://console.groq.com/keys");
    expect(link.target).toBe("_blank");
    expect(link.rel).toBe("noopener noreferrer");

    fireEvent.change(screen.getByLabelText("Clave API"), { target: { value: KEY } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar y probar" }));
    await waitFor(() => expect(guide.open).toBe(false));
  });

  it("rejects a malformed key, saves nothing and points the error at the field", () => {
    render(<SettingsPanel onClose={vi.fn()} onOpenMemory={vi.fn()} />);
    const input = screen.getByLabelText("Clave API");
    fireEvent.change(input, { target: { value: "corta" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar y probar" }));
    expect(readGroqKey()).toBeNull();
    expect(window.localStorage.getItem("jevling.groqKey")).toBeNull();
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(input.getAttribute("aria-describedby")).toBe(screen.getByText("Revisa la clave: debe tener entre 20 y 200 caracteres, sin espacios.").id);
  });

  it("refuses a key pasted in the other provider's field and says where it goes", () => {
    const fetchMock = answerChecks({});
    render(<SettingsPanel onClose={vi.fn()} onOpenMemory={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("Clave API"), { target: { value: GOOGLE_KEY } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar y probar" }));
    expect(readGroqKey()).toBeNull();
    expect(groq().getByText("Esa parece una clave de Google (empieza con AIza). Va en «Voz de Jev (Google)».")).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Clave de voz"), { target: { value: KEY } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar y probar clave de voz" }));
    expect(readGeminiKey()).toBeNull();
    expect(voice().getByText("Esa parece una clave de Groq (empieza con gsk_). Va en «Clave de Groq».")).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("removes the saved key and reports that Jev has none again", async () => {
    answerChecks({ groq: "active" });
    render(<SettingsPanel onClose={vi.fn()} onOpenMemory={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("Clave API"), { target: { value: KEY } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar y probar" }));
    await waitFor(() => expect(groq().getByRole("status").textContent).toBe(GROQ_ACTIVE));
    fireEvent.click(screen.getByRole("button", { name: "Borrar clave" }));
    expect(readGroqKey()).toBeNull();
    expect(window.localStorage.getItem("jevling.groqKey")).toBeNull();
    expect(groq().getByRole("status").textContent).toBe(NO_KEY);
    expect(screen.queryByRole("button", { name: "Borrar clave" })).toBeNull();
  });

  it("keeps Jev's voice key apart: saved in this browser, tested, with Google's free-tier note", async () => {
    answerChecks({ gemini: "active" });
    render(<SettingsPanel onClose={vi.fn()} onOpenMemory={vi.fn()} />);
    expect(voice().getByRole("status").textContent).toBe("Sin clave, Jev habla con sus pitidos.");
    expect(voice().getByText("En el nivel gratuito, Google puede usar el texto que Jev dice para mejorar sus productos.")).toBeTruthy();
    expect(voice().getByText(/Google da pocas frases de voz al día/)).toBeTruthy();
    const input = screen.getByLabelText("Clave de voz") as HTMLInputElement;
    expect(input.type).toBe("password");
    fireEvent.change(input, { target: { value: GOOGLE_KEY } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar y probar clave de voz" }));
    expect(readGeminiKey()).toBe(GOOGLE_KEY);
    expect(window.localStorage.getItem("jevling.geminiKey")).toBe(JSON.stringify(GOOGLE_KEY));
    expect(readGroqKey()).toBeNull();
    await waitFor(() => expect(voice().getByRole("status").textContent).toBe(VOICE_ACTIVE));
    await waitFor(() => expect(document.activeElement).toBe(input));

    fireEvent.click(screen.getByRole("button", { name: "Borrar clave de voz" }));
    expect(readGeminiKey()).toBeNull();
    expect(voice().getByRole("status").textContent).toBe("Sin clave, Jev habla con sus pitidos.");
  });

  it("links the voice key guide to Google AI Studio in a new tab", () => {
    render(<SettingsPanel onClose={vi.fn()} onOpenMemory={vi.fn()} />);
    const link = voice().getByText("¿Cómo consigo la clave de voz?").closest("details")!.querySelector("a")!;
    expect(link.href).toBe("https://aistudio.google.com/apikey");
    expect(link.target).toBe("_blank");
    expect(link.rel).toBe("noopener noreferrer");
  });

  it("says when Google refuses the voice key or its quota ran out, and a new key is tested again", async () => {
    answerChecks({ gemini: "rejected" });
    render(<SettingsPanel onClose={vi.fn()} onOpenMemory={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("Clave de voz"), { target: { value: GOOGLE_KEY } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar y probar clave de voz" }));
    await waitFor(() => expect(voice().getByRole("status").textContent).toBe("Google rechazó la clave. Mientras tanto, Jev habla con sus pitidos."));
    // A real reply that ran into the daily quota.
    act(() => keyStatusStore.report("gemini", GOOGLE_KEY, "limited"));
    expect(voice().getByRole("status").textContent).toBe("Se agotó la cuota gratuita de Google por ahora. Jev habla con sus pitidos hasta que se renueve.");

    answerChecks({ gemini: "active" });
    fireEvent.change(screen.getByLabelText("Clave de voz"), { target: { value: `${GOOGLE_KEY}x` } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar y probar clave de voz" }));
    await waitFor(() => expect(voice().getByRole("status").textContent).toBe(VOICE_ACTIVE));
  });
});

/** Answers /api/check-key with the given result per provider; `unknown` when none is given. */
function answerChecks(results: Partial<Record<"groq" | "gemini", string>>) {
  const fetchMock = vi.fn((_url: RequestInfo | URL, init?: RequestInit) => {
    const { provider } = JSON.parse(String(init?.body)) as { provider: "groq" | "gemini" };
    const status = results[provider] ?? "unknown";
    return Promise.resolve(new Response(JSON.stringify({ status }), { status: status === "active" ? 200 : 401 }));
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}
