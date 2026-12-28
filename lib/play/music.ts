/*
 * Chooses the music of a scene, the way film composers do: it comes when the feeling changes, and most of the time there
 * is none. The planner says what a moment needs, and this file finds real pieces for it. Server only, the list is long.
 * All pieces are by Kevin MacLeod (incompetech.com), licensed under CC BY 4.0. The player shows his name.
 */
import list from "./music-list.json";

export type Piece = (typeof list)[number];
type Row = { from: number; to: number; feels: string[]; coming: boolean; instruments: string; why: string };
type Spoken = { speaker: string; say: string };
/** Music from line `from` to line `to` of a scene, counted from 0. */
export type Cue = { from: number; to: number; file: string; title: string };

export const feels =
  "Dark, Relaxed, Bright, Calming, Mysterious, Intense, Eerie, Unnerving, Somber, Mystical, Uplifting, Epic, Action, Suspenseful, Driving".split(
    ", ",
  );
const files = new Map(list.map((piece) => [piece.file, piece]));
export const isPiece = (file: string) => files.has(file);

const seconds = ({ say }: Spoken) => say.length / 13.5 + 0.45;
const total = (lines: Spoken[]) => lines.reduce((sum, line) => sum + seconds(line), 0);
const long = (lines: Spoken[], row: Row) => total(lines.slice(row.from, row.to + 1));
/** How much of the scene has music, from 0 to 1. */
export const share = (lines: Spoken[], rows: Row[]) =>
  rows.reduce((sum, row) => sum + long(lines, row), 0) / total(lines);

/** Reads the planner's answer: the place, and "from | to | feelings | coming or now | instruments | why". */
export function readPlan(answer: string, lines: Spoken[]) {
  const cells = answer.split("\n").map((row) => row.split("|").map((cell) => cell.trim()));
  // The planner writes "PLACE | India", or only "India". Both come before the first cue.
  const top = cells.find((row) => row[0] && !/\d/.test(row[0])) ?? [];
  const place = /^place$/i.test(top[0] ?? "") ? (top[1] ?? "") : (top[0] ?? "").replace(/^place\s*:\s*/i, "");
  const rows = cells.flatMap(([from, to, feeling, when, instruments, why]): Row[] => {
    // "7" or "from line 7".
    const [a, b] = [from, to].map((cell) => Number(/^\D*(\d+)\D*$/.exec(cell ?? "")?.[1] ?? NaN) - 1);
    const wanted = feels.filter((feel) => feeling?.toLowerCase().includes(feel.toLowerCase()));
    if (!Number.isInteger(a) || !Number.isInteger(b) || a < 0 || b < a || !lines[b] || !wanted.length) return [];
    // Keep the planner's order. The first feeling is the most important one.
    wanted.sort(
      (x, y) => feeling.toLowerCase().indexOf(x.toLowerCase()) - feeling.toLowerCase().indexOf(y.toLowerCase()),
    );
    return [
      {
        from: a,
        to: b,
        feels: wanted,
        coming: !/^now/i.test(when ?? ""),
        instruments: instruments ?? "",
        why: why ?? "",
      },
    ];
  });
  rows.sort((a, b) => a.from - b.from);
  return { place, rows };
}

/** Models love music and put it everywhere. More than half of a scene, or no silence between two pieces, is too much. */
export const tooMuch = (lines: Spoken[], rows: Row[]) =>
  share(lines, rows) > 0.5 || rows.some((row, i) => i > 0 && row.from <= rows[i - 1].to + 1);

/** Whatever is still too much goes. Music for a few seconds only disturbs, and nobody needs a minute of it. */
export function trimPlan(lines: Spoken[], rows: Row[]) {
  const kept: Row[] = [];
  for (const row of rows) {
    const cue = { ...row };
    while (cue.to > cue.from && long(lines, cue) > 50) cue.to--;
    if (long(lines, cue) >= 5 && (!kept.length || cue.from > kept.at(-1)!.to + 1)) kept.push(cue);
  }
  while (kept.length > 1 && share(lines, kept) > 0.55) {
    const shortest = kept.reduce((a, b) => (long(lines, a) < long(lines, b) ? a : b));
    kept.splice(kept.indexOf(shortest), 1);
  }
  return kept;
}

/** The pieces that come closest to what a moment needs, best first. */
export function findPieces(row: Row, used: Set<string>, count = 14): Piece[] {
  const tools = row.instruments.toLowerCase().match(/[a-z]{4,}/g) ?? [];
  const score = (piece: Piece) => {
    const has = piece.feel.split(",").map((feel) => feel.trim());
    const played = piece.instruments.toLowerCase();
    return (
      row.feels.reduce((sum, feel, i) => sum + (has.includes(feel) ? 4 - i : 0), 0) -
      has.filter((f) => !row.feels.includes(f) && /Humorous|Bouncy|Grooving|Action|Aggressive|Driving|Epic/.test(f))
        .length *
        3 +
      tools.filter((tool) => played.includes(tool.replace(/s$/, ""))).length +
      (row.coming ? (piece.bpm <= 85 ? 2 : -1) : piece.bpm >= 90 ? 1 : 0) +
      (played.split(",").length <= 5 ? 1 : 0)
    );
  };
  // "Ghost Processional (digitally processed)" is the same music as "Ghost Processional".
  const same = (title: string) => title.replace(/\s*(?:\(| - ).*$/, "").toLowerCase();
  const heard = new Set([...used].map(same));
  return list
    .filter((piece) => !heard.has(same(piece.title)))
    .map((piece) => ({ piece, points: score(piece) }))
    .sort((a, b) => b.points - a.points)
    .slice(0, count)
    .map(({ piece }) => piece);
}
