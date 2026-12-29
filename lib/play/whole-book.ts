/*
 * Reads the whole book before anything is played, the way a screenwriter does: who the people really are, what
 * happens, and what the story cannot lose. Then it chooses the scenes for a play that is short enough to pay for.
 */
import type { Passage } from "@/lib/books/read-book";
import { writtenIn, type Language } from "@/lib/languages";
import { ages, depths, tones, type VoiceHint } from "@/lib/voices/casting";
import { key, lookup, plausible, role, type Person } from "./people";

/** "half" and "hour" keep the main story. "whole" plays every scene. "exact" also keeps every word. */
export type Length = "half" | "hour" | "whole" | "exact";
const hours = { half: 0.5, hour: 1 };
/**
 * Nearly all the money goes to the voices. The style voices of a play cost 2 rupees for 1,000 letters, and Bulbul v3,
 * which reads every word, costs 3. An hour is about 51,000 letters. Writing a scene adds a few percent.
 */
const rupeesPerLetter = { play: 0.0022, exact: 0.003 };
const rupeesToRead = 0.000004;
const lettersPerHour = 51_000;
/** A play says less than the book: tags go, and narration gets shorter. */
const spokenShare = 0.6;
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

const rupees = (spoken: number, read: number, length?: Length) =>
  Math.max(1, Math.round(spoken * rupeesPerLetter[length === "exact" ? "exact" : "play"] + read * rupeesToRead));

