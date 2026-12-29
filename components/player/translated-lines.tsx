"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { CheckIcon, ChevronDownIcon, LanguagesIcon, LoaderCircleIcon } from "lucide-react";
import { Panel, PanelList, PanelRow } from "@/components/shared/panel";
import { KeyField } from "@/components/shared/screen";
import { Button } from "@/components/ui/button";
import { languages, type Language } from "@/lib/languages";
import { translateLine } from "@/lib/play/ask";

/** The language people chose last, so they choose only once. */
const saved = "voiceshelf.translate";
function lastChoice() {
  try {
    return languages.find(({ code }) => code === localStorage.getItem(saved))?.code;
  } catch {
    return undefined;
  }
}

type Meaning = {
  /** The line this belongs to. When the story moves on, it is not shown any more. */
  at: string;
  step: "working" | "ready" | "failed";
  target: Language;
  /** The translation, or the problem. */
  text: string;
};

type TranslatedLinesProps = {
  text: string;
  /** What the story is told in. */
  language: Language;
  /** Who speaks, because many languages say things differently for a man and a woman. */
  gender?: "male" | "female";
  apiKey: string;
  onKey: (key: string) => void;
  onPause: () => void;
  /** The words themselves. A tap on them does the same as the button. */
  children: ReactNode;
};

/** The words being spoken. Tap them to read them in another language. */
export function TranslatedLines(props: TranslatedLinesProps) {
  const { text, language, gender, apiKey, onKey, onPause, children } = props;
  const [meaning, setMeaning] = useState<Meaning>();
  const [panel, setPanel] = useState<"language" | "key">("language");
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState<Language>("hi");
  const [draft, setDraft] = useState("");
  const [visible, setVisible] = useState(false);
  const work = useRef<AbortController>(undefined);

  const at = language + text;
  const shown = meaning?.at === at ? meaning : undefined;
  // The story went on or was closed, so nobody needs this answer.
  useEffect(() => () => work.current?.abort(), [at]);

  const show = (next: typeof panel) => {
    setPanel(next);
    setOpen(true);
  };

  async function translate(target: Language, key = apiKey) {
    setChosen(target);
    if (!key) return show("key");
    setOpen(false);
    work.current?.abort();
    const { signal } = (work.current = new AbortController());
    setMeaning({ at, target, step: "working", text: "" });
    try {
      const translated = await translateLine({ key, language: target, line: text, from: language, gender }, signal);
      if (!signal.aborted) setMeaning({ at, target, step: "ready", text: translated });
    } catch (error) {
      if (!signal.aborted) setMeaning({ at, target, step: "failed", text: (error as Error).message });
    }
  }

  function tap() {
    // Somebody who marks words to copy them is not asking for a translation.
    if (getSelection()?.toString()) return;
    onPause();
    if (shown?.step === "working") return;
    if (shown?.step === "ready") return setMeaning(undefined);
    const target = lastChoice();
    if (target && target !== language) void translate(target);
    else show("language");
  }

  const target = shown && languages.find(({ code }) => code === shown.target)!;
  const quiet = "flex min-h-11 items-center gap-2 text-[0.9375rem] font-medium text-muted-foreground";
  return (
    <>
      {/* A shortcut for the button under the words, which also works with a keyboard. */}
      <div className="cursor-pointer" onClick={tap}>
        {children}
      </div>
      <div className="mt-1.5" aria-live="polite">
        {shown?.step === "failed" && <p role="alert">{shown.text}</p>}
        {shown?.step === "working" ? (
          <p className={quiet}>
            <LoaderCircleIcon className="size-4.5 motion-safe:animate-spin" /> Translating…
          </p>
        ) : shown?.step === "ready" && target ? (
          <div className="flex animate-arrive flex-wrap items-center gap-x-3 pt-1 text-[1.0625rem] leading-normal">
            <p lang={target.code} className="text-white/80">
              {shown.text}
            </p>
            <button
              type="button"
              className="flex h-11 items-center"
              aria-label={`Translated to ${target.english}. Change language`}
              onClick={() => show("language")}
            >
              <span className="flex h-7 items-center gap-1 rounded-full bg-white/12 px-2.5 text-[0.8125rem] font-semibold">
                <span lang={target.code}>{target.name}</span>
                <ChevronDownIcon className="size-3.5" />
              </span>
            </button>
          </div>
        ) : (
          <button type="button" className={quiet + " hover:text-foreground"} onClick={tap}>
            <LanguagesIcon className="size-4.5" />
            {shown ? "Try again" : "Translate this line"}
          </button>
        )}
      </div>

      <Panel
        open={open}
        title={panel === "key" ? "Add your Sarvam key" : "Translate to"}
        note="A line costs about 20 paise of your Sarvam credits. Reading it again is free."
        onClose={() => setOpen(false)}
      >
        {panel === "key" ? (
          <form
            className="flex flex-col gap-4 px-2 pt-3"
            onSubmit={(event) => {
              event.preventDefault();
              const key = draft.trim();
              if (!key) return;
              onKey(key);
              setDraft("");
              void translate(chosen, key);
            }}
          >
            <KeyField
              id="translate-key"
              value={draft}
              onChange={setDraft}
              visible={visible}
              onToggle={() => setVisible(!visible)}
            />
            <Button type="submit" variant="light" size="bar" disabled={!draft.trim()}>
              Translate
            </Button>
          </form>
        ) : (
          <LanguageList
            value={shown?.target}
            without={language}
            onChoose={(code) => {
              try {
                localStorage.setItem(saved, code);
              } catch {
                // Private windows may not save. Then they choose again next time.
              }
              void translate(code);
            }}
          />
        )}
      </Panel>
    </>
  );
}

type LanguageListProps = { value?: Language; without?: Language; onChoose: (language: Language) => void };

export function LanguageList({ value, without, onChoose }: LanguageListProps) {
  return (
    <PanelList className="grid grid-cols-2">
      {languages
        .filter(({ code }) => code !== without)
        .map(({ code, name, english }) => (
          <PanelRow
            key={code}
            label={name}
            detail={code === "en" ? "Original" : english}
            lang={code}
            selected={code === value}
            end={code === value ? <CheckIcon className="size-4.5" /> : null}
            onClick={() => onChoose(code)}
          />
        ))}
    </PanelList>
  );
}
