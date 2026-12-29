/* Turns the next scene of a book into a play, one saved step at a time, and makes its audio. */
import {
  performanceFrame,
  recordScene,
  sceneHistory,
  sharedStory,
  type PerformanceFrame,
  type SceneRecord,
  type SharedStory,
} from "./story-record";
import { directStage, type Inflection, type Direction } from "./direction";
import type { WriterReport } from "./script-reply";
import {
  checkScript,
  continuity,
  polishDialogue,
  reviewScene,
  sceneGenre,
  spokenEdit,
  stageCast,
} from "./script-checks";
import { namedIn, type Person } from "./people";
import { dramaScene, readDrama, type Drama } from "./drama";
import { sceneRequest, resolveScene, type Reading } from "./speakers";
import { delivery, direct, romanAloud } from "./narrator";
import { assignVoice, type Assignment, type Profile } from "@/lib/voices/casting";
import { leaks, quoted, remember, unread, type Memory, type Proposal } from "./memory";
import { arrange, goodEchoes, moveNotes, pieces, planScene, stageRows, type Beat, type Unit } from "./plan-and-turns";
import {
  bookParts,
  chooseScenes,
  cutToLength,
  everyone,
  findStory,
  introductions,
  readNotes,
  segments,
  segmentText,
  type Length,
  type BookReading,
} from "./whole-book";
import type { Passage } from "@/lib/books/read-book";
import type { Language } from "@/lib/languages";

export type Part = Profile & {
  scene?: SceneRecord;
  intent?: Inflection;
  direction?: Direction;
  genre?: ReturnType<typeof sceneGenre>;
  writerReport?: WriterReport;
  adapted?: boolean;
  /** Written as a play. The voice speaks it at its own speed, and the feeling comes from the words. */
  play?: boolean;
  /** Music that begins with this line and stays for a number of lines. */
  music?: { file: string; title: string; lines: number };
  reading?: Reading;
  speaker: string;
  partner?: string;
  partnerClip?: Blob;
  text: string;
  /** The words to speak, when they differ from the text. "" is skipped. */ say?: string;
};
export type Narration = {
  stage?: boolean;
  /** How much of the book to play. Books saved earlier have none, and play every scene. */
  length?: Length;
  read?: boolean;
  /** False until the licence, contents and notes around the story are cut. Books saved earlier have none. */
  trimmed?: boolean;
  title?: string;
  /** True until the listener has heard the first minutes and wants more. No money is spent beyond them before that. */
  trial?: boolean;
  /** What the readers found, until the scenes are chosen. */
  reading?: BookReading;
  /** A fingerprint of the whole book, because a short play holds only a part of its text. */
  bookId?: string;
  // Persist only resolved data, never request bodies or credentials.
  preparation?: {
    start: number;
    historyIds?: number[];
    directed: Part[];
    updated: Person[];
    planning?: { memory?: Memory; plan: Beat[] };
  };
  language: Language;
  passages: Passage[];
  parts: Part[];
  registry?: Person[];
  memory?: Memory;
  names: string[];
  assignments: Assignment[];
  clips: Blob[];
  durations: number[];
  index: number;
};

// Deliberately lost on refresh. Never spread these values into a stored record.
export const sessionKeys = new Map<string, string>();

async function request(body: object, signal: AbortSignal) {
  signal.throwIfAborted();
  const response = await fetch("/api/narrate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
    signal,
  }).catch(() => {
    throw new Error("Check your connection and try again.");
  });
  if (response.ok) return response;
  if ("turns" in body) {
    const failure = await response.json().catch(() => null);
    const reason =
      failure?.issue === "timeout"
        ? "timed out"
        : failure?.issue === "sdk_or_network_error"
          ? "encountered an SDK or connection error"
          : "failed with HTTP " + (Number.isInteger(failure?.status) ? failure.status : response.status);
    const advice = [401, 403].includes(response.status)
      ? "Check key access."
      : [402, 429].includes(response.status)
        ? "Check credits or rate limits."
        : "No speech was requested for this scene.";
    throw new Error("The script writer " + reason + ". " + advice);
  }
  if ([401, 403].includes(response.status)) throw new Error("Check your Sarvam key and access, then try again.");
  if ([429, 402].includes(response.status))
    throw new Error("Check your Sarvam credits or wait a moment and try again.");
  throw new Error("Sarvam couldn't prepare this passage. Please try again.");
}

