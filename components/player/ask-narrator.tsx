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
import { cn } from "@/lib/utils";
import { KeyField } from "@/components/shared/screen";
import { cast } from "@/lib/demo/demo-books";
import { type Language } from "@/lib/languages";
import { askStory, hearQuestion, sayAnswer, type HeardLine } from "@/lib/play/ask";

type AskStep =
  | "start"
  | "listening"
  | "hearing"
  | "writing"
  | "thinking"
  | "answer"
  | "key"
  | "failed"
  | "microphone-off"
  | "not-heard";

/** A question people can tap. The free books already have the answer, so nobody needs a key for it. */
export type Prepared = { question: string; answer?: string; clip?: string };

/** Longer questions are cut off here. Saaras takes at most half a minute in one request. */
const longest = 25_000;

const WAVE = [10, 18, 30, 13, 45, 56, 30, 21, 36, 17, 8];

type AskNarratorProps = {
  language: Language;
  /** Where the story stopped, such as "Page 3". */
  place: string;
  heard: HeardLine[];
  /** People who come later in the book. */
  later: string[];
  /** Everything up to this place, when the listener skipped a part. They may ask for an answer from all of it. */
  skipped?: { heard: HeardLine[]; later: string[] };
  /** Who tells the story, so the answer has the same voice. */
  voice: string;
  prepared: Prepared[];
  apiKey: string;
  onKey: (key: string) => void;
  onBack: () => void;
  open: boolean;
  onClose: () => void;
};

const same = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .trim();

