import { useId, useRef, useState, type FormEvent } from "react";
import type { KeyStore } from "../../creature/brain/keyStore";
import { useKeyStatus, type KeyStatus } from "../../creature/brain/keyStatusStore";
import type { KeyProvider } from "../../creature/brain/speechProtocol";
import { useTranslation } from "../../i18n/useTranslation";
import type { MessageKey } from "../../i18n/messages";

// The other provider's prefix: pasting a key in the wrong field is the easiest mistake to make here.
const OTHER_PROVIDER_PREFIX: Record<KeyProvider, string> = { groq: "AIza", gemini: "gsk_" };

const STATUS_TEXT: Record<KeyProvider, Record<KeyStatus, MessageKey>> = {
  groq: { missing: "groqMissing", checking: "keyChecking", active: "groqActive", rejected: "groqRejected", limited: "groqLimited", unknown: "keyUnknown" },
  gemini: { missing: "geminiMissing", checking: "keyChecking", active: "geminiActive", rejected: "geminiRejected", limited: "geminiLimited", unknown: "keyUnknown" },
};

type Props = {
  provider: KeyProvider;
  store: KeyStore;
  /** Where the visitor creates the key. */
  keysUrl: string;
  placeholder: string;
  /** Fixed notes under the help, such as how the provider uses what it receives. */
  notes?: string[];
};

/** One provider key the visitor keeps in this browser: whether it works, help, a guide and the field to save, test or remove it. */
export function KeySection({ provider, store, keysUrl, placeholder, notes = [] }: Props) {
  const t = useTranslation();
  const status = useKeyStatus(provider);
  const titleId = useId();
  const inputId = useId();
  const helpId = useId();
  const errorId = useId();
  const input = useRef<HTMLInputElement | null>(null);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<"invalid" | "wrongProvider" | null>(null);

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (draft.trim().startsWith(OTHER_PROVIDER_PREFIX[provider])) {
      setError("wrongProvider");
      return;
    }
    // Saving notifies the key status, which tests the new key right away.
    if (!store.save(draft)) {
      setError("invalid");
      return;
    }
    // The key leaves the field as soon as it is saved. The save button turns disabled and would drop
    // focus, so focus moves to the field: Escape keeps working from inside the dialog.
    setDraft("");
    setError(null);
    requestAnimationFrame(() => input.current?.focus({ preventScroll: true }));
  };

  const remove = () => {
    store.clear();
    requestAnimationFrame(() => input.current?.focus({ preventScroll: true }));
  };

  return (
    <section className="settings__key-block" aria-labelledby={titleId}>
      <h4 id={titleId}>{t[`${provider}Title`]}</h4>
      <p className="settings__status" role="status" data-provider={provider} data-status={status}>
        <span className="settings__status-dot" aria-hidden="true" />
        <span>{t[STATUS_TEXT[provider][status]]}</span>
      </p>
      <p id={helpId} className="settings__help">{t[`${provider}Help`]}</p>
      {notes.map(note => <p key={note} className="settings__help">{note}</p>)}
      {/* Open while there is no key: getting one is the next step. */}
      <details className="settings__guide" open={status === "missing"}>
        <summary className="settings__link"><span>{t[`${provider}Guide`]}</span><span aria-hidden="true">›</span></summary>
        <ol>
          <li>
            <a href={keysUrl} target="_blank" rel="noopener noreferrer">{t[`${provider}StepConsole`]}<span className="sr-only"> {t.newTab}</span><span aria-hidden="true"> ↗</span></a> {t[`${provider}StepSignIn`]}
          </li>
          <li>{t[`${provider}StepCreate`]}</li>
          <li>{t[`${provider}StepCopy`]}</li>
          <li>{t[`${provider}StepPaste`]}</li>
        </ol>
      </details>
      <form className="settings__key" onSubmit={save}>
        <label htmlFor={inputId}>{t[`${provider}Label`]}</label>
        <input id={inputId} ref={input} type="password" value={draft} placeholder={placeholder} autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false}
          aria-invalid={error !== null} aria-describedby={error ? errorId : helpId}
          onChange={event => { setDraft(event.target.value); setError(null); }} />
        {error && <p id={errorId} className="settings__error">{error === "invalid" ? t[`${provider}Invalid`] : t[`${provider}WrongProvider`]}</p>}
        <div className="settings__actions">
          <button type="submit" disabled={!draft.trim()}>{t[`${provider}Save`]}</button>
          {status !== "missing" && <button type="button" onClick={remove}>{t[`${provider}Remove`]}</button>}
        </div>
      </form>
    </section>
  );
}
