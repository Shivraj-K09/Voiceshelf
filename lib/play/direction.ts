import type { Beat } from "./plan-and-turns";
import type { Reading } from "./speakers";

type Action = Beat["play"][number]["action"];
// Keep intentions separate from text. No acting instructions go into speech.
export const inflections = [
  "curious",
  "confident",
  "challenging",
  "threatening",
  "pleading",
  "incredulous",
  "angry",
  "frightened",
] as const;
export type Inflection = (typeof inflections)[number];
/** How a feeling changes a voice: speed, volume, expression, and a small lift in pitch. */
export type Feeling = { pace: number; loudness: number; temperature: number; pitch: number };
const feel = (pace: number, loudness: number, temperature: number, pitch: number): Feeling => ({
  pace,
  loudness,
  temperature,
  pitch,
});

// Joy and fear are quick and high. Anger is quick and strong. Sadness is slow, soft and low. The steps are small, so
// it still sounds like the same person.
export const feelings: Record<Reading, Feeling> = {
  natural: feel(1, 1, 0.78, 0),
  warm: feel(0.97, 0.98, 0.8, 0.01),
  delighted: feel(1.06, 1.04, 0.88, 0.04),
  uncertain: feel(0.96, 0.98, 0.82, 0.015),
  tense: feel(1.02, 1, 0.8, 0),
  urgent: feel(1.1, 1.08, 0.85, 0.04),
  hurt: feel(0.9, 0.92, 0.82, -0.03),
  hushed: feel(0.95, 0.85, 0.78, -0.01),
  frustrated: feel(1.07, 1.07, 0.85, 0.01),
};
export const performance: Record<Inflection, Feeling & { reading: Reading }> = {
  curious: { reading: "natural", ...feel(1.02, 1, 0.82, 0.02) },
  confident: { reading: "natural", ...feel(0.98, 1.03, 0.76, -0.01) },
  challenging: { reading: "tense", ...feel(1.04, 1.05, 0.82, 0) },
  threatening: { reading: "tense", ...feel(0.88, 0.95, 0.76, -0.05) },
  pleading: { reading: "hurt", ...feel(0.94, 0.96, 0.87, 0.03) },
  incredulous: { reading: "uncertain", ...feel(0.95, 1.03, 0.88, 0.03) },
  angry: { reading: "frustrated", ...feel(1.08, 1.1, 0.86, -0.01) },
  frightened: { reading: "tense", ...feel(1.08, 0.95, 0.87, 0.04) },
};
export function interpret(value: Reading | Inflection): { reading: Reading; intent?: Inflection } {
  if (Object.hasOwn(performance, value)) {
    const intent = value as Inflection;
    return { reading: performance[intent].reading, intent };
  }
  return { reading: value as Reading };
}

