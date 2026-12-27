import { quote as locate, type Note } from "./memory";
import type { Profile } from "./casting";
import type { Reading } from "./scene";
import type { Inflection } from "./direction";

type Passage = {
  page: number;
  source: string;
  dialogue?: boolean;
  heading?: boolean;
};
type Part = Profile & {
  intent?: Inflection;
  speaker: string;
  text: string;
  say?: string;
  adapted?: boolean;
  reading?: Reading;
  partner?: string;
};
type Turn = { speaker: string; text: string };

/* ---- Planning: what each person does to the other, before a word is written ---- */

/** Actors play a verb, not a mood. A fixed list also means a plan can never invent something about the story. */
export const actions = [
  "ask",
  "tell",
  "persuade",
  "refuse",
  "tease",
  "comfort",
  "warn",
  "threaten",
  "hide",
  "press",
  "confess",
  "agree",
  "discover",
  "decide",
  "plead",
  "welcome",
] as const;
export const paces = ["quick", "steady", "slow"] as const;
export type Beat = {
  from: number;
  turn?: number;
  pace: (typeof paces)[number];
  play: { who: string; action: (typeof actions)[number] }[];
};

const object = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);

/**
 * Reads the plan of a scene. Beats are found by the book's own words and run until the next one starts, so there are
 * no gaps. Anything out of order, or about someone who does not speak in the beat, is dropped.
 */
export function planScene(
  raw: unknown,
  passages: Passage[],
  parts: Turn[],
  start: number,
  end: number,
): Beat[] {
  if (!Array.isArray(raw)) return [];
  const beats: Beat[] = [];
  for (const item of raw.slice(0, 4)) {
    if (!object(item)) continue;
    const from = beats.length
      ? locate(passages, item.starts, beats.at(-1)!.from + 1, end)
      : start;
    if (from === undefined) continue;
    beats.push({
      from,
      turn: locate(passages, item.turn, from, end),
      pace: paces.find((p) => p === item.pace) ?? "steady",
      play: (Array.isArray(item.play) ? item.play : []).flatMap((p) => {
        const action = object(p) && actions.find((a) => a === p.action);
        return action && typeof p.who === "string"
          ? [{ who: p.who, action }]
          : [];
      }),
    });
  }
  return beats
    .map((beat, i) => {
      const until = beats[i + 1]?.from ?? end;
      const speaking = new Set(
        parts.slice(beat.from, until).map((p) => p.speaker),
      );
      return {
        ...beat,
        turn:
          beat.turn !== undefined && beat.turn < until ? beat.turn : undefined,
        play: beat.play.filter(
          (p, n, all) =>
            p.who !== "Narrator" &&
            speaking.has(p.who) &&
            all.findIndex((q) => q.who === p.who) === n,
        ),
      };
    })
    .filter((beat) => beat.play.length || beat.turn !== undefined);
}

/* ---- Playwriting: lines can be joined, split and answered, and the book always stays in order ---- */

/** A sentence or more of one passage. The writer works with these and decides which belong in one turn. */
export type Unit = Turn & {
  i: number;
  fixed: boolean;
  cue: Reading;
  whole: boolean;
};

