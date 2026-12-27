import type { Beat } from "./play";
import type { Reading } from "./scene";

type Action = Beat["play"][number]["action"];
// Keep intentions separate from text. No acting instructions go into speech.
export const inflections = ["curious","confident","challenging","threatening","pleading","incredulous","angry","frightened"] as const;
export type Inflection = typeof inflections[number];
type Performance = { reading: Reading; pause: number; pace: number; loudness: number; temperature: number };
export const performance: Record<Inflection,Performance> = {
  curious:     { reading:"natural",    pause:150, pace:1.01, loudness:1,    temperature:0.68 },
  confident:   { reading:"natural",    pause:100, pace:0.99, loudness:1.04, temperature:0.63 },
  challenging: { reading:"tense",      pause:125, pace:1.03, loudness:1.06, temperature:0.72 },
  threatening: { reading:"tense",      pause:300, pace:0.92, loudness:0.96, temperature:0.61 },
  pleading:    { reading:"hurt",       pause:245, pace:0.96, loudness:0.97, temperature:0.75 },
  incredulous: { reading:"uncertain",  pause:315, pace:0.97, loudness:1.04, temperature:0.76 },
  angry:       { reading:"frustrated", pause:75,  pace:1.06, loudness:1.09, temperature:0.74 },
  frightened:  { reading:"tense",      pause:115, pace:1.05, loudness:0.98, temperature:0.75 },
};
export function interpret(value: Reading | Inflection): {reading: Reading; intent?: Inflection} {
  if (Object.hasOwn(performance,value)) {
    const intent = value as Inflection;
    return {reading:performance[intent].reading,intent};
  }
  return {reading:value as Reading};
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
const greeting =
  /^(?:hello|hi|good morning|good evening|नमस्ते|నమస్కారం)(?:[,.!।]|$)/iu;
const subdued =
  /\b(?:in a low voice|in a whisper|under (?:his|her|their) breath|voice,? low|in hushed tones)\b|फुसफुसा|గుసగుస/iu;
const joy =
  /^(?:we did it|we won|hooray|you made it|हम जीत गए|हम जीत गये|గెలిచాం)[!।]/iu;
const soft = (mood?: Reading): Reading => {
  if (mood === "delighted") return "warm";
  if (mood === "urgent" || mood === "frustrated") return "tense";
  return mood ?? "natural";
};

function actor(
  line: Line,
  action: Action | undefined,
  pace: Beat["pace"],
  prior?: Line,
): Reading {
  const text = spoken(line).replace(/^["'“‘]/u, "");
  const hint = line.reading ?? "natural";
  if (hint === "hushed") return hint;
  // Use the same cue for the actor and for the narrator looking ahead.
  // Older scenes without a cue keep their existing delivery.
  if (line.intent) return performance[line.intent].reading;
  if (joy.test(text)) return "delighted";
  if (
    alarm.test(text) ||
    (action === "warn" && pace === "quick" && text.includes("!"))
  )
    return "urgent";
  // A beat can span a joke, a greeting and a warning. A plan is a
  // motivation, not an instruction to shout or laugh through every line.
  if (greeting.test(text) && !text.includes("!")) return "warm";
  if (action === "tease" && question.test(text) && !text.includes("!"))
    return "uncertain";
  if (
    hint === "urgent" &&
    !/[!—]/.test(text) &&
    (action === "comfort" || prior?.direction?.reaction === "silence")
  )
    return "natural";
  if (hint !== "natural") return hint;
  const response =
    prior && prior.speaker !== line.speaker ? prior.reading : undefined;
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
  if (
    question.test(text) &&
    action === "ask" &&
    response !== "urgent" &&
    response !== "hushed"
  )
    return "uncertain";
  if (response === "urgent" || response === "frustrated") return "tense";
  if (
    response === "hushed" &&
    !prior?.direction?.softenedReply &&
    !text.includes("!")
  )
    return "hushed";
  if (response === "delighted" && !question.test(text)) return "warm";
  if (
    question.test(text) &&
    (response === "tense" ||
      response === "hurt" ||
      /^(?:what|why|क्या|ఏంటి)[?？]/iu.test(text))
  )
    return "uncertain";
  return hint;
}

// Work on the final audible rows. Their original offsets still refer to the
// planner's book passages even when a speech has split or acquired an echo.
export function directStage(
  rows: Row[],
  plan: Beat[],
  start: number,
  previous?: Line,
) {
  const audible = rows.filter((r) => r.part.say !== "");
  const beats = audible.map((r) =>
    plan.findLast((b) => b.from <= start + r.from),
  );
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
      beat?.turn !== undefined &&
      start + row.from >= beat.turn &&
      (!i || start + audible[i - 1].from < beat.turn);
    const narrator = line.speaker === "Narrator";
    const text = spoken(line);
    const quiet = narrator && silence.test(text);
    const afterSilence = prior?.direction?.reaction === "silence";
    if (quiet || (afterSilence && !text.includes("!"))) pace = "slow";
    const interrupted =
      prior && cut.test(spoken(prior)) && prior.speaker !== line.speaker;
    const echo = row.passage.source === "";
    const change = !!prior && prior.speaker !== line.speaker;
    let reading: Reading;
    let intent: Inflection | undefined;
    if (narrator) {
      const next = audible[i + 1];
      const incoming =
        next &&
        !next.passage.heading &&
        next.part.speaker !== "Narrator" &&
        beats[i + 1] === beat
          ? actor(
              next.part,
              beat?.play.find((p) => p.who === next.part.speaker)?.action,
              pace,
            )
          : undefined;
      const explicit =
        line.reading && line.reading !== "natural" ? line.reading : undefined;
      const carry =
        lastActor && !turning && (!i || beat === beats[i - 1])
          ? lastActor.reading
          : undefined;
      reading =
        quiet || subdued.test(text)
          ? "hushed"
          : soft(explicit ?? (carry && carry !== "natural" ? carry : incoming));
      if (
        reading === "natural" &&
        (turning ||
          (beat?.pace === "quick" &&
            beat.play.some(
              (p) => p.action === "warn" || p.action === "threaten",
            )))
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
    let pause = pace === "quick" ? 85 : pace === "slow" ? 320 : 155;
    let reaction: Direction["reaction"];
    if (interrupted || echo) {
      reaction = "interrupt";
      pause = interrupted ? 0 : 45;
    } else if (quiet) {
      pause = 390;
    } else if (afterSilence) {
      pause = pace === "quick" ? 350 : 680;
    } else if (turning || (action === "discover" && change)) {
      reaction = "discover";
      pause = pace === "quick" || reading === "urgent" ? 95 : 420;
    } else if (intent) {
      pause = performance[intent].pause;
      if (change && prior && question.test(spoken(prior))) reaction = "answer";
    } else if (reading === "urgent" || prior?.reading === "urgent") {
      pause = 65;
    } else if (
      reading === "hurt" ||
      reading === "uncertain" ||
      prior?.reading === "hurt"
    ) {
      pause = pace === "quick" ? 125 : reading === "uncertain" ? 260 : 385;
    } else if (!narrator && change && prior && question.test(spoken(prior))) {
      reaction = "answer";
      pause = pace === "slow" ? 285 : pace === "quick" ? 65 : 110;
    } else if (prior && !change) {
      reaction = "continue";
      pause = pace === "slow" ? 190 : 95;
    } else if (narrator || prior?.speaker === "Narrator") {
      pause = pace === "slow" ? 340 : pace === "quick" ? 105 : 195;
    }
    if (quiet) reaction = "silence";
    const softenedReply =
      reading === "hushed" &&
      !narrator &&
      line.reading !== "hushed" &&
      prior?.reading === "hushed";
    row.part = {
      ...line,
      reading,
      direction: { action, pace, reaction, pause, softenedReply, intent, emphasis },
    };
    prior = row.part;
    if (!narrator) lastActor = prior;
  }
}
