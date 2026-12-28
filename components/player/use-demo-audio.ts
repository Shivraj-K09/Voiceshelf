"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import timing from "@/lib/demo/sample-timing.json";
import type { Book } from "@/lib/demo/demo-books";
import type { Language } from "@/lib/languages";

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

type NarrationOptions = {
  /** The slug of a book with recorded clips, or undefined to stay silent. */
  recording?: string;
  book: Book;
  index: number;
  language: Language;
  playing: boolean;
  speed: string;
  onLineEnd: () => void;
  /** The browser refused to start sound without a click. */
  onBlocked: () => void;
};

/**
 * Plays the recorded clip for the current line and returns the book with real times in it.
 * Books without recordings come back unchanged.
 */
export function useNarration({
  recording,
  book,
  index,
  language,
  playing,
  speed,
  onLineEnd,
  onBlocked,
}: NarrationOptions) {
  const player = useRef<HTMLAudioElement>(null);
  const [heard, setHeard] = useState({ clip: "", seconds: 0 });
  const startFrom = useRef(0);

  const clip = recording ? `/audio/${recording}/${language}-${index + 1}.mp3` : "";
  const rate = Number.parseFloat(speed);
  const lineEnded = useEffectEvent(onLineEnd);
  const blocked = useEffectEvent(onBlocked);

  // One player for the whole visit. Leaving the page must stop the sound, because Next.js keeps the page in memory.
  useEffect(() => {
    const audio = new Audio();
    audio.preload = "auto";
    player.current = audio;
    return () => {
      audio.pause();
      audio.removeAttribute("src");
      player.current = null;
    };
  }, []);

  useEffect(() => {
    const audio = player.current;
    if (!audio || !clip) return;
    audio.src = clip;
    audio.currentTime = startFrom.current;
    startFrom.current = 0;
    const tick = () => setHeard({ clip, seconds: audio.currentTime });
    const ended = () => lineEnded();
    audio.addEventListener("timeupdate", tick);
    audio.addEventListener("ended", ended);
    return () => {
      audio.pause();
      audio.removeEventListener("timeupdate", tick);
      audio.removeEventListener("ended", ended);
    };
  }, [clip]);

  useEffect(() => {
    const audio = player.current;
    if (!audio || !clip) return;
    audio.playbackRate = rate;
    if (!playing) return audio.pause();
    audio.play().catch((error: DOMException) => {
      if (error.name === "NotAllowedError") blocked();
    });
  }, [clip, playing, rate]);

  // Fetch the next line early, so there is no gap between speakers.
  const next = recording && index + 1 < book.scenes.length ? `/audio/${recording}/${language}-${index + 2}.mp3` : "";
  useEffect(() => {
    if (next) void fetch(next).catch(() => {});
  }, [next]);

  if (!recording) return { book, replay: () => {} };

  const lengths = timing[language];
  const total = lengths.reduce((sum, seconds) => sum + seconds, 0);
  const starts = lengths.map((_, line) => lengths.slice(0, line).reduce((sum, seconds) => sum + seconds, 0));
  const percent = (seconds: number) => (seconds / total) * 100;
  const now = starts[index] + (heard.clip === clip ? heard.seconds : 0);

  const timed: Book = {
    ...book,
    ending: { ...book.ending, detail: `${book.ending.detail}  ·  ${clock(total)}` },
    timeline: book.scenes.map(({ lines: [line] }, scene) => [line.speaker, percent(starts[scene] + lengths[scene])]),
    scenes: book.scenes.map((scene, line) => {
      const at = line === index ? now : starts[line];
      return { ...scene, at: clock(at), from: clock(starts[line]), heard: percent(at), progress: clock(total) };
    }),
  };

  return {
    book: timed,
    /** Back to the start of the current line. */
    replay: () => {
      if (player.current) player.current.currentTime = 0;
    },
    /** Finds the line at a position from 0 to 100 and starts there. */
    seek: (position: number) => {
      const target = (position / 100) * total;
      const line = Math.max(
        0,
        starts.findLastIndex((start) => start <= target),
      );
      const offset = Math.min(target - starts[line], lengths[line] - 0.2);
      if (line === index && player.current) player.current.currentTime = offset;
      else startFrom.current = offset;
      return line;
    },
  };
}
