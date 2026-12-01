import { lazy, Suspense, useCallback, useEffect, useEffectEvent, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { AnimatePresence, m } from "motion/react";
import BrainHUD from "../components/BrainHUD";
import ContextWhisper from "../components/ContextWhisper";
import PromptSuggestions from "../components/PromptSuggestions";
import { takeAskedJev, useAskedJev } from "../stores/askJevStore";
import DebugPanel from "../components/DebugPanel";
import type { CharacterController } from "../character/useCharacterController";
import { useCreatureBrain } from "../hooks/useCreatureBrain";
import { usePointerSensor } from "../creature/sensors/pointerSensor";
import { useTranslation } from "../i18n/useTranslation";
import { useUiMotion } from "../lib/motionTokens";
import { usePreferences } from "../stores/preferencesStore";
import { setDiagnostics, toggleDiagnostics, useDiagnosticsActive } from "../stores/diagnosticsStore";
import { usePageVisibility } from "../hooks/usePageVisibility";
import { useReducedMotionPreference } from "../hooks/useReducedMotionPreference";
import { executeDecisionAction } from "../creature/rive/riveReactionAdapter";
import type { SpeechCaption as Caption } from "../hooks/useSpeechSession";
import { useEnrollment } from "../features/enrollment/useEnrollment";
import { useEnrollmentMotion } from "../features/enrollment/useEnrollmentMotion";
import { EnrollmentExperience } from "../features/enrollment/EnrollmentExperience";
import { EnrollmentParticles } from "../features/enrollment/EnrollmentParticles";
import CreatureLoader from "../features/loading/CreatureLoader";
import { useEnrollmentViewport } from "../features/enrollment/useEnrollmentViewport";
import { useSpeechVoice } from "../creature/voice/useSpeechVoice";
import { useHandsFree } from "../creature/listen/useHandsFree";
import { groqCooldown, useGroqPause } from "../creature/brain/groqCooldown";
import { homeVoice } from "../creature/voice/geminiVoice";
import { useMediaQuery } from "../hooks/useMediaQuery";
import { ReplyCard } from "../features/reply/SpeechReply";
import "../features/enrollment/enrollment.css";

const Character = lazy(() => import("../components/Character"));
const ReplySheet = lazy(() => import("../features/reply/ReplySheet"));

// Jev's round body, as a share of his box's width. His canvas spreads far beyond it, over most of the stage.
const JEV_BODY_RADIUS = 0.3;

type StageStyle = CSSProperties & { "--intensity": number; "--attention": number };
type SpeechCaptionProps = Caption & { onRevealed: (generation: number) => void };

function SpeechCaption({ text, complete, generation, language, onRevealed }: SpeechCaptionProps) {
  const transition = useUiMotion();
  useEffect(() => {
    if (complete) onRevealed(generation);
  }, [complete, generation, onRevealed]);
  return (
    <m.div className="speech-caption" lang={language} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={transition}>
      <span aria-hidden="true">{text}</span>
    </m.div>
  );
}

export default function HomePage({ active = true }: { active?: boolean }) {
  const t = useTranslation();
  const transition = useUiMotion();
  const language = usePreferences(state => state.language);
  const visible = usePageVisibility();
  const running = active && visible;
  const enrollmentMotion = useEnrollmentMotion();
  const enrollment = useEnrollment(active, enrollmentMotion.close);
  const [enrollmentFocused, setEnrollmentFocused] = useState(false);
  const [characterStatus, setCharacterStatus] = useState<"loading" | "ready" | "error">("loading");
  const reducedMotion = useReducedMotionPreference();
  // The loader covers the wait until Jev is revealed, 1.8s after she is ready.
  const [characterRevealed, setCharacterRevealed] = useState(false);
  const conversational = running && !enrollment.isOpen;
  const stageRef = useRef<HTMLElement | null>(null);
  const creatureShellRef = useRef<HTMLDivElement | null>(null);
  const characterRef = useRef<CharacterController | null>(null);
  useEnrollmentViewport(stageRef, enrollment.isOpen);
  // Opened from Ajustes or the `d` key; Memory now lives in Ajustes too.
  const debugActive = useDiagnosticsActive();
  const wakePlayedRef = useRef(false);
  const sensors = usePointerSensor(stageRef, creatureShellRef, conversational, active && !enrollment.isOpen);
  const brain = useCreatureBrain(sensors, characterRef, { active: conversational, language });
  const enrollmentWasOpen = useRef(false);
  useSpeechVoice(brain.speechCaption, Boolean(brain.speechNotice), homeVoice, brain.onSpeechFinished);
  // A reply with blocks becomes a card beside Jev on wide screens and opens straight in a sheet otherwise.
  const wide = useMediaQuery("(min-width: 64.001rem)");
  const reply = brain.speechDetail;
  const sheetOpen = !wide && reply !== null;
  // Jev keeps her column until the closing card has faded, so the stage moves once.
  const [cardPresent, setCardPresent] = useState(false);
  if (wide && reply && !cardPresent) setCardPresent(true);
  const replyLayout = wide && (reply !== null || cardPresent);
  const stageLayout = `${enrollment.isOpen}-${enrollmentFocused}-${replyLayout}`;
  const { dismissSpeechDetail } = brain;
  const dismissReply = useCallback(() => {
    if (reply) dismissSpeechDetail(reply.generation);
  }, [reply, dismissSpeechDetail]);
  // A follow-up chip is sent like typed context; the new message replaces the reply.
  const askFromReply = (question: string) => {
    submitContext(question);
    if (wide) document.getElementById("creature-context")?.focus({ preventScroll: true });
  };
  // Closing the sheet closes the reply; focus returns to the input.
  const closeSheet = useCallback(() => {
    dismissReply();
    requestAnimationFrame(() => document.getElementById("creature-context")?.focus({ preventScroll: true }));
  }, [dismissReply]);

  useEffect(() => {
    if (enrollment.phase === "closed") {
      if (enrollmentWasOpen.current) {
        enrollmentWasOpen.current = false;
        setEnrollmentFocused(false);
        if (running) {
          void characterRef.current?.idle();
          document.getElementById("creature-context")?.focus({ preventScroll: true });
        }
      }
      return;
    }
    enrollmentWasOpen.current = true;
    if (!running || characterStatus !== "ready" || enrollmentMotion.reduced) return;
    // The brain suspends in a layout effect. A cancellable frame starts our
    // choreography afterwards; late readiness always uses the current phase.
    const character = characterRef.current;
    const frame = requestAnimationFrame(() => {
      if (enrollment.phase === "closing") void character?.idle();
      else void character?.playFor(enrollment.phase === "confirmed" ? "Flower" : "Hello", enrollmentMotion.hold);
    });
    return () => { cancelAnimationFrame(frame); character?.stop(); };
  }, [enrollment.phase, running, characterStatus, enrollmentMotion.reduced, enrollmentMotion.hold]);

  // Suggestions stay until the first message of this session and hide while a draft is written.
  const [asked, setAsked] = useState(false);
  const [drafting, setDrafting] = useState(false);
  // `direct`: said to Jev by name through the microphone, or a suggestion or example, so it skips the decision.
  // While Groq asks the chat to wait nothing goes out, from any path, and nothing is queued to go out later:
  // the field keeps its draft, and suggestions and Ajustes examples are off for the pause.
  const chatPause = useGroqPause("chat");
  const submitContext = (message: string, direct = false) => {
    if (!running || enrollment.isOpen || groqCooldown.read("chat") > 0) return;
    setAsked(true);
    if (enrollment.tryOpen(message)) setDiagnostics(false);
    else brain.submitContext(message, { direct });
  };
  // An example from Ajustes waits until Home is the open view and free to listen. It is taken in a task of
  // its own: when Home mounts for the first time its effects may be torn down and run again (StrictMode, as
  // in main.tsx), and that teardown cuts any reply already started, so nothing is taken before it settles.
  const askedFromAjustes = useAskedJev();
  const sendAskedFromAjustes = useEffectEvent(() => {
    const text = takeAskedJev();
    if (text) submitContext(text, true);
  });
  useEffect(() => {
    if (!askedFromAjustes || !running || enrollment.isOpen) return;
    const task = window.setTimeout(sendAskedFromAjustes, 0);
    return () => window.clearTimeout(task);
  }, [askedFromAjustes, running, enrollment.isOpen]);
  const showSuggestions = conversational && chatPause === 0 && !asked && !drafting && !brain.userContext && !reply && !brain.speechCaption && brain.status !== "deciding";
  const jevBusy = brain.status === "deciding" || brain.speaking;
  const { interrupt: interruptBrain } = brain;
  const interruptJev = useCallback(() => {
    homeVoice.stopSpeech();
    interruptBrain();
  }, [interruptBrain]);
  const handsFree = useHandsFree({
    enabled: conversational,
    // A phrase heard during the chat pause could not be sent: it is dropped before Whisper spends quota on it.
    busy: jevBusy || chatPause > 0,
    speaking: brain.speaking,
    language,
    onMessage: message => submitContext(message, true),
    onSummoned: () => { void characterRef.current?.playFor("Hello", 1200); },
  });

  const handleStagePointerDown = useCallback((event: PointerEvent<HTMLElement>) => {
    if (!conversational) return;
    const target = event.target;
    const shell = creatureShellRef.current;
    if (jevBusy && shell && target instanceof Node && shell.contains(target)) {
      const box = shell.getBoundingClientRect();
      const distance = Math.hypot(event.clientX - (box.left + box.width / 2), event.clientY - (box.top + box.height / 2));
      if (distance <= box.width * JEV_BODY_RADIUS) interruptJev();
    }
    if (target instanceof HTMLCanvasElement) return;
    if (target instanceof Element && target.closest("button, input, textarea, select, a, label, [role='button']")) return;
    void characterRef.current?.bump();
  }, [conversational, interruptJev, jevBusy]);
  const wakeCharacter = useCallback(() => {
    setCharacterStatus("ready");
    if (wakePlayedRef.current || !running) return;
    wakePlayedRef.current = true;
    if (enrollment.isOpen) return;
    if (brain.status === "deciding") void characterRef.current?.think();
    else if (!brain.userContext) void characterRef.current?.playFor("Hello", 1900);
    else if (brain.decision.action.kind !== "talk") void executeDecisionAction(characterRef.current, brain.decision);
    else if (brain.speechCaption?.text) void characterRef.current?.talk(brain.decision.action.state);
  }, [brain.decision, brain.speechCaption, brain.status, brain.userContext, running, enrollment.isOpen]);
  const characterFailed = useCallback(() => setCharacterStatus("error"), []);
  const revealCharacter = useCallback(() => setCharacterRevealed(true), []);
  useEffect(() => {
    if (!conversational) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target;
      if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable='true']")) return;
      if (!event.ctrlKey && !event.metaKey && !event.altKey && event.key.toLowerCase() === "d") toggleDiagnostics();
      if (event.key === "Escape") setDiagnostics(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [conversational]);

  // Escape stops Jev before anything else, from the field too: the next press closes what is open.
  useEffect(() => {
    if (!conversational || !jevBusy) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (event.target instanceof Element && event.target.closest("[role='dialog']")) return;
      event.stopPropagation();
      interruptJev();
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [conversational, interruptJev, jevBusy]);

  const style: StageStyle = { "--intensity": brain.decision.intensity, "--attention": brain.decision.wantsAttention };
  return (
    <main className="home-page" ref={stageRef} style={style} data-active={running} data-enrollment={enrollment.phase} data-enrollment-focused={enrollmentFocused} data-reply={replyLayout ? "open" : undefined} onPointerDown={handleStagePointerDown}>
      <section className="intro-copy" aria-hidden={enrollment.isOpen} inert={enrollment.isOpen}>
        <h1 id={active && !enrollment.isOpen ? "page-title" : "home-title"} data-page-route="/" tabIndex={-1}>{t.title} <em>{t.titleAccent}</em></h1>
      </section>
      <m.section className="creature-zone" aria-label={t.creature} layout={!enrollmentMotion.reduced} layoutDependency={stageLayout} transition={enrollmentMotion.scene}>
        {/* Jev's own layout corrects the zone's stretch: she only glides and scales evenly. */}
        <m.div className="creature-presence" ref={creatureShellRef} layout={!enrollmentMotion.reduced} layoutDependency={stageLayout} transition={enrollmentMotion.scene}>
          <Suspense fallback={null}><Character ref={characterRef} onReady={wakeCharacter} onPainted={revealCharacter} onError={characterFailed} active={running} voice /></Suspense>
        </m.div>
        <CreatureLoader visible={!characterRevealed && characterStatus !== "error"} active={running} reduced={reducedMotion} />
        {running && (enrollment.phase === "editing" || enrollment.phase === "confirmed") && <EnrollmentParticles key={enrollment.phase} duration={enrollmentMotion.burst} celebrate={enrollment.phase === "confirmed"} />}
      </m.section>
      <AnimatePresence onExitComplete={() => setCardPresent(false)}>{wide && reply && <ReplyCard key={reply.generation} detail={reply} onClose={dismissReply} onAsk={askFromReply} />}</AnimatePresence>
      {enrollment.isOpen && <EnrollmentExperience session={enrollment} language={language} characterFailed={characterStatus === "error"} onFieldFocus={setEnrollmentFocused} />}
      <div className="home-controls" inert={enrollment.isOpen} aria-hidden={enrollment.isOpen}>
        <div className="speech-slot">
          {!brain.speechNotice && <AnimatePresence mode="wait">
            {/* Before the first message, the place of Jev's sentence offers what to try. */}
            {showSuggestions && <PromptSuggestions key="suggestions" onPick={text => submitContext(text, true)} />}
            {!reply && brain.speechCaption && <SpeechCaption key={brain.speechCaption.generation} {...brain.speechCaption} onRevealed={brain.onSpeechCaptionRevealed} />}
            {/* While a plugin works, before the sentence arrives, Jev says what she is looking up. */}
            {!reply && !brain.speechCaption && brain.speechTool === "github" && (
              <m.div key="tool" className="speech-caption speech-caption--tool" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={transition}><span aria-hidden="true">{t.toolGithub}</span></m.div>
            )}
          </AnimatePresence>}
          {/* One live region: the sentence is announced once, whether it shows as a caption or a reply. */}
          <p className="sr-only" role="status">{brain.speechNotice ? "" : brain.speechCaption?.complete ? brain.speechCaption.text : brain.speechTool === "github" ? t.toolGithub : ""}</p>
        </div>
        <m.div className="interaction-dock" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={transition}>
          <ContextWhisper context={brain.userContext} onSubmit={submitContext} onClear={brain.clearContext} status={brain.status} listen={handsFree} onDraftChange={setDrafting} sendPaused={chatPause > 0} />
          <BrainHUD decision={brain.decision} status={brain.status} personality={brain.personality} speechNotice={brain.speechNotice} decisionInterrupted={brain.decisionInterrupted} />
        </m.div>
      </div>
      {sheetOpen && reply && <Suspense fallback={null}><ReplySheet key={reply.generation} detail={reply} onCollapse={closeSheet} onAsk={askFromReply} /></Suspense>}
      <DebugPanel active={debugActive && conversational} getSnapshot={sensors.getSnapshot} personality={brain.personality} decision={brain.decision} latencyMs={brain.apiLatencyMs} onState={brain.forceState} onClose={() => setDiagnostics(false)} />
    </main>
  );
}
