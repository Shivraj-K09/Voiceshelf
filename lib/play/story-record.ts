import { recall, revealed, type Memory, type Note } from "./memory";
import type { Narration, Part } from "./prepare";
import type { Passage } from "@/lib/books/read-book";
import type { Beat } from "./plan-and-turns";
import type { Person } from "./people";

// IDs are local to StoredBook.id. Committed turns never move. A scene uses
// its first turn as its ID, and a character keeps its registry position.
export type SceneRecord = {
  version: 1;
  first: number;
  end: number; // exclusive
  // Only keep extra text where the writer split an original passage.
  originals?: Record<number, string>;
  plan: Beat[];
};

export function recordScene(
  first: number,
  source: Passage[],
  plan: Beat[],
  rows: { from: number; passage: Passage }[],
): SceneRecord {
  const starts = new Map<number, number>();
  const originals: Record<number, string> = {};
  rows.forEach(({ from, passage }, i) => {
    if (!starts.has(from)) starts.set(from, first + i);
    const original = source[first + from];
    if (passage.source && passage.source !== original.source)
      originals[original.sourceId ?? first + from] = original.source;
  });
  const position = (at: number) => starts.get(at - first) ?? at;
  return {
    version: 1,
    first,
    end: first + rows.length,
    ...(Object.keys(originals).length && { originals }),
    plan: plan.map((beat) => ({
      ...beat,
      from: position(beat.from),
      turn: beat.turn === undefined ? undefined : position(beat.turn),
    })),
  };
}

// Freeze the selection before casting. Resuming a request uses the same
// evidence even after a new alias or actor is identified during this scene.
export function sceneHistory(book: Narration, people: Person[], text: string, first: number, ids?: number[]) {
  if (ids) {
    const byId = new Map(book.memory?.notes.map((n) => [n.id, n]));
    return ids.flatMap((id) => {
      const n = byId.get(id);
      return n && n.at < first && n.source < first && (n.until === undefined || n.until >= first) ? [n] : [];
    });
  }
  return recall(book.memory, people, text, first).filter((n) => n.source < first);
}

// A bounded projection, never a copy of the book, credentials or model prose.
// New actors can be added after casting. Previous facts stay identical.
export function sharedStory(book: Narration, first: number, people: Person[], past: Note[], current: Part[] = []) {
  const previous = book.parts.findLast((p, i) => i < first && p.say !== "");
  const relevant = new Set([
    ...current.flatMap((p) => [p.speaker, p.partner]),
    ...past.flatMap((n) => [...n.about, ...n.knows]),
    ...book.parts
      .slice(Math.max(0, first - 12), first)
      .reverse()
      .flatMap((p) => [p.speaker, p.partner]),
  ]);
  const index = new Map(people.map((p, id) => [p.name, { id, p }]));
  const cast = [...relevant]
    .flatMap((name) => {
      const match = name && index.get(name);
      if (!match) return [];
      const { id, p } = match;
      return [
        {
          id,
          name: p.name,
          aliases: p.aliases.slice(0, 12),
          age: p.age,
          tone: p.tone,
          voiceHint: p.voiceHint,
          who: p.who,
          years: p.years,
          nature: p.nature,
          speech: p.speech,
        },
      ];
    })
    .slice(0, 40);
  const facts = past.map(({ id, kind, about, knows, source, at, evidence }) => ({
    id,
    kind,
    about,
    knows,
    at,
    source: book.passages[source].sourceId ?? source,
    line: book.parts[source].speaker + ": " + evidence,
  }));
  return {
    version: 1 as const,
    scene: first,
    cast,
    facts,
    previous: previous && {
      speaker: previous.speaker,
      reading: previous.reading,
      intent: previous.direction?.intent,
      action: previous.direction?.action,
      text: previous.say ?? previous.text,
    },
  };
}

export type SharedStory = ReturnType<typeof sharedStory>;

// One scene transaction for the writer, local reviewer, director and saved
// plan. Always rebuild from committed data and the saved planning result.
export function performanceFrame(
  book: Narration,
  first: number,
  people: Person[],
  current: Part[],
  past: Note[],
  planning: { memory?: Memory; plan: Beat[] },
) {
  const { memory, plan } = planning;
  const end = first + current.length;
  const updated = new Map(memory?.notes.map((n) => [n.id, n]));
  // Previous notes may have gained an end point, or the planner may have
  // recovered facts from an earlier scene. Never backdate a new discovery.
  const active = past.map((n) => updated.get(n.id) ?? n).filter((n) => n.until === undefined || n.until >= first);
  const known = new Set(book.memory?.notes.map((n) => n.id));
  const recovered = (memory?.notes ?? []).filter(
    (n) => !known.has(n.id) && n.at < first && n.source < first && (n.until === undefined || n.until >= first),
  );
  const history = [...active, ...recovered].slice(-12);
  return {
    story: sharedStory(book, first, people, history, current),
    past: history,
    fresh: revealed(memory, first, end),
    plan,
    prior: book.parts.findLast((p, i) => i < first && p.say !== ""),
  };
}

export type PerformanceFrame = ReturnType<typeof performanceFrame>;

// Half-open ranges of completed audio. Seeking, preparing or downloading
// a line is not listening. Sequential playback usually costs one range.
export type Heard = [number, number][];
export function completed(ranges: Heard, turn: number): Heard {
  const result: Heard = [];
  for (const [a, b] of [...ranges, [turn, turn + 1]].sort((x, y) => x[0] - y[0])) {
    const last = result.at(-1);
    if (last && last[1] >= a) last[1] = Math.max(last[1], b);
    else result.push([a, b]);
  }
  return result;
}

// For listener-facing roles only. Never supply unpublished notes, raw PDF
// passages, future aliases or text skipped by the stage adaptation.
export function listenerHistory(book: Narration, ranges: Heard, before: number) {
  return ranges.flatMap(([from, end]) =>
    book.parts
      .slice(from, Math.min(end, before, book.clips.length))
      .flatMap(({ speaker, partner, say, text }, i) =>
        say === "" ? [] : [{ turn: from + i, speaker, partner, text: say ?? text }],
      ),
  );
}