export function measure(clip: Blob, text: string): Promise<number> {
  return new Promise((resolve) => {
    const element = new Audio();
    const url = URL.createObjectURL(clip);
    const finish = () => {
      clearTimeout(timer);
      element.onloadedmetadata = element.onerror = null;
      URL.revokeObjectURL(url);
      resolve(
        Number.isFinite(element.duration) && element.duration > 0 ? element.duration : Math.max(1, text.length / 12),
      );
    };
    const timer = setTimeout(finish, 1500);
    element.preload = "metadata";
    element.onloadedmetadata = element.onerror = finish;
    element.src = url;
  });
}

/** Asks what this scene adds to the story, and how to play it. The show goes on without an answer, and the next scene asks again. */
async function notice(
  book: Narration,
  parts: Part[],
  people: Person[],
  story: SharedStory,
  start: number,
  end: number,
  key: string,
  signal: AbortSignal,
) {
  const { passages, language, memory } = book;
  const earlier = unread(passages, memory, start);
  // An interruption we added ourselves has no text in the book.
  const lines = passages
    .slice(start - earlier, end)
    .map(({ source }, i) => ({
      speaker: parts[start - earlier + i].speaker,
      text: source,
    }))
    .filter((line) => line.text);
  const heard = new Set([
    ...story.facts.flatMap((n) => n.about),
    ...parts.slice(-60).flatMap((p) => [p.speaker, p.partner]),
  ]);
  const names = people
    .map((p) => p.name)
    .filter((name) => heard.has(name))
    .slice(-40);
  if (!names.length) return { memory, plan: [] };
  try {
    const result = await request(
      {
        key,
        language,
        people: names,
        story,
        notes: [],
        remember: lines,
      },
      signal,
    );
    const answer = (await result.json()) as Proposal & { plan?: unknown };
    return {
      memory: remember(memory, answer, {
        passages,
        parts,
        people,
        start,
        end,
        earlier,
      }),
      plan: planScene(answer.plan, passages, parts, start, end),
    };
  } catch {
    signal.throwIfAborted();
    return { memory, plan: [] };
  }
}

/** Lines that passed the checks, without the long ones that are only copied from the book. */
const worth = (report?: WriterReport) => (report ? report.accepted - (report.copied ?? 0) * 2 : 0);

