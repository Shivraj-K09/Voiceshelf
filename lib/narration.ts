import { performanceFrame, recordScene, sceneHistory, sharedStory, type PerformanceFrame, type SceneRecord, type SharedStory } from "./story-record";
import { directStage, type Inflection, type Direction } from "./direction";
import type { WriterReport } from "./writer";
import {
  checkScript,
  continuity,
  polishDialogue,
  reviewScene,
  sceneGenre,
  spokenEdit,
  stageCast,
} from "./script";
import {
  chapter,
  delivery,
  direct,
  sceneRequest,
  resolveScene,
  type Person,
  type Reading,
} from "./scene";
import {
  assignVoice,
  initialCast,
  type Assignment,
  type Profile,
} from "./casting";
import {
  leaks,
  quoted,
  remember,
  unread,
  type Memory,
  type Proposal,
} from "./memory";
import {
  arrange,
  goodEchoes,
  moveNotes,
  pieces,
  planScene,
  stageRows,
  type Beat,
  type Unit,
} from "./play";
import type { Language } from "./story";

export type Passage = {
  sourceId?: number;
  page: number;
  source: string;
  dialogue?: boolean;
  heading?: boolean;
};
export type Part = Profile & {
  scene?: SceneRecord;
  intent?: Inflection;
  direction?: Direction;
  genre?: ReturnType<typeof sceneGenre>;
  writerReport?: WriterReport;
  adapted?: boolean;
  reading?: Reading;
  speaker: string;
  partner?: string;
  partnerClip?: Blob;
  text: string;
  /** The words to speak, when they differ from the text. "" is skipped. */ say?: string;
};
export type Narration = {
  stage?: boolean;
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

// An apostrophe inside a word never ends speech in single quotes. Prefer an end after punctuation,
// so “the boys’ hats” stays inside. Straight quotes need one, because they also start words like 'tis.
const speech = new RegExp(
  "(" +
    [
      /“[^”]+”/,
      /"[^"]+"/,
      /‘[^‘]*?[.,!?;:…—–-]’(?![\p{L}\p{N}])/u,
      /‘(?:[^‘’]|’(?=[\p{L}\p{N}]))+’/u,
      /(?<![\p{L}\p{N}\p{P}])'(?=\S)(?:(?!(?<=\s)'(?!(?:em|tis|twas|til|cause|bout)\b)).)*?[.,!?;:…—–-]'(?![\p{L}\p{N}])/u,
    ]
      .map((rule) => rule.source)
      .join("|") +
    ")",
  "gu",
);

