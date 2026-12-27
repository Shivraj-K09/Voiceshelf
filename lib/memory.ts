import { lookup, type Person } from "./scene";

export const noteKinds = ["bond", "goal", "conflict", "secret"] as const;
export type Note = {
  id: number;
  kind: (typeof noteKinds)[number];
  /** Who it concerns, by cast name. */
  about: string[];
  /** Who knows it at this point. An empty list means only the audience does. */
  knows: string[];
  /** Why the model chose the line. It can be wrong, so no prompt and no listener ever gets it. */
  text: string;
  /** The book's own words, and their passage. A note without them is never kept. */
  evidence: string;
  source: number;
  /** The passage that reveals it, and the one that settles it. Nothing before `at` may use the note. */
  at: number;
  until?: number;
};
/** `read` counts the passages already searched, so prose without dialogue and failed answers are caught up later. */
export type Memory = { notes: Note[]; read: number };
export type Proposal = { [list in Note["kind"] | "resolved"]?: unknown };

type Passage = { source: string; dialogue?: boolean; heading?: boolean };
type Part = { speaker: string; partner?: string; reading?: string };

const limit = 300;
const plain = (s: string) =>
  s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .trim();
const has = (text: string, words: string) =>
  !!plain(words) &&
  (" " + plain(text) + " ").includes(" " + plain(words) + " ");
const words = (text: string) =>
  new Set(
    plain(text)
      .split(" ")
      .filter((w) => Array.from(w).length >= 4),
  );
const string = (value: unknown, max: number) =>
  typeof value === "string" && value.trim() && value.length <= max
    ? value.trim()
    : "";
const strings = (value: unknown) =>
  Array.isArray(value) ? value.flatMap((v) => string(v, 80) || []) : [];
const object = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);

/** The passage that holds these words. A title, or a word or two, proves nothing. */
export function quote(
  passages: Passage[],
  raw: unknown,
  from: number,
  to: number,
) {
  const said = plain(string(raw, 300));
  if (said.split(" ").length < 3 && Array.from(said).length < 12) return;
  for (let at = from; at < to; at++)
    if (!passages[at].heading && has(passages[at].source, said)) return at;
}

/** How many passages before `start` no answer has searched yet. Capped, so a long description stays cheap. */
export function unread(
  passages: Passage[],
  memory: Memory | undefined,
  start: number,
) {
  let count = 0;
  for (
    let i = start - 1, size = 0;
    i >= (memory?.read ?? 0) && count < 40;
    i--, count++
  ) {
    size += passages[i].source.length;
    if (size > 6000) break;
  }
  return count;
}

/**
 * Adds what one scene taught us. The model proposes and the book decides: each note must quote its passage, and
 * it waits until the story has named the people in it. `earlier` counts the
 * catch-up passages before `start`.
 */