async function adaptScene(
  book: Narration,
  start: number,
  directed: Part[],
  frame: PerformanceFrame,
  key: string,
  signal: AbortSignal,
  again = false,
): Promise<{ from: number; passage: Passage; part: Part }[]> {
  const { story, past, fresh, plan } = frame;
  const { passages, language, parts } = book;
  const scene = passages.slice(start, start + directed.length);
  const untouched = scene.map((passage, from) => ({
    from,
    passage,
    part: directed[from],
  }));
  const slots = directed.flatMap((part, i) => {
    const source = scene[i];
    // Keep headings, our own bridges, simultaneous speech and unresolved quotes in their own voices.
    if (
      source.heading ||
      source.bridge ||
      part.partner ||
      part.say === "" ||
      (source.dialogue && part.speaker === "Narrator")
    )
      return [];
    return [
      {
        i,
        cue: part.reading ?? ("natural" as const),
        speaker: part.speaker,
        text: part.say ?? part.text,
        fixed: part.speaker !== "Narrator",
        whole: part.say === undefined && part.text === source.source,
      },
    ];
  });
  if (slots.filter((s) => s.fixed).length < 2) return untouched;
  // Give the writer sentences to join or keep apart. Narration only splits where a sentence is really someone's speech.
  let units: Unit[] = slots.flatMap((slot) => {
    const cut = slot.whole ? pieces(slot.text).map((text) => ({ ...slot, text })) : [slot];
    if (slot.fixed || cut.length === 1) return cut;
    const near = [...slots.filter((s) => s.fixed), ...cut];
    return stageCast(near)
      .slice(-cut.length)
      .some((t) => t.speaker !== "Narrator")
      ? cut
      : [slot];
  });
  if (units.length > 60) units = slots;
  const cast = stageCast(units);
  const context = parts
    .filter((p) => p.say !== "")
    .slice(-8)
    .map((p) => p.speaker + ": " + (p.say ?? p.text));
  const ahead = passages.slice(start + directed.length, start + directed.length + 4).map((p) => p.source);
  // A discovery belongs to the first turn at or after its passage. Say so, or the writer may use it too soon.
  const turnAt = (at: number) => units.findIndex((u) => start + u.i >= at);
  const cited = [...parts, ...directed];
  const reveals = fresh
    .flatMap((note) => quoted([note], passages, cited))
    .flatMap(({ at, ...note }) => (turnAt(at) < 0 ? [] : [{ ...note, from: turnAt(at) }]))
    .slice(0, 12);
  const memory = reveals.length ? { before: [], reveals } : undefined;
  const beats = plan.flatMap(({ from, turn, pace, play }) =>
    turnAt(from) < 0
      ? []
      : [
          {
            from: turnAt(from),
            ...(turn !== undefined && turnAt(turn) >= 0 && { turn: turnAt(turn) }),
            pace,
            play,
          },
        ],
  );
  const turns = cast.map(({ speaker, text, fixed, cue }) => ({
    speaker,
    text,
    fixed,
    cue,
  }));
  const result = await request(
    {
      key,
      language,
      turns,
      story,
      context,
      ahead,
      memory,
      ...(again && { again }),
      ...(beats.length && { plan: beats }),
    },
    signal,
  );
  const { script, skip, report } = (await result.json()) as {
    script: (Part | null)[] | null;
    skip?: boolean;
    report?: WriterReport;
  };
  if (skip) {
    if (report) untouched[0].part = { ...directed[0], writerReport: report };
    return untouched;
  }
  const echoes = goodEchoes(report?.echoes ?? [], units, cast);
  const groups = arrange(units, cast, script, report?.joined ?? {}, echoes, (from, to) =>
    directed
      .slice(from, to + 1)
      .every(
        (part, n) =>
          !scene[from + n].heading &&
          (part.say === "" || part.intent === directed[from].intent) &&
          !part.partner &&
          !(scene[from + n].dialogue && part.speaker === "Narrator"),
      ),
  );
  // From here each group is one turn, so every check compares it with all the book lines it covers.
  const gather = <T extends { text: string }>(list: T[]) =>
    groups.map((g) => ({
      ...list[g.units[0]],
      text: g.units.map((n) => list[n].text).join(" "),
    }));
  const own = gather(units),
    actors = gather(cast);
  const fallback = spokenEdit(own, language);
  const draft = script && groups.map((g) => g.draft);
  const rejected: Record<number, string> = {};
  groups.forEach((g, i) => {
    if (!g.draft && report?.rejected[g.units[0]]) rejected[i] = report.rejected[g.units[0]];
  });
  const valid = checkScript(actors, draft, language, rejected);
  const { result: aligned, recovered } = continuity(actors, valid, rejected);
  // Check after the repair above, because a line in the wrong place is not a spoiler once it is moved back.
  for (const [i, reason] of Object.entries(
    leaks(
      own.map((s) => ({ ...s, at: start + s.i })),
      aligned,
      passages,
      past,
      fresh,
    ),
  )) {
    aligned[Number(i)] = null;
    rejected[Number(i)] ??= reason;
  }
  const checked = checkScript(actors, aligned, language, {});
  for (const [target, from] of Object.entries(recovered)) {
    const i = Number(target);
    if (checked[i]) {
      if (report) (report.recovered ??= {})[i] = from;
    } else rejected[i] = "unsafe_recovery";
  }
  const polished = polishDialogue(own, checked, fallback, language);
  const reviewed = reviewScene(
    own,
    actors,
    polished,
    groups.map((g) => g.units.map((n) => units[n].text)),
    language,
    (lines) =>
      leaks(
        own.map((s) => ({ ...s, at: start + s.i })),
        lines,
        passages,
        past,
        fresh,
      ),
  );
  for (const [id, reason] of Object.entries(reviewed.rejected)) {
    const i = Number(id);
    rejected[i] = reason;
    checked[i] = fallback[i] = null;
    if (report?.recovered) delete report.recovered[i];
  }
  const spoken = groups.flatMap((group, i) => {
    const turn = reviewed.lines[i];
    const selected = checked[i] ?? fallback[i];
    if (turn.text !== (selected ?? own[i]).text && report) (report.polished ??= []).push(i);
    const adapted = !!selected || turn.text !== own[i].text;
    return [{ ...group, speaker: turn.speaker, text: turn.text, adapted }];
  });
  const rows = stageRows(scene, directed, units, spoken, echoes);
  if (report) {
    report.rejected = rejected;
    report.expected = groups.length;
    const same = (s: string) =>
      s
        .replace(/[^\p{L}\p{N}]+/gu, " ")
        .trim()
        .toLowerCase();
    report.copied = checked.filter(
      (turn, i) => turn && own[i].text.length > 60 && same(turn.text) === same(own[i].text),
    ).length;
    report.accepted = checked.filter(Boolean).length;
    report.localEdits = fallback.filter((turn, i) => turn && !checked[i]).length;
    if (report.accepted < groups.length) report.issue ??= "quality_checks";
    else if (report.issue === "invalid_lines") report.issue = null;
    rows[0].part = { ...rows[0].part, writerReport: report };
    if (report.issue) console.warn("Voiceshelf script check", report);
    // Now and then the writer loses its place. A scene costs a few paise to write and rupees to speak, so ask once more.
    if (!again && worth(report) * 2 < groups.length) {
      const second = await adaptScene(book, start, directed, frame, key, signal, true).catch(() => {
        signal.throwIfAborted();
        return rows;
      });
      if (worth(second[0].part.writerReport) > worth(report)) return second;
    }
  }
  return rows;
}

