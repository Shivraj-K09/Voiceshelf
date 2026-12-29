"use client";

import { storageMessage, saveProgress } from "@/lib/books/storage";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { PlayIcon, XIcon } from "lucide-react";
import { loadBook, saveBook, type StoredBook } from "@/lib/books/library";
import { initialCast, restoreCast } from "@/lib/voices/casting";
import { ClipBuffer, level, remainingBeat, rhythm, type Clip } from "@/lib/voices/playback";
import { beat, direct } from "@/lib/play/narrator";
import { rupeesLeft, trialSeconds } from "@/lib/play/whole-book";
import { completed, listenerHistory, type Heard } from "@/lib/play/story-record";
import { nextStep, sessionKeys, type Narration } from "@/lib/play/prepare";
import { freeBooks } from "@/components/books/book-cover";
import { Night } from "@/components/shared/scene";
import { KeyField, Message, pageTitle } from "@/components/shared/screen";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { AskNarrator, type Prepared } from "./ask-narrator";
import { PlayerFrame, type StoryLine } from "./player-frame";
import { TranslatedLines } from "./translated-lines";
import { useMusic } from "./use-music";
import { CastPanel, VoiceLibrary } from "./voice-library";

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
    return readError || record !== undefined ? (
      <Message
        title={readError ? "This book didn’t open" : "This book isn’t on this device"}
        actions={
          <>
            {readError && (
              <Button variant="light" size="bar" onClick={() => location.reload()}>
                Try again
              </Button>
            )}
            <Link href="/books" className={buttonVariants({ variant: readError ? "dark" : "light", size: "bar" })}>
              My books
            </Link>
          </>
        }
      >
        {readError || "Books stay on the device where you added them."}
      </Message>
    ) : (
      <Message title="Opening your book…" />
    );
  return <Performance record={record} initial={record.narration} />;
}

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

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

/** `embedded` is for the home page: it waits for a click, and begins with the first conversation. */
export function SamplePlayer({ embedded }: { embedded?: boolean }) {
  const visit = useRouter().bfcacheId;
  const [narration, setNarration] = useState<SampleBook>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    // The first lines are enough to begin. The others load while the listener hears them.
    Promise.all([fetch(sampleFolder + "book.json").then((response) => response.json()), ...[0, 1, 2].map(loadLine)])
      .then(([book, ...clips]) => active && setNarration({ ...book, clips, index: embedded ? 2 : 0 }))
      .catch(() => active && setFailed(true));
    return () => {
      active = false;
    };
  }, [embedded]);
  if (!narration && embedded)
    return (
      <Night embedded cover={freeBooks["the-jungle-book"].colour}>
        <p role="status" className="grid h-full place-items-center text-muted-foreground">
          {failed ? "The story didn’t load. Refresh the page to try again." : "Opening the book…"}
        </p>
      </Night>
    );
  if (!narration)
    return failed ? (
      <Message
        title="The book didn’t load"
        actions={
          <Button variant="light" size="bar" onClick={() => location.reload()}>
            Try again
          </Button>
        }
      >
        Check your connection, then try again.
      </Message>
    ) : (
      <Message title="Opening the book…" />
    );
  const record = { id: "sample", title: "The Jungle Book", added: 0, file: new File([], "") };
  return <Performance key={visit} record={record} initial={narration} sample={narration} embedded={embedded} />;
}

/** One line of the book, as the listener sees it. */
function lineOf({ parts, passages, clips, durations, language }: Narration, i: number): StoryLine {
  const part = parts[i];
  const { source, heading } = passages[i];
  // In another language the voice says the translation, and the book's own words go under it.
  const translated = part && !part.adapted && part.text !== source ? part.text : undefined;
  const text = translated || part?.say || source;
  return {
    name: part?.partner ? `${part.speaker} and ${part.partner}` : (part?.speaker ?? "Narrator"),
    text,
    lang: language,
    original: translated ? source : undefined,
    heading,
    length: durations[i] ?? text.length / 15,
    ready: i < clips.length,
  };
}

/** A long book shows this many lines at a time, or its pieces would be too small to see. */
const chapter = 30;

// A saved position or a newly analysed batch can start on an omitted speech tag.
function audible(parts: Narration["parts"], position: number, by: 1 | -1 = 1) {
  while (position >= 0 && parts[position]?.say === "") position += by;
  return Math.max(0, position);
}

