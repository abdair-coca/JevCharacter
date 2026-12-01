// @vitest-environment jsdom
import { StrictMode } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CharacterController } from "../src/character/useCharacterController";
import App from "../src/App";
import SettingsPanel from "../src/features/settings/SettingsPanel";
import { homeSuggestions, PLUGIN_GUIDE } from "../src/features/settings/pluginGuide";
import { clearGroqKey, saveGroqKey } from "../src/creature/brain/groqKeyStore";
import { keyStatusStore } from "../src/creature/brain/keyStatusStore";
import { SPEECH_PLUGINS } from "../src/creature/brain/speechProtocol";
import { messages } from "../src/i18n/messages";
import { askJev, takeAskedJev, useAskedJev } from "../src/stores/askJevStore";
import { DEFAULT_PLUGINS, preferencesStore } from "../src/stores/preferencesStore";
import { settingsDialogStore } from "../src/stores/settingsDialogStore";
import { decision, jsonResponse } from "./helpers";

vi.mock("../src/lib/motionTokens", () => ({
  useUiMotion: () => ({ duration: 0 }), useFeedbackScale: () => 1,
  useThemeIconMotion: () => ({ turn: 0, scale: 1 }),
  useOrganicMotion: () => ({ reduced: true, breathe: 4.8, consider: 1.6, stagger: 0, scale: 1, revealScale: 1, pressScale: 1, turn: 0, opacityLow: 0.22, opacityHigh: 0.52, spring: { duration: 0 } }),
}));
vi.mock("../src/pages/FeaturesPage", () => ({ default: () => <main><h1 data-page-route="/features">Capacidades</h1></main> }));
vi.mock("../src/pages/AboutPage", () => ({ default: () => <main><h1 data-page-route="/about">Historia</h1></main> }));
vi.mock("../src/components/Character", async () => {
  const { forwardRef, useImperativeHandle } = await import("react");
  const controller = {
    stop: vi.fn(), think: vi.fn(), idle: vi.fn(), talk: vi.fn(), speak: vi.fn(), playFor: vi.fn(),
    play: vi.fn(), morph: vi.fn(), bump: vi.fn(), answer: vi.fn(), sequence: vi.fn(),
    hello: vi.fn(), ghost: vi.fn(), flower: vi.fn(), cloud: vi.fn(),
  } as unknown as CharacterController;
  return { default: forwardRef<CharacterController, { active?: boolean }>(function MockCharacter({ active }, ref) {
    useImperativeHandle(ref, () => controller, []);
    return <div data-testid="character" data-active={active} />;
  }) };
});

const KEY = "gsk_test_visible_key_1234567890";
const GITHUB = "¿Qué cambió en facebook/react esta semana?";
const WHATSAPP = "Escribe por WhatsApp que llego tarde";
const GENERAL = "¿Qué puedes hacer?";

/**
 * Records what Home sends: `/api/talk` answers one sentence after a short wait, as a real reply does (one that
 * arrived at once would hide a request cut while Home wakes up); the key check and decisions answer too.
 */
function homeFetch() {
  const encoder = new TextEncoder();
  const talked: string[] = [];
  const fetchMock = vi.fn((url: RequestInfo | URL, init?: RequestInit) => {
    if (String(url) === "/api/check-key") return Promise.resolve(jsonResponse({ status: "active" }));
    if (String(url) === "/api/decide") return Promise.resolve(jsonResponse(decision()));
    talked.push((JSON.parse(String(init?.body)) as { message: string }).message);
    const signal = init?.signal;
    return new Promise<Response>((resolve, reject) => {
      const timer = setTimeout(() => {
        const body = new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(encoder.encode('event: spoken\ndata: {"text":"Ahí va."}\n\nevent: done\ndata: {}\n\n'));
            controller.close();
          },
        });
        resolve(new Response(body, { status: 200, headers: { "Content-Type": "text/event-stream" } }));
      }, 60);
      signal?.addEventListener("abort", () => { clearTimeout(timer); reject(new DOMException("Aborted", "AbortError")); });
    });
  });
  vi.stubGlobal("fetch", fetchMock);
  return { fetchMock, talked, decided: () => fetchMock.mock.calls.filter(([url]) => String(url) === "/api/decide").length };
}

