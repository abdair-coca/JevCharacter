import { useEffect, useId, useRef, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { m } from "motion/react";
import { Button } from "../../components/ui/button";
import { JEV_COLOR_IDS } from "../../character/jevColors";
import { geminiKeyStore } from "../../creature/brain/geminiKeyStore";
import { useGroqPause } from "../../creature/brain/groqCooldown";
import { groqKeyStore } from "../../creature/brain/groqKeyStore";
import { SPEECH_PLUGINS } from "../../creature/brain/speechProtocol";
import { useTranslation } from "../../i18n/useTranslation";
import { appAudio } from "../../lib/audioCore";
import { useOrganicMotion, useUiMotion } from "../../lib/motionTokens";
import { usePreferences } from "../../stores/preferencesStore";
import { AccountSection } from "../account/AccountSection";
import { CloseIcon } from "../reply/SpeechReply";
import { KeySection } from "./KeySection";
import { PLUGIN_GUIDE } from "./pluginGuide";
import "./settings.css";

// Loaded only when the settings open.

const FOCUSABLE = "button, [href], input, textarea, select, [tabindex]:not([tabindex='-1'])";
const GROQ_KEYS_URL = "https://console.groq.com/keys";
const GEMINI_KEYS_URL = "https://aistudio.google.com/apikey";
type Props = {
  onClose: () => void;
  /** Swaps Ajustes for «What Jev remembers». */
  onOpenMemory: () => void;
  /** Sends a plugin's example to Jev on Home; without it, the examples stay disabled. */
  onTryExample?: (text: string) => void;
  /** Home's live-signal panel; absent on views that have no signals to show. */
  diagnostics?: { active: boolean; onToggle: () => void };
};

/** Ajustes: the visitor's own Groq and Google keys first, then Jev's sound, color, memory and diagnostics, the account, the interface language and the plugins. Modal over the page. */
export default function SettingsPanel({ onClose, onOpenMemory, onTryExample, diagnostics }: Props) {
  const t = useTranslation();
  const language = usePreferences(state => state.language);
  const setLanguage = usePreferences(state => state.setLanguage);
  const sound = usePreferences(state => state.sound);
  const setSound = usePreferences(state => state.setSound);
  const jevColor = usePreferences(state => state.jevColor);
  const setJevColor = usePreferences(state => state.setJevColor);
  const plugins = usePreferences(state => state.plugins);
  const setPlugin = usePreferences(state => state.setPlugin);
  const chatPause = useGroqPause("chat");
  const transition = useUiMotion();
  const { spring } = useOrganicMotion();
  const headingId = useId();
  const jevTitleId = useId();
  const pluginsTitleId = useId();
  const keysTitleId = useId();
  const panel = useRef<HTMLDivElement | null>(null);
  const heading = useRef<HTMLHeadingElement | null>(null);

  useEffect(() => { heading.current?.focus({ preventScroll: true }); }, []);

  const toggleSound = () => {
    setSound(!sound);
    if (sound) return;
    // Turning sound on is itself a gesture, so audio can start right away.
    appAudio.setEnabled(true);
    appAudio.unlock();
  };

  // Keys stay inside the modal: Home's shortcuts must not act behind it.
  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    event.stopPropagation();
    if (event.key === "Escape") {
      onClose();
      return;
    }
    if (event.key !== "Tab" || !panel.current) return;
    const focusable = [...panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && (document.activeElement === first || document.activeElement === heading.current)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  // Portalled above the page like the memory panel; a click on it never reaches Jev's stage.
  return createPortal(
    <div className="settings-layer" onPointerDown={event => event.stopPropagation()}>
      <m.div className="settings__backdrop" onClick={onClose} aria-hidden="true" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={transition} />
      <m.div ref={panel} className="settings" role="dialog" aria-modal="true" aria-labelledby={headingId} lang={language} onKeyDown={onKeyDown}
        initial={{ opacity: 0, y: "var(--motion-distance-md)" }} animate={{ opacity: 1, y: 0 }} transition={transition}>
        <header className="settings__head">
          <h2 ref={heading} id={headingId} tabIndex={-1}>{t.settingsTitle}</h2>
          <button type="button" className="reply__close" onClick={onClose} aria-label={t.settingsClose}><CloseIcon /></button>
        </header>

        {/* First, because without the Groq key Jev can neither speak nor listen. */}
        <section className="settings__group settings__group--keys" aria-labelledby={keysTitleId}>
          <h3 id={keysTitleId}>{t.keysTitle}</h3>
          <p className="settings__help">{t.keysHelp}</p>
          <KeySection provider="groq" store={groqKeyStore} keysUrl={GROQ_KEYS_URL} placeholder="gsk_…" />
          <KeySection provider="gemini" store={geminiKeyStore} keysUrl={GEMINI_KEYS_URL} placeholder="AIza…" notes={[t.geminiLimit, t.geminiPrivacy]} />
        </section>

        <button type="button" className="settings__switch" aria-pressed={sound} onClick={toggleSound}>
          <span>{t.sound}</span>
          <span className="settings__track" aria-hidden="true" />
        </button>

        <div className="settings__row settings__row--colors">
          <span className="settings__label">{t.jevColor}</span>
          <div className="settings__swatches" role="group" aria-label={t.jevColor}>
            {JEV_COLOR_IDS.map(id => (
              <button key={id} type="button" className="settings__swatch" data-color={id} aria-pressed={jevColor === id} aria-label={t[id]} title={t[id]} onClick={() => setJevColor(id)} />
            ))}
          </div>
        </div>

        <div className="settings__row">
          <span className="settings__label">{t.language}</span>
          <div className="language-switch" data-language={language} role="group" aria-label={t.language}>
            <m.span className="language-switch__indicator" aria-hidden="true" initial={false} animate={{ x: language === "en" ? "100%" : "0%" }} transition={spring} />
            <Button variant="ghost" size="small" aria-pressed={language === "es"} aria-label="Español" onClick={() => setLanguage("es")}>ES</Button>
            <Button variant="ghost" size="small" aria-pressed={language === "en"} aria-label="English" onClick={() => setLanguage("en")}>EN</Button>
          </div>
        </div>

        <section className="settings__group" aria-labelledby={jevTitleId}>
          <h3 id={jevTitleId}>{t.settingsJev}</h3>
          <button type="button" className="settings__link" aria-haspopup="dialog" onClick={onOpenMemory}>
            <span>{t.memory}</span><span aria-hidden="true">›</span>
          </button>
          {diagnostics && (
            <button type="button" className="settings__link" aria-pressed={diagnostics.active} onClick={diagnostics.onToggle}>
              <span>{t.diagnostics}</span><span aria-hidden="true">›</span>
            </button>
          )}
        </section>

        <AccountSection />

        <section className="settings__group" aria-labelledby={pluginsTitleId}>
          <h3 id={pluginsTitleId}>{t.plugins}</h3>
          <p className="settings__help">{t.pluginsHelp}</p>
          {SPEECH_PLUGINS.map(plugin => {
            const guide = PLUGIN_GUIDE[plugin];
            const on = plugins[plugin];
            const guideId = `${pluginsTitleId}-${plugin}`;
            return (
              <div key={plugin} className="settings__plugin">
                <button type="button" className="settings__switch" aria-pressed={on} aria-describedby={guideId} onClick={() => setPlugin(plugin, !on)}>
                  <span>{t[guide.name]}</span>
                  <span className="settings__track" aria-hidden="true" />
                </button>
                <div id={guideId} className="settings__plugin-guide">
                  <p className="settings__help">{t[guide.does]}</p>
                  <p className="settings__help">{t[guide.doesNot]}</p>
                  <p className="settings__help settings__help--limit">{t[guide.limit]}</p>
                </div>
                {/* Examples go straight to Jev; with the plugin off, or during Groq's chat pause, they wait and say why. */}
                <div className="settings__examples" role="group" aria-label={t[guide.examplesLabel]}>
                  <span className="settings__examples-label">{!on ? t.pluginTryOff : chatPause > 0 ? t.speechPaused.replace("{seconds}", String(chatPause)) : t.pluginTry}</span>
                  <ul>
                    {guide.examples.map(example => (
                      <li key={example}>
                        <button type="button" className="settings__example" disabled={!on || !onTryExample || chatPause > 0} onClick={() => onTryExample?.(t[example])}>{t[example]}</button>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            );
          })}
        </section>
      </m.div>
    </div>,
    document.body,
  );
}
