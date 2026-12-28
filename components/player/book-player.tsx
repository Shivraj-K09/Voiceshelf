"use client";

import { storageMessage, saveProgress } from "@/lib/books/storage";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { MessageCircleIcon, Music2Icon, PauseIcon, PlayIcon, SkipBackIcon, SkipForwardIcon } from "lucide-react";
import { loadBook, saveBook, type StoredBook } from "@/lib/books/library";
import { initialCast, restoreCast } from "@/lib/voices/casting";
import { ClipBuffer, level, remainingBeat, rhythm, type Clip } from "@/lib/voices/playback";
import { beat, direct } from "@/lib/play/narrator";
import { shelfAt } from "@/lib/play/speakers";
import { rupeesLeft, trialSeconds } from "@/lib/play/whole-book";
import { completed, listenerHistory, type Heard } from "@/lib/play/story-record";
import { nextStep, sessionKeys, type Narration } from "@/lib/play/prepare";
import { cast, type CastId, type Scene } from "@/lib/demo/demo-books";
import type { CharacterKind } from "@/components/shared/character";
import { AskNarrator, type Prepared } from "./ask-narrator";
import { PlayerHeader } from "./demo-player";
import { Stage } from "./stage";
import { TranslatedLines } from "./translated-lines";
import { KeyField } from "@/components/shared/screen";
import { useMusic } from "./use-music";
import { VoiceLibrary } from "./voice-library";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn, displayHeading } from "@/lib/utils";

export function UploadedPlayer() {
  const id = useSearchParams().get("id") ?? "";
  // Each new visit starts fresh from the saved place. Without the visit id, an old copy of this page could come back.
  return <Reader key={id + useRouter().bfcacheId} id={id} />;
}

function Reader({ id }: { id: string }) {
  const [readError, setReadError] = useState("");
  const [record, setRecord] = useState<StoredBook | null>();
  useEffect(() => {
    let active = true;
    loadBook(id)
      .catch((error) => {
        if (active) setReadError(storageMessage(error, "open this book"));
        return null;
      })
      .then((row) => {
        if (active) setRecord(row ?? null);
      });
    return () => {
      active = false;
    };
  }, [id]);
  if (!record?.narration)
    return (
      <main className="p-12 text-center">
        {readError ? (
          <>
            {readError}{" "}
            <Button variant="link" size="text" onClick={() => location.reload()}>
              Retry
            </Button>
          </>
        ) : record === undefined ? (
          "Opening your book…"
        ) : (
          "This book isn't saved on this device."
        )}
        <Link className="block underline" href="/books">
          My books
        </Link>
      </main>
    );
  return <Performance record={record} initial={record.narration} />;
}

const sampleFolder = "/audio/the-jungle-book/";
const loadLine = (i: number) =>
  fetch(sampleFolder + i + ".mp3").then((response) => {
    if (!response.ok) throw new Error("This line didn't load");
    return response.blob();
  });

/** A book the app has already played, for everybody to hear. It needs no key, and nothing is saved. */
type SampleBook = Narration & {
  /** Questions with recorded answers. Each is offered once its line has been heard. */
  answers?: (Prepared & { after: number })[];
  /** People of the book who come after this part. */
  later?: string[];
};

export function SamplePlayer() {
  const visit = useRouter().bfcacheId;
  const [narration, setNarration] = useState<SampleBook>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    // The first lines are enough to begin. The others load while the listener hears them.
    Promise.all([fetch(sampleFolder + "book.json").then((response) => response.json()), ...[0, 1, 2].map(loadLine)])
      .then(([book, ...clips]) => active && setNarration({ ...book, clips, index: 0 }))
      .catch(() => active && setFailed(true));
    return () => {
      active = false;
    };
  }, []);
  if (!narration)
    return (
      <main className="p-12 text-center" role="status">
        {failed ? (
          <>
            The book didn&apos;t load.{" "}
            <Button variant="link" size="text" onClick={() => location.reload()}>
              Retry
            </Button>
          </>
        ) : (
          "Opening the book…"
        )}
      </main>
    );
  const record = { id: "sample", title: "The Jungle Book", added: 0, file: new File([], "") };
  return <Performance key={visit} record={record} initial={narration} sample={narration} />;
}

