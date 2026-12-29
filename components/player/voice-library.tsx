"use client";

import { storageMessage } from "@/lib/books/storage";

import { useEffect, useRef, useState } from "react";
import { ChevronLeftIcon, PauseIcon, PlayIcon } from "lucide-react";
import {
  identity,
  ageTempo,
  rankedVoices,
  styleVoices,
  voicePitch,
  voiceLabel,
  type Assignment,
} from "@/lib/voices/casting";
import { delivery } from "@/lib/play/narrator";
import { measure, renderVoice, type Narration } from "@/lib/play/prepare";
import { Spine } from "@/components/books/book-cover";
import { Panel, PanelList, PanelRow } from "@/components/shared/panel";
import { field, KeyField } from "@/components/shared/screen";
import { Button } from "@/components/ui/button";

/** A short sample of one voice at a time. */
function useVoice() {
  const player = useRef<HTMLAudioElement>(null);
  const [heard, setHeard] = useState("");
  const url = useRef("");
  const stop = () => {
    player.current?.pause();
    URL.revokeObjectURL(url.current);
    setHeard("");
  };
  useEffect(() => () => URL.revokeObjectURL(url.current), []);
  return {
    heard,
    stop,
    play: async (name: string, clip: Blob | string) => {
      stop();
      const audio = player.current!;
      audio.src = typeof clip === "string" ? clip : (url.current = URL.createObjectURL(clip));
      setHeard(name);
      await audio.play();
    },
    audio: <audio ref={player} onEnded={() => setHeard("")} />,
  };
}

export type CastRow = { name: string; detail: string; place: number; clip?: Blob | string };

type CastPanelProps = { open: boolean; people: CastRow[]; onClose: () => void };

/** Everybody met so far, with a line of their own to hear. */
export function CastPanel({ open, people, onClose }: CastPanelProps) {
  const voice = useVoice();
  return (
    <Panel
      open={open}
      shape="side"
      title="Cast and voices"
      note="Everyone you’ve met so far"
      onClose={() => {
        voice.stop();
        onClose();
      }}
    >
      {voice.audio}
      <CastList people={people} voice={voice} />
    </Panel>
  );
}

type CastListProps = { people: CastRow[]; voice: ReturnType<typeof useVoice>; onChoose?: (name: string) => void };

function CastList({ people, voice, onChoose }: CastListProps) {
  return (
    <>
      <PanelList>
        {people.map(({ name, detail, place, clip }) => {
          const on = voice.heard === name;
          return (
            <PanelRow
              key={name}
              art={<Spine place={place} className="h-11.5 w-5 shrink-0 text-[0.7rem]" />}
              label={name}
              detail={detail}
              selected={on}
              onClick={onChoose && (() => onChoose(name))}
              end={
                clip && (
                  <Button
                    variant={on ? "light" : "dark"}
                    size="square"
                    className="size-11 rounded-xl"
                    aria-label={on ? `Stop ${name}` : `Hear ${name}`}
                    onClick={() => (on ? voice.stop() : voice.play(name, clip).catch(voice.stop))}
                  >
                    {on ? <PauseIcon /> : <PlayIcon />}
                  </Button>
                )
              }
            />
          );
        })}
      </PanelList>
      <p className="mt-auto px-2.5 pt-6 text-[0.9375rem] text-muted-foreground">
        New characters join the list as you meet them.
      </p>
    </>
  );
}

type Props = {
  book: Narration;
  apiKey: string;
  onKey: (key: string) => void;
  close: () => void;
  commit: (book: Narration) => Promise<void>;
};