/** The words of a line in a play. Its voice hurries over full stops, so the player needs to know where they are. */
const performed = (part?: Narration["parts"][number]) => (part?.play ? part.say || part.text : "");

type PerformanceProps = { record: StoredBook; initial: Narration; sample?: SampleBook; embedded?: boolean };

function Performance({ record, initial, sample, embedded }: PerformanceProps) {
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
  const [playing, setPlaying] = useState(!embedded && book.index < book.passages.length);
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
  const [casting, setCasting] = useState(false);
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
  /** How much of the line has been said, from 0 to 1. */
  const [voiceAt, setVoiceAt] = useState({ index: -1, share: 0 });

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
    trimmed,
    title,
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
      trimmed,
      title,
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
    trimmed,
    title,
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
    setVoiceAt({ index: -1, share: 0 });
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

  // The lines around this one. Said-tags that are left out have no place in it.
  const spoken = useMemo(() => passages.map((_, i) => i).filter((i) => parts[i]?.say !== ""), [passages, parts]);
  const at = Math.max(0, spoken.indexOf(index));
  const first = spoken.length > chapter * 1.4 ? Math.floor(at / chapter) * chapter : 0;
  const shown = first || spoken.length > chapter * 1.4 ? spoken.slice(first, first + chapter) : spoken;
  const lines = shown.map((i) => lineOf(book, i));
  if (sample) {
    let seconds = 0;
    for (const line of lines) {
      line.at = clock(seconds);
      seconds += line.length;
    }
  }
  const now = at - first;
  const said = voiceAt.index === index ? voiceAt.share : 0;
  const before = lines.slice(0, now).reduce((sum, { length }) => sum + length, 0);
  const whole = lines.reduce((sum, { length }) => sum + length, 0);

  const closeCast = () => setCasting(false);
  const people = names.flatMap((name, place) => {
    const line = parts.findIndex((part, i) => i <= index && part.speaker === name && part.say !== "" && !!clips[i]);
    const who = registry?.find((person) => person.name === name)?.who;
    return line < 0 ? [] : [{ name, detail: who ?? (place ? "" : "Tells the story"), place, clip: clips[line] }];
  });

  const question = waiting && (
    <section role="status" className="flex animate-arrive flex-col gap-7 max-lg:pt-3">
      <div>
        <h2 className={cn("text-[1.875rem] lg:text-[2.625rem]", pageTitle)}>Do you like it so far?</h2>
        <p className="mt-3.5 text-[1.0313rem] leading-normal text-muted-foreground lg:text-lg">
          Keep listening for about ₹{length === "exact" ? 3 : 2} a minute from your Sarvam credits. The rest is about ₹
          {rupeesLeft(passages, clips.length, length)}, and you can stop at any time.
        </p>
      </div>
      <div className="flex gap-2.5 max-lg:flex-col">
        <Button variant="light" size="bar" onClick={keepListening} disabled={saving}>
          <PlayIcon /> Keep listening
        </Button>
        <Link href="/books" className={buttonVariants({ variant: "dark", size: "bar" })}>
          <XIcon /> Not now
        </Link>
      </div>
    </section>
  );
  const needsKey = !!error || (!sample && !clip && !waiting && !key);
  const status = clip
    ? undefined
    : sample
      ? "Loading the next line…"
      : waiting
        ? "You’ve heard the first 3 minutes"
        : !savedOnly && key && !error
          ? "Preparing the next voice…"
          : "Paused";
  const resting = !clip && !waiting && (
    <section role="status" className="flex animate-arrive flex-col items-start gap-5 max-lg:pt-3">
      <h2 className={cn("text-[1.75rem] lg:text-[2.1875rem]", pageTitle)}>
        {status !== "Paused"
          ? status
          : clips.length
            ? "That’s everything saved so far"
            : "Your book is ready to be voiced"}
      </h2>
      {savedOnly && !sample && key && (
        <Button
          variant="light"
          size="bar"
          onClick={() => {
            setSavedOnly(false);
            setPlaying(true);
          }}
        >
          <PlayIcon /> Prepare more with Sarvam credits
        </Button>
      )}
    </section>
  );
  const notice = (storageError || progressError || needsKey) && (
    <div className="mt-5 shrink-0 space-y-4 text-[1.0313rem]">
      {storageError && (
        <p role="alert">
          {storageError}{" "}
          <button
            className="font-semibold underline underline-offset-4"
            disabled={saving}
            onClick={() => pending.current && void persistAudio(pending.current)}
          >
            Try again
          </button>
        </p>
      )}
      {progressError && (
        <p role="alert">
          {progressError}{" "}
          <button className="font-semibold underline underline-offset-4" onClick={() => remember(book.index)}>
            Try again
          </button>
        </p>
      )}
      {needsKey && (
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            keepKey(draft.trim() || key);
            setSavedOnly(false);
            setDraft("");
            setError("");
            setPlaying(true);
          }}
        >
          <p role="alert">{error || "Add your Sarvam key to hear more."}</p>
          <KeyField value={draft} onChange={setDraft} visible={visible} onToggle={() => setVisible(!visible)} />
          <Button type="submit" variant="light" size="bar" disabled={!draft.trim() && !key}>
            Continue
          </Button>
        </form>
      )}
    </div>
  );
  const credit = hasMusic && (
    <p className="text-[0.875rem] text-white/75">
      Music {music && !finished ? `“${music.title}” ` : ""}by{" "}
      <a className="underline underline-offset-2" href="https://incompetech.com" target="_blank" rel="noreferrer">
        Kevin MacLeod
      </a>
      ,{" "}
      <a
        className="underline underline-offset-2"
        href="https://creativecommons.org/licenses/by/4.0/"
        target="_blank"
        rel="noreferrer"
      >
        CC BY 4.0
      </a>
    </p>
  );

  return (
    <PlayerFrame
      book={sample ? freeBooks["the-jungle-book"] : record}
      kind={sample ? "Free story" : "Page " + passages[index].page}
      back={sample ? "/" : "/books"}
      embedded={embedded ? "/listen/the-jungle-book" : undefined}
      lines={lines}
      now={now}
      said={said}
      playing={playing && !finished && !!clip}
      from={sample ? clock(finished ? whole : before + said * lines[now].length) : "Page " + passages[index].page}
      to={sample ? clock(whole) : Math.floor((100 * book.index) / total) + "%"}
      status={status}
      speed={speed}
      onSpeed={setSpeed}
      onCast={() => {
        pause();
        setCasting(true);
      }}
      music={hasMusic ? { on: musicOn, onToggle: () => setMusicOn(!musicOn), credit } : undefined}
      onPlay={() => {
        if (playing && !finished) return pause();
        closeAsk();
        resume();
      }}
      onReplay={() => {
        closeAsk();
        go(index);
        setPlaying(true);
      }}
      onStep={(by) => {
        closeAsk();
        if (by === 1 && !clip) return;
        go(index + by, by);
      }}
      onSeek={(line) => {
        closeAsk();
        go(shown[line]);
      }}
      asking={asking.open}
      onAsk={clip ? () => (asking.open ? closeAsk() : askStory()) : undefined}
      instead={question || resting || undefined}
      under={
        passages[index].heading
          ? undefined
          : (words) => (
              <TranslatedLines
                text={lines[now].text}
                language={language}
                gender={gender}
                apiKey={key}
                onKey={keepKey}
                onPause={pause}
              >
                {words}
              </TranslatedLines>
            )
      }
      notice={notice}
      ending={
        finished
          ? {
              names: people.map(({ name }) => name).sort((a, b) => +(a === "Narrator") - +(b === "Narrator")),
              note: credit,
            }
          : undefined
      }
    >
      <audio
        ref={audio}
        onEnded={advance}
        onTimeUpdate={({ currentTarget: { currentTime, duration } }) => {
          // A voice ends with a little silence, so its last word lights up before the sound is over.
          if (duration) setVoiceAt({ index, share: Math.min(1, currentTime / Math.max(0.1, duration - 0.3)) });
        }}
      />
      <audio ref={partnerAudio} onEnded={advance} />
      <AskNarrator
        key={asking.session}
        open={asking.open}
        language={language}
        {...known(told)}
        skipped={missed ? known(passed) : undefined}
        voice={(assignments[0] ?? initialCast(language)[0]).voice}
        prepared={questions}
        apiKey={key}
        onKey={keepKey}
        onClose={closeAsk}
      />
      {sample ? (
        <CastPanel open={casting} people={people} onClose={closeCast} />
      ) : (
        casting &&
        !inFlight &&
        !saving &&
        !storageError && (
          <VoiceLibrary
            book={book}
            apiKey={key}
            onKey={keepKey}
            close={closeCast}
            commit={async (next) => {
              await saveBook({ ...record, narration: next }, persisted.current);
              persisted.current = next;
              setBook(next);
              setError("");
            }}
          />
        )
      )}
    </PlayerFrame>
  );
}
