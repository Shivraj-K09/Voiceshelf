"use client";

import { useEffect, useState } from "react";
import { EarIcon, EllipsisIcon, MicOffIcon, PauseIcon, PlayIcon, RotateCcwIcon } from "lucide-react";
import { Portrait } from "@/components/character";
import { Lead, MainAction, Meta, Notice, Screen, ScreenTitle, TextAction } from "@/components/screen";
import { Button } from "@/components/ui/button";
import { cast, type Book, type Language, type Scene } from "@/lib/story";

export const askSteps = ["permission", "listening", "writing", "thinking", "answer", "failed", "microphone-off", "not-heard"] as const;
export type AskStep = (typeof askSteps)[number];

const WAVE = [10, 18, 30, 13, 45, 56, 30, 21, 36, 17, 8];

type AskNarratorProps = {
  book: Book;
  scene: Scene;
  language: Language;
  firstStep: AskStep;
  onBack: () => void;
  onMenu: () => void;
};

/** The story is paused and the narrator takes a question. */
export function AskNarrator({ book, scene, language, firstStep, onBack, onMenu }: AskNarratorProps) {
  const [step, setStep] = useState(firstStep);
  const [draft, setDraft] = useState("");
  const [question, setQuestion] = useState("");
  const [speaking, setSpeaking] = useState(true);

  const spoken = (language === "hi" && book.hindiAnswer) || book.answers[0];
  const asked = question || spoken.question;
  const answer =
    [spoken, ...book.answers].find((item) => item.question.toLowerCase() === asked.toLowerCase())?.answer ??
    "We haven’t heard that in the story yet.";

  useEffect(() => {
    if (step !== "thinking") return;
    const timer = setTimeout(() => setStep("answer"), 1800);
    return () => clearTimeout(timer);
  }, [step]);

  const ask = (text: string) => {
    setQuestion(text);
    setSpeaking(true);
    setStep("thinking");
  };

  const face = (size: string) => <Portrait kind="spectacles" color={cast.narrator.color} className={size} />;
  const typeInstead = <TextAction onClick={() => setStep("writing")}>Type instead</TextAction>;
  const backToStory = <TextAction onClick={onBack}>Back to story</TextAction>;

  const screens: Record<AskStep, { title: string; body?: React.ReactNode; actions: React.ReactNode }> = {
    permission: {
      title: "Ask by voice",
      body: <Lead>Allow microphone access to ask about the story. You can also type your question.</Lead>,
      actions: (
        <>
          <MainAction onClick={() => setStep("listening")}>Allow microphone</MainAction>
          {typeInstead}
        </>
      ),
    },
    listening: {
      title: "Listening…",
      body: (
        <>
          <p className="font-story text-2xl font-medium lg:text-[2.0625rem]">{spoken.question}</p>
          <div className="mt-9 flex h-14 items-center gap-1 lg:mt-7" aria-hidden>
            {WAVE.map((height, index) => (
              <span
                key={index}
                className="w-1.5 rounded-full bg-leaf motion-safe:animate-wave"
                style={{ height: `${height / 16}rem`, animationDelay: `${index * -130}ms` }}
              />
            ))}
          </div>
        </>
      ),
      actions: (
        <>
          <MainAction onClick={() => ask("")}>Done speaking</MainAction>
          {typeInstead}
        </>
      ),
    },
    writing: {
      title: "Ask in writing",
      body: (
        <form
          id="question"
          className="w-full max-w-150"
          onSubmit={(event) => {
            event.preventDefault();
            if (draft.trim()) ask(draft.trim());
          }}
        >
          <textarea
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                event.currentTarget.form?.requestSubmit();
              }
            }}
            aria-label="Your question"
            placeholder={book.answers[0].question}
            autoFocus
            className="block h-29 w-full resize-none rounded-[1.125rem] border border-[#d9d5ca] bg-card px-4.5 py-4.5 text-lg outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 lg:h-31 lg:text-[1.375rem]"
          />
        </form>
      ),
      actions: (
        <>
          <Button type="submit" form="question" size="pill" disabled={!draft.trim()} className="w-full max-w-71 lg:max-w-80">
            Ask question
          </Button>
          {backToStory}
        </>
      ),
    },
    thinking: {
      title: "Thinking…",
      body: (
        <>
          <p className="font-story text-2xl font-medium lg:text-[2.0625rem]">{asked}</p>
          <div className="mt-11 flex gap-2.5" aria-hidden>
            {["bg-leaf", "bg-poppy", "bg-[#ffc84a]"].map((color, index) => (
              <span key={color} className={`size-2.5 rounded-full motion-safe:animate-wave ${color}`} style={{ animationDelay: `${index * -300}ms` }} />
            ))}
          </div>
        </>
      ),
      actions: (
        <>
          <MainAction onClick={() => setStep("writing")}>Cancel question</MainAction>
          {backToStory}
        </>
      ),
    },
    answer: {
      title: "Narrator",
      body: (
        <>
          <p className="-mt-2 text-[1.0625rem] font-semibold text-leaf lg:-mt-4 lg:text-[1.375rem]">{asked}</p>
          <p className="mt-4 max-w-88 font-story text-[1.375rem] leading-[1.29] font-medium text-balance lg:max-w-150 lg:text-[1.8125rem]" aria-live="polite">
            {answer}
          </p>
        </>
      ),
      actions: (
        <>
          <div className="mb-7 flex gap-4 lg:mb-15">
            <Button variant="mint" size="pill-sm" className="lg:h-11.5 lg:px-5" onClick={() => setSpeaking(!speaking)}>
              {speaking ? <PauseIcon /> : <PlayIcon />}
              {speaking ? "Pause" : "Play"}
            </Button>
            <Button variant="soft" size="pill-sm" className="lg:h-11.5 lg:px-5" onClick={() => setSpeaking(true)}>
              <RotateCcwIcon />
              Replay
            </Button>
          </div>
          <MainAction onClick={onBack}>Back to story</MainAction>
          <p className="mt-1.5 text-sm text-muted-foreground lg:text-[1.0625rem]">Replay this line from {scene.from}</p>
          <TextAction
            onClick={() => {
              setDraft("");
              setStep("writing");
            }}
          >
            Ask another question
          </TextAction>
        </>
      ),
    },
    failed: {
      title: "No answer yet",
      body: (
        <Lead>
          We couldn’t answer your question. Your book is paused at {scene.at} and the next lines are ready.
        </Lead>
      ),
      actions: (
        <>
          <MainAction onClick={onBack}>Back to story</MainAction>
          <TextAction onClick={() => setStep("thinking")}>Retry question</TextAction>
        </>
      ),
    },
    "microphone-off": {
      title: "Microphone is off",
      body: <Lead>Allow microphone access in your browser, or type your question instead.</Lead>,
      actions: (
        <>
          <MainAction onClick={() => setStep("writing")}>Type a question</MainAction>
          <TextAction onClick={() => setStep("permission")}>Try the microphone again</TextAction>
        </>
      ),
    },
    "not-heard": {
      title: "I didn’t catch that",
      body: <Lead>Try speaking again or type your question. Your story is still paused.</Lead>,
      actions: (
        <>
          <MainAction onClick={() => setStep("listening")}>Try again</MainAction>
          <TextAction onClick={() => setStep("writing")}>Type a question</TextAction>
        </>
      ),
    },
  };

  const { title, body, actions } = screens[step];
  const icon = { "microphone-off": MicOffIcon, "not-heard": EarIcon }[step as string];
  const interrupted = icon || step === "failed";

  return (
    <Screen
      title={book.shortTitle ?? book.title}
      onBack={onBack}
      corner={
        <Button variant="ghost" size="icon-lg" className="size-11 rounded-full" aria-label="Menu" onClick={onMenu}>
          <EllipsisIcon className="size-6 lg:size-7.5" />
        </Button>
      }
    >
      {interrupted ? (
        <Notice icon={icon} tone="calm" art={face("size-31.25 lg:size-40")} title={title} actions={actions}>
          {body}
        </Notice>
      ) : (
        <>
          <Meta className="mt-10 font-semibold lg:mt-20.5">
            {scene.place}  ·  Paused at {scene.at}
          </Meta>
          {face("mt-9 size-26 lg:mt-7.75 lg:size-33.5")}
          <ScreenTitle className="mt-6.5">{title}</ScreenTitle>
          <div className="mt-8 flex w-full flex-col items-center lg:mt-9">{body}</div>
          <div className="mt-auto flex w-full flex-col items-center gap-2 pt-12 lg:gap-2.5">{actions}</div>
        </>
      )}
    </Screen>
  );
}
