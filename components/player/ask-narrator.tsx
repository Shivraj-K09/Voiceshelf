"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import {
  ArrowUpIcon,
  ArrowUpRightIcon,
  AudioLinesIcon,
  BookOpenIcon,
  MicIcon,
  PauseIcon,
  PlayIcon,
  RotateCcwIcon,
  SparkleIcon,
  XIcon,
} from "lucide-react";
import { Character, Portrait } from "@/components/shared/character";
import { Button } from "@/components/ui/button";
import { cast, type Book, type Scene } from "@/lib/demo/demo-books";
import { type Language } from "@/lib/languages";

export const askSteps = [
  "start",
  "permission",
  "listening",
  "writing",
  "thinking",
  "answer",
  "failed",
  "microphone-off",
  "not-heard",
] as const;
export type AskStep = (typeof askSteps)[number];

const WAVE = [10, 18, 30, 13, 45, 56, 30, 21, 36, 17, 8];

type AskNarratorProps = {
  book: Book;
  scene: Scene;
  language: Language;
  firstStep: AskStep;
  onBack: () => void;
  open: boolean;
  onClose: () => void;
};

/** The story is paused and the narrator takes a question. */
export function AskNarrator({ book, scene, language, firstStep, onBack, open, onClose }: AskNarratorProps) {
  const panel = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const dismiss = useEffectEvent(onClose);
  useEffect(() => {
    const dialog = panel.current!;
    if (!open) {
      dialog.close();
      return;
    }
    const large = window.matchMedia("(min-width: 64rem)");
    const show = () => {
      if (dialog.open) dialog.close();
      if (large.matches) dialog.show();
      else dialog.showModal();
    };
    const escape = (event: KeyboardEvent) => {
      if (large.matches && event.key === "Escape") dismiss();
    };
    show();
    large.addEventListener("change", show);
    window.addEventListener("keydown", escape);
    return () => {
      large.removeEventListener("change", show);
      window.removeEventListener("keydown", escape);
    };
  }, [open]);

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
    if (!open || step !== "thinking") return;
    const timer = setTimeout(() => setStep("answer"), 1800);
    return () => clearTimeout(timer);
  }, [open, step]);

  const ask = (text: string) => {
    setQuestion(text);
    setDraft("");
    input.current?.blur();
    setSpeaking(true);
    setStep("thinking");
  };

  const listening = step === "listening";
  const thinking = step === "thinking";
  const answered = step === "answer";
  const prompt = {
    start: "What’s on your mind?",
    writing: "What’s on your mind?",
    listening: "Listening…",
    thinking: "Thinking…",
    answer: "Narrator",
    permission: "Ask by voice",
    failed: "No answer yet",
    "microphone-off": "Microphone is off",
    "not-heard": "I didn’t catch that",
  }[step];
  const message = {
    permission: "Allow microphone access to ask aloud, or type below.",
    failed: "We couldn’t answer your question. Your place is saved.",
    "microphone-off": "Allow microphone access in your browser or type below.",
    "not-heard": "Try speaking again or type your question.",
    start: "",
    writing: "",
    answer: "",
    listening: "",
    thinking: "",
  }[step];
  const retry = () => {
    if (step === "failed") setStep("thinking");
    else if (step === "microphone-off") setStep("permission");
    else setStep("listening");
  };
  const write = () => {
    setStep("writing");
    requestAnimationFrame(() => input.current?.focus());
  };
  const action = "flex min-h-11 items-center justify-center gap-2 font-bold text-leaf hover:underline";
  const returnButton = (
    <Button variant="ink" size="pill-sm" className="h-13 w-full" onClick={onBack}>
      <PlayIcon /> Back to story
    </Button>
  );

  return (
    <dialog
      ref={panel}
      aria-label="Ask the narrator"
      className="narrator-panel z-40 text-foreground"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div className="flex h-full flex-col gap-3 lg:gap-6">
        <header className="flex shrink-0 items-center gap-3 lg:border-b lg:border-leaf/15 lg:pb-6">
          <BookOpenIcon className="hidden size-7 text-leaf lg:block" />
          <Portrait kind="spectacles" color={cast.narrator.color} className="size-12 lg:hidden" />
          <div className="min-w-0 grow">
            <h2 className="text-xl font-extrabold lg:text-2xl lg:text-leaf">
              <span className="lg:hidden">{listening || thinking || answered ? prompt : "Ask the narrator"}</span>
              <span className="hidden lg:inline">Ask the narrator</span>
            </h2>
            <p className="text-sm text-leaf lg:hidden">
              {answered
                ? speaking
                  ? "Speaking"
                  : "Paused"
                : listening
                  ? "Tap Done when you finish."
                  : "Only what you’ve heard so far."}
            </p>
          </div>
          <Button
            variant="ghost"
            size="icon-lg"
            className="rounded-full lg:bg-white/70"
            aria-label="Close and stay paused"
            onClick={onClose}
          >
            <XIcon />
          </Button>
        </header>
        <div className="narrator-body min-h-0 grow overflow-y-auto overscroll-contain">
          <div className="relative mx-auto mb-8 hidden w-40 justify-center rounded-sm border-b-4 border-foreground pt-4 lg:flex">
            <SparkleIcon className="absolute top-10 left-1 size-6 fill-poppy text-poppy" />
            <Character
              kind="spectacles"
              color={cast.narrator.color}
              mood={answered && speaking ? "talking" : "idle"}
              className="h-36"
            />
            <SparkleIcon className="absolute top-18 right-2 size-4 fill-leaf text-leaf" />
          </div>
          <div key={step} className="animate-arrive" aria-live="polite">
            {!answered && <h3 className="hidden text-center text-3xl font-extrabold text-leaf lg:block">{prompt}</h3>}
            {message ? (
              <div className="mt-2 text-center lg:mt-6 lg:text-xl">
                <p className="font-bold lg:hidden">{prompt}</p>
                <p>{message}</p>
                <button className={action + " mx-auto"} onClick={retry}>
                  {step === "permission" ? "Allow microphone" : "Try again"}
                </button>
              </div>
            ) : answered ? (
              <>
                <p className="w-fit max-w-full rounded-3xl font-bold break-words lg:ml-auto lg:bg-[#ffe49b] lg:px-6 lg:py-4 lg:text-xl">
                  {asked}
                </p>
                <p className="mt-7 hidden items-center gap-2 text-xl font-bold text-leaf lg:flex">
                  <AudioLinesIcon /> Narrator
                </p>
                <p className="mt-2 font-story text-xl leading-snug lg:mt-4 lg:text-[1.65rem]">{answer}</p>
                <div className="flex items-center gap-5 lg:mt-4">
                  <button className={action} onClick={() => setSpeaking(!speaking)}>
                    {speaking ? <PauseIcon size={17} /> : <PlayIcon size={17} />} {speaking ? "Pause" : "Play"}
                  </button>
                  <button className={action} onClick={() => setSpeaking(true)}>
                    <RotateCcwIcon size={17} /> Replay
                  </button>
                  <button className={action + " ml-auto lg:hidden"} onClick={write}>
                    Ask again
                  </button>
                </div>
              </>
            ) : listening || thinking ? (
              <div className="flex flex-col items-center gap-2 pt-1 lg:gap-9 lg:pt-10">
                <div className="flex h-12 items-center gap-1" aria-hidden>
                  {WAVE.map((height, i) => (
                    <span
                      key={i}
                      className="w-1.5 animate-wave rounded-full bg-leaf"
                      style={{ height: height / 16 + "rem", animationDelay: i * -130 + "ms" }}
                    />
                  ))}
                </div>
                <p className="font-story text-xl break-words lg:text-3xl">{listening ? spoken.question : asked}</p>
              </div>
            ) : (
              <>
                <p className="mt-4 hidden text-center text-xl text-leaf lg:block">
                  I’ll only use what you’ve heard so far.
                </p>
                <div className="mt-3 flex flex-col gap-3 lg:mt-10">
                  {[spoken, ...book.answers.filter((item) => item !== spoken)]
                    .slice(0, 2)
                    .map(({ question: suggestion }, i) => (
                      <button
                        key={suggestion}
                        className={
                          "items-center justify-between gap-2 rounded-2xl text-left font-bold text-leaf transition-colors lg:bg-white/80 lg:p-5 lg:text-xl lg:text-foreground lg:hover:bg-white " +
                          (i ? "hidden lg:flex" : "flex")
                        }
                        onClick={() => ask(suggestion)}
                      >
                        <span className="text-sm font-medium text-muted-foreground lg:hidden">Try asking</span>
                        {suggestion}
                        <ArrowUpRightIcon className="hidden shrink-0 lg:block" />
                      </button>
                    ))}
                </div>
              </>
            )}
          </div>
        </div>
        <footer className="flex shrink-0 flex-col items-center gap-2 lg:gap-4">
          {listening || thinking ? (
            <>
              <Button
                variant="ink"
                size="pill-sm"
                className="h-14 w-full lg:bg-leaf"
                onClick={() => (listening ? ask("") : setStep("writing"))}
              >
                {listening ? "Done speaking" : "Cancel question"}
              </Button>
              {listening && (
                <button className={action} onClick={write}>
                  Type instead
                </button>
              )}
            </>
          ) : (
            <form
              className={
                "narrator-input w-full items-center gap-3 lg:flex lg:rounded-full lg:bg-white lg:p-2 " +
                (answered ? "hidden" : "flex")
              }
              onSubmit={(event) => {
                event.preventDefault();
                if (draft.trim()) ask(draft.trim());
              }}
            >
              <input
                ref={input}
                autoFocus={firstStep === "writing"}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                aria-label="Your question"
                placeholder={answered ? "Ask another question…" : "Type a question…"}
                className="h-14 min-w-0 grow rounded-full border bg-white px-5 text-base outline-none focus:ring-2 focus:ring-leaf lg:border-none lg:text-xl"
              />
              <Button
                type={draft.trim() ? "submit" : "button"}
                key={draft.trim() ? "send" : "mic"}
                variant="sun"
                size="icon-lg"
                className="size-14 rounded-full lg:bg-leaf lg:text-white lg:hover:bg-leaf/85"
                aria-label={draft.trim() ? "Send question" : "Ask by voice"}
                onMouseDown={(event) => event.preventDefault()}
                onClick={draft.trim() ? undefined : () => setStep("listening")}
              >
                {draft.trim() ? <ArrowUpIcon /> : <MicIcon />}
              </Button>
            </form>
          )}
          <p className="hidden font-medium text-muted-foreground lg:block">
            {scene.place} · Paused at {scene.at}
          </p>
          {!listening && !thinking && <div className="w-full lg:hidden">{returnButton}</div>}
        </footer>
      </div>
    </dialog>
  );
}