/** Leaves only the story. If nobody can say where it starts, the whole file stays. */
async function trimStep(book: Narration, key: string, signal: AbortSignal) {
  const { language } = book;
  const { passages, title } = await findStory(book.passages, language, async (edge, lines) =>
    (await request({ key, language, edge, lines }, signal)).json(),
  );
  book.passages = passages;
  book.title ||= title || undefined;
  book.trimmed = true;
}

/**
 * Reads the whole book. All parts are read at the same time, so a thousand pages take about as long as a hundred. What
 * has been read is saved after each step, and only missing parts are asked for again.
 */
async function readStep(
  book: Narration,
  key: string,
  signal: AbortSignal,
  onRead?: (done: number, total: number, people: string[]) => void,
) {
  const { passages, language } = book;
  const parts = bookParts(segments(passages), passages);
  const reading: BookReading = book.reading ?? { parts: parts.map(() => null) };
  const missing = parts.flatMap((_, i) => (reading.parts[i] ? [] : [i]));
  if (missing.length) {
    const count = () => reading.parts.filter(Boolean).length;
    // Whoever is in the most parts comes first.
    const met = () => {
      const times = new Map<string, number>();
      for (const { name } of reading.parts.flatMap((part) => part?.people ?? []))
        times.set(name, (times.get(name) ?? 0) + 1);
      return [...times].sort((a, b) => b[1] - a[1]).map(([name]) => name);
    };
    onRead?.(count(), parts.length, met());
    let failure: unknown;
    let found = 0;
    const queue = [...missing];
    await Promise.all(
      Array.from({ length: Math.min(8, queue.length) }, async () => {
        for (let i; (i = queue.shift()) !== undefined;) {
          try {
            const read = parts[i].map((segment) => segmentText(passages, segment));
            const answer = await (await request({ key, language, read }, signal)).json();
            const notes = readNotes(answer, parts[i], passages, language);
            if (!notes) throw new Error("Sarvam could not read a part of this book. Please try again.");
            reading.parts[i] = notes;
            found++;
            onRead?.(count(), parts.length, met());
          } catch (error) {
            signal.throwIfAborted();
            failure = error;
          }
        }
      }),
    );
    // Nothing new to save, so tell the listener. Otherwise keep what we have and ask for the rest in the next step.
    if (failure && !found) throw failure;
    book.reading = reading;
    if (count() < parts.length) return;
  }
  const notes = reading.parts.filter((part) => part !== null);
  const scenes = notes.flatMap((part) => part.scenes);
  const length = book.length ?? "whole";
  const everything = chooseScenes(scenes, length).size === scenes.length;
  if (!everything && notes.length > 1 && !reading.edited) {
    // One reader saw the beginning and another the end. The story editor sees it all, and says what belongs together.
    const gists = scenes
      .map((scene, i) => ({ id: i, weight: scene.weight, gist: scene.gist || "(no note)" }))
      .slice(0, 1500);
    const room = chooseScenes(scenes, length).size;
    const answer = await request({ key, language, gists, room }, signal)
      .then((response) => response.json())
      .catch(() => (signal.throwIfAborted(), {}));
    const beats: unknown[] = Array.isArray(answer.beats) ? answer.beats : [];
    const keep = beats
      .flatMap((beat) => (beat as { scenes?: unknown } | null)?.scenes ?? [])
      .filter((id): id is number => Number.isInteger(id));
    book.reading = { ...reading, edited: true, keep };
    return;
  }
  const fiction = notes.filter((part) => part.fiction).length * 2 >= notes.length;
  if (!everything) book.passages = cutToLength(passages, scenes, chooseScenes(scenes, length, reading.keep));
  if (fiction) book.registry = everyone(notes);
  delete book.reading;
  book.length = length;
  book.read = true;
}

