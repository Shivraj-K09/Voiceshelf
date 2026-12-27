"use client";

import { storageMessage, saveProgress } from "@/lib/storage";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { PauseIcon, PlayIcon, SkipBackIcon, SkipForwardIcon } from "lucide-react";
import { loadBook, saveBook, type StoredBook } from "@/lib/cover";
import { restoreCast } from "@/lib/casting";
import { ClipBuffer, remainingBeat, rhythm, type Clip } from "@/lib/playback";
import { beat, direct, shelfAt } from "@/lib/scene";
import { nextStep, sessionKeys, type Narration } from "@/lib/narration";
import { cast, type CastId, type Scene } from "@/lib/story";
import { PlayerHeader } from "./player";
import { SpokenLines, Stage } from "./stage";
import { KeyField } from "./screen";
import { VoiceLibrary } from "./voice-library";
import { Button } from "./ui/button";
import { cn, displayHeading } from "@/lib/utils";

export function UploadedPlayer() {
  const id = useSearchParams().get("id") ?? "";
  return <Reader key={id} id={id} />;
}

function Reader({ id }: { id: string }) {
  const [readError, setReadError] = useState("");
  const [record, setRecord] = useState<StoredBook | null>();
  useEffect(() => {
    let active = true;
    loadBook(id).catch(error => { if (active) setReadError(storageMessage(error,"open this book")); return null; }).then(row => {
      if (active) setRecord(row ?? null);
    });
    return () => { active = false; };
  }, [id]);
  if (!record?.narration) return <main className="p-12 text-center">
    {readError ? <>{readError} <button className="underline" onClick={() => location.reload()}>Retry</button></> : record === undefined ? "Opening your book…" : "This book isn't saved on this device."}
    <Link className="block underline" href="/books">My books</Link>
  </main>;
  return <Performance record={record} initial={record.narration} />;
}

const palette = Object.values(cast).filter(member => member !== cast.narrator && member !== cast.eli);

function makeStage(book: Narration, index: number) {
  const members = { ...cast };
  const ids = book.names.map((name, i) => {
    if (!i) return "narrator";
    const id = ("person-" + i) as CastId;
    members[id] = { ...palette[(i - 1) % palette.length], name, role: "Character" };
    return id;
  });
  const part = book.parts[index];
  const speaker = ids[book.names.indexOf(part?.speaker ?? "Narrator")];
  const scene: Scene = {
    onStage: shelfAt(book.names, book.parts, book.passages, index).map(name => ids[book.names.indexOf(name)]),
    lines: (part?.partner ? [speaker, ids[book.names.indexOf(part.partner)]] : [speaker]).map(speaker => ({
      speaker,
      text: part?.say || book.passages[index].source,
      spoken: part && !part.adapted && part.text !== book.passages[index].source ? part.text : undefined,
    })),
    place: (part?.adapted ? "Stage adaptation · Page " : "Page ") + book.passages[index].page,
    heard: Math.floor(100 * book.index / book.passages.length),
    at: String(index + 1), from: String(index), progress: String(book.passages.length),
  };
  return { members, scene };
}

// A saved position or a newly analysed batch can start on an omitted speech tag.
function audible(parts: Narration["parts"], position: number, by: 1 | -1 = 1) {
  while (position >= 0 && parts[position]?.say === "") position += by;
  return Math.max(0, position);
}

