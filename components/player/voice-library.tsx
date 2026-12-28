"use client";

import { storageMessage } from "@/lib/books/storage";

import { useEffect, useRef, useState } from "react";
import { ChevronLeftIcon, ChevronRightIcon, HeadphonesIcon } from "lucide-react";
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
import type { cast, CastId } from "@/lib/demo/demo-books";
import { Panel } from "@/components/shared/panel";
import { Character } from "@/components/shared/character";
import { KeyField } from "@/components/shared/screen";
import { Button } from "@/components/ui/button";

type Props = {
  book: Narration;
  members: typeof cast;
  apiKey: string;
  onKey: (key: string) => void;
  close: () => void;
  commit: (book: Narration) => Promise<void>;
};

export function VoiceLibrary({ book, members, apiKey, onKey, close, commit }: Props) {
  const [selected, select] = useState<Assignment>();
  const [choice, choose] = useState("");
  const [draft, setDraft] = useState("");
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const player = useRef<HTMLAudioElement>(null);
  const url = useRef("");
  const job = useRef<AbortController | null>(null);
  const [previews, setPreviews] = useState(() => new Map<string, Blob>());
  useEffect(
    () => () => {
      job.current?.abort();
      URL.revokeObjectURL(url.current);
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

  function stop() {
    player.current?.pause();
    URL.revokeObjectURL(url.current);
  }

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
          url.current = URL.createObjectURL(clip);
          const audio = player.current!;
          audio.src = url.current;
          await audio.play();
          return;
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

  return (
    <Panel
      open
      shape="drawer"
      title={selected ? selected.speaker : "Cast library"}
      className="md:w-150"
      onClose={() => {
        if (busy !== "Saving…") {
          job.current?.abort();
          stop();
          close();
        }
      }}
    >
      <audio ref={player} />
      {message && (
        <p role="status" className="mt-5 rounded-xl bg-secondary p-3">
          {message}
        </p>
      )}
      {!selected ? (
        <>
          <p className="mt-4 text-muted-foreground">Choose a voice for anyone you’ve heard so far.</p>
          <ul className="mt-5 space-y-2">
            {book.assignments
              .filter((a) => met.has(a.speaker))
              .map((a) => {
                const id = book.names.indexOf(a.speaker);
                const member = members[id === 0 ? "narrator" : (("person-" + id) as CastId)];
                return (
                  <li key={a.speaker}>
                    <button
                      className="flex w-full items-center gap-4 rounded-2xl p-3 text-left hover:bg-secondary"
                      onClick={() => {
                        select(a);
                        choose(a.voice);
                        setMessage("");
                      }}
                    >
                      <span
                        className="grid size-16 shrink-0 place-items-center rounded-2xl"
                        style={{ background: member.tint }}
                      >
                        <Character kind={member.kind} color={member.color} className="h-14" />
                      </span>
                      <span className="min-w-0 grow">
                        <strong className="block break-words text-lg">{a.speaker}</strong>
                        <span className="text-sm text-muted-foreground">{voiceLabel(a.voice)}</span>
                      </span>
                      <ChevronRightIcon className="shrink-0" />
                    </button>
                  </li>
                );
              })}
          </ul>
        </>
      ) : (
        <div className="mt-5 space-y-5">
          <Button
            variant="quiet"
            size="text"
            className="px-0"
            disabled={!!busy}
            onClick={() => {
              stop();
              select(undefined);
              setMessage("");
            }}
          >
            <ChevronLeftIcon /> All voices
          </Button>
          <blockquote className="rounded-2xl bg-secondary p-5 font-story text-xl">
            {book.parts[first].say ?? book.parts[first].text}
          </blockquote>
          <label className="block font-bold">
            Voice
            <select
              className="mt-2 block w-full rounded-xl border border-border bg-background p-3 font-normal"
              value={choice}
              disabled={!!busy}
              onChange={(event) => {
                stop();
                choose(event.target.value);
                setMessage("");
              }}
            >
              {options.map((v) => (
                <option value={v} key={v}>
                  {voiceLabel(v)}
                  {v === selected.voice ? " (current)" : ""}
                </option>
              ))}
            </select>
          </label>
          {changing && (!apiKey || needsKey) && (
            <div>
              <label htmlFor="sarvam-key" className="mb-2 block font-bold">
                Sarvam API key
              </label>
              <KeyField value={draft} onChange={setDraft} visible={visible} onToggle={() => setVisible(!visible)} />
            </div>
          )}
          <p className="text-sm text-muted-foreground">
            {changing
              ? "Previewing a new voice uses Sarvam credits for one line. Saving replaces this speaker’s " +
                lines.length +
                (lines.length === 1 ? " saved passage" : " saved passages") +
                " and uses the new voice going forward. Previews are reused."
              : "Preview the current recording for free. Voices already in use are reserved."}
          </p>
          <div className="flex flex-wrap gap-3">
            <Button size="pill-sm" variant="soft" disabled={!!busy || (changing && !key)} onClick={() => run(false)}>
              <HeadphonesIcon /> Preview
            </Button>
            {changing && (
              <Button size="pill-sm" disabled={!!busy || !key} onClick={() => run(true)}>
                {remaining
                  ? "Generate " + remaining + (remaining === 1 ? " line" : " lines") + " & save"
                  : "Save voice"}
              </Button>
            )}
          </div>
          {busy && <p role="status">{busy}</p>}
        </div>
      )}
    </Panel>
  );
}