/**
 * Writes the next scene of a short play again, for actors. Returns false when that did not work, and the scene is then
 * made the careful way, line by line.
 */
async function dramaStep(book: Narration, key: string, signal: AbortSignal) {
  const { passages, language, parts, names } = book;
  const start = book.clips.length;
  const registry = book.registry ?? [];
  const { body, end, text } = dramaScene(passages, start);
  if (text && text.length < 200 && end < passages.length) return false;
  const people = registry
    .filter((p) => [p.name, ...p.aliases].some((name) => namedIn(text, name)))
    .slice(0, 24)
    .map(({ name, voiceHint, age, who, nature, speech }) => ({ name, voiceHint, age, who, nature, speech }));
  const before = [
    ...parts
      .filter((p) => p.say !== "")
      .slice(-5)
      .map((p) => p.speaker + ": " + (p.say ?? p.text)),
    ...passages
      .slice(start, body)
      .filter((p) => p.bridge)
      .map((p) => p.source),
  ];
  let drama: Drama | undefined;
  for (const again of [false, true]) {
    if (!text || drama) break;
    try {
      const answer = await (
        await request({ key, language, play: text, people, before, ...(again && { again }) }, signal)
      ).json();
      drama = readDrama(String(answer.script ?? ""), text, registry, language);
    } catch {
      signal.throwIfAborted();
    }
  }
  if (text && !drama) return false;
  const told = passages.slice(start, body);
  const rows = drama?.lines ?? [];
  // A scene without music is still a good scene, so a failure here changes nothing else.
  const used = parts.flatMap((p) => p.music?.title ?? []).slice(-300);
  const { cues = [] } =
    rows.length > 2
      ? await request({ key, language, music: rows, scene: text.slice(0, 1500), used }, signal)
          .then(
            (response) =>
              response.json() as Promise<{ cues?: { from: number; to: number; file: string; title: string }[] }>,
          )
          .catch(() => (signal.throwIfAborted(), {}) as { cues?: [] })
      : {};
  for (const passage of told) parts.push({ speaker: "Narrator", text: passage.source, play: true, genre: "fiction" });
  for (const [i, { speaker, say }] of rows.entries()) {
    const cue = cues.find(({ from }) => from === i);
    const music = cue && { file: cue.file, title: cue.title, lines: cue.to - cue.from + 1 };
    const person = drama?.people.find((p) => p.name === speaker);
    const { age, tone, voiceHint } = person ?? {};
    parts.push({
      speaker,
      text: "",
      say,
      adapted: true,
      play: true,
      genre: "fiction",
      age,
      tone,
      voiceHint,
      ...(music && { music }),
    });
    if (!names.includes(speaker)) names.push(speaker);
  }
  const { page, sourceId } = passages[Math.min(body, passages.length - 1)];
  book.registry = [
    ...registry.map((p) => drama?.people.find((q) => q.name === p.name) ?? p),
    ...(drama?.people.filter((p) => !registry.some((q) => q.name === p.name)) ?? []),
  ];
  // Never change the list in place. The page on screen still reads the old one.
  book.passages = [
    ...passages.slice(0, body),
    ...rows.map(({ speaker }) => ({ page, sourceId, source: "", dialogue: speaker !== "Narrator" })),
    ...passages.slice(end),
  ];
  return true;
}