const suggestions = () => screen.queryByRole("navigation", { name: "Prueba a decirle" });

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  window.history.replaceState(null, "", "/");
  preferencesStore.setState({ language: "es", theme: "light", themePreference: "system", plugins: DEFAULT_PLUGINS });
  settingsDialogStore.setState({ open: false, memory: false, opener: null });
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  vi.stubGlobal("scrollTo", vi.fn());
  takeAskedJev();
  clearGroqKey();
  keyStatusStore.reset();
});
afterEach(() => {
  cleanup();
  clearGroqKey();
  keyStatusStore.reset();
});

describe("plugin guide", () => {
  it("explains every plugin and its examples in both languages", () => {
    for (const plugin of SPEECH_PLUGINS) {
      const guide = PLUGIN_GUIDE[plugin];
      const keys = [guide.name, guide.does, guide.doesNot, guide.limit, guide.examplesLabel, ...guide.examples];
      for (const key of keys) {
        expect(messages.es[key].trim()).not.toBe("");
        expect(messages.en[key].trim()).not.toBe("");
      }
      expect(guide.examples.length).toBeGreaterThanOrEqual(2);
    }
  });

  it("suggests the first example of each plugin that is on, then a general one", () => {
    expect(homeSuggestions({ github: true, whatsapp: true })).toEqual(["pluginGithubExample1", "pluginWhatsappExample1", "suggestGeneral"]);
    expect(homeSuggestions({ github: false, whatsapp: true })).toEqual(["pluginWhatsappExample1", "suggestGeneral"]);
    expect(homeSuggestions({ github: false, whatsapp: false })).toEqual(["suggestGeneral"]);
  });

  it("hands a sentence asked from Ajustes to Home once", () => {
    let seen: string | null = "unset";
    function Probe() {
      seen = useAskedJev();
      return null;
    }
    render(<Probe />);
    act(() => askJev("hola"));
    expect(seen).toBe("hola");
    expect(takeAskedJev()).toBe("hola");
    expect(takeAskedJev()).toBeNull();
  });
});