/** The story is paused and the narrator takes a question. */
export function AskNarrator(props: AskNarratorProps) {
  const { language, place, heard, later, skipped, voice, prepared, apiKey, onKey, onBack, open, onClose } = props;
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

  const [step, setStep] = useState<AskStep>("start");
  const [draft, setDraft] = useState("");
  const [asked, setAsked] = useState("");
  const [answer, setAnswer] = useState("");
  /** The answer is in a part they skipped, so they decide. */
  const [held, setHeld] = useState(false);
  /** Once they said yes, they are not asked again until they go back to the story. */
  const [anyway, setAnyway] = useState(false);
  const [voiceComing, setVoiceComing] = useState(false);
  const [problem, setProblem] = useState("");
  const [speaking, setSpeaking] = useState(false);
  const [sound, setSound] = useState("");
  const [keyDraft, setKeyDraft] = useState("");
  const [keyVisible, setKeyVisible] = useState(false);
  /** What to do once there is a key. */
  const [waitingFor, setWaitingFor] = useState<"voice" | "answer">("answer");
  const player = useRef<HTMLAudioElement>(null);
  const work = useRef<AbortController>(undefined);
  const recorder = useRef<MediaRecorder>(undefined);

  // Leaving the question stops the microphone, the request and the voice.
  useEffect(() => {
    const audio = player.current;
    const quit = () => {
      work.current?.abort();
      if (recorder.current?.state === "recording") recorder.current.stop();
      audio?.pause();
    };
    if (!open) quit();
    return quit;
  }, [open]);
  useEffect(() => () => URL.revokeObjectURL(sound), [sound]);
  // Some browsers refuse sound that starts late. Then the answer waits behind the Play button.
  useEffect(() => {
    if (sound && open) player.current?.play().catch(() => {});
  }, [sound, open]);

  const begin = () => {
    work.current?.abort();
    player.current?.pause();
    setSound("");
    work.current = new AbortController();
    return work.current.signal;
  };
  const fail = (signal: AbortSignal, error: Error) => {
    if (signal.aborted) return;
    setProblem(error.message);
    setStep("failed");
  };

  async function ask(text: string, key = apiKey, all = anyway) {
    const signal = begin();
    setHeld(false);
    setVoiceComing(false);
    setAsked(text);
    setDraft("");
    input.current?.blur();
    const ready = prepared.find((item) => item.answer && same(item.question) === same(text));
    if (ready) {
      setAnswer(ready.answer!);
      setSound(ready.clip ?? "");
      return setStep("answer");
    }
    if (!key) {
      setWaitingFor("answer");
      return setStep("key");
    }
    setStep("thinking");
    try {
      const known = all && skipped ? skipped : { heard, later };
      const { answer: found, told } = await askStory({ key, language, question: text, ...known }, signal);
      if (signal.aborted) return;
      if (!told && skipped && !all) {
        setHeld(true);
        return setStep("answer");
      }
      // The words come first. The voice follows as soon as it is ready.
      setAnswer(found);
      setStep("answer");
      setVoiceComing(true);
      const clip = await sayAnswer({ key, language, text: found, voice }, signal).catch(() => undefined);
      if (signal.aborted) return;
      setVoiceComing(false);
      if (clip) setSound(URL.createObjectURL(clip));
    } catch (error) {
      fail(signal, error as Error);
    }
  }

  async function listen(key = apiKey) {
    if (!key) {
      setWaitingFor("voice");
      return setStep("key");
    }
    const signal = begin();
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 },
      });
    } catch {
      if (!signal.aborted) setStep("microphone-off");
      return;
    }
    const release = () => stream.getTracks().forEach((track) => track.stop());
    if (signal.aborted) return release();
    const tape = new MediaRecorder(stream, { audioBitsPerSecond: 32_000 });
    const pieces: Blob[] = [];
    let started = 0;
    tape.onstart = ({ timeStamp }) => (started = timeStamp);
    const limit = setTimeout(() => tape.state === "recording" && tape.stop(), longest);
    tape.ondataavailable = ({ data }) => pieces.push(data);
    tape.onstop = async ({ timeStamp }) => {
      clearTimeout(limit);
      release();
      if (signal.aborted) return;
      if (timeStamp - started < 500) return setStep("not-heard");
      setStep("hearing");
      try {
        const names = [...new Set(heard.map(({ speaker }) => speaker))].filter((name) => name !== "Narrator");
        const recording = new Blob(pieces, { type: tape.mimeType });
        const text = await hearQuestion({ key, language, recording, names }, signal);
        if (signal.aborted) return;
        if (text) await ask(text, key);
        else setStep("not-heard");
      } catch (error) {
        fail(signal, error as Error);
      }
    };
    recorder.current = tape;
    tape.start();
    setStep("listening");
  }

  const listening = step === "listening";
  const thinking = step === "thinking" || step === "hearing";
  const answered = step === "answer";
  const prompt = {
    start: "What’s on your mind?",
    writing: "What’s on your mind?",
    listening: "Listening…",
    hearing: "Writing it down…",
    thinking: "Thinking…",
    answer: "Narrator",
    key: "Add your Sarvam key",
    failed: "No answer yet",
    "microphone-off": "Microphone is off",
    "not-heard": "I didn’t catch that",
  }[step];
  const message =
    step === "failed"
      ? problem
      : step === "microphone-off"
        ? "Allow microphone access in your browser, or type below."
        : step === "not-heard"
          ? "Try speaking again or type your question."
          : "";
  const retry = () => (step === "failed" && asked ? ask(asked) : listen());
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
      <audio
        ref={player}
        src={sound || undefined}
        onPlay={() => setSpeaking(true)}
        onPause={() => setSpeaking(false)}
        onEnded={() => setSpeaking(false)}
      />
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
                  : "Only what you’ve heard so far."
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
        <div className="narrator-body flex min-h-0 grow flex-col overflow-y-auto overscroll-contain">
          <div
            className={cn(
              "relative mx-auto hidden shrink-0 justify-center rounded-sm border-b-4 border-foreground pt-4 lg:flex",
              // The narrator stands under the speech bubble while answering.
              answered ? "order-last mt-10 w-60" : "mb-8 w-40",
            )}
          >
            <SparkleIcon className="absolute top-10 left-1 size-6 fill-poppy text-poppy" />
            <Character
              kind="spectacles"
              color={cast.narrator.color}
              mood={answered && speaking ? "talking" : "idle"}
              className={answered ? "h-54" : "h-36"}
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
                  Try again
                </button>
              </div>
            ) : step === "key" ? (
              <form
                className="mt-3 space-y-3 lg:mt-8"
                onSubmit={(event) => {
                  event.preventDefault();
                  const key = keyDraft.trim();
                  if (!key) return;
                  onKey(key);
                  setKeyDraft("");
                  if (waitingFor === "voice") void listen(key);
                  else void ask(asked, key);
                }}
              >
                <p className="text-sm lg:text-center lg:text-lg">
                  Your own questions need a key. An answer costs less than ₹1, and the key is never saved.
                </p>
                <KeyField
                  id="ask-key"
                  value={keyDraft}
                  onChange={setKeyDraft}
                  visible={keyVisible}
                  onToggle={() => setKeyVisible(!keyVisible)}
                />
                <Button type="submit" variant="ink" size="pill-sm" className="h-12 w-full" disabled={!keyDraft.trim()}>
                  Continue
                </Button>
              </form>
            ) : answered ? (
              <>
                <p className="ml-auto w-fit max-w-[88%] rounded-3xl rounded-br-md bg-sun px-4 py-2 text-[0.9375rem] font-bold break-words lg:px-5 lg:py-3 lg:text-lg">
                  {asked}
                </p>
                <div className="narrator-answer relative mt-3 rounded-3xl bg-white px-5 py-4 lg:mt-6 lg:px-7 lg:py-6">
                  <p
                    lang={held ? undefined : language}
                    className="text-[1.0625rem] leading-normal font-medium text-pretty lg:text-[1.3125rem]"
                  >
                    {held ? "You skipped some of the story, and I don’t want to spoil it for you." : answer}
                  </p>
                  <div className="mt-3 flex min-h-10 items-center gap-3 lg:mt-5">
                    {held ? (
                      <Button
                        size="pill-sm"
                        className="h-11 bg-leaf px-5 text-white hover:bg-leaf/85"
                        onClick={() => {
                          setAnyway(true);
                          void ask(asked, apiKey, true);
                        }}
                      >
                        Tell me anyway
                      </Button>
                    ) : sound ? (
                      <>
                        <Button
                          size="icon-lg"
                          className="size-10 rounded-full bg-leaf text-white hover:bg-leaf/85 lg:size-11"
                          aria-label={speaking ? "Pause the answer" : "Play the answer"}
                          onClick={() => (speaking ? player.current?.pause() : void player.current?.play())}
                        >
                          {speaking ? <PauseIcon /> : <PlayIcon />}
                        </Button>
                        <button
                          className={action}
                          onClick={() => {
                            player.current!.currentTime = 0;
                            void player.current!.play();
                          }}
                        >
                          <RotateCcwIcon size={17} /> Replay
                        </button>
                      </>
                    ) : (
                      voiceComing && (
                        <p className="flex items-center gap-2 text-sm font-semibold text-leaf lg:text-base">
                          <AudioLinesIcon className="size-5 motion-safe:animate-pulse" /> Getting the voice ready…
                        </p>
                      )
                    )}
                    <button className={action + " ml-auto lg:hidden"} onClick={write}>
                      Ask again
                    </button>
                  </div>
                  <svg
                    viewBox="0 0 40 22"
                    className="absolute top-full left-1/2 -mt-px hidden w-9 -translate-x-1/2 lg:block"
                    aria-hidden
                  >
                    <path d="M0 0h40L20 22z" fill="white" />
                  </svg>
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
                <p className="font-story text-xl break-words lg:text-3xl">
                  {listening ? "Ask anything about the story so far." : step === "hearing" ? "" : asked}
                </p>
              </div>
            ) : (
              <>
                <p className="mt-4 hidden text-center text-xl text-leaf lg:block">
                  I’ll only use what you’ve heard so far.
                </p>
                <div className="mt-3 flex flex-col gap-3 lg:mt-10">
                  {prepared.slice(0, 2).map(({ question: suggestion }, i) => (
                    <button
                      key={suggestion}
                      className={
                        "items-center justify-between gap-2 rounded-2xl text-left font-bold text-leaf transition-colors lg:bg-white/80 lg:p-5 lg:text-xl lg:text-foreground lg:hover:bg-white " +
                        "flex"
                      }
                      onClick={() => void ask(suggestion)}
                    >
                      <span className="text-sm font-medium text-muted-foreground lg:hidden">
                        {i ? "" : "Try asking"}
                      </span>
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
                onClick={() => {
                  if (listening) return recorder.current?.stop();
                  work.current?.abort();
                  setStep("start");
                }}
              >
                {listening ? "Done speaking" : "Cancel question"}
              </Button>
              {listening && (
                <button
                  className={action}
                  onClick={() => {
                    work.current?.abort();
                    recorder.current?.stop();
                    write();
                  }}
                >
                  Type instead
                </button>
              )}
            </>
          ) : (
            <form
              className={
                "narrator-input w-full items-center gap-3 lg:flex lg:rounded-full lg:bg-white lg:p-2 " +
                (answered || step === "key" ? "hidden" : "flex")
              }
              onSubmit={(event) => {
                event.preventDefault();
                if (draft.trim()) void ask(draft.trim());
              }}
            >
              <input
                ref={input}
                maxLength={400}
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
                onClick={draft.trim() ? undefined : () => void listen()}
              >
                {draft.trim() ? <ArrowUpIcon /> : <MicIcon />}
              </Button>
            </form>
          )}
          <p className="hidden font-medium text-muted-foreground lg:block">Paused at {place}</p>
          {!listening && !thinking && <div className="w-full lg:hidden">{returnButton}</div>}
        </footer>
      </div>
    </dialog>
  );
}