// Each step makes at most one HTTP request, except when the whole book is read. Callers save before advancing.
export async function prepareStep(
  book: Narration,
  key: string,
  signal: AbortSignal,
  onRead?: (done: number, total: number, people: string[]) => void,
) {
  signal.throwIfAborted();
  if (book.trimmed === false && !book.parts.length) return trimStep(book, key, signal);
  if (book.stage && book.length && !book.read && !book.parts.length) return readStep(book, key, signal, onRead);
  const { language, passages, clips, parts, names } = book;
  const start = clips.length;
  if (!parts[start]) {
    // A short play of a story is written for actors. A book that was started the older way stays that way.
    const story = book.registry?.some((p) => p.nature || p.kind);
    const fresh = !parts.length || parts.some((p) => p.play);
    if (book.stage && book.read && book.length !== "exact" && story && fresh && book.preparation?.start !== start)
      if (await dramaStep(book, key, signal)) return;
    const registry = book.registry ?? names.slice(1).map((name) => ({ name, aliases: [] }));
    const scene = sceneRequest(passages, parts, registry);
    const { known, context, lines, opens, dialogue, ahead } = scene;
    let pending = book.preparation;
    const past = book.stage
      ? sceneHistory(
          book,
          registry,
          [...context, ...lines].join(" "),
          start,
          pending?.start === start ? pending.historyIds : undefined,
        )
      : [];
    if (!pending || pending.start !== start) {
      const result = await request(
        {
          key,
          language,
          known,
          context,
          lines,
          ...(opens.length && { opens }),
          dialogue,
          ahead,
          story: book.stage ? sharedStory(book, start, registry, past) : undefined,
        },
        signal,
      );
      const analysis = await result.json();
      const { output, registry: updated } = resolveScene(scene, analysis, registry);
      const directed = direct([...parts, ...output], passages, start).slice(start);
      // Whoever read the whole book knows if it is a story. Only those notes say what people are like.
      const told = registry.some((p) => "nature" in p && p.nature);
      const genre = told
        ? "fiction"
        : sceneGenre(passages.slice(start, start + output.length), output, analysis.genres);
      if (!directed.length) throw new Error("No passages were prepared.");
      directed[0] = { ...directed[0], genre };
      pending = { start, directed, updated, historyIds: past.map((n) => n.id) };
      if (book.stage && genre === "fiction") {
        book.preparation = pending;
        return;
      }
    }
    const { directed, updated } = pending;
    const genre = directed[0].genre;
    const acted = book.stage && genre === "fiction";
    const end = start + directed.length;

    if (acted && !pending.planning) {
      const planning = await notice(
        book,
        [...parts, ...directed],
        updated,
        sharedStory(book, start, updated, past, directed),
        start,
        end,
        key,
        signal,
      );
      book.preparation = { ...pending, planning };
      return;
    }
    const { memory, plan } = pending.planning ?? {
      memory: book.memory,
      plan: [],
    };
    const frame = acted ? performanceFrame(book, start, updated, directed, past, { memory, plan }) : undefined;
    const rows = frame ? await adaptScene(book, start, directed, frame, key, signal) : undefined;
    if (rows && frame) {
      for (const { before, say } of introductions(rows, names, updated).reverse()) {
        const { from, passage, part } = rows[before];
        const row = { speaker: "Narrator", text: "", say, adapted: true, partner: undefined, partnerClip: undefined };
        rows.splice(before, 0, {
          from,
          passage: { page: passage.page, source: "", dialogue: false },
          part: { ...row, genre: part.genre },
        });
      }
      directStage(rows, frame.plan, start, frame.prior?.direction ? frame.prior : undefined);
    }
    const sceneParts = rows?.map((row) => row.part) ?? directed;
    if (sceneParts.length) {
      const scene = rows
        ? recordScene(start, passages, plan, rows)
        : { version: 1 as const, first: start, end, plan: [] };
      sceneParts[0] = { ...sceneParts[0], genre, scene };
    }
    signal.throwIfAborted();
    delete book.preparation;
    book.registry = updated;
    book.memory = memory;
    if (rows) {
      // Never change the list in place. The page on screen still reads the old one.
      // Older books do not have original passage IDs. Assign the untouched
      // suffix once, without mutating the previously persisted checkpoint.
      const source = (p: Passage, i: number) => (p.sourceId === undefined && p.source ? { ...p, sourceId: i } : p);
      book.passages = [
        ...passages.slice(0, start),
        ...rows.map((row) => source(row.passage, start + row.from)),
        ...passages.slice(end).map((p, i) => source(p, end + i)),
      ];
      if (memory && memory.read === end)
        book.memory = {
          notes: moveNotes(memory.notes, rows, start),
          read: start + rows.length,
        };
    }
    for (const part of sceneParts) {
      if (!names.includes(part.speaker)) names.push(part.speaker);
      if (part.partner && !names.includes(part.partner)) names.push(part.partner);
      parts.push(part);
    }
  }
}

