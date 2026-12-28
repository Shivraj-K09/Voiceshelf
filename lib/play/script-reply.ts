import type { SarvamAI } from "sarvamai";

type Source = { speaker: string; fixed: boolean };
type Line = { speaker: string; text: string };
export type WriterReport = {
  finish: string;
  issue: string | null;
  tokens: {
    input: number | null;
    output: number | null;
    reasoning: number | null;
  };
  // contentLength stays trimmed for comparison with earlier saved reports.
  contentLength: number;
  rawLength: number;
  whitespace: number;
  leadingWhitespace: number;
  trailingWhitespace: number;
  received: number;
  invalidIds: number;
  expected: number;
  rejected: Record<number, string>;
  recovered?: Record<number, number>;
  polished?: number[];
  /** Lines spoken inside an earlier turn, and short interruptions the writer added. */
  joined?: Record<number, number>;
  echoes?: { after: number; speaker: string; text: string }[];
  accepted: number;
  /** Long lines the writer only copied from the book. */
  copied?: number;
  localEdits: number;
};

function object(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

// Recover only fully closed, explicitly numbered records in a truncated story.
// Never guess the last words, infer an index, or parse braces inside a string.
function completePrefix(content: string) {
  const header = /^\{\s*"turns"\s*:\s*\[/.exec(content);
  if (!header) return;
  const turns: unknown[] = [];
  const item = /\s*(\{(?:[^"{}]|"(?:[^"\\]|\\.)*")*\})\s*(?:,|\]|$)/y;
  item.lastIndex = header[0].length;
  for (let match; (match = item.exec(content));) {
    try {
      turns.push(JSON.parse(match[1]));
    } catch {
      break;
    }
    if (!match[0].endsWith(",")) break;
  }
  return turns.length ? { turns } : undefined;
}

/** Closes an answer that stopped halfway, after its last complete value. Half a value is never used. */
export function closeJson(content: string): unknown {
  const start = content.indexOf("{");
  if (start < 0) return undefined;
  const text = content.slice(start).trim();
  const open: string[] = [];
  const closed = () => [...open].reverse().join("");
  let quoted = false;
  let safe = "";
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted && c === "\\") i++;
    else if (c === '"') quoted = !quoted;
    else if (quoted) continue;
    else if (c === "{") open.push("}");
    else if (c === "[") open.push("]");
    else if (c === ",") safe = text.slice(0, i) + closed();
    else if (c === "}" || c === "]") {
      open.pop();
      safe = text.slice(0, i + 1) + closed();
    }
  }
  for (const attempt of [text + closed(), safe]) {
    try {
      return JSON.parse(attempt);
    } catch {}
  }
}

/** The writer fills in one line for each number. An empty line was joined to the one before it. */
function numbered(lines: Record<string, unknown>, echoes: unknown, source: Source[]) {
  const turns: Record<string, unknown>[] = [];
  // A place looks like "4 Ana".
  const said = new Map(Object.entries(lines).map(([place, text]) => [parseInt(place, 10), text]));
  source.forEach(({ speaker }, id) => {
    const text = said.get(id);
    const last = turns.at(-1);
    if (typeof text === "string" && text.trim()) turns.push({ id, to: id, speaker, text });
    else if (text === "" && last?.speaker === speaker && last.to === id - 1) last.to = id;
  });
  for (const echo of Array.isArray(echoes) ? echoes : [])
    if (object(echo) && turns.some((t) => t.id === echo.after))
      turns.push({ id: echo.after, to: echo.after, speaker: echo.speaker, text: echo.text });
  return { turns };
}

export function parsePlay(source: Source[], choice?: SarvamAI.Choice, usage?: SarvamAI.CompletionUsage) {
  const raw = choice?.message?.content ?? "";
  const content = raw.trim();
  const leadingWhitespace = raw.length - raw.trimStart().length;
  const script: (Line | null)[] = source.map(() => null);
  const report: WriterReport = {
    finish: choice?.finish_reason ?? "unknown",
    issue: null,
    tokens: {
      input: usage?.prompt_tokens ?? null,
      output: usage?.completion_tokens ?? null,
      reasoning: usage?.completion_tokens_details?.reasoning_tokens ?? null,
    },
    rawLength: raw.length,
    contentLength: content.length,
    whitespace: raw.length - raw.replace(/\s/g, "").length,
    leadingWhitespace,
    trailingWhitespace: raw.length - content.length - leadingWhitespace,
    received: 0,
    invalidIds: 0,
    expected: source.length,
    rejected: {},
    accepted: 0,
    localEdits: 0,
  };
  const fail = (issue: string, skip = false) => ({
    script: null,
    report: { ...report, issue },
    skip,
  });
  if (!choice) return fail("missing_choice");
  if (choice.finish_reason === "content_filter" || choice.message?.refusal) return fail("refused", true);
  if (!content) return fail(raw.length ? "whitespace_only" : "empty_content");
  const json = content.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    report.issue = "invalid_json";
    const closed = closeJson(json);
    data = completePrefix(json) ?? (object(closed) && object(closed.lines) ? closed : undefined);
    if (!data) return fail("invalid_json");
  }
  if (!object(data)) return fail("invalid_root");
  if (object(data.lines)) data = numbered(data.lines, data.echoes, source);
  if (!object(data) || !Array.isArray(data.turns)) return fail("invalid_turns");
  report.received = data.turns.length;
  const turns = new Map<number, Record<string, unknown>>();
  const echoes: NonNullable<WriterReport["echoes"]> = [];
  const known = new Set(source.map((t) => t.speaker));
  for (const turn of data.turns) {
    if (
      !object(turn) ||
      typeof turn.id !== "number" ||
      !Number.isInteger(turn.id) ||
      turn.id < 0 ||
      turn.id >= source.length
    ) {
      report.invalidIds++;
      report.issue ??= "unexpected_index";
      continue;
    }
    // The same line again from someone else is that person breaking in.
    const first = turns.get(turn.id);
    if (
      first &&
      first.speaker === source[turn.id].speaker &&
      turn.speaker !== first.speaker &&
      typeof turn.speaker === "string" &&
      known.has(turn.speaker) &&
      typeof turn.text === "string" &&
      turn.text.trim().length <= 40
    ) {
      echoes.push({
        after: typeof first.to === "number" ? Math.max(turn.id, first.to) : turn.id,
        speaker: turn.speaker,
        text: turn.text.trim(),
      });
      continue;
    }
    // Never silently choose between two versions of the same turn.
    if (turns.has(turn.id)) report.rejected[turn.id] = "duplicate_id";
    else turns.set(turn.id, turn);
  }
  source.forEach(({ speaker, fixed }, i) => {
    if (report.rejected[i]) return;
    const t = turns.get(i);
    if (!t) report.rejected[i] = "missing_turn";
    else if (typeof t.speaker !== "string" || !known.has(t.speaker)) report.rejected[i] = "unknown_actor";
    else if (fixed && t.speaker !== speaker) report.rejected[i] = "wrong_actor";
    else if (typeof t.text !== "string" || !t.text.trim()) report.rejected[i] = "missing_text";
    else if (t.text.length > 800) report.rejected[i] = "oversized_text";
    else {
      script[i] = { speaker: t.speaker, text: t.text.trim() };
      report.accepted++;
    }
  });
  // One turn can cover the next lines too. Stop at a line that has its own turn or another actor.
  const joined: Record<number, number> = {};
  script.forEach((line, i) => {
    const to = turns.get(i)?.to;
    if (!line || typeof to !== "number") return;
    for (let j = i + 1; j <= to && j < source.length && !turns.has(j) && source[j].speaker === source[i].speaker; j++) {
      joined[j] = i;
      delete report.rejected[j];
    }
  });
  if (Object.keys(joined).length) report.joined = joined;
  if (echoes.length) report.echoes = echoes;
  if (report.accepted + Object.keys(joined).length !== source.length) report.issue ??= "invalid_lines";
  if (report.finish !== "stop") report.issue ??= "unexpected_finish";
  return { script, report, skip: false };
}