describe("Ajustes › Plugins explains what each one does", () => {
  it("says what it does, what it never does and its limit, linked to the switch", () => {
    render(<SettingsPanel onClose={vi.fn()} onOpenMemory={vi.fn()} onTryExample={vi.fn()} />);
    const plugins = within(screen.getByRole("region", { name: "Plugins" }));
    const github = plugins.getByRole("button", { name: "GitHub" });
    const guide = document.getElementById(github.getAttribute("aria-describedby")!)!;
    expect(guide.textContent).toContain("No escribe nada en GitHub ni ve repositorios privados.");
    expect(guide.textContent).toContain("60 por hora");
    const whatsapp = plugins.getByRole("button", { name: "WhatsApp" });
    expect(document.getElementById(whatsapp.getAttribute("aria-describedby")!)!.textContent).toContain("No envía nada solo");
  });

  it("sends an example to Jev, and waits with the plugin off", () => {
    const onTryExample = vi.fn();
    render(<SettingsPanel onClose={vi.fn()} onOpenMemory={vi.fn()} onTryExample={onTryExample} />);
    const examples = within(screen.getByRole("group", { name: "Ejemplos de GitHub" }));
    expect(examples.getByText("Pruébalo:")).toBeTruthy();
    expect(examples.getAllByRole("button")).toHaveLength(3);
    fireEvent.click(examples.getByRole("button", { name: GITHUB }));
    expect(onTryExample).toHaveBeenCalledExactlyOnceWith(GITHUB);

    fireEvent.click(screen.getByRole("button", { name: "GitHub" }));
    expect(examples.getByText("Enciéndelo para probar.")).toBeTruthy();
    for (const button of examples.getAllByRole("button")) expect((button as HTMLButtonElement).disabled).toBe(true);
    expect((within(screen.getByRole("group", { name: "Ejemplos de WhatsApp" })).getByRole("button", { name: WHATSAPP }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("follows the interface language", () => {
    act(() => preferencesStore.getState().setLanguage("en"));
    render(<SettingsPanel onClose={vi.fn()} onOpenMemory={vi.fn()} onTryExample={vi.fn()} />);
    expect(within(screen.getByRole("group", { name: "GitHub examples" })).getByRole("button", { name: "What changed in facebook/react this week?" })).toBeTruthy();
  });
});

describe("Home suggestions", () => {
  it("offers one per plugin and a general one, and sends the chosen one straight to Jev", async () => {
    saveGroqKey(KEY);
    const { talked, decided } = homeFetch();
    render(<App />);
    await screen.findByTestId("character");
    const nav = within(suggestions()!);
    expect(nav.getAllByRole("button").map(button => button.textContent)).toEqual([GITHUB, WHATSAPP, GENERAL]);
    fireEvent.click(nav.getByRole("button", { name: GITHUB }));
    await waitFor(() => expect(talked).toEqual([GITHUB]));
    expect(decided()).toBe(0);
    await waitFor(() => expect(suggestions()).toBeNull());
  });

  it("leaves out a plugin that is off, and hides while a draft is written", async () => {
    preferencesStore.setState({ plugins: { github: false, whatsapp: true } });
    homeFetch();
    render(<App />);
    await screen.findByTestId("character");
    expect(within(suggestions()!).getAllByRole("button").map(button => button.textContent)).toEqual([WHATSAPP, GENERAL]);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Hola" } });
    await waitFor(() => expect(suggestions()).toBeNull());
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "" } });
    await waitFor(() => expect(suggestions()).not.toBeNull());
  });

  it("goes away for the session once something is sent", async () => {
    homeFetch();
    render(<App />);
    await screen.findByTestId("character");
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Hola" } });
    fireEvent.submit(screen.getByRole("textbox").closest("form")!);
    await waitFor(() => expect(screen.getByRole("button", { name: "Borrar conversación" })).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "Borrar conversación" }));
    expect(suggestions()).toBeNull();
  });
});

describe("an example from Ajustes", () => {
  it("on Home, closes Ajustes and Jev answers it", async () => {
    saveGroqKey(KEY);
    const { talked } = homeFetch();
    render(<App />);
    await screen.findByTestId("character");
    fireEvent.click(screen.getByRole("button", { name: /^Ajustes/ }));
    const dialog = await screen.findByRole("dialog", { name: "Ajustes" });
    fireEvent.click(within(dialog).getByRole("button", { name: WHATSAPP }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(talked).toEqual([WHATSAPP]));
  });

  it("from another view, takes you Home and Jev answers it there", async () => {
    saveGroqKey(KEY);
    const { talked } = homeFetch();
    window.history.replaceState(null, "", "/about");
    // Home mounts for the first time here; StrictMode, as in main.tsx, runs its effects twice on mount.
    render(<StrictMode><App /></StrictMode>);
    await screen.findByRole("heading", { name: "Historia" });
    fireEvent.click(screen.getByRole("button", { name: /^Ajustes/ }));
    const dialog = await screen.findByRole("dialog", { name: "Ajustes" });
    fireEvent.click(within(dialog).getByRole("button", { name: GITHUB }));
    await waitFor(() => expect(window.location.pathname).toBe("/"));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(talked).toEqual([GITHUB]));
    // The request must survive Home waking up: Jev says the answer instead of staying stuck deciding.
    await waitFor(() => expect(document.querySelector(".speech-caption")?.textContent).toBe("Ahí va."));
  });
});