const ending =
  /(?<!\b(?:Mr|Mrs|Ms|Dr|St|Prof|Capt)\.)(?<=[.!?\u0964\u2026]["'\u201d\u2019]?)\s+/u;

export function pieces(text: string) {
  const list: string[] = [];
  if (text.length < 60) return [text];
  for (const sentence of text.split(ending)) {
    // A word or two is not worth its own recording.
    if (
      list.length &&
      (sentence.length < 16 || list.at(-1)!.length < 16 || list.length === 4)
    )
      list[list.length - 1] += " " + sentence;
    else list.push(sentence);
  }
  return list.join(" ") === text ? list : [text];
}

export type Echo = Turn & { after: number };
export type Group = { units: number[]; draft: Turn | null };

/**
 * Turns the writer's answer into groups of units that are spoken together. A join must stay with one actor and may not
 * cross a title or two people speaking at once. Otherwise all its units go back to the book.
 */
export function arrange(
  units: Unit[],
  cast: Turn[],
  script: (Turn | null)[] | null,
  joined: Record<number, number>,
  echoes: Echo[],
  open: (from: number, to: number) => boolean,
): Group[] {
  const groups: Group[] = [];
  const echoed = new Set(echoes.map((e) => e.after));
  for (let u = 0; u < units.length;) {
    let end = u + 1;
    if (script?.[u])
      while (end < units.length && joined[end] === u && !script[end]) end++;
    const span = Array.from({ length: end - u }, (_, k) => u + k);
    const size = span.reduce((sum, n) => sum + units[n].text.length, 0);
    const sound =
      span.every(
        (n) =>
          cast[n].speaker === cast[u].speaker &&
          units[n].speaker === units[u].speaker,
      ) &&
      size <= 600 &&
      open(units[u].i, units[end - 1].i);
    if (span.length === 1 || sound)
      groups.push({ units: span, draft: script?.[u] ?? null });
    else for (const n of span) groups.push({ units: [n], draft: null });
    u = end;
  }
  // Neighbours from one passage with the same voice are one breath, unless someone answers in between.
  return groups.reduce<Group[]>((list, group) => {
    const last = list.at(-1),
      a = last?.units.at(-1),
      b = group.units[0];
    if (
      last &&
      a !== undefined &&
      units[a].i === units[b].i &&
      cast[a].speaker === cast[b].speaker &&
      units[a].speaker === units[b].speaker &&
      !last.draft === !group.draft &&
      !echoed.has(a)
    ) {
      last.units.push(...group.units);
      if (last.draft && group.draft)
        last.draft = {
          ...last.draft,
          text: last.draft.text + " " + group.draft.text,
        };
    } else list.push({ ...group, units: [...group.units] });
    return list;
  }, []);
}

const words = (text: string) =>
  text
    .normalize("NFKC")
    .toLowerCase()
    .match(/[\p{L}\p{M}\p{N}]+(?:['\u2019][\p{L}\p{M}]+)*/gu) ?? [];

/**
 * Someone breaks into a long speech with a word they just heard: "A chain?" It must come from another person in the
 * same exchange, in the middle of the speech, and use only words just spoken. So nobody gets a new fact or opinion.
 */
export function goodEchoes(echoes: Echo[], units: Unit[], cast: Turn[]) {
  const seen = new Set<number>();
  return echoes.filter(({ after, speaker, text }) => {
    const next = units[after + 1];
    const near = cast
      .slice(Math.max(0, after - 6), after + 7)
      .some((t) => t.speaker === speaker);
    const said = words(text);
    const ok =
      !seen.has(after) &&
      seen.size < 2 &&
      !!next &&
      next.i === units[after].i &&
      cast[after].speaker === cast[after + 1].speaker &&
      cast[after].speaker !== "Narrator" &&
      speaker !== "Narrator" &&
      speaker !== cast[after].speaker &&
      near &&
      said.length > 0 &&
      said.length <= 4 &&
      /^[^\[\]{}<>*()\r\n]{1,40}[?!.\u2026]$/u.test(text.trim());
    if (ok) seen.add(after);
    return ok;
  });
}

export const isEcho = (text: string, heard: string) => {
  const known = new Set(words(heard));
  return words(text).every((word) => known.has(word));
};

export type Spoken = Group & Turn & { adapted: boolean };

/**
 * One row for each spoken turn. A passage two people share becomes two rows, each with its own slice of the book, so
 * the player, saving, voices and progress keep working as before. `rows[n].from` is the original place in the scene.
 */
export function stageRows<T extends Part>(
  passages: Passage[],
  directed: T[],
  units: Unit[],
  spoken: Spoken[],
  echoes: Echo[],
) {
  const rows: { from: number; passage: Passage; part: T }[] = [];
  const actors = new Map(directed.map((p) => [p.speaker, p]));
  const as = (part: T, speaker: string): T => {
    const actor = actors.get(speaker);
    return {
      ...part,
      ...(part.speaker !== speaker && { intent: undefined }),
      speaker,
      age: actor?.age,
      tone: actor?.tone,
      voiceHint: actor?.voiceHint,
    };
  };
  directed.forEach((part, i) => {
    const passage = passages[i];
    const segments = spoken.flatMap((turn) => {
      const own = turn.units.filter((n) => units[n].i === i);
      return own.length ? [{ turn, own, opens: own[0] === turn.units[0] }] : [];
    });
    if (
      !segments.length ||
      (segments.length === 1 && !segments[0].turn.adapted)
    )
      return void rows.push({ from: i, passage, part });
    for (const { turn, own, opens } of segments) {
      const alone = segments.length === 1;
      const slice = own.map((n) => units[n].text).join(" ");
      rows.push({
        from: i,
        passage: alone ? passage : { ...passage, source: slice },
        part: {
          ...as(part, turn.speaker),
          text: alone ? part.text : slice,
          say: !turn.adapted ? slice : opens ? turn.text : "",
          adapted: true,
        },
      });
      const echo = echoes.find((e) => e.after === own.at(-1));
      if (echo && isEcho(echo.text, turn.adapted ? turn.text : slice))
        rows.push({
          from: i,
          passage: { ...passage, source: "", dialogue: true },
          part: {
            ...as(part, echo.speaker),
            reading: "uncertain",
            text: "",
            say: echo.text.trim(),
            adapted: true,
          },
        });
    }
  });
  return rows;
}

/** Splitting a passage moves everything after it, so the notes of this scene have to follow their lines. */
export function moveNotes(
  notes: Note[],
  rows: { from: number; passage: Passage }[],
  start: number,
): Note[] {
  const row = (at: number, evidence?: string) => {
    const own = rows.flatMap((r, n) => (r.from === at - start ? [n] : []));
    const exact =
      evidence &&
      own.find((n) => locate([rows[n].passage], evidence, 0, 1) !== undefined);
    return (
      start + (typeof exact === "number" ? exact : (own.at(-1) ?? at - start))
    );
  };
  return notes.map((note) => ({
    ...note,
    source: note.source < start ? note.source : row(note.source, note.evidence),
    at:
      note.at < start
        ? note.at
        : row(note.at, note.at === note.source ? note.evidence : undefined),
    until:
      note.until === undefined || note.until < start
        ? note.until
        : row(note.until),
  }));
}