const sentenceEnd = /(?<!\b(?:Mr|Mrs|Ms|Dr|St|Prof|Capt))[.!?।]["'”’]?(?=\s)/gu;

/** Where to cut a long text: after a sentence if possible, so a voice never stops halfway through one. */
function cut(rest: string) {
  if (rest.length <= 260) return rest.length;
  const window = rest.slice(0, 480);
  const ends = Array.from(
    window.matchAll(sentenceEnd),
    (match) => match.index + match[0].length,
  );
  const end =
    ends.findLast((at) => at <= 260 && at > 40) ?? ends.find((at) => at > 40);
  if (end) return end;
  if (rest.length <= 480) return rest.length;
  const clause = Array.from(window.matchAll(/[,;:\u2014](?=\s)/gu)).at(-1);
  if (clause && clause.index > 120) return clause.index + 1;
  const space = window.lastIndexOf(" ");
  return space > 60 ? space : window.length;
}

export function splitPage(text: string, page: number): Passage[] {
  const passages: Passage[] = [];
  let lines = text
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean);
  // A title page can wrap its title over a few lines.
  const title = lines.join(" ");
  if (page === 1 && title.length <= 60 && !/[.!?]["'”’]?$/u.test(title))
    lines = [title];
  // A title stands on its own line, so it can open the scene instead of running into the story.
  const isHeading = (line: string, i: number) =>
    line.length <= 60 &&
    !/[.!?,;:]["'”’]?$/u.test(line) &&
    /^[\p{Lu}\d]/u.test(line) &&
    (chapter.test(line) || (page === 1 && i === 0));
  let prose: string[] = [];
  const flush = () => {
    for (const [i, fragment] of prose.join(" ").split(speech).entries()) {
      let rest = fragment.trim();
      const dialogue = i % 2 === 1 || /^["\u201C]/u.test(rest);
      while (rest) {
        const end = cut(rest);
        const source = rest.slice(0, end).trim();
        if (/[\p{L}\p{N}]/u.test(source))
          passages.push({ page, source, dialogue });
        rest = rest.slice(end).trim();
      }
    }
    prose = [];
  };
  lines.forEach((line, i) => {
    if (!isHeading(line, i)) return void prose.push(line);
    flush();
    passages.push({ page, source: line, dialogue: false, heading: true });
  });
  flush();
  return passages;
}

async function readPages(file: File, signal: AbortSignal) {
  if (/\.txt$/i.test(file.name)) return [await file.text()];
  if (/\.(epub|docx)$/i.test(file.name)) {
    const { default: JSZip } = await import("jszip");
    const zip = await JSZip.loadAsync(file);
    const xml = async (path: string) =>
      new DOMParser().parseFromString(
        await zip.file(path)!.async("string"),
        "application/xml",
      );
    if (/\.docx$/i.test(file.name)) {
      return [
        Array.from(
          (await xml("word/document.xml")).getElementsByTagNameNS("*", "p"),
          (p) => p.textContent,
        ).join("\n"),
      ];
    }
    const path = (await xml("META-INF/container.xml"))
      .querySelector("rootfile")!
      .getAttribute("full-path")!;
    const manifest = await xml(path);
    const pages = [];
    for (const ref of manifest.querySelectorAll("spine itemref")) {
      signal.throwIfAborted();
      const href = manifest
        .getElementById(ref.getAttribute("idref")!)!
        .getAttribute("href")!;
      const chapter = decodeURIComponent(
        new URL(href, "https://local.invalid/" + path).pathname.slice(1),
      );
      pages.push((await xml(chapter)).querySelector("body")?.textContent ?? "");
    }
    return pages;
  }
  const pdf = await import("pdfjs-dist");
  pdf.GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/build/pdf.worker.min.mjs",
    import.meta.url,
  ).href;
  const task = pdf.getDocument({ data: await file.arrayBuffer() });
  try {
    const doc = await task.promise;
    const pages = [];
    for (let i = 1; i <= doc.numPages; i++) {
      signal.throwIfAborted();
      const page = await doc.getPage(i);
      const { items } = await page.getTextContent();
      const text = items
        .map((item) =>
          "str" in item ? item.str + (item.hasEOL ? "\n" : "") : "",
        )
        .join("");
      pages.push(
        text
          .replace(/(\p{L})-\n(?=\p{Ll})/gu, "$1")
          .replace(/^\s*\d+\s*$/gm, ""),
      );
      page.cleanup();
    }
    return pages;
  } finally {
    await task.destroy();
  }
}

export async function extractStory(
  file: File,
  language: Language,
  signal: AbortSignal,
): Promise<Narration> {
  const pages = await readPages(file, signal);
  const passages = pages.flatMap((text, i) => splitPage(text, i + 1));
  if (!passages.length) throw new Error("No readable text");
  passages.forEach((p, sourceId) => { p.sourceId = sourceId; });
  return {
    language,
    passages,
    parts: [],
    names: ["Narrator"],
    assignments: initialCast(language),
    clips: [],
    durations: [],
    index: 0,
  };
}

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
          : "failed with HTTP " +
            (Number.isInteger(failure?.status)
              ? failure.status
              : response.status);
    const advice = [401, 403].includes(response.status)
      ? "Check key access."
      : [402, 429].includes(response.status)
        ? "Check credits or rate limits."
        : "No speech was requested for this scene.";
    throw new Error("The script writer " + reason + ". " + advice);
  }
  if ([401, 403].includes(response.status))
    throw new Error("Check your Sarvam key and access, then try again.");
  if ([429, 402].includes(response.status))
    throw new Error(
      "Check your Sarvam credits or wait a moment and try again.",
    );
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
        Number.isFinite(element.duration) && element.duration > 0
          ? element.duration
          : Math.max(1, text.length / 12),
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

async function adaptScene(
  book: Narration,
  start: number,
  directed: Part[],
  frame: PerformanceFrame,
  key: string,
  signal: AbortSignal,
) {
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
    // Keep headings, simultaneous speech and unresolved quotes in their own voices.
    if (
      source.heading ||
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
    const cut = slot.whole
      ? pieces(slot.text).map((text) => ({ ...slot, text }))
      : [slot];
    if (slot.fixed || cut.length === 1) return cut;
    const near = [...slots.filter((s) => s.fixed), ...cut];
    return stageCast(
      near,
      near.map(() => null),
    )
      .slice(-cut.length)
      .some((t) => t.speaker !== "Narrator")
      ? cut
      : [slot];
  });
  if (units.length > 60) units = slots;
  const cast = stageCast(units, spokenEdit(units, language));
  const context = parts
    .filter((p) => p.say !== "")
    .slice(-8)
    .map((p) => p.speaker + ": " + (p.say ?? p.text));
  const ahead = passages
    .slice(start + directed.length, start + directed.length + 4)
    .map((p) => p.source);
  // A discovery belongs to the first turn at or after its passage. Say so, or the writer may use it too soon.
  const turnAt = (at: number) => units.findIndex((u) => start + u.i >= at);
  const cited = [...parts, ...directed];
  const reveals = fresh.flatMap(note => quoted([note], passages, cited))
    .flatMap(({ at, ...note }) =>
      turnAt(at) < 0 ? [] : [{ ...note, from: turnAt(at) }],
    )
    .slice(0, 12);
  const memory = reveals.length ? { before: [], reveals } : undefined;
  const beats = plan.flatMap(({ from, turn, pace, play }) =>
    turnAt(from) < 0
      ? []
      : [
          {
            from: turnAt(from),
            ...(turn !== undefined &&
              turnAt(turn) >= 0 && { turn: turnAt(turn) }),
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
  const groups = arrange(
    units,
    cast,
    script,
    report?.joined ?? {},
    echoes,
    (from, to) =>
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
    if (!g.draft && report?.rejected[g.units[0]])
      rejected[i] = report.rejected[g.units[0]];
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
    if (turn.text !== (selected ?? own[i]).text && report)
      (report.polished ??= []).push(i);
    const adapted = !!selected || turn.text !== own[i].text;
    return [{ ...group, speaker: turn.speaker, text: turn.text, adapted }];
  });
  const rows = stageRows(scene, directed, units, spoken, echoes);
  if (report) {
    report.rejected = rejected;
    report.expected = groups.length;
    report.accepted = checked.filter(Boolean).length;
    report.localEdits = fallback.filter(
      (turn, i) => turn && !checked[i],
    ).length;
    if (report.accepted < groups.length) report.issue ??= "quality_checks";
    else if (report.issue === "invalid_lines") report.issue = null;
    rows[0].part = { ...rows[0].part, writerReport: report };
    if (report.issue) console.warn("VoiceShelf script check", report);
  }
  return rows;
}

// Each step makes at most one HTTP request. Callers save before advancing.
export async function prepareStep(
  book: Narration,
  key: string,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  const { language, passages, clips, parts, names } = book;
  const start = clips.length;
  if (!parts[start]) {
    const registry =
      book.registry ?? names.slice(1).map((name) => ({ name, aliases: [] }));
    const scene = sceneRequest(passages, parts, registry);
    const { known, context, lines, dialogue, ahead } = scene;
    let pending = book.preparation;
    const past = book.stage
      ? sceneHistory(book, registry, [...context, ...lines].join(" "), start,
          pending?.start === start ? pending.historyIds : undefined)
      : [];
    if (!pending || pending.start !== start) {
      const result = await request(
        { key, language, known, context, lines, dialogue, ahead,
          story: book.stage ? sharedStory(book,start,registry,past) : undefined },
        signal,
      );
      const analysis = await result.json();
      const { output, registry: updated } = resolveScene(
        scene,
        analysis,
        registry,
      );
      const directed = direct([...parts, ...output], passages, start).slice(
        start,
      );
      const genre = sceneGenre(
        passages.slice(start, start + output.length),
        output,
        analysis.genres,
      );
      if (!directed.length) throw new Error("No passages were prepared.");
      directed[0] = { ...directed[0], genre };
      pending = { start, directed, updated, historyIds: past.map(n => n.id) };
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
        sharedStory(book,start,updated,past,directed),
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
    const frame = acted
      ? performanceFrame(book, start, updated, directed, past, { memory, plan })
      : undefined;
    const rows = frame
      ? await adaptScene(book, start, directed, frame, key, signal)
      : undefined;
    if (rows && frame) {
      directStage(rows, frame.plan, start, frame.prior?.direction ? frame.prior : undefined);
    }
    const sceneParts = rows?.map((row) => row.part) ?? directed;
    if (sceneParts.length) {
      const scene = rows ? recordScene(start,passages,plan,rows)
        : { version: 1 as const, first:start, end, plan:[] };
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
      const source = (p: Passage, i: number) =>
        p.sourceId === undefined && p.source ? { ...p, sourceId:i } : p;
      book.passages = [
        ...passages.slice(0, start),
        ...rows.map((row) => source(row.passage,start+row.from)),
        ...passages.slice(end).map((p,i) => source(p,end+i)),
      ];
      if (memory && memory.read === end)
        book.memory = {
          notes: moveNotes(memory.notes, rows, start),
          read: start + rows.length,
        };
    }
    for (const part of sceneParts) {
      if (!names.includes(part.speaker)) names.push(part.speaker);
      if (part.partner && !names.includes(part.partner))
        names.push(part.partner);
      parts.push(part);
    }
  }
}

export async function prepareScene(
  book: Narration,
  key: string,
  signal: AbortSignal,
) {
  while (!book.parts[book.clips.length]) await prepareStep(book, key, signal);
}

export async function nextClip(
  book: Narration,
  key: string,
  signal: AbortSignal,
  onSpeaking?: () => void,
) {
  const start = book.clips.length;
  while (book.clips.length === start)
    await nextStep(book, key, signal, onSpeaking);
}

// One persistable result per request, including each voice of a shared line.
export async function nextStep(
  book: Narration,
  key: string,
  signal: AbortSignal,
  onSpeaking?: () => void,
) {
  if (!book.parts[book.clips.length]) return prepareStep(book, key, signal);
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
  const manner = delivery(parts, passages, start);
  const clues = parts.slice(start).filter((p) => p.speaker === speaker);
  const voiceHint = clues.find(
    (p) => p.voiceHint && p.voiceHint !== "unknown",
  )?.voiceHint;
  const age = clues.find((p) => p.age && p.age !== "unknown")?.age;
  const tone = clues.find((p) => p.tone && p.tone !== "neutral")?.tone;
  const voice = assignVoice(
    book.assignments,
    language,
    speaker,
    voiceHint,
    parts,
    { age, tone },
  );
  const partner = parts[start].partner;
  if (partner && !parts[start].partnerClip) {
    const profile = book.registry?.find((p) => p.name === partner);
    const other = assignVoice(
      book.assignments,
      language,
      partner,
      profile?.voiceHint,
      parts,
      { age: profile?.age, tone: profile?.tone },
    );
    const partnerClip = await renderVoice(
      language,
      key,
      other,
      text,
      signal,
      manner,
    );
    signal.throwIfAborted();
    parts[start] = { ...parts[start], partnerClip };
    return;
  }
  const clip = await renderVoice(language, key, voice, text, signal, manner);
  signal.throwIfAborted();
  let duration = await measure(clip, text);
  const second = parts[start].partnerClip;
  if (second) duration = Math.max(duration, await measure(second, text));
  signal.throwIfAborted();
  book.durations.push(duration);
  clips.push(clip);
}

export async function renderVoice(
  language: Language,
  key: string,
  voice: Assignment["voice"],
  text: string,
  signal: AbortSignal,
  manner?: ReturnType<typeof delivery>,
) {
  // A comma before the closing quote belongs to the tag. Left in, the voice sounds as if it was cut off.
  const words = text
    .replace(/^["'\u201c\u2018]/, "")
    .replace(/["'\u201d\u2019]$/, "")
    .replace(/,$/, ".");
  const response = await request(
    { language, key, voice, text: words, ...manner },
    signal,
  );
  return response.blob();
}