const palette = Object.values(cast).filter((member) => member !== cast.narrator && member !== cast.eli);

/** Looks that suit a person, so nobody has to guess who is old and who is a child. The colour changes with each one. */
const looks: Record<"female" | "male" | "unknown", Record<"child" | "teen" | "adult" | "older", CharacterKind[]>> = {
  female: { child: ["girl"], teen: ["ribbon"], adult: ["cap", "ribbon", "hat"], older: ["grandmother"] },
  male: { child: ["boy"], teen: ["plain", "hat"], adult: ["moustache", "hat", "plain"], older: ["grandfather"] },
  unknown: { child: ["boy"], teen: ["plain"], adult: ["hat", "plain", "spectacles"], older: ["spectacles"] },
};

function lookFor(book: Narration, name: string, order: number): CharacterKind {
  // The saved casting never changes, so nobody changes their look halfway through a book.
  const person =
    book.assignments.find((a) => a.speaker === name && (a.age || a.voiceHint)) ??
    book.registry?.find((p) => p.name === name);
  const age = person?.age && person.age !== "unknown" ? person.age : "adult";
  const options = looks[person?.voiceHint ?? "unknown"][age];
  return options[order % options.length];
}

function makeStage(book: Narration, index: number) {
  const members = { ...cast };
  const ids = book.names.map((name, i) => {
    if (!i) return "narrator";
    const id = ("person-" + i) as CastId;
    members[id] = {
      ...palette[(i - 1) % palette.length],
      kind: lookFor(book, name, i - 1),
      name,
      role: book.registry?.find((p) => p.name === name)?.who ?? "",
    };
    return id;
  });
  const part = book.parts[index];
  const speaker = ids[book.names.indexOf(part?.speaker ?? "Narrator")];
  const scene: Scene = {
    onStage: shelfAt(book.names, book.parts, book.passages, index).map((name) => ids[book.names.indexOf(name)]),
    lines: (part?.partner ? [speaker, ids[book.names.indexOf(part.partner)]] : [speaker]).map((speaker) => ({
      speaker,
      text: part?.say || book.passages[index].source,
      spoken: part && !part.adapted && part.text !== book.passages[index].source ? part.text : undefined,
    })),
    place: (part?.adapted ? "Stage adaptation · Page " : "Page ") + book.passages[index].page,
    heard: Math.floor((100 * book.index) / book.passages.length),
    at: String(index + 1),
    from: String(index),
    progress: String(book.passages.length),
  };
  return { members, scene };
}

// A saved position or a newly analysed batch can start on an omitted speech tag.
function audible(parts: Narration["parts"], position: number, by: 1 | -1 = 1) {
  while (position >= 0 && parts[position]?.say === "") position += by;
  return Math.max(0, position);
}

/** The words of a line in a play. Its voice hurries over full stops, so the player needs to know where they are. */
const performed = (part?: Narration["parts"][number]) => (part?.play ? part.say || part.text : "");

