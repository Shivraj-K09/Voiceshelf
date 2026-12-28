"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDownIcon, LanguagesIcon, LoaderCircleIcon } from "lucide-react";
import { Panel, PanelList, PanelRow } from "@/components/shared/panel";
import { KeyField } from "@/components/shared/screen";
import { Button } from "@/components/ui/button";
import type { cast, Line } from "@/lib/demo/demo-books";
import { languages, type Language } from "@/lib/languages";
import { translateLine } from "@/lib/play/ask";
import { SpokenLines } from "./stage";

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
  /** One for every line on the screen, or the problem. */
  texts: string[];
};

type TranslatedLinesProps = {
  lines: Line[];
  /** What the story is told in. */
  language: Language;
  members?: typeof cast;
  /** Who speaks, because many languages say things differently for a man and a woman. */
  gender?: "male" | "female";
  /** The free story already has every translation, so nobody needs a key for it. */
  ready?: (line: Line, target: Language) => string;
  apiKey: string;
  onKey: (key: string) => void;
  onPause: () => void;
};

/** The words being spoken. Tap them to read them in another language. */
export function TranslatedLines(props: TranslatedLinesProps) {
  const { lines, language, members, gender, ready, apiKey, onKey, onPause } = props;
  const [meaning, setMeaning] = useState<Meaning>();
  const [panel, setPanel] = useState<"language" | "key">("language");
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState<Language>("hi");
  const [draft, setDraft] = useState("");
  const [visible, setVisible] = useState(false);
  const work = useRef<AbortController>(undefined);

  const words = [...new Set(lines.map((line) => line.spoken ?? line.text))];
  const at = language + words.join("\n");
  const shown = meaning?.at === at ? meaning : undefined;
  // The story went on or was closed, so nobody needs this answer.
  useEffect(() => () => work.current?.abort(), [at]);

  const show = (next: typeof panel) => {
    setPanel(next);
    setOpen(true);
  };

  async function translate(target: Language, key = apiKey) {
    setChosen(target);
    if (ready) {
      setOpen(false);
      return setMeaning({ at, target, step: "ready", texts: lines.map((line) => ready(line, target)) });
    }
    if (!key) return show("key");
    setOpen(false);
    work.current?.abort();
    const { signal } = (work.current = new AbortController());
    setMeaning({ at, target, step: "working", texts: [] });
    try {
      const texts = await Promise.all(
        words.map((line) => translateLine({ key, language: target, line, from: language, gender }, signal)),
      );
      if (!signal.aborted) setMeaning({ at, target, step: "ready", texts });
    } catch (error) {
      if (!signal.aborted) setMeaning({ at, target, step: "failed", texts: [(error as Error).message] });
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
  return (
    <div className="flex w-full flex-col items-center">
      <SpokenLines lines={lines} language={language} members={members} onTap={tap} />
      <div className="mt-4 flex w-full max-w-263.5 flex-col items-center text-center lg:mt-6" aria-live="polite">
        {shown?.step === "ready" && target && (
          <div className="mb-2 animate-arrive space-y-2 rounded-3xl bg-secondary px-5 py-4 lg:px-8 lg:py-5">
            {shown.texts.map((text, i) => (
              <p
                key={i}
                lang={target.code}
                className="font-story text-[1.1875rem] leading-[1.4] text-balance lg:text-[1.6875rem]"
              >
                {text}
              </p>
            ))}
          </div>
        )}
        {shown?.step === "failed" && <p role="alert">{shown.texts[0]}</p>}
        {shown?.step === "working" ? (
          <p className="flex min-h-11 items-center gap-2 text-muted-foreground">
            <LoaderCircleIcon className="size-4.5 motion-safe:animate-spin" /> Translating…
          </p>
        ) : shown?.step === "ready" && target ? (
          <Button
            variant="ghost"
            size="text"
            className="min-h-11 gap-1.5 text-leaf"
            aria-label={`Translated to ${target.english}. Change language`}
            onClick={() => show("language")}
          >
            <span lang={target.code}>{target.name}</span>
            <ChevronDownIcon className="size-4" />
          </Button>
        ) : (
          <Button variant="ghost" size="text" className="min-h-11 gap-1.5 text-leaf" onClick={tap}>
            <LanguagesIcon className="size-4.5" />
            {shown ? "Try again" : "Tap to translate"}
          </Button>
        )}
      </div>

      <Panel
        open={open}
        title={panel === "key" ? "Add your Sarvam key" : "Translate to"}
        onClose={() => setOpen(false)}
        className="md:w-180"
      >
        <p className="mt-4 px-1.75 text-muted-foreground lg:text-lg">
          {ready
            ? "Every language is free for this story."
            : "A line costs about 20 paise of your Sarvam credits. Reading it again is free."}
        </p>
        {panel === "key" ? (
          <form
            className="mt-6 flex flex-col items-center gap-6 pb-4"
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
            <Button type="submit" size="pill" className="w-full max-w-80" disabled={!draft.trim()}>
              Translate
            </Button>
          </form>
        ) : (
          <PanelList className="sm:grid sm:grid-cols-2">
            {languages
              .filter(({ code }) => code !== language)
              .map(({ code, name, english }) => (
                <PanelRow
                  key={code}
                  label={name}
                  detail={code === "en" ? undefined : english}
                  lang={code}
                  selected={code === shown?.target}
                  onClick={() => {
                    try {
                      localStorage.setItem(saved, code);
                    } catch {
                      // Private windows may not save. Then they choose again next time.
                    }
                    void translate(code);
                  }}
                />
              ))}
          </PanelList>
        )}
      </Panel>
    </div>
  );
}
