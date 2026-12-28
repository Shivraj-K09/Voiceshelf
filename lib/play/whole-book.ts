/*
 * Reads the whole book before anything is played, the way a screenwriter does: who the people really are, what
 * happens, and what the story cannot lose. Then it chooses the scenes for a play that is short enough to pay for.
 */
import type { Passage } from "@/lib/books/read-book";
import { writtenIn, type Language } from "@/lib/languages";
import { ages, tones, type VoiceHint } from "@/lib/voices/casting";
import { key, lookup, plausible, role, type Person } from "./people";

/** "half" and "hour" keep the main story. "whole" plays every scene. "exact" also keeps every word. */
export type Length = "half" | "hour" | "whole" | "exact";
const hours = { half: 0.5, hour: 1 };
/**
 * Nearly all the money goes to the voices: Bulbul v3 costs 3 rupees for 1,000 letters, and speaks about 51,000 letters
 * in an hour. Reading the book and writing the scenes adds a few percent.
 */
const rupeesPerLetter = 0.003 * 1.04;
const rupeesToRead = 0.000004;
const lettersPerHour = 51_000;
/** A play says less than the book: tags go, and narration gets shorter. */
const spokenShare = 0.75;
/** How much a new listener hears before we ask if they like it. */
export const trialSeconds = 180;

/** One piece of the book, about a page long. The reader judges each one, and a play keeps or skips it whole. */
export type Segment = { from: number; to: number; letters: number };
export type Scene = Segment & { weight: number; gist: string };
type Notes = { scenes: Scene[]; people: Person[]; fiction: boolean };
export type BookReading = { parts: (Notes | null)[]; edited?: boolean; keep?: number[] };

const lettersIn = (passages: Passage[], from = 0, to = passages.length) => {
  let sum = 0;
  for (let i = from; i < to; i++) sum += passages[i].source.length;
  return sum;
};

const rupees = (spoken: number, read = 0) => Math.max(1, Math.round(spoken * rupeesPerLetter + read * rupeesToRead));

/** The lengths that make sense for a book, the best one first, with an honest guess of the time and the full price. */
export function choices(passages: Passage[]) {
  const letters = lettersIn(passages);
  const option = (length: Length, spoken: number, read = letters) => ({
    length,
    minutes: Math.max(1, Math.round((spoken / lettersPerHour) * 60)),
    rupees: rupees(spoken, read),
  });
  const play = letters * spokenShare;
  const list = [];
  for (const length of ["half", "hour"] as const)
    if (play > hours[length] * lettersPerHour * 1.25) list.push(option(length, hours[length] * lettersPerHour));
  return [...list, option("whole", play), option("exact", letters, 0)];
}

/** What it costs to hear the first minutes of a book. A story shorter than that has nothing left to ask about. */
export function trial(passages: Passage[], length: Length) {
  const letters = lettersIn(passages);
  const spoken = (trialSeconds / 3600) * lettersPerHour;
  const all = letters * (length === "exact" ? 1 : spokenShare);
  return { needed: all > spoken * 1.6, rupees: rupees(Math.min(all, spoken), length === "exact" ? 0 : letters) };
}

/** What is left to pay from a passage to the end. */
export const rupeesLeft = (passages: Passage[], from: number, length?: Length) =>
  rupees(lettersIn(passages, from) * (length === "exact" ? 1 : spokenShare));

/**
 * Cuts a book into pieces of about 1,500 letters. A new title starts a new piece, and a conversation stays together. If
 * the book shows its paragraphs, a piece never starts in the middle of one: "said Asha." makes no sense on its own.
 */
export function segments(passages: Passage[]): Segment[] {
  const list: Segment[] = [];
  let from = 0;
  let letters = 0;
  const paragraphs = passages.some((p) => p.opens);
  passages.forEach((passage, i) => {
    const ends = letters >= 1500 && (paragraphs ? passage.opens : !(passage.dialogue && passages[i - 1]?.dialogue));
    if (i > from && (passage.heading ? !passages[i - 1].heading : ends || letters >= 3200)) {
      list.push({ from, to: i, letters });
      from = i;
      letters = 0;
    }
    letters += passage.source.length;
  });
  if (from < passages.length) list.push({ from, to: passages.length, letters });
  return list;
}