export async function prepareScene(book: Narration, key: string, signal: AbortSignal) {
  while (!book.parts[book.clips.length]) await prepareStep(book, key, signal);
}

export async function nextClip(book: Narration, key: string, signal: AbortSignal, onSpeaking?: () => void) {
  const start = book.clips.length;
  while (book.clips.length === start) await nextStep(book, key, signal, onSpeaking);
}

// One persistable result per request, including each voice of a shared line.
export async function nextStep(
  book: Narration,
  key: string,
  signal: AbortSignal,
  onSpeaking?: () => void,
  onRead?: (done: number, total: number, people: string[]) => void,
) {
  if (!book.parts[book.clips.length]) return prepareStep(book, key, signal, onRead);
  const { language, passages, clips, parts } = book;
  const start = clips.length;
  signal.throwIfAborted();
  onSpeaking?.();
  const { speaker, say } = parts[start];
  if (say === "") {
    book.durations.push(0);
    clips.push(new Blob([], { type: "audio/mpeg" }));
    return;
  }
  const text = say ?? parts[start].text;
  const manner = parts[start].play ? undefined : delivery(parts, passages, start);
  // The whole-book notes know this person best. Without them, use what the scenes say.
  const sheet = book.registry?.find((p) => p.name === speaker);
  const clues: Profile[] = [...(sheet ? [sheet] : []), ...parts.slice(start).filter((p) => p.speaker === speaker)];
  const voiceHint = clues.find((p) => p.voiceHint && p.voiceHint !== "unknown")?.voiceHint;
  const age = clues.find((p) => p.age && p.age !== "unknown")?.age;
  const tone = clues.find((p) => p.tone && p.tone !== "neutral")?.tone;
  const voice = assignVoice(book.assignments, language, speaker, voiceHint, parts, {
    age,
    tone,
    years: sheet?.years,
    depth: sheet?.depth,
    kind: sheet?.kind,
  });
  const partner = parts[start].partner;
  if (partner && !parts[start].partnerClip) {
    const profile = book.registry?.find((p) => p.name === partner);
    const other = assignVoice(book.assignments, language, partner, profile?.voiceHint, parts, {
      age: profile?.age,
      tone: profile?.tone,
      years: profile?.years,
      depth: profile?.depth,
    });
    const partnerClip = await renderVoice(language, key, other, text, signal, manner, castManner(book, partner));
    signal.throwIfAborted();
    parts[start] = { ...parts[start], partnerClip };
    return;
  }
  const clip = await renderVoice(language, key, voice, text, signal, manner, castManner(book, speaker));
  signal.throwIfAborted();
  let duration = await measure(clip, text);
  const second = parts[start].partnerClip;
  if (second) duration = Math.max(duration, await measure(second, text));
  signal.throwIfAborted();
  book.durations.push(duration);
  clips.push(clip);
}

