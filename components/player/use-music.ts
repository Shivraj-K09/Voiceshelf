"use client";

import { useEffect, useRef } from "react";

export type Music = { file: string; title: string; lines: number };
type Track = { gain: GainNode; stop: () => void };

/** Which piece belongs to a line, and where that piece began. */
export function musicAt(parts: { music?: Music }[], index: number) {
  for (let i = index; i >= 0 && i > index - 60; i--) {
    const music = parts[i]?.music;
    if (music) return index < i + music.lines ? { ...music, start: i } : undefined;
  }
}

/** Voices are brought to a strength of 0.1. Music stays about five times softer, so every word is clear. */
const softly = 0.02;

function loudness(buffer: AudioBuffer) {
  const samples = buffer.getChannelData(0);
  let sum = 0;
  let count = 0;
  for (let i = 0; i < samples.length; i += 32) {
    // Leave out the silence before a piece begins, or a quiet start would make all of it too loud.
    if (Math.abs(samples[i]) < 0.002) continue;
    sum += samples[i] ** 2;
    count++;
  }
  return count ? Math.sqrt(sum / count) : 0;
}

function load(loaded: Map<string, Promise<ArrayBuffer>>, file: string) {
  const known = loaded.get(file);
  if (known) return known;
  const piece = fetch("/api/music/" + encodeURIComponent(file)).then((response) => {
    if (!response.ok) throw new Error("No music");
    return response.arrayBuffer();
  });
  loaded.set(file, piece);
  // A piece that failed may be asked for again later.
  piece.catch(() => loaded.delete(file));
  for (const old of [...loaded.keys()].slice(0, -2)) loaded.delete(old);
  return piece;
}

/**
 * Plays the music of a scene under the voices. It comes in over four seconds, and leaves slowly under the next words, so
 * nobody notices the moment it ends. Without music, or when a piece does not load, the story simply goes on.
 */
export function useMusic(parts: { music?: Music }[], index: number, playing: boolean, on: boolean) {
  const context = useRef<AudioContext>(undefined);
  const track = useRef<Track & { key: string }>(undefined);
  const music = on ? musicAt(parts, index) : undefined;
  const key = music ? music.start + ":" + music.file : "";
  const file = music?.file;

  // Load the next piece early, so it starts with its line. Two are kept: the one that plays and the next one.
  const loaded = useRef(new Map<string, Promise<ArrayBuffer>>());
  const next = on ? parts.slice(index + 1, index + 8).find((part) => part.music)?.music?.file : undefined;
  useEffect(() => {
    if (next) load(loaded.current, next).catch(() => {});
  }, [next]);

  // The moment is over, or the listener went somewhere else. This runs before the next piece starts.
  useEffect(() => {
    if (track.current && track.current.key !== key) {
      const old = track.current;
      track.current = undefined;
      old.stop();
    }
  }, [key]);

  useEffect(() => {
    if (!playing || !file) return;
    if (track.current?.key === key) return;
    const audio = (context.current ??= new AudioContext());
    const source = audio.createBufferSource();
    const gain = audio.createGain();
    gain.gain.value = 0;
    source.connect(gain).connect(audio.destination);
    let gone = false;
    const mine = {
      key,
      gain,
      stop: () => {
        gone = true;
        const now = audio.currentTime;
        gain.gain.cancelScheduledValues(now);
        gain.gain.setTargetAtTime(0, now, 2.2);
        try {
          source.stop(now + 12);
        } catch {
          // It never started.
        }
      },
    };
    track.current = mine;
    load(loaded.current, file)
      // Decoding empties what it gets, so hand it a copy.
      .then((data) => audio.decodeAudioData(data.slice(0)))
      .then((buffer) => {
        if (gone) return;
        const strength = loudness(buffer);
        if (!strength) return;
        source.buffer = buffer;
        source.start();
        const now = audio.currentTime;
        const volume = Math.min(0.5, softly / strength);
        gain.gain.setValueAtTime(0, now);
        gain.gain.setTargetAtTime(volume, now, 1.4);
        // The piece may be shorter than its moment. It leaves before it is cut off.
        gain.gain.setTargetAtTime(0, now + Math.max(4, buffer.duration - 9), 2.2);
      })
      .catch(() => {});
  }, [playing, key, file]);

  // Pause holds the music where it is.
  useEffect(() => {
    const audio = context.current;
    if (!audio) return;
    if (playing) void audio.resume();
    else if (key) void audio.suspend();
  }, [playing, key]);

  useEffect(
    () => () => {
      track.current = undefined;
      void context.current?.close();
      context.current = undefined;
    },
    [],
  );
  return music;
}
