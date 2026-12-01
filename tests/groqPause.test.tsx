// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CharacterController } from "../src/character/useCharacterController";
import App from "../src/App";
import ContextWhisper from "../src/components/ContextWhisper";
import SettingsPanel from "../src/features/settings/SettingsPanel";
import { groqCooldown } from "../src/creature/brain/groqCooldown";
import { clearGroqKey, saveGroqKey } from "../src/creature/brain/groqKeyStore";
import { keyStatusStore } from "../src/creature/brain/keyStatusStore";
import { takeAskedJev } from "../src/stores/askJevStore";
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

/** `/api/talk` answers Groq's limit with a 2 s wait; the key check and decisions answer as usual. */
function limitedFetch() {
  const talked: string[] = [];
  vi.stubGlobal("fetch", vi.fn((url: RequestInfo | URL, init?: RequestInit) => {
    if (String(url) === "/api/check-key") return Promise.resolve(jsonResponse({ status: "active" }));
    if (String(url) === "/api/decide") return Promise.resolve(jsonResponse(decision()));
    talked.push((JSON.parse(String(init?.body)) as { message: string }).message);
    return Promise.resolve(new Response(JSON.stringify({ error: "Speech quota exceeded" }), { status: 429, headers: { "Retry-After": "2" } }));
  }));
  return talked;
}

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  window.history.replaceState(null, "", "/");
  preferencesStore.setState({ language: "es", theme: "light", themePreference: "system", plugins: DEFAULT_PLUGINS });
  settingsDialogStore.setState({ open: false, memory: false, opener: null });
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  vi.stubGlobal("scrollTo", vi.fn());
  takeAskedJev();
  keyStatusStore.reset();
});
afterEach(() => {
  cleanup();
  groqCooldown.reset();
  clearGroqKey();
  keyStatusStore.reset();
});

describe("Groq's chat pause on Home", () => {
  it("counts down, keeps the field editable with send off, sends nothing by itself and ends", async () => {
    saveGroqKey(KEY);
    const talked = limitedFetch();
    render(<App />);
    await screen.findByTestId("character");
    // A suggestion goes straight to /api/talk, which answers with Groq's limit.
    fireEvent.click(within(screen.getByRole("navigation", { name: "Prueba a decirle" })).getByRole("button", { name: "¿Qué puedes hacer?" }));
    await screen.findByText("Groq necesita una pausa · 2 s");

    const field = screen.getByRole("textbox") as HTMLInputElement;
    const send = screen.getByRole("button", { name: "Enviar a Jev" }) as HTMLButtonElement;
    fireEvent.change(field, { target: { value: "Otra vez" } });
    expect(field.value).toBe("Otra vez");
    expect(send.disabled).toBe(true);
    fireEvent.submit(field.closest("form")!);
    expect(field.value).toBe("Otra vez");

    await screen.findByText("Groq necesita una pausa · 1 s", undefined, { timeout: 1500 });
    await waitFor(() => expect(screen.queryByText(/Groq necesita una pausa/)).toBeNull(), { timeout: 2000 });
    expect(send.disabled).toBe(false);
    expect(field.value).toBe("Otra vez");
    expect(talked).toEqual(["¿Qué puedes hacer?"]);
  });
});

describe("during Groq's chat pause", () => {
  it("the field keeps a draft that Enter does not send", () => {
    const submit = vi.fn();
    render(<ContextWhisper context="" onSubmit={submit} onClear={vi.fn()} sendPaused />);
    const field = screen.getByRole("textbox") as HTMLInputElement;
    fireEvent.change(field, { target: { value: "Hola" } });
    expect((screen.getByRole("button", { name: "Enviar a Jev" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.submit(field.closest("form")!);
    expect(submit).not.toHaveBeenCalled();
    expect(field.value).toBe("Hola");
  });

  it("the examples in Ajustes wait and say for how long", () => {
    act(() => groqCooldown.start("chat", 9));
    render(<SettingsPanel onClose={vi.fn()} onOpenMemory={vi.fn()} onTryExample={vi.fn()} />);
    const examples = within(screen.getByRole("group", { name: "Ejemplos de GitHub" }));
    expect(examples.getByText("Groq necesita una pausa · 9 s")).toBeTruthy();
    for (const button of examples.getAllByRole("button")) expect((button as HTMLButtonElement).disabled).toBe(true);
  });

  it("hands-free says it is paused and announces it once, without the countdown", () => {
    render(<ContextWhisper context="" onSubmit={vi.fn()} onClear={vi.fn()} listen={{ status: "listening", notice: null, heard: "", pause: 12, onToggle: vi.fn() }} />);
    expect(screen.getByText("En pausa · 12 s")).toBeTruthy();
    expect(screen.getAllByRole("status").map(node => node.textContent)).toContain("Groq llegó a su límite. Espera un momento.");
  });
});