function Performance({ record, initial, sample }: { record: StoredBook; initial: Narration; sample?: SampleBook }) {
  const [book, setBook] = useState(() => {
    const parts = direct(initial.parts, initial.passages, sample ? initial.parts.length : initial.clips.length);
    return {
      ...initial,
      parts,
      index: audible(parts, initial.index),
      assignments:
        initial.assignments ??
        restoreCast(initial.language, initial.names, initial.parts.slice(0, initial.clips.length)),
    };
  });
  const [savedOnly, setSavedOnly] = useState(useSearchParams().has("saved") || !!sample);
  const [playing, setPlaying] = useState(book.index < book.passages.length);
  const [key, setKey] = useState(() => sessionKeys.get(record.id) ?? "");
  const [draft, setDraft] = useState("");
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState("");
  const [storageError, setStorageError] = useState("");
  const [progressError, setProgressError] = useState("");
  const [saving, setSaving] = useState(false);
  const pending = useRef<Narration | null>(null);
  const persisted = useRef(initial);
  const latest = useRef(0);
  const completedTurns = useRef(new Set<number>());
  /** Lines that were played to the end. Skipping ahead is not hearing, so a question never spoils what was skipped. */
  const heard = useRef<Heard>(record.heard ?? []);
  const [asking, setAsking] = useState<{ session: number; open: boolean; heard: Heard }>({
    session: 0,
    open: false,
    heard: [],
  });
  const [library, setLibrary] = useState(false);
  const [speed, setSpeed] = useState(1);
  const audio = useRef<HTMLAudioElement>(null);
  const total = book.passages.length;
  const finished = book.index === total;
  const index = finished ? audible(book.parts, total - 1, -1) : book.index;
  const clip = book.clips[index];
  const partnerClip = book.parts[index]?.partnerClip;
  const partnerAudio = useRef<HTMLAudioElement>(null);
  const rest = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(rest.current), []);
  const { scene, members } = makeStage(book, index);
  if (sample) scene.place = "Free sample";

  function remember(position: number) {
    if (sample) return;
    const request = ++latest.current;
    const finishedTurns = [...completedTurns.current];
    saveProgress(record.id, position, finishedTurns)
      .then(() => {
        for (const turn of finishedTurns) completedTurns.current.delete(turn);
        if (latest.current === request) setProgressError("");
      })
      .catch((error) => {
        if (latest.current === request) setProgressError(storageMessage(error));
      });
  }

  const persistAudio = useCallback(
    async (next: Narration) => {
      pending.current = next;
      setSaving(true);
      try {
        await saveBook({ ...record, narration: next }, persisted.current);
        persisted.current = next;
        pending.current = null;
        setStorageError("");
        setBook((current) => ({ ...next, index: audible(next.parts, current.index) }));
      } catch (error) {
        setStorageError(storageMessage(error, "save the next passage"));
      } finally {
        setSaving(false);
      }
    },
    [record],
  );

  // Playback position is independent of preparation.
  const {
    preparation,
    clips,
    durations,
    passages,
    parts,
    names,
    language,
    assignments,
    registry,
    memory,
    stage,
    length,
    read,
    reading,
    bookId,
    trial,
  } = book;
  // The first minutes are ready, and the listener has not said yes to more.
  const waiting = !!book.trial && durations.reduce((sum, seconds) => sum + seconds, 0) >= trialSeconds;
  const ahead = durations.slice(index + 1).reduce((sum, seconds) => sum + seconds, 0);
  // Pause blocks new requests. Finish and save the one already in flight.
  const [inFlight, setInFlight] = useState(false);
  const prepare =
    inFlight ||
    (!finished &&
      !savedOnly &&
      playing &&
      !!key &&
      !error &&
      !storageError &&
      !progressError &&
      !saving &&
      clips.length < total &&
      ahead < 60 &&
      !waiting);
  useEffect(() => {
    if (!prepare) return;
    const controller = new AbortController();
    // Every field has to be here, or it is lost when the book is saved again.
    const next = {
      preparation,
      language,
      stage,
      length,
      read,
      reading,
      bookId,
      trial,
      registry,
      memory,
      assignments: [...assignments],
      passages,
      parts: [...parts],
      names: [...names],
      clips: [...clips],
      durations: [...durations],
      index: 0,
    };
    const timer = setTimeout(() => {
      // Publish the script before any speech request. The next effect picks up its first line.
      setInFlight(true);
      nextStep(next, key, controller.signal)
        .then(() => {
          if (!controller.signal.aborted) {
            setInFlight(false);
            return persistAudio(next);
          }
        })
        .catch((reason) => {
          if (!controller.signal.aborted) {
            setInFlight(false);
            setError(reason.message);
          }
        });
    }, 100);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [
    persistAudio,
    prepare,
    preparation,
    clips,
    durations,
    passages,
    parts,
    names,
    language,
    assignments,
    registry,
    memory,
    stage,
    length,
    read,
    reading,
    bookId,
    trial,
    key,
  ]);

  // The next line of a sample. After a lost connection it tries again.
  const loadedLines = clips.length;
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!sample || loadedLines >= total) return;
    let active = true;
    let again: ReturnType<typeof setTimeout>;
    loadLine(loadedLines)
      .then((clip) => {
        if (active) setBook((current) => ({ ...current, clips: [...current.clips, clip] }));
      })
      .catch(() => {
        if (active) again = setTimeout(() => setAttempt((count) => count + 1), 3000);
      });
    return () => {
      active = false;
      clearTimeout(again);
    };
  }, [sample, loadedLines, total, attempt]);

  const [musicOn, setMusicOn] = useState(true);
  const hasMusic = parts.slice(0, clips.length).some((part) => part.music);
  const music = useMusic(parts, index, playing && !finished && !!clip, musicOn && !finished);

  const [buffer] = useState(() => new ClipBuffer());
  const [ready, setReady] = useState<{ source: Blob; partner?: Blob; tracks: Clip[] }>();
  const following = audible(parts, index + 1);
  const upcoming = clips[following],
    duet = parts[following]?.partnerClip;
  const mode = rhythm(parts[index]),
    upcomingMode = rhythm(parts[following]);
  const loud = level(parts[index]),
    upcomingLoud = level(parts[following]);
  const words = performed(parts[index]),
    upcomingWords = performed(parts[following]);
  const preview = useRef<Clip[]>([]);
  useEffect(() => {
    if (!clip) return;
    const elements = [audio.current!, partnerAudio.current!];
    let active = true;
    const urls: string[] = [];
    const requests = [buffer.get(clip, mode, loud, words)];
    if (partnerClip) requests.push(buffer.get(partnerClip, mode, loud));
    Promise.all(requests).then((tracks) => {
      if (!active) return;
      tracks.forEach(({ blob }, i) => {
        urls.push(URL.createObjectURL(blob));
        elements[i].src = urls[i];
      });
      setReady({ source: clip, partner: partnerClip, tracks });
    });
    return () => {
      active = false;
      elements.forEach((track) => {
        track.pause();
        track.removeAttribute("src");
      });
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [buffer, clip, partnerClip, mode, loud, words]);

  useEffect(() => {
    preview.current = [];
    if (!upcoming || finished) return;
    let active = true;
    const requests = [buffer.get(upcoming, upcomingMode, upcomingLoud, upcomingWords)];
    if (duet) requests.push(buffer.get(duet, upcomingMode, upcomingLoud));
    Promise.all(requests).then((tracks) => {
      if (active) preview.current = tracks;
    });
    return () => {
      active = false;
    };
  }, [buffer, upcoming, duet, upcomingMode, upcomingLoud, upcomingWords, finished]);

  useEffect(() => {
    const tracks = partnerClip ? [audio.current!, partnerAudio.current!] : [audio.current!];
    let active = true;
    for (const track of tracks) {
      track.playbackRate = speed;
      if (playing && clip && ready?.source === clip && ready.partner === partnerClip && !finished) {
        if (!track.ended)
          track.play().catch(() => {
            if (active) setPlaying(false);
          });
      } else track.pause();
    }
    return () => {
      active = false;
    };
  }, [playing, clip, partnerClip, finished, speed, ready]);

  async function keepListening() {
    const next = { ...book, trial: false };
    setSavedOnly(false);
    setPlaying(true);
    await persistAudio(next);
  }

  function pause() {
    clearTimeout(rest.current);
    setPlaying(false);
  }

  function askStory() {
    pause();
    // The line on the screen has been read, even when its voice is not finished.
    const until = clip ? completed(heard.current, index) : heard.current;
    setAsking(({ session }) => ({ session: session + 1, open: true, heard: until }));
  }

  function resume() {
    if (finished) go(0);
    else if (clip && ready?.source === clip && audio.current?.ended && (!partnerClip || partnerAudio.current?.ended)) {
      go(index + 1);
      if (audible(book.parts, index + 1) === total) return;
    }
    setPlaying(true);
  }

  function advance() {
    if (!playing || !ready || ready.source !== clip) return;
    if (!audio.current?.ended || (partnerClip && !partnerAudio.current?.ended)) return;
    completedTurns.current.add(index);
    heard.current = completed(heard.current, index);
    remember(index);
    const next = audible(book.parts, index + 1);
    clearTimeout(rest.current);
    const delay = remainingBeat(beat(parts, passages, index, next), ready.tracks, preview.current);
    rest.current = setTimeout(() => go(next), delay / speed);
  }

  function go(position: number, by: 1 | -1 = 1) {
    clearTimeout(rest.current);
    position = audible(book.parts, position, by);
    if (position === total) setPlaying(false);
    if (position === index && clip) {
      audio.current!.currentTime = 0;
      if (partnerClip) partnerAudio.current!.currentTime = 0;
    }
    remember(position);
    setBook((current) => ({ ...current, index: position }));
  }

  const keepKey = (value: string) => {
    sessionKeys.set(record.id, value);
    setKey(value);
  };
  const talking = parts[index]?.speaker;
  const gender = [
    assignments.find(({ speaker }) => speaker === talking)?.voiceHint,
    registry?.find(({ name }) => name === talking)?.voiceHint,
  ].find((hint) => hint === "male" || hint === "female");

  const closeAsk = () => setAsking((current) => ({ ...current, open: false }));
  const told = asking.session ? listenerHistory(book, asking.heard, clips.length) : [];
  // Everything up to this line, also what was skipped. Nothing that comes after it.
  const passed = asking.session ? listenerHistory(book, [[0, index + 1]], clips.length) : [];
  const known = (lines: typeof told) => {
    const met = new Set(lines.flatMap(({ speaker, partner }) => [speaker, partner]));
    const mentioned = lines.map(({ text }) => text).join(" ");
    return {
      heard: lines.map(({ speaker, partner, text }) => ({
        speaker: partner ? speaker + " and " + partner : speaker,
        text,
      })),
      later: [...(registry ?? []).map((person) => person.name), ...(sample?.later ?? [])]
        .filter((name) => !met.has(name) && !mentioned.includes(name))
        .slice(0, 200),
    };
  };
  const turns = new Set(told.map(({ turn }) => turn));
  const missed = passed.some(({ turn }) => !turns.has(turn));
  const about = told.findLast(({ speaker }) => speaker !== "Narrator")?.speaker;
  const questions: Prepared[] = sample?.answers
    ? sample.answers.filter(({ after }) => told.some(({ turn }) => turn === after)).reverse()
    : [...(about ? [{ question: `Who is ${about}?` }] : []), { question: "What has happened so far?" }];

  return (
    <div className="story-player flex min-h-dvh flex-col" data-asking={asking.open}>
      <PlayerHeader book={record} scene={scene} closeHref="/books" paused={!playing && !finished && !asking.open}>
        {sample ? (
          <Link href="/add" className={cn(buttonVariants({ variant: "soft", size: "pill-sm" }), "px-4")}>
            Add your book
          </Link>
        ) : (
          <Button
            variant="soft"
            size="pill-sm"
            className="gap-1 px-4"
            disabled={saving || !!storageError}
            aria-label="Cast library"
            onClick={() => {
              pause();
              setLibrary(true);
            }}
          >
            Cast<span className="hidden md:inline"> library</span>
          </Button>
        )}
        <Link href="/books" className={cn(buttonVariants({ variant: "soft", size: "pill-sm" }), "px-4 max-md:hidden")}>
          My books
        </Link>
      </PlayerHeader>
      {library && inFlight && <p role="status">Finishing the current request before opening the cast…</p>}
      {library && !inFlight && !saving && !storageError && (
        <VoiceLibrary
          book={book}
          members={members}
          apiKey={key}
          onKey={keepKey}
          close={() => setLibrary(false)}
          commit={async (next) => {
            await saveBook({ ...record, narration: next }, persisted.current);
            persisted.current = next;
            setBook(next);
            setError("");
          }}
        />
      )}
      <main className="isolate mx-auto flex w-full max-w-448 grow flex-col items-center px-3 pb-8 lg:px-8">
        <audio ref={audio} onEnded={advance} />
        <audio ref={partnerAudio} onEnded={advance} />
        <div className="flex w-full justify-center px-3.5 py-8 lg:py-13">
          {clip && book.passages[index].heading ? (
            <h2
              key={index}
              className={cn(
                displayHeading,
                "animate-arrive py-6 text-center text-4xl text-balance lg:py-10 lg:text-[4.25rem]",
                "leading-[1.1]",
              )}
            >
              {book.passages[index].source}
            </h2>
          ) : clip ? (
            <TranslatedLines
              lines={scene.lines}
              language={language}
              members={members}
              gender={gender}
              apiKey={key}
              onKey={keepKey}
              onPause={pause}
            />
          ) : waiting ? (
            <section role="status" className="animate-arrive flex max-w-140 flex-col items-center py-6 text-center">
              <h2 className={cn(displayHeading, "text-4xl lg:text-[3.5rem]", "leading-[1.05]")}>Do you like it?</h2>
              <p className="mt-5 text-lg text-balance text-muted-foreground lg:text-xl">
                Keep listening for about ₹{length === "exact" ? 3 : 2} a minute. The rest is about ₹
                {rupeesLeft(passages, clips.length, length)}, and you can stop at any time.
              </p>
              <Button size="pill" className="mt-8" onClick={keepListening} disabled={saving}>
                Keep listening
              </Button>
              <Link href="/books" className={cn(buttonVariants({ variant: "quiet", size: "text" }), "mt-3")}>
                Not for me
              </Link>
            </section>
          ) : (
            <p role="status">
              {sample
                ? "Loading the next line…"
                : !savedOnly && key && !error
                  ? "Preparing the next voice…"
                  : !clips.length
                    ? "Preparation saved. Resume to create your first audio."
                    : "You've reached the end of your saved audio."}
            </p>
          )}
        </div>
        <div className="mt-auto flex w-full justify-center">
          <Stage scene={scene} members={members} speaking={!finished && playing && !!clip} />
        </div>
        <div className="story-controls mt-8 w-full max-w-310 px-2 text-center">
          {storageError && (
            <p role="alert">
              {storageError}{" "}
              <Button
                variant="link"
                size="text"
                disabled={saving}
                onClick={() => pending.current && void persistAudio(pending.current)}
              >
                Retry save
              </Button>
            </p>
          )}
          {progressError && (
            <p role="alert">
              {progressError}{" "}
              <Button variant="link" size="text" onClick={() => remember(book.index)}>
                Retry progress
              </Button>
            </p>
          )}
          {!clip && !waiting && savedOnly && key && (
            <Button
              onClick={() => {
                setSavedOnly(false);
                setPlaying(true);
              }}
            >
              Prepare more with Sarvam credits
            </Button>
          )}
          {(error || (!sample && !clip && !waiting && !key)) && (
            <div className="mx-auto mb-4 max-w-lg space-y-3">
              <p role="alert">{error || "Enter your Sarvam key to prepare more audio."}</p>
              <KeyField value={draft} onChange={setDraft} visible={visible} onToggle={() => setVisible(!visible)} />
              <Button
                disabled={!draft.trim() && !key}
                onClick={() => {
                  const value = draft.trim() || key;
                  sessionKeys.set(record.id, value);
                  setSavedOnly(false);
                  setKey(value);
                  setDraft("");
                  setError("");
                  setPlaying(true);
                }}
              >
                Continue
              </Button>
            </div>
          )}
          {sample && finished && (
            <Link href="/add" className={cn(buttonVariants({ size: "pill" }), "mb-6")}>
              Hear your own book
            </Link>
          )}
          <p className="mb-3 text-muted-foreground">
            {finished ? "Finished" : "Passage " + (index + 1) + " of " + total} · {scene.heard}%
          </p>
          <input
            aria-label="Jump to saved passage"
            className="w-full accent-primary"
            type="range"
            min={0}
            max={Math.max(1, total - 1)}
            disabled={clips.length < 2}
            value={index}
            onChange={(e) => go(Math.min(clips.length - 1, Number(e.target.value)))}
          />
          <div className="mt-5 flex items-center justify-center gap-5">
            <Button
              variant="ghost"
              size="icon-lg"
              className="size-12 rounded-full"
              aria-label="Previous passage"
              disabled={!index}
              onClick={() => go(index - 1, -1)}
            >
              <SkipBackIcon className="size-6.5" />
            </Button>
            <Button
              className="size-16 rounded-full"
              aria-label={finished ? "Replay" : playing ? "Pause" : "Play"}
              onClick={playing && !finished ? pause : resume}
            >
              {playing && !finished ? <PauseIcon className="size-6.5" /> : <PlayIcon className="size-6.5" />}
            </Button>
            <Button
              variant="ghost"
              size="icon-lg"
              className="size-12 rounded-full"
              aria-label="Next passage"
              disabled={finished || !clip || index + 1 === total}
              onClick={() => go(index + 1)}
            >
              <SkipForwardIcon className="size-6.5" />
            </Button>
            <Button
              variant="ghost"
              size="text"
              className="min-w-16"
              aria-label={`Playback speed: ${speed}×`}
              onClick={() => setSpeed(speed >= 2 ? 0.75 : speed + 0.25)}
            >
              {speed}×
            </Button>
          </div>
          {clip && (
            <Button
              variant={asking.open ? "ink" : "sun"}
              size="pill-sm"
              className="mt-5 h-13"
              onClick={() => {
                if (!asking.open) return askStory();
                closeAsk();
                resume();
              }}
            >
              {asking.open ? <PlayIcon /> : <MessageCircleIcon />} {asking.open ? "Back to story" : "Pause and ask"}
            </Button>
          )}
          {hasMusic && (
            <div className="mt-5 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
              <Button
                variant="ghost"
                size="text"
                className="gap-1.5"
                aria-pressed={musicOn}
                onClick={() => setMusicOn(!musicOn)}
              >
                <Music2Icon className="size-4" />
                Music {musicOn ? "on" : "off"}
              </Button>
              <span>
                {music ? `“${music.title}”` : "Pieces"} by{" "}
                <a className="underline" href="https://incompetech.com" target="_blank" rel="noreferrer">
                  Kevin MacLeod
                </a>
                ,{" "}
                <a
                  className="underline"
                  href="https://creativecommons.org/licenses/by/4.0/"
                  target="_blank"
                  rel="noreferrer"
                >
                  CC BY 4.0
                </a>
              </span>
            </div>
          )}
        </div>
      </main>
      <AskNarrator
        key={asking.session}
        open={asking.open}
        language={language}
        place={"page " + passages[index].page}
        {...known(told)}
        skipped={missed ? known(passed) : undefined}
        voice={(assignments[0] ?? initialCast(language)[0]).voice}
        prepared={questions}
        apiKey={key}
        onKey={keepKey}
        onBack={() => {
          closeAsk();
          resume();
        }}
        onClose={closeAsk}
      />
    </div>
  );
}
