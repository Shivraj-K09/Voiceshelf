/**
 * The voice runs over full stops: it waits about 0.2 seconds where a person takes half a second, so a line sounds like
 * one breath. This finds the quiet moment that belongs to each mark and makes it longer. The words are not touched.
 */
type Mark = { at: number; wait: number };
type Gap = { from: number; to: number };

/** Where the marks are, as a share of the letters, and how many seconds each should take. */
function marksIn(text: string) {
  const letters = (s: string) => s.match(/[\p{L}\p{M}\p{N}]/gu)?.length ?? 0;
  const all = letters(text) || 1;
  return [...text.matchAll(/([.!?\u0964]+|[,;:])["”’)]*\s+(?=\S)/gu)].map((m): Mark => ({
    at: letters(text.slice(0, m.index)) / all,
    wait: /[,;:]/.test(m[1]) ? 0.3 : 0.6,
  }));
}

/** Quiet moments of at least 0.1 seconds, in samples. Shorter ones can be inside a word. */
function gapsIn(sound: Float32Array, rate: number) {
  const step = Math.round(rate / 100);
  const loud = Array.from({ length: Math.floor(sound.length / step) }, (_, i) => {
    let sum = 0;
    for (let j = i * step; j < (i + 1) * step; j++) sum += sound[j] ** 2;
    return Math.sqrt(sum / step);
  });
  const quiet = ([...loud].sort((a, b) => a - b)[Math.floor(loud.length * 0.9)] ?? 0) * 0.06;
  const first = loud.findIndex((l) => l > quiet);
  const last = loud.findLastIndex((l) => l > quiet);
  const gaps: Gap[] = [];
  for (let i = first; i >= 0 && i < last; i++) {
    if (loud[i] > quiet) continue;
    let end = i;
    while (loud[end] <= quiet) end++;
    if (end - i >= 10) gaps.push({ from: i * step, to: end * step });
    i = end;
  }
  return { gaps, start: first * step, end: (last + 1) * step };
}

// Chosen by comparing with the real word times of 33 recorded lines.
const tuning = { length: 6, drift: 0.5, stop: 1.2, comma: 0.2 };

/**
 * Which gap belongs to which mark. Both keep their order. It goes from pause to pause and compares the speaking time
 * between them with the letters between them, so a slow start does not move everything after it.
 */
export function placePauses(text: string, sound: Float32Array, rate: number) {
  const marks = marksIn(text);
  const { gaps, start, end } = gapsIn(sound, rate);
  if (!marks.length || !gaps.length) return [];
  // Letters take time and pauses do not, so only the speaking time counts.
  let before = 0;
  const places = gaps.map((gap) => {
    const at = (gap.from - start - before) / rate;
    before += gap.to - gap.from;
    return at;
  });
  const speaking = (end - start - before) / rate;
  const { length, drift, stop, comma } = tuning;
  const isStop = (m: number) => marks[m].wait > 0.5;
  const stretch = (said: number, share: number) => {
    const meant = share * speaking;
    return ((said - meant) ** 2 / (0.12 * meant + 0.03)) * drift;
  };
  type Way = { cost: number; pairs: [number, number][] };
  // ways[m][g]: the best way in which mark m has gap g.
  const ways: Way[][] = [];
  const upTo = [0];
  for (let m = 0; m < marks.length; m++) upTo.push(upTo[m] + (isStop(m) ? stop : comma));
  const skipped = (from: number, to: number) => upTo[to] - upTo[from];
  let best: Way = { cost: stretch(speaking, 1) + skipped(0, marks.length), pairs: [] };
  for (let m = 0; m < marks.length; m++) {
    ways[m] = [];
    for (let g = 0; g < gaps.length; g++) {
      const worth = Math.min((gaps[g].to - gaps[g].from) / rate, 0.4) * length * (isStop(m) ? 1 : 0.5);
      let way: Way = { cost: stretch(places[g], marks[m].at) + skipped(0, m), pairs: [] };
      for (let pm = 0; pm < m; pm++)
        for (let pg = 0; pg < g; pg++) {
          const old = ways[pm][pg];
          const cost = old.cost + stretch(places[g] - places[pg], marks[m].at - marks[pm].at) + skipped(pm + 1, m);
          if (cost < way.cost) way = { cost, pairs: old.pairs };
        }
      ways[m][g] = { cost: way.cost - worth, pairs: [...way.pairs, [m, g]] };
      const cost = ways[m][g].cost + stretch(speaking - places[g], 1 - marks[m].at) + skipped(m + 1, marks.length);
      if (cost < best.cost) best = { cost, pairs: ways[m][g].pairs };
    }
  }
  return best.pairs.map(([m, g]) => {
    const gap = gaps[g];
    return { gap, mark: m, add: Math.round(marks[m].wait * rate) - (gap.to - gap.from) };
  });
}

/** The same sound with real pauses. Silence goes into the middle of each quiet moment. */
export function addPauses(text: string, sound: Float32Array, rate: number) {
  const pauses = placePauses(text, sound, rate).filter((p) => p.add > 0);
  const out = new Float32Array(sound.length + pauses.reduce((sum, p) => sum + p.add, 0));
  let from = 0;
  let to = 0;
  const fade = Math.round(rate / 200);
  for (const { gap, add } of pauses) {
    const middle = Math.round((gap.from + gap.to) / 2);
    out.set(sound.subarray(from, middle), to);
    to += middle - from;
    for (let i = 1; i <= fade; i++) out[to - i] *= i / fade;
    to += add;
    from = middle;
  }
  out.set(sound.subarray(from), to);
  return out;
}