/** The lengths that make sense for a book, the best one first, with an honest guess of the time and the full price. */
export function choices(passages: Passage[]) {
  const letters = lettersIn(passages);
  const option = (length: Length, spoken: number, read = letters) => ({
    length,
    minutes: Math.max(1, Math.round((spoken / lettersPerHour) * 60)),
    rupees: rupees(spoken, read, length),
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
  return {
    needed: all > spoken * 1.6,
    rupees: rupees(Math.min(all, spoken), length === "exact" ? 0 : letters, length),
  };
}

/** What is left to pay from a passage to the end. */
export const rupeesLeft = (passages: Passage[], from: number, length?: Length) =>
  rupees(lettersIn(passages, from) * (length === "exact" ? 1 : spokenShare), 0, length);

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

/** How many lines of the front, or of the back, one look covers. */
const look = 240;
/** The first words of each line are enough to tell a licence from a story. */
export const glance = (passages: Passage[], from: number, to: number) =>
  passages.slice(from, to).map((p) => (p.heading ? "# " : "") + p.source.slice(0, 110));

type Edge = { line?: unknown; extra?: unknown; found?: unknown; title?: unknown; spoken?: unknown };

/**
 * A file is more than its story: licences, credits, contents and notes come before and after it, in every shape. We ask
 * where the story starts and ends instead of guessing from how one publisher prints its books. A strange answer changes
 * nothing, because a page too many is better than a lost chapter.
 */
export async function findStory(
  passages: Passage[],
  language: Language,
  ask: (edge: "start" | "end", lines: string[]) => Promise<Edge>,
) {
  const total = passages.length;
  const line = ({ found, line, extra }: Edge, count: number) => {
    if (found !== true || !Number.isInteger(line) || (line as number) < 0 || (line as number) >= count) return;
    const own = line as number;
    // At the start the reader also names the last line to skip. It is sometimes one line off, so keep the safer one.
    const next = Number.isInteger(extra) ? (extra as number) + 1 : own;
    return next >= 0 && next < own && own - next <= 6 ? next : own;
  };
  const titled = (p: Passage) =>
    p.heading || (!p.dialogue && p.source.length <= 90 && !/^\p{Ll}|[.!?,;:\u0964]["'\u201d\u2019)]*$/u.test(p.source));
  let title = "";
  let spoken = "";
  const start = async () => {
    // A long introduction can fill more than one look, but a story never starts after half of the book.
    for (let from = 0; from < total && from < Math.max(look, total / 2) && from < look * 4; from += look) {
      const lines = glance(passages, from, from + look);
      const answer = await ask("start", lines);
      if (!from) {
        title = words(answer.title, 120);
        spoken = words(answer.spoken, 120);
      }
      const at = line(answer, lines.length);
      if (at === undefined) continue;
      // Many titles in a row are still a list of chapters. The last one is the chapter that begins.
      let prose = from + at;
      while (prose < total && titled(passages[prose])) prose++;
      return prose < total && prose - from - at > 3 ? prose - 1 : from + at;
    }
    return 0;
  };
  const end = async () => {
    const from = Math.max(0, total - look);
    const lines = glance(passages, from, total);
    const at = line(await ask("end", lines), lines.length);
    if (at === undefined) return total;
    let last = from + at + 1;
    // Pages after a story begin with a title. Until there is one, we are still in the story.
    for (const most = last + 30; last < Math.min(total, most) && !titled(passages[last]);) last++;
    return last;
  };
  let [first, last] = await Promise.all([start(), end()]);
  const letters = lettersIn(passages);
  // Notes at the back can be long, but whoever finds almost no story has lost their place.
  if (last <= first || lettersIn(passages, first, last) < letters * 0.3) [first, last] = [0, total];
  // Only a title the book really prints.
  const front = plain(segmentText(passages, { from: 0, to: Math.min(total, look), letters: 0 }));
  if (!title || !front.includes(plain(title))) title = "";
  const story = passages.slice(first, last);
  // The pages we cut had the title on them, and a play still starts with its name.
  if (title && first && plain(story[0].source).trim() !== plain(title).trim())
    story.unshift({
      page: story[0].page,
      source: /^\P{Ll}/u.test(spoken) && writtenIn(language, spoken) ? spoken : title,
      dialogue: false,
      heading: true,
      ...(story[0].opens && { opens: true }),
    });
  return { passages: first || last < total ? story : passages, title };
}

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
    // "the White Rabbit" is a name too. Without its article it is the same in every part of the book.
    const name = words(item.name, 80).replace(/^(?:[Tt]he|an?) (?=\p{L})/u, "");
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
      depth: depths.find((d) => d === item.voice),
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
    if (!known.age || known.age === "unknown") known.age = found.age;
    // Two readers may disagree. The years must fit the age we kept, or an adult gets an old person's voice.
    if (known.age === found.age) known.years ??= found.years;
    known.depth ??= found.depth;
    known.who ??= found.who;
    known.nature ??= found.nature;
    known.speech ??= found.speech;
  }
  // One reader's word for somebody's manner is often a guess. Most readers together are right.
  for (const person of people) {
    const said = parts.flatMap((part) => lookup(part.people, person.name)?.tone ?? []).filter((t) => t !== "neutral");
    const count = (tone: string) => said.filter((t) => t === tone).length;
    if (said.length) person.tone = said.reduce((best, t) => (count(t) > count(best) ? t : best));
    // He or she, the same way. The first reader called Alice a man.
    const hints = parts.map((part) => lookup(part.people, person.name)?.voiceHint);
    const [men, women] = ["male", "female"].map((hint) => hints.filter((h) => h === hint).length);
    if (men !== women) person.voiceHint = men > women ? "male" : "female";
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
  let trusted = false;
  if (wanted.size > 1) {
    const [from, to] = [Math.min(...wanted), Math.max(...wanted)];
    let story = 0;
    for (let i = from; i <= to; i++) story += cost(i);
    // A story that starts near the front starts with the book's own opening.
    trusted = story > room / 2;
    if (trusted) [first, last] = [from <= 3 ? 0 : from, to];
  }
  if (trusted) {
    // The editor's scenes come in stretches. A few whole ones make a better play than many small bits, so the first and
    // the last always stay, then the strongest. The others are told by the narrator.
    const stretches: number[][] = [];
    for (const i of [...wanted].sort((a, b) => a - b)) {
      const open = stretches.at(-1);
      if (open && i - open.at(-1)! <= 2) for (let at = open.at(-1)! + 1; at <= i; at++) open.push(at);
      else stretches.push([i]);
    }
    const strength = (list: number[]) => list.reduce((sum, i) => sum + scenes[i].weight, 0) / list.length;
    const size = (list: number[]) => list.reduce((sum, i) => sum + cost(i), 0);
    const [opening, ...rest] = stretches;
    const ending = rest.pop();
    // A stretch may be longer than the play has room for. It keeps its beginning, because the rest makes no sense without
    // it, and the ending of the book keeps its end. Before, a long stretch was left out as a whole.
    const most = room * 0.4;
    const shorter = (list: number[], fromEnd = false) => {
      const part = [...list];
      while (part.length > 1 && size(part) > most)
        if (fromEnd) part.shift();
        else part.pop();
      return part;
    };
    const parts = [
      shorter(opening),
      ...(ending ? [shorter(ending, true)] : []),
      ...rest.map((list) => shorter(list)).sort((a, b) => strength(b) - strength(a)),
    ];
    for (const list of parts) if (used + size(list) <= room) for (const i of list) add(i);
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
        // Next to an editor's scene, a play grows longer scenes. Without an editor, no part of the book may disappear.
        const worth = trusted ? 1 / distance : distance;
        if (worth > gap) {
          gap = worth;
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
    // A poem right under a chapter title sets a mood on paper. In a short play it only keeps the story waiting.
    let title = !scene.from || !!own[0]?.heading;
    play.push(
      ...own.filter((p) => {
        if (title && p.verse) return false;
        title = title && !!p.heading;
        return true;
      }),
    );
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