/**
 * Groups the pieces into parts that are read at the same time. Prefers to end a part where a chapter ends. With 50
 * pieces at once, 105B lost its place and repeated itself. With 20 it was exact, for almost the same price.
 */
export function bookParts(list: Segment[], passages: Passage[], size = 30_000): Segment[][] {
  const parts: Segment[][] = [];
  let part: Segment[] = [];
  let letters = 0;
  for (const segment of list) {
    const full = letters + segment.letters > size || part.length >= 24;
    if (part.length && (full || (letters > size * 0.75 && passages[segment.from].heading))) {
      parts.push(part);
      part = [];
      letters = 0;
    }
    part.push(segment);
    letters += segment.letters;
  }
  if (part.length) parts.push(part);
  return parts;
}

export const segmentText = (passages: Passage[], { from, to }: Segment) =>
  passages
    .slice(from, to)
    .map((p) => p.source)
    .join(" ");

const object = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);
const words = (value: unknown, max: number) =>
  typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "";
const plain = (s: string) =>
  " " +
  key(s)
    .replace(/[^\p{L}\p{M}\p{N}'-]+/gu, " ")
    .trim() +
  " ";

/**
 * A bridge tells the listener what a skipped scene was about. It is the only text we did not find in the book, so it
 * may only name people who are here or in the scenes beside it, and numbers that the scene really has.
 */
function trueToScene(gist: string, text: string, near: string, part: string, people: Person[], language: Language) {
  if (gist.length < 12 || gist.length > 220 || !/[.!?\u0964]$/u.test(gist) || !writtenIn(language, gist)) return false;
  const scene = plain(text);
  const around = plain(near);
  if ((gist.match(/\p{N}+/gu) ?? []).some((n) => !scene.includes(" " + n + " "))) return false;
  const names = Array.from(gist.matchAll(/(?<![.!?]\s|^)\p{Lu}[\p{L}'-]+/gu), (m) => m[0]);
  return names.every((name) => {
    const person = lookup(people, name);
    const labels = [name, ...(person ? [person.name, person.name.split(" ")[0], ...person.aliases] : [])];
    // "Free" in "Free Person" is only a word with a capital, so it may come from anywhere in this part of the book.
    return labels.some((label) => (person ? around : part).includes(plain(label))) || !/\p{Script=Latin}/u.test(name);
  });
}

/** "Tara's grandfather". Short, in the listener's language, and about people the book really has. */
function whoIs(who: string, name: string, text: string, language: Language) {
  const label = who.replace(/[.,;:]+$/, "");
  if (!label || label.split(" ").length > 7 || !writtenIn(language, label) || key(label) === key(name))
    return undefined;
  const names = Array.from(label.matchAll(/\p{Lu}[\p{L}-]+/gu), (m) => m[0]).slice(
    /^\p{Lu}[\p{L}-]* /u.test(label) ? 1 : 0,
  );
  return names.every((n) => text.includes(plain(n))) ? label : undefined;
}

/** Turns one reader's answer into notes. Whatever the book does not support is left out. */
export function readNotes(raw: unknown, part: Segment[], passages: Passage[], language: Language): Notes | null {
  if (!object(raw) || !object(raw.scenes)) return null;
  const text = plain(part.map((s) => segmentText(passages, s)).join(" "));
  const people: Person[] = [];
  for (const item of Array.isArray(raw.people) ? raw.people : []) {
    if (!object(item)) continue;
    const name = words(item.name, 80);
    if (!plausible(name) || role.test(name) || !text.includes(plain(name)) || lookup(people, name)) continue;
    const number =
      typeof item.years === "number" && item.years >= 1 && item.years <= 120 ? Math.round(item.years) : undefined;
    const group = number && (number < 13 ? "child" : number < 20 ? "teen" : number < 60 ? "adult" : "older");
    const age = ages.find((a) => a === item.age && a !== "unknown") ?? group;
    // Readers sometimes give an animal its own years. The word for the age is the safer of the two.
    const years = age === group ? number : undefined;
    const hint = (["male", "female"] as const).find((g) => g === item.voiceHint);
    people.push({
      name,
      aliases: (Array.isArray(item.aliases) ? item.aliases : [])
        .map((alias) => words(alias, 80))
        .filter((alias) => plausible(alias) && key(alias) !== key(name) && text.includes(plain(alias)))
        .slice(0, 6),
      years,
      age: age || "unknown",
      tone: tones.find((t) => t === item.tone) ?? "neutral",
      voiceHint: (hint ?? "unknown") as VoiceHint,
      who: whoIs(words(item.who, 60), name, text, language),
      nature: words(item.nature, 120) || undefined,
      speech: words(item.speech, 120) || undefined,
    });
  }
  let judged = 0;
  let last = "";
  const scenes = part.map((segment, i) => {
    const note = (raw.scenes as Record<string, unknown>)[i];
    const weight = object(note) && Number.isInteger(note.weight) ? Math.max(1, Math.min(5, note.weight as number)) : 0;
    if (weight) judged++;
    const gist = object(note) ? words(note.gist, 240) : "";
    // The same sentence twice means the reader lost its place.
    const near = { ...segment, from: part[Math.max(0, i - 1)].from, to: (part[i + 1] ?? segment).to };
    const good =
      gist !== last &&
      trueToScene(gist, segmentText(passages, segment), segmentText(passages, near), text, people, language);
    last = gist;
    // A scene nobody judged is in the middle: kept if there is room.
    return { ...segment, weight: weight || 3, gist: good ? gist : "" };
  });
  return judged * 2 < part.length ? null : { scenes, people, fiction: raw.kind !== "nonfiction" };
}

/** Joins what all the readers found. The first reader to meet someone decides who they are at that age. */
export function everyone(parts: Notes[]): Person[] {
  const people: Person[] = [];
  for (const found of parts.flatMap((p) => p.people)) {
    const known = lookup(people, found.name) ?? found.aliases.map((a) => lookup(people, a)).find(Boolean);
    if (!known) {
      people.push({ ...found, aliases: [...found.aliases] });
      continue;
    }
    for (const label of [found.name, ...found.aliases]) {
      const other = lookup(people, label);
      if (
        key(label) !== key(known.name) &&
        (!other || other === known) &&
        !known.aliases.includes(label) &&
        known.aliases.length < 12
      )
        known.aliases.push(label);
    }
    known.years ??= found.years;
    if (!known.age || known.age === "unknown") known.age = found.age;
    if (known.voiceHint === "unknown") known.voiceHint = found.voiceHint;
    if (known.tone === "neutral") known.tone = found.tone;
    known.who ??= found.who;
    known.nature ??= found.nature;
    known.speech ??= found.speech;
  }
  return people;
}

/**
 * Chooses the scenes that fit the length. The play starts and ends where the main story does: a book of many tales does
 * not end with a different one. An editor who only saw a small corner of the book is not followed that far. Then comes what the story editor asked for, then the weightiest. Among equals it fills the biggest hole, so no part of the book simply disappears.
 */
export function chooseScenes(scenes: Scene[], length: Length, keep: number[] = []): Set<number> {
  const all = new Set(scenes.keys());
  if (length === "whole" || length === "exact") return all;
  const room = hours[length] * lettersPerHour;
  // Leave a little space for the bridges between scenes.
  const cost = (i: number) => scenes[i].letters * spokenShare + 60;
  if (scenes.reduce((sum, _, i) => sum + cost(i), 0) <= room * 1.1) return all;
  const chosen = new Set<number>();
  let used = 0;
  const add = (i: number, force = false) => {
    if (chosen.has(i) || (!force && used + cost(i) > room)) return;
    chosen.add(i);
    used += cost(i);
  };
  const wanted = new Set(keep.filter((i) => i >= 0 && i < scenes.length));
  let first = 0;
  let last = scenes.length - 1;
  if (wanted.size > 1) {
    const [from, to] = [Math.min(...wanted), Math.max(...wanted)];
    let story = 0;
    for (let i = from; i <= to; i++) story += cost(i);
    // A story that starts near the front starts with the book's own opening.
    if (story > room / 2) [first, last] = [from <= 3 ? 0 : from, to];
  }
  add(first, true);
  add(last, true);
  const rank = (i: number) => scenes[i].weight + (wanted.has(i) ? 2.5 : 0);
  const ranks = [...new Set(scenes.map((_, i) => rank(i)))].sort((a, b) => b - a);
  for (const level of ranks) {
    const open = scenes.map((_, i) => i).filter((i) => i > first && i < last && rank(i) === level && !chosen.has(i));
    while (open.length && used < room) {
      const near = [...chosen].sort((a, b) => a - b);
      let best = 0;
      let gap = -1;
      let at = 0;
      open.forEach((i, n) => {
        while (at + 1 < near.length && near[at + 1] <= i) at++;
        const distance = Math.min(i - near[at], (near[at + 1] ?? Infinity) - i);
        if (distance > gap) {
          gap = distance;
          best = n;
        }
      });
      add(open.splice(best, 1)[0]);
    }
  }
  return chosen;
}

/** Builds the passages of the play: the chosen scenes in the book's own words, and a short bridge over each gap. */
export function cutToLength(passages: Passage[], scenes: Scene[], chosen: Set<number>): Passage[] {
  const play: Passage[] = [];
  let skipped: Scene[] = [];
  scenes.forEach((scene, i) => {
    if (!chosen.has(i)) return void skipped.push(scene);
    const gists = skipped.filter((s) => s.gist);
    // The two or three things the listener has to know, in the order they happened.
    const most = Math.min(3, Math.ceil(gists.length / 2));
    const told = new Set([...gists].sort((a, b) => b.weight - a.weight).slice(0, most));
    const gone = skipped;
    skipped = [];
    const own = passages.slice(scene.from, scene.to);
    // What we missed is told in the book's order, under its own chapter titles.
    for (const missed of gone) {
      for (let at = missed.from; at < missed.to && passages[at].heading; at++) play.push(passages[at]);
      if (told.has(missed))
        play.push({ page: passages[missed.from].page, source: missed.gist, dialogue: false, bridge: true });
    }
    play.push(...own);
  });
  // A title with nothing under it is only a list, except the title of the book.
  return play.filter((p, i) => !i || !p.heading || !play[i + 1]?.heading);
}

type Row = { from: number; passage: Passage; part: { speaker: string; text: string; say?: string } };

/**
 * On the radio nobody can see that a man is eighty, so the narrator says who he is just before he first speaks. Only
 * for the old and for children, and only when the scene has not said it already.
 */
export function introductions(rows: Row[], heard: string[], people: Person[]) {
  const met = new Set(heard);
  const found: { before: number; say: string }[] = [];
  let told = " ";
  rows.forEach(({ part }, i) => {
    const line = part.say ?? part.text;
    if (!line) return;
    if (part.speaker !== "Narrator" && !met.has(part.speaker)) {
      met.add(part.speaker);
      const person = people.find((p) => p.name === part.speaker);
      const noun = person?.who ? plain(person.who).trim().split(" ").at(-1)! : "";
      const known = told.includes(" " + noun + " ") || plain(part.speaker).includes(" " + noun + " ");
      if (person?.who && (person.age === "older" || person.age === "child") && !known)
        found.push({ before: i, say: `${person.name}, ${person.who}.` });
    }
    told += plain(line);
  });
  return found;
}
