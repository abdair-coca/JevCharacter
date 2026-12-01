import { m } from "motion/react";
import { homeSuggestions } from "../features/settings/pluginGuide";
import { useTranslation } from "../i18n/useTranslation";
import { useUiMotion } from "../lib/motionTokens";
import { usePreferences } from "../stores/preferencesStore";

/**
 * Home's first sentences to try, where Jev's sentence will appear: one per plugin that is on and a general
 * one. Home shows them until the first message of the session.
 */
export default function PromptSuggestions({ onPick }: { onPick: (text: string) => void }) {
  const t = useTranslation();
  const transition = useUiMotion();
  const plugins = usePreferences(state => state.plugins);
  return (
    <m.nav className="prompt-suggestions" aria-label={t.suggestionsLabel} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={transition}>
      <ul>
        {homeSuggestions(plugins).map(key => (
          <li key={key}><button type="button" className="prompt-suggestion" onClick={() => onPick(t[key])}>{t[key]}</button></li>
        ))}
      </ul>
    </m.nav>
  );
}