/** The steady lift and speed an actor was cast with. Saved with the casting, so a voice never changes halfway. */
export const castManner = (book: Pick<Narration, "assignments">, speaker: string) => {
  const { pitch = 0, tempo = 1 } = book.assignments.find((a) => a.speaker === speaker) ?? {};
  return { pitch, tempo };
};

/**
 * How freely an actor in a play speaks, from 0 to 1. Sarvam uses 0.6. In a listening test of the same lines in three ways,
 * the listener chose this one.
 */
const freely = 0.95;

export async function renderVoice(
  language: Language,
  key: string,
  voice: Assignment["voice"],
  text: string,
  signal: AbortSignal,
  manner?: ReturnType<typeof delivery>,
  steady = { pitch: 0, tempo: 1 },
) {
  // A comma before the closing quote belongs to the tag. Left in, the voice sounds as if it was cut off.
  const words = romanAloud(text)
    // "The Gidur-log [the jackal people]" is a note for the eye. The ear needs a pause.
    .replace(/\s*\[([^\]]+)\]([,.!?;:]?)/g, (_, note, end) => ", " + note + (end || ","))
    .replace(/^["'\u201c\u2018]/, "")
    .replace(/["'\u201d\u2019]$/, "")
    .replace(/,$/, ".");
  // The actor's steady pitch for this part, plus what the feeling adds. Voices saved earlier are left alone.
  const pitch = voice.includes("_") ? 0 : Math.round((steady.pitch + (manner?.pitch ?? 0)) * 1000) / 1000;
  const pace = Math.round((manner?.pace ?? 1) * steady.tempo * 1000) / 1000;
  // Lines of a play come without a manner, because the words carry the feeling. Only the style voices were tested.
  const acting = !manner && voice.includes("_") ? { temperature: freely } : manner;
  const response = await request({ language, key, voice, text: words, ...acting, pitch, pace }, signal);
  return response.blob();
}
