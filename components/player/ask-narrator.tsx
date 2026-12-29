"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { ArrowUpIcon, AudioLinesIcon, MicIcon, PauseIcon, PlayIcon, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LogoMark } from "@/components/shared/logo";
import { Levels, useNight } from "@/components/shared/scene";
import { KeyField } from "@/components/shared/screen";
import { cn } from "@/lib/utils";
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

type AskNarratorProps = {
  language: Language;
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
  open: boolean;
  onClose: () => void;
};

const same = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .trim();

/** The story is paused, and it answers questions from what was heard. */
export function AskNarrator(props: AskNarratorProps) {
  const { language, heard, later, skipped, voice, prepared, apiKey, onKey, open, onClose } = props;
  const night = useNight();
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
  const message =
    step === "failed"
      ? problem || "No answer yet."
      : step === "microphone-off"
        ? "The microphone is off. Allow it in your browser, or type below."
        : step === "not-heard"
          ? "I didn’t catch that. Try speaking again, or type your question."
          : "";
  const retry = () => (step === "failed" && asked ? ask(asked) : listen());
  const write = () => {
    setStep("writing");
    requestAnimationFrame(() => input.current?.focus());
  };
  const quiet =
    "flex min-h-11 items-center gap-2 text-[0.9375rem] font-medium text-muted-foreground hover:text-foreground";
  const name = "text-[0.9063rem] font-semibold";

  return (
    <dialog
      ref={panel}
      aria-label="Ask a question"
      className="ask-panel night z-40"
      style={night}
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
      <div className="flex h-full flex-col">
        <header className="flex shrink-0 items-start justify-between gap-4 px-6.5 pt-5.5 pr-5 pb-2 lg:pt-6.5">
          <div>
            <h2 className="text-[1.375rem] leading-tight font-medium tracking-tight lg:text-2xl">Ask a question</h2>
            <p className="mt-1 text-[0.9063rem] text-muted-foreground">No spoilers, only what you’ve heard</p>
          </div>
          <Button
            variant="dark"
            size="square"
            className="size-11 rounded-[0.75rem] lg:hidden"
            aria-label="Close and stay paused"
            onClick={onClose}
          >
            <XIcon />
          </Button>
        </header>
        <div className="min-h-0 grow overflow-y-auto overscroll-contain px-6.5 py-4">
          <div
            key={step}
            className="animate-arrive space-y-6 text-[1.0625rem] leading-normal lg:text-lg"
            aria-live="polite"
          >
            {asked && (answered || thinking || step === "failed" || step === "key") && (
              <div>
                <p className={cn(name, "text-muted-foreground")}>You</p>
                <p className="mt-1 break-words">{asked}</p>
              </div>
            )}
            {message ? (
              <div>
                <p>{message}</p>
                <button className={quiet} onClick={retry}>
                  Try again
                </button>
              </div>
            ) : step === "key" ? (
              <form
                className="space-y-4"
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
                <p className="text-base">
                  Your own questions need a Sarvam key. An answer costs less than ₹1, and the key is never saved.
                </p>
                <KeyField
                  id="ask-key"
                  value={keyDraft}
                  onChange={setKeyDraft}
                  visible={keyVisible}
                  onToggle={() => setKeyVisible(!keyVisible)}
                />
                <Button type="submit" variant="light" size="bar" className="w-full" disabled={!keyDraft.trim()}>
                  Continue
                </Button>
              </form>
            ) : answered || thinking ? (
              <div>
                <p className={cn(name, "flex items-center gap-2.25 text-glow")}>
                  {speaking || thinking ? <Levels /> : <LogoMark className="h-3.75 w-4.5" />}
                  Voiceshelf
                </p>
                {thinking ? (
                  <p className="mt-1.5 text-muted-foreground">
                    {step === "hearing" ? "Writing it down…" : "Thinking…"}
                  </p>
                ) : (
                  <>
                    <p lang={held ? undefined : language} className="mt-1.5 text-pretty">
                      {held ? "You skipped some of the story, and I don’t want to spoil it for you." : answer}
                    </p>
                    {held ? (
                      <Button
                        variant="dark"
                        size="small"
                        className="mt-4"
                        onClick={() => {
                          setAnyway(true);
                          void ask(asked, apiKey, true);
                        }}
                      >
                        Tell me anyway
                      </Button>
                    ) : sound ? (
                      <button
                        className={cn(quiet, "mt-1")}
                        onClick={() => (speaking ? player.current?.pause() : void player.current?.play())}
                      >
                        {speaking ? <PauseIcon className="size-4.5" /> : <PlayIcon className="size-4.5" />}
                        {speaking ? "Pause" : "Hear it"}
                      </button>
                    ) : (
                      voiceComing && (
                        <p className={cn(quiet, "mt-1")}>
                          <AudioLinesIcon className="size-4.5 motion-safe:animate-pulse" /> Getting the voice ready…
                        </p>
                      )
                    )}
                  </>
                )}
              </div>
            ) : listening ? (
              <div className="flex items-center gap-3 text-glow">
                <Levels className="h-6 [&>span]:w-1" />
                <p className="text-foreground">Listening. Tap Done when you finish.</p>
              </div>
            ) : (
              <p className="text-muted-foreground">Ask about a person, a place or anything that happened so far.</p>
            )}
          </div>
        </div>
        <footer className="shrink-0 space-y-3 px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          {listening || thinking ? (
            <div className="flex gap-2">
              {listening && (
                <Button
                  variant="dark"
                  size="bar"
                  className="grow"
                  onClick={() => {
                    work.current?.abort();
                    recorder.current?.stop();
                    write();
                  }}
                >
                  Type instead
                </Button>
              )}
              <Button
                variant={listening ? "light" : "dark"}
                size="bar"
                className="grow"
                onClick={() => {
                  if (listening) return recorder.current?.stop();
                  work.current?.abort();
                  setStep("start");
                }}
              >
                {listening ? "Done" : "Cancel"}
              </Button>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap gap-2">
                {prepared
                  .filter(({ question }) => same(question) !== same(asked))
                  .slice(0, 2)
                  .map(({ question }) => (
                    <button
                      key={question}
                      className="min-h-11 rounded-[0.6875rem] border border-white/22 px-3.5 py-2 text-left text-[0.9063rem] font-medium hover:bg-white/8"
                      onClick={() => void ask(question)}
                    >
                      {question}
                    </button>
                  ))}
              </div>
              <form
                className="flex h-15 items-center rounded-2xl border border-input bg-black/25 pr-1 pl-4.5 focus-within:ring-3 focus-within:ring-ring/60"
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
                  placeholder="Ask about this story"
                  className="h-full min-w-0 grow bg-transparent text-base outline-none placeholder:text-muted-foreground"
                />
                <Button
                  type={draft.trim() ? "submit" : "button"}
                  key={draft.trim() ? "send" : "mic"}
                  variant="light"
                  size="square"
                  className="rounded-xl"
                  aria-label={draft.trim() ? "Send question" : "Ask by voice"}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={draft.trim() ? undefined : () => void listen()}
                >
                  {draft.trim() ? <ArrowUpIcon /> : <MicIcon />}
                </Button>
              </form>
            </>
          )}
        </footer>
      </div>
    </dialog>
  );
}