export function remember(
  memory: Memory | undefined,
  proposal: Proposal | undefined,
  scene: {
    passages: Passage[];
    parts: Part[];
    people: Person[];
    start: number;
    end: number;
    earlier: number;
  },
): Memory {
  const old = memory ?? { notes: [], read: 0 };
  if (!proposal || !noteKinds.some((kind) => Array.isArray(proposal[kind])))
    return old;
  const { passages, parts, people, start, end, earlier } = scene;
  const notes = old.notes.map((note) => ({ ...note }));
  // Where the reader first meets a name. A cast name can be known to us long before that.
  const met = (name: string) => {
    const person = lookup(people, name);
    const labels = person ? [person.name, ...person.aliases] : [name];
    const at = passages.findIndex(
      (p, i) => i < end && labels.some((label) => has(p.source, label)),
    );
    return { name: person?.name ?? name, at, known: !!person };
  };
  // Words said aloud are heard by whoever is in the conversation, unless they are whispered.
  const heard = (at: number) => {
    const names = [parts[at]?.speaker, parts[at]?.partner];
    if (parts[at]?.reading !== "hushed")
      for (const step of [-1, 1])
        for (
          let i = at + step;
          i >= 0 && i < end && Math.abs(i - at) <= 5 && !passages[i].heading;
          i += step
        )
          if (passages[i].dialogue)
            names.push(parts[i]?.speaker, parts[i]?.partner);
    return names.filter((n): n is string => !!n && n !== "Narrator");
  };
  // Find the quote ourselves. The model often numbers passages wrongly.
  const found = (raw: Record<string, unknown>) => {
    const at = quote(passages, raw.evidence, Math.max(0, start - earlier), end);
    return at === undefined
      ? undefined
      : { at, evidence: string(raw.evidence, 300) };
  };
  for (const kind of noteKinds)
    for (const raw of Array.isArray(proposal[kind]) ? proposal[kind] : []) {
      if (!object(raw)) continue;
      const source = found(raw);
      const text = string(raw.text, 200);
      // A sentence without an end was cut off.
      if (!source || !/[.!?\u0964]["'\u201d\u2019]?$/u.test(text)) continue;
      // Numbers are easy to invent and easy to check.
      const figures = new Set<string>(
        passages[source.at].source.match(/\p{N}+/gu),
      );
      if (text.match(/\p{N}+/gu)?.some((n) => !figures.has(n))) continue;
      const named = strings(raw.about)
        .filter((n) => plain(n) !== "narrator")
        .map(met);
      const about = [
        ...new Set(
          named
            .filter((n) => n.known || (n.at >= 0 && /\p{L}/u.test(n.name)))
            .map((n) => n.name),
        ),
      ].slice(0, 4);
      if (!about.length || (kind === "bond" && about.length < 2)) continue;
      // Names inside the note count too, or it could give away who the stranger is.
      const inside = people
        .filter((p) => has(text, p.name))
        .map((p) => met(p.name).at);
      const at = Math.max(source.at, ...named.map((n) => n.at), ...inside);
      const aloud = passages[source.at].dialogue;
      const knows = [
        ...new Set([
          ...(aloud ? heard(source.at) : []),
          ...strings(raw.knows).flatMap((n) => lookup(people, n)?.name ?? []),
        ]),
      ].slice(0, 12);
      const twin = notes.find(
        (n) =>
          n.kind === kind &&
          n.until === undefined &&
          plain(n.text) === plain(text),
      );
      // A line said aloud is no secret, and a lie proves nothing about who knows the truth. It can only spread a known one.
      if (kind === "secret" && aloud && !twin) continue;
      if (twin) {
        // Someone new found out. Keep the old note as it was, so rewinding never leaks it to them.
        if (knows.every((n) => twin.knows.includes(n)) || at <= twin.at)
          continue;
        twin.until = at;
        knows.unshift(...twin.knows.filter((n) => !knows.includes(n)));
      }
      notes.push({
        id: (notes.at(-1)?.id ?? 0) + 1,
        kind,
        about,
        knows,
        text,
        evidence: source.evidence,
        source: source.at,
        at,
      });
    }
  for (const raw of Array.isArray(proposal.resolved) ? proposal.resolved : []) {
    if (!object(raw)) continue;
    const source = found(raw);
    const note = notes.find((n) => n.id === raw.note && n.until === undefined);
    if (source && note && source.at > note.at && note.kind !== "bond")
      note.until = source.at;
  }
  // A very long book keeps its open threads and lets settled ones go first.
  while (notes.length > limit)
    notes.splice(
      Math.max(
        0,
        notes.findIndex((n) => n.until !== undefined),
      ),
      1,
    );
  return { notes, read: end };
}

/** What is true just before a passage and matters to this text. Safe after rewinding: later notes are never returned. */
export function recall(
  memory: Memory | undefined,
  people: Person[],
  text: string,
  before: number,
  max = 12,
): Note[] {
  const present = new Set(
    people
      .filter((p) => [p.name, ...p.aliases].some((label) => has(text, label)))
      .map((p) => p.name),
  );
  return (memory?.notes ?? [])
    .filter(
      (n) => n.at < before && (n.until === undefined || n.until >= before),
    )
    .map((note) => {
      const involved = note.about.filter(
        (name) => present.has(name) || has(text, name),
      ).length;
      return { note, score: involved * 4 + note.at / before, involved };
    })
    .filter(
      ({ note, involved }) =>
        involved || note.kind === "conflict" || note.kind === "goal",
    )
    .sort((a, b) => b.score - a.score)
    .slice(0, max)
    .map(({ note }) => note)
    .sort((a, b) => a.at - b.at);
}

/**
 * What a prompt may see: the lines themselves, with the one before for context. The model only chooses which lines
 * matter, so a wrong explanation can never become part of the story. Notes on the same line are sent once.
 */
export function quoted(notes: Note[], passages: Passage[], parts: Part[]) {
  const seen = new Map<
    number,
    Pick<Note, "about" | "knows" | "at"> & {
      kinds: Note["kind"][];
      lines: string[];
    }
  >();
  for (const { kind, about, knows, source, at } of notes) {
    const same = seen.get(source);
    if (same) {
      same.kinds = [...new Set([...same.kinds, kind])];
      same.about = [...new Set([...same.about, ...about])];
      // Two answers disagree about who knows it. The narrower one can only hide something, never leak it.
      same.knows = same.knows.filter((name) => knows.includes(name));
      same.at = Math.max(same.at, at);
      continue;
    }
    const lines = [source];
    // Skip "asked Leela" on the way to the line this one answers.
    for (
      let i = source - 1;
      i >= 0 && i >= source - 2 && !passages[i].heading;
      i--
    ) {
      lines.unshift(i);
      if (!passages[source].dialogue || passages[i].dialogue) break;
    }
    seen.set(source, {
      kinds: [kind],
      about,
      knows,
      at,
      lines: lines.map((i) => parts[i].speaker + ": " + passages[i].source),
    });
  }
  return [...seen.values()];
}

/** Notes revealed inside a scene, for the passages from `start` up to `end`. */
export const revealed = (
  memory: Memory | undefined,
  start: number,
  end: number,
) => (memory?.notes ?? []).filter((n) => n.at >= start && n.at < end);

type Turn = { speaker: string; text: string };

/**
 * Finds written lines that use something too early. Only the book's own words count, and only when neither the
 * original line nor anything said before it contains them. A flagged line falls back to the author's words.
 */
export function leaks(
  slots: (Turn & { at: number })[],
  draft: (Turn | null)[],
  passages: Passage[],
  past: Note[],
  fresh: Note[],
) {
  const found: Record<number, string> = {};
  const secrets = [...past, ...fresh].filter(n => n.kind === "secret");
  slots.forEach((slot, i) => {
    const line = draft[i];
    if (!line) return;
    const own = words(passages[slot.at].source + " " + slot.text);
    const said = [...words(line.text)].filter((w) => !own.has(w));
    if (!said.length) return;
    const later = fresh.filter((n) => n.at > slot.at);
    if (later.length) {
      const heard = words(
        passages
          .slice(0, slot.at + 1)
          .map((p) => p.source)
          .join(" "),
      );
      if (
        later.some((n) =>
          [...words(n.evidence)].some((w) => said.includes(w) && !heard.has(w)),
        )
      ) {
        found[i] = "early_disclosure";
        return;
      }
    }
    // One shared word can be chance. Two from the same secret are not.
    if (
      line.speaker !== "Narrator" &&
      secrets.some(
        (n) =>
          n.at <= slot.at && (n.until === undefined || n.until > slot.at) &&
          !n.knows.includes(line.speaker) &&
          [...words(n.evidence)].filter(
            (w) => said.includes(w) && !n.about.some((name) => has(name, w)),
          ).length >= 2,
      )
    )
      found[i] = "unknown_to_speaker";
  });
  return found;
}