export function VoiceLibrary({ book, apiKey, onKey, close, commit }: Props) {
  const [selected, select] = useState<Assignment>();
  const [choice, choose] = useState("");
  const [draft, setDraft] = useState("");
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const voicePlayer = useVoice();
  const job = useRef<AbortController | null>(null);
  const [previews, setPreviews] = useState(() => new Map<string, Blob>());
  useEffect(
    () => () => {
      job.current?.abort();
    },
    [],
  );

  const met = new Set(
    book.parts
      .slice(0, Math.min(book.index + 1, book.clips.length))
      .flatMap((p) => (p.say === "" ? [] : [p.speaker, p.partner])),
  );
  const used = new Set(book.assignments.map((a) => identity(a.voice)));
  // Somebody in a play gets the style voices first, and every voice keeps its own sound.
  const acted = !!selected?.kind;
  const options = selected
    ? [
        ...new Set([
          selected.voice,
          ...(acted ? styleVoices(book.language, selected, book.assignments) : []),
          ...rankedVoices(book.language, selected, used),
        ]),
      ]
    : [];
  const voice = options.find((v) => v === choice);
  const lines = book.clips.flatMap((_, i) =>
    selected && book.parts[i].say !== "" && [book.parts[i].speaker, book.parts[i].partner].includes(selected.speaker)
      ? [i]
      : [],
  );
  const first = lines[0];
  const changing = !!voice && voice !== selected?.voice;
  const key = draft.trim() || apiKey;
  const remaining = lines.filter((i) => !previews.has(i + ":" + voice)).length;
  const [needsKey, setNeedsKey] = useState(false);

  const { stop } = voicePlayer;

  async function run(apply: boolean) {
    if (!voice || !selected || job.current) return;
    stop();
    setMessage("");
    const controller = new AbortController();
    job.current = controller;
    const { signal } = controller;
    setBusy("Preparing voice…");
    try {
      const clips = [...book.clips];
      const parts = [...book.parts];
      const durations = [...book.durations];
      for (const [n, i] of (apply ? lines : [first]).entries()) {
        if (apply) setBusy("Updating " + (n + 1) + " of " + lines.length);
        const id = i + ":" + voice;
        const isPartner = parts[i].partner === selected.speaker;
        let clip = changing ? previews.get(id) : isPartner ? parts[i].partnerClip : clips[i];
        if (!clip) {
          clip = await renderVoice(
            book.language,
            key,
            voice,
            parts[i].say ?? parts[i].text,
            signal,
            parts[i].play ? undefined : delivery(parts, book.passages, i),
            acted ? undefined : { pitch: voicePitch(voice, selected), tempo: ageTempo(selected) },
          );
          signal.throwIfAborted();
          const generated = clip;
          setPreviews((previous) => new Map(previous).set(id, generated));
          if (draft.trim()) onKey(key);
        }
        if (!apply) {
          return await voicePlayer.play(selected.speaker, clip);
        }
        if (isPartner) parts[i] = { ...parts[i], partnerClip: clip };
        else clips[i] = clip;
        const second = parts[i].partnerClip;
        durations[i] = Math.max(
          await measure(clips[i], parts[i].text),
          second ? await measure(second, parts[i].text) : 0,
        );
        signal.throwIfAborted();
      }
      // A shared line may have only its second voice saved so far.
      const partial = parts[clips.length];
      if (changing && partial?.partner === selected.speaker && partial.partnerClip) {
        parts[clips.length] = { ...partial, partnerClip: undefined };
      }
      const assignments = book.assignments.map((a) => (a === selected ? { ...a, voice } : a));
      setBusy("Saving…");
      try {
        await commit({ ...book, clips, parts, durations, assignments });
      } catch (error) {
        setMessage(storageMessage(error, "save this voice"));
        return;
      }
      setMessage("Saved the new voice for " + selected.speaker + ".");
      select(undefined);
      setPreviews(new Map());
    } catch (error) {
      if (!signal.aborted) {
        setNeedsKey(true);
        setMessage(error instanceof Error ? error.message : "Could not change the voice.");
      }
    } finally {
      job.current = null;
      setBusy("");
    }
  }

  const people = book.assignments
    .filter((a) => met.has(a.speaker))
    .map((a) => {
      const i = book.parts.findIndex((p, i) => i < book.clips.length && p.say !== "" && p.speaker === a.speaker);
      return {
        name: a.speaker,
        detail: voiceLabel(a.voice),
        place: Math.max(0, book.names.indexOf(a.speaker)),
        clip: book.clips[i],
      };
    });

  return (
    <Panel
      open
      shape="side"
      title={selected ? selected.speaker : "Cast and voices"}
      note={selected ? undefined : "Tap a name to change the voice"}
      onClose={() => {
        if (busy !== "Saving…") {
          job.current?.abort();
          stop();
          close();
        }
      }}
    >
      {voicePlayer.audio}
      {message && (
        <p role="status" className="mb-3 rounded-xl bg-secondary px-3.5 py-3 text-[0.9375rem]">
          {message}
        </p>
      )}
      {!selected ? (
        <CastList
          people={people}
          voice={voicePlayer}
          onChoose={(name) => {
            const person = book.assignments.find((a) => a.speaker === name)!;
            stop();
            select(person);
            choose(person.voice);
            setMessage("");
          }}
        />
      ) : (
        <div className="space-y-5 px-2.5">
          <Button
            variant="quiet"
            size="text"
            className="-ml-2 text-muted-foreground"
            disabled={!!busy}
            onClick={() => {
              stop();
              select(undefined);
              setMessage("");
            }}
          >
            <ChevronLeftIcon /> All voices
          </Button>
          <blockquote className="font-story text-xl leading-normal">
            {book.parts[first]?.say ?? book.parts[first]?.text}
          </blockquote>
          <label className="block text-[0.9375rem] font-semibold">
            Voice
            <select
              className={field + " mt-2 font-normal"}
              value={choice}
              disabled={!!busy}
              onChange={(event) => {
                stop();
                choose(event.target.value);
                setMessage("");
              }}
            >
              {options.map((v) => (
                <option value={v} key={v} className="bg-ink">
                  {voiceLabel(v)}
                  {v === selected.voice ? " (current)" : ""}
                </option>
              ))}
            </select>
          </label>
          {changing && (!apiKey || needsKey) && (
            <KeyField value={draft} onChange={setDraft} visible={visible} onToggle={() => setVisible(!visible)} />
          )}
          <p className="text-[0.9375rem] leading-normal text-muted-foreground">
            {changing
              ? "Hearing a new voice uses Sarvam credits for one line. Saving changes " +
                (lines.length === 1 ? "1 line" : lines.length + " lines") +
                " already made, and every line to come."
              : "Hearing the current voice is free. Voices of other characters are not in the list."}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button variant="dark" size="bar" disabled={!!busy || (changing && !key)} onClick={() => run(false)}>
              <PlayIcon /> Hear it
            </Button>
            {changing && (
              <Button variant="light" size="bar" disabled={!!busy || !key} onClick={() => run(true)}>
                {remaining ? `Change ${remaining} ${remaining === 1 ? "line" : "lines"}` : "Save voice"}
              </Button>
            )}
          </div>
          {busy && <p role="status">{busy}</p>}
        </div>
      )}
    </Panel>
  );
}