export type Direction = {
  intent?: Inflection;
  emphasis?: boolean;
  action?: Action;
  softenedReply?: boolean;
  pace: Beat["pace"];
  pause: number;
  reaction?: "interrupt" | "answer" | "discover" | "silence" | "continue";
};
type Line = {
  intent?: Inflection;
  speaker: string;
  text: string;
  say?: string;
  reading?: Reading;
  direction?: Direction;
};
type Row = {
  from: number;
  passage: { source: string; heading?: boolean };
  part: Line;
};
const spoken = (line: Line) => line.say ?? line.text;
const question = /[?？]/;
const cut = /[—–-]["'”’]?$/u;
const silence =
  /\b(?:the only sound|silence fell|fell silent|went quiet|held (?:his|her|their) breath|not a sound|no one spoke|stillness)\b|सन्नाटा|खामोशी|నిశ్శబ్ద/iu;
const alarm =
  /^(?:run|duck|jump|get down|get out|watch out|hurry|look out|help|stop|भागो|बचो|जल्दी|भागिए|పరిగెత్తు|పారిపో|త్వరగా)(?:[!,।]|\s.{0,38}!)/iu;
const greeting = /^(?:hello|hi|good morning|good evening|नमस्ते|నమస్కారం)(?:[,.!।]|$)/iu;
const subdued =
  /\b(?:in a low voice|in a whisper|under (?:his|her|their) breath|voice,? low|in hushed tones)\b|फुसफुसा|గుసగుస/iu;
const joy = /^(?:we did it|we won|hooray|you made it|हम जीत गए|हम जीत गये|గెలిచాం)[!।]/iu;
const soft = (mood?: Reading): Reading => {
  if (mood === "delighted") return "warm";
  if (mood === "urgent" || mood === "frustrated") return "tense";
  return mood ?? "natural";
};

function actor(line: Line, action: Action | undefined, pace: Beat["pace"], prior?: Line): Reading {
  const text = spoken(line).replace(/^["'“‘]/u, "");
  const hint = line.reading ?? "natural";
  if (hint === "hushed") return hint;
  // Use the same cue for the actor and for the narrator looking ahead.
  // Older scenes without a cue keep their existing delivery.
  if (line.intent) return performance[line.intent].reading;
  if (joy.test(text)) return "delighted";
  if (alarm.test(text) || (action === "warn" && pace === "quick" && text.includes("!"))) return "urgent";
  // A beat can span a joke, a greeting and a warning. A plan is a
  // motivation, not an instruction to shout or laugh through every line.
  if (greeting.test(text) && !text.includes("!")) return "warm";
  if (action === "tease" && question.test(text) && !text.includes("!")) return "uncertain";
  if (hint === "urgent" && !/[!—]/.test(text) && (action === "comfort" || prior?.direction?.reaction === "silence"))
    return "natural";
  if (hint !== "natural") return hint;
  const response = prior && prior.speaker !== line.speaker ? prior.reading : undefined;
  switch (action) {
    case "comfort":
    case "welcome":
    case "persuade":
      return "warm";
    case "tease":
      return text.includes("!") ? "delighted" : "warm";
    case "hide":
    case "threaten":
      return "tense";
    case "press":
      return pace === "quick" ? "frustrated" : "tense";
    case "warn":
      return "tense";
    case "plead":
      return pace === "quick" ? "urgent" : "hurt";
    case "discover":
      return question.test(text) ? "uncertain" : "tense";
    case "confess":
      return pace === "slow" ? "hurt" : "tense";
    case "refuse":
      return text.includes("!") ? "frustrated" : "tense";
  }
  if (cut.test(text)) return "tense";
  if (question.test(text) && action === "ask" && response !== "urgent" && response !== "hushed") return "uncertain";
  if (response === "urgent" || response === "frustrated") return "tense";
  if (response === "hushed" && !prior?.direction?.softenedReply && !text.includes("!")) return "hushed";
  if (response === "delighted" && !question.test(text)) return "warm";
  if (question.test(text) && (response === "tense" || response === "hurt" || /^(?:what|why|क्या|ఏంటి)[?？]/iu.test(text)))
    return "uncertain";
  return hint;
}

type Cue = {
  line: Line;
  prior: Line;
  reading: Reading;
  intent?: Inflection;
  action?: Action;
  pace: Beat["pace"];
};
const outburst = (mood?: Reading) => mood === "urgent" || mood === "frustrated";
const by = (pace: Beat["pace"], quick: number, steady: number, slow: number) => ({ quick, steady, slow })[pace];

/**
 * The silence before a line, in milliseconds, the way people really answer. About 200 is a normal reply. From 600 the
 * listener hears "I don't want to say that", so it is kept for hiding, refusing and hurt. Anger answers at once.
 */
function pauseBefore({ line, prior, reading, intent, action, pace }: Cue) {
  const narrated = line.speaker === "Narrator",
    described = prior.speaker === "Narrator";
  if (narrated && described) return by(pace, 500, 600, 750);
  if (prior.speaker === line.speaker) return by(pace, 180, 350, 500);
  if (narrated) return by(pace, 420, 480, 650);
  if (described) return outburst(reading) ? 200 : by(pace, 380, 500, 700);

  if (outburst(reading)) return outburst(prior.reading) ? 40 : 80;
  // Someone shouted. A kind or hurt answer needs a moment first.
  if (outburst(prior.reading) && (reading === "warm" || reading === "hurt" || reading === "hushed")) return 650;
  if (intent === "threatening") return 600;
  if (action === "hide" || action === "confess" || reading === "hurt") return by(pace, 300, 650, 800);
  if (action === "refuse") return by(pace, 120, 600, 700);
  if (reading === "uncertain") return by(pace, 200, 450, 600);
  // A long speech takes a moment to land. A word or two comes back fast.
  const heard = spoken(prior).length > 120 ? 80 : 0;
  const short = spoken(line).split(" ").length <= 3 ? 40 : 0;
  return by(pace, 90, 220, 420) + heard - short;
}

// Work on the final audible rows. Their original offsets still refer to the
// planner's book passages even when a speech has split or acquired an echo.
export function directStage(rows: Row[], plan: Beat[], start: number, previous?: Line) {
  const audible = rows.filter((r) => r.part.say !== "");
  const beats = audible.map((r) => plan.findLast((b) => b.from <= start + r.from));
  let prior = previous;
  let lastActor = previous?.speaker === "Narrator" ? undefined : previous;
  for (const [i, row] of audible.entries()) {
    const line = row.part;
    if (row.passage.heading) {
      prior = lastActor = undefined;
      continue;
    }
    const beat = beats[i];
    const changedBeat = !!i && beat !== beats[i - 1];
    let pace = beat?.pace ?? "steady";
    const action = beat?.play.find((p) => p.who === line.speaker)?.action;
    const turning =
      beat?.turn !== undefined && start + row.from >= beat.turn && (!i || start + audible[i - 1].from < beat.turn);
    const narrator = line.speaker === "Narrator";
    const text = spoken(line);
    const quiet = narrator && silence.test(text);
    const afterSilence = prior?.direction?.reaction === "silence";
    if (quiet || (afterSilence && !text.includes("!"))) pace = "slow";
    const interrupted = prior && cut.test(spoken(prior)) && prior.speaker !== line.speaker;
    const echo = row.passage.source === "" && !narrator;
    const change = !!prior && prior.speaker !== line.speaker;
    let reading: Reading;
    let intent: Inflection | undefined;
    if (narrator) {
      const next = audible[i + 1];
      const incoming =
        next && !next.passage.heading && next.part.speaker !== "Narrator" && beats[i + 1] === beat
          ? actor(next.part, beat?.play.find((p) => p.who === next.part.speaker)?.action, pace)
          : undefined;
      const explicit = line.reading && line.reading !== "natural" ? line.reading : undefined;
      const carry = lastActor && !turning && (!i || beat === beats[i - 1]) ? lastActor.reading : undefined;
      reading =
        quiet || subdued.test(text) ? "hushed" : soft(explicit ?? (carry && carry !== "natural" ? carry : incoming));
      if (
        reading === "natural" &&
        (turning || (beat?.pace === "quick" && beat.play.some((p) => p.action === "warn" || p.action === "threaten")))
      )
        reading = "tense";
      lastActor = undefined;
    } else {
      intent = line.intent;
      reading = actor(line, action, pace, changedBeat ? undefined : prior);
      const following = audible[i + 1];
      if (
        following?.part.speaker === "Narrator" &&
        !following.passage.heading &&
        subdued.test(spoken(following.part).split(/[.!?।]/)[0])
      )
        reading = "hushed";
      if (echo && prior?.reading === "hushed") reading = "hushed";
    }
    if (reading === "hushed") intent = undefined;
    const emphasis = !narrator && reading !== "hushed" && /[!！]/u.test(text);
    if (intent === "threatening" || intent === "pleading") pace = "slow";
    if (reading === "urgent") pace = "quick";
    if (reading === "hushed") pace = "slow";
    let pause = prior ? pauseBefore({ line, prior, reading, intent, action, pace }) : 0;
    let reaction: Direction["reaction"];
    if (interrupted || echo) {
      reaction = "interrupt";
      pause = interrupted ? 0 : 60;
    } else if (afterSilence) {
      pause = pace === "quick" ? 500 : 1100;
    } else if (turning || (action === "discover" && change)) {
      reaction = "discover";
      pause = pace === "quick" || reading === "urgent" ? 250 : 850;
    } else if (prior && pause >= 600 && (prior.direction?.pause ?? 0) >= 600) {
      // Pauses have to be earned. Two long ones in a row, and neither means anything.
      pause = 380;
    }
    if (!reaction && prior) {
      if (!change) reaction = "continue";
      else if (!narrator && question.test(spoken(prior))) reaction = "answer";
    }
    if (quiet) reaction = "silence";
    const softenedReply = reading === "hushed" && !narrator && line.reading !== "hushed" && prior?.reading === "hushed";
    row.part = {
      ...line,
      reading,
      direction: { action, pace, reaction, pause, softenedReply, intent, emphasis },
    };
    prior = row.part;
    if (!narrator) lastActor = prior;
  }
}