function Performance({ record, initial }: { record: StoredBook; initial: Narration }) {
  const [book, setBook] = useState(() => {
    const parts = direct(initial.parts, initial.passages, initial.clips.length);
    return {
      ...initial, parts, index: audible(parts, initial.index),
      assignments: initial.assignments ?? restoreCast(initial.language, initial.names, initial.parts.slice(0, initial.clips.length)),
    };
  });
  const [savedOnly, setSavedOnly] = useState(useSearchParams().has("saved"));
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

  function remember(position: number) {
    const request = ++latest.current;
    const finishedTurns = [...completedTurns.current];
    saveProgress(record.id,position,finishedTurns).then(() => {
      for (const turn of finishedTurns) completedTurns.current.delete(turn);
      if (latest.current === request) setProgressError("");
    }).catch(error => {
      if (latest.current === request) setProgressError(storageMessage(error));
    });
  }

  const persistAudio = useCallback(async (next: Narration) => {
    pending.current = next;
    setSaving(true);
    try {
      await saveBook({...record,narration:next},persisted.current);
      persisted.current = next;
      pending.current = null;
      setStorageError("");
      setBook(current => ({ ...next, index: audible(next.parts, current.index) }));
    } catch (error) {
      setStorageError(storageMessage(error,"save the next passage"));
    } finally {
      setSaving(false);
    }
  },[record]);

  // Playback position is independent of preparation.
  const { preparation, clips, durations, passages, parts, names, language, assignments, registry, memory, stage } = book;
  const scriptIssues = useMemo(() => parts.flatMap(({writerReport},i) =>
    writerReport?.issue && writerReport.issue !== "non_story"
      ? [{ page: passages[i].page, passage: i+1, ...writerReport }] : []), [parts,passages]);
  const ahead = durations.slice(index + 1).reduce((sum, seconds) => sum + seconds, 0);
  // Pause blocks new requests. Finish and save the one already in flight.
  const [inFlight, setInFlight] = useState(false);
  const prepare = inFlight || !finished && !savedOnly && playing && !!key && !error && !storageError && !progressError && !saving && clips.length < total && ahead < 180;
  useEffect(() => {
    if (!prepare) return;
    const controller = new AbortController();
    const next = { preparation, language, stage, registry, memory, assignments: [...assignments], passages, parts: [...parts], names: [...names], clips: [...clips], durations: [...durations], index: 0 };
    const timer = setTimeout(() => {
      // Publish the script before any speech request. The next effect picks up its first line.
      setInFlight(true);
      nextStep(next, key, controller.signal).then(() => {
        if (!controller.signal.aborted) {
          setInFlight(false);
          return persistAudio(next);
        }
      }).catch(reason => {
        if (!controller.signal.aborted) {
          setInFlight(false);
          setError(reason.message);
        }
      });
    }, 100);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [persistAudio, prepare, preparation, clips, durations, passages, parts, names, language, assignments, registry, memory, stage, key]);

  const [buffer] = useState(() => new ClipBuffer());
  const [ready, setReady] = useState<{ source: Blob; partner?: Blob; tracks: Clip[] }>();
  const following = audible(parts, index + 1);
  const upcoming = clips[following], duet = parts[following]?.partnerClip;
  const mode = rhythm(parts[index]), upcomingMode = rhythm(parts[following]);
  const preview = useRef<Clip[]>([]);
  useEffect(() => {
    if (!clip) return;
    const elements = [audio.current!, partnerAudio.current!];
    let active = true;
    const urls: string[] = [];
    const requests = [buffer.get(clip, mode)];
    if (partnerClip) requests.push(buffer.get(partnerClip, mode));
    Promise.all(requests).then(tracks => {
      if (!active) return;
      tracks.forEach(({ blob }, i) => {
        urls.push(URL.createObjectURL(blob));
        elements[i].src = urls[i];
      });
      setReady({ source: clip, partner: partnerClip, tracks });
    });
    return () => {
      active = false;
      elements.forEach(track => { track.pause(); track.removeAttribute("src"); });
      urls.forEach(url => URL.revokeObjectURL(url));
    };
  }, [buffer, clip, partnerClip, mode]);

  useEffect(() => {
    preview.current = [];
    if (!upcoming || finished) return;
    let active = true;
    const requests = [buffer.get(upcoming, upcomingMode)];
    if (duet) requests.push(buffer.get(duet, upcomingMode));
    Promise.all(requests).then(tracks => { if (active) preview.current = tracks; });
    return () => { active = false; };
  }, [buffer, upcoming, duet, upcomingMode, finished]);

  useEffect(() => {
    const tracks = partnerClip ? [audio.current!, partnerAudio.current!] : [audio.current!];
    let active = true;
    for (const track of tracks) {
      track.playbackRate = speed;
      if (playing && clip && ready?.source === clip && ready.partner === partnerClip && !finished) {
        if (!track.ended) track.play().catch(() => { if (active) setPlaying(false); });
      } else track.pause();
    }
    return () => { active = false; };
  }, [playing, clip, partnerClip, finished, speed, ready]);

  function pause() {
    clearTimeout(rest.current);
    setPlaying(false);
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
    setBook(current => ({ ...current, index: position }));
  }

  return <div className="story-player flex min-h-dvh flex-col">
    <PlayerHeader book={record} scene={scene} closeHref="/books" paused={!playing && !finished}>
      <button className="rounded-full bg-secondary px-4 py-3 font-bold" disabled={saving || !!storageError} aria-label="Cast library"
        onClick={() => { pause(); setLibrary(true); }}>Cast<span className="hidden md:inline"> library</span></button>
      <Link href="/books" className="hidden md:block rounded-full bg-secondary px-4 py-3 font-bold">My books</Link>
    </PlayerHeader>
    {library && inFlight && <p role="status">Finishing the current request before opening the cast…</p>}
    {library && !inFlight && !saving && !storageError && <VoiceLibrary book={book} members={members} apiKey={key}
      onKey={value => { sessionKeys.set(record.id, value); setKey(value); }}
      close={() => setLibrary(false)}
      commit={async next => {
        await saveBook({ ...record, narration: next }, persisted.current);
        persisted.current = next;
        setBook(next);
        setError("");
      }} />}
    <main className="isolate mx-auto flex w-full max-w-448 grow flex-col items-center px-3 pb-8 lg:px-8">
      <audio ref={audio} onEnded={advance} />
      <audio ref={partnerAudio} onEnded={advance} />
      <div className="flex w-full justify-center px-3.5 py-8 lg:py-13">
        {clip && book.passages[index].heading ? <h2 key={index} className={cn(displayHeading, "animate-arrive py-6 text-center text-4xl text-balance lg:py-10 lg:text-[4.25rem]", "leading-[1.1]")}>{book.passages[index].source}</h2> :
          clip ? <SpokenLines lines={scene.lines} language={language} members={members} /> :
          <p role="status">{!savedOnly && key && !error ? "Preparing the next voice…" : !clips.length ? "Preparation saved. Resume to create your first audio." : "You've reached the end of your saved audio."}</p>}
      </div>
      <div className="mt-auto flex w-full justify-center">
        <Stage scene={scene} members={members} speaking={!finished && playing && !!clip} />
      </div>
      <div className="story-controls mt-8 w-full max-w-310 px-2 text-center">
        {scriptIssues.length > 0 && <details className="mx-auto mb-3 max-w-xl text-sm">
          <summary className="cursor-pointer font-bold">Script check · {scriptIssues.length} {scriptIssues.length === 1 ? "scene" : "scenes"} affected</summary>
          <p className="my-2">Some lines used a local edit or the book’s wording. No replacement draft was requested.</p>
          <a className="underline" download="voiceshelf-script-report.json"
            href={"data:application/json;charset=utf-8," + encodeURIComponent(JSON.stringify(scriptIssues,null,2))}>
            Download script report
          </a>
        </details>}
        {storageError && <p role="alert">{storageError} <button className="underline" disabled={saving} onClick={() => pending.current && void persistAudio(pending.current)}>Retry save</button></p>}
        {progressError && <p role="alert">{progressError} <button className="underline" onClick={() => remember(book.index)}>Retry progress</button></p>}
        {!clip && savedOnly && key && <Button onClick={() => {setSavedOnly(false); setPlaying(true);}}>Prepare more with Sarvam credits</Button>}
        {(error || (!clip && !key)) && <div className="mx-auto mb-4 max-w-lg space-y-3">
          <p role="alert">{error || "Enter your Sarvam key to prepare more audio."}</p>
          <KeyField value={draft} onChange={setDraft} visible={visible} onToggle={() => setVisible(!visible)} />
          <Button disabled={!draft.trim() && !key} onClick={() => {
            const value = draft.trim() || key;
            sessionKeys.set(record.id, value);
            setSavedOnly(false); setKey(value); setDraft(""); setError(""); setPlaying(true);
          }}>Continue</Button>
        </div>}
        <p className="mb-3 text-muted-foreground">{finished ? "Finished" : "Passage " + (index + 1) + " of " + total} · {scene.heard}%</p>
        <input aria-label="Jump to saved passage" className="w-full accent-primary" type="range" min={0} max={Math.max(1,total-1)}
          disabled={clips.length < 2} value={index} onChange={e => go(Math.min(clips.length-1, Number(e.target.value)))} />
        <div className="mt-5 flex items-center justify-center gap-5">
          <button aria-label="Previous passage" disabled={!index} onClick={() => go(index-1, -1)}><SkipBackIcon /></button>
          <Button className="size-16 rounded-full" aria-label={finished ? "Replay" : playing ? "Pause" : "Play"} onClick={playing && !finished ? pause : resume}>{playing && !finished ? <PauseIcon /> : <PlayIcon />}</Button>
          <button aria-label="Next passage" disabled={finished || !clip || index+1 === total} onClick={() => go(index+1)}><SkipForwardIcon /></button>
          <button aria-label="Playback speed" className="font-bold" onClick={() => setSpeed(speed >= 2 ? 0.75 : speed + 0.25)}>{speed}×</button>
        </div>
      </div>
    </main>
  </div>;
}
