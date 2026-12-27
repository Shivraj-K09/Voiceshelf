import {
  performance as acting,
  inflections,
  type Inflection,
  type Direction,
} from "./direction";
import { profileConsensus, type Profile } from "./casting";

export type Person = Profile & {
  name: string;
  aliases: string[];
  sources?: string[];
};
type Passage = {
  page?: number;
  source: string;
  dialogue?: boolean;
  heading?: boolean;
};
export const readings = [
  "natural",
  "warm",
  "delighted",
  "uncertain",
  "tense",
  "urgent",
  "hurt",
  "hushed",
  "frustrated",
] as const;
export type Reading = (typeof readings)[number];
export const performanceReadings = [...readings, ...inflections] as const;
type PerformanceReading = (typeof performanceReadings)[number];
type Line = Profile & {
  intent?: Inflection;
  speaker: string;
  text: string;
  reading?: Reading;
};
type Scene = { cast: Person[]; lines: Line[] };

const clean = (s: string) =>
  s
    .normalize("NFKC")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/\s+/g, " ")
    .trim();
const key = (s: string) => clean(s).toLowerCase();
const placeholder =
  /^(?:the narrator|narr\w*|none|no one|nobody|somebody|some(?:one)?|unknown.*|unresolved|speaker.*|character.*|prose|he|she|they|it|i|you|both|all|everyone|voice|other)$/iu;
const valid = (s: string) =>
  /\p{L}/u.test(s) &&
  s.length <= 80 &&
  !placeholder.test(s) &&
  /^[\p{L}\p{M} .'-]+$/u.test(s) &&
  !/\band\b/i.test(s);
const role =
  /^(?:(?:the|a|an) )?(?:boy|girl|man|woman|child|mother|father|mum|mom|dad|papa|grandmother|grandfather|nana|granny|grandpa|grandma|captain|stranger|lady|sir)$/i;
const plausible = (s: string) =>
  valid(s) &&
  (role.test(s) ||
    /^(?:\p{Lu}[\p{L}.'-]*)(?: (?:\p{Lu}[\p{L}.'-]*|mother|father)){0,3}$/u.test(
      s,
    ) ||
    /[^\p{Script=Latin}\p{P} ]/u.test(s));
export const chapter =
  /^(?:chapter\s+\S+|\d+\.\s+\p{Lu}|(?:part|book)\s+[IVX\d]+|[*]{3})/iu;

/**
 * Everyone on the shelf at a passage, in the order the story met them, so places never move while people talk.
 * Someone leaves after a long silence or when a new chapter starts. The narrator is there only when nobody else is.
 */
export function shelfAt(
  names: string[],
  parts: { speaker: string; partner?: string; say?: string }[],
  passages: Passage[],
  index: number,
) {
  const present = new Set<string>();
  // Narration and silent continuations are not turns in the conversation.
  let turns = 0;
  for (let i = index; i >= 0 && turns < 24; i--) {
    const part = parts[i];
    if (
      part &&
      part.say !== "" &&
      (part.speaker !== "Narrator" || part.partner)
    ) {
      turns++;
      for (const name of [part.speaker, part.partner])
        if (name && name !== "Narrator") present.add(name);
    }
    if (
      passages[i].heading ||
      (part?.speaker === "Narrator" && chapter.test(passages[i].source))
    )
      break;
  }
  return present.size
    ? names.filter((name) => present.has(name))
    : ["Narrator"];
}

// A long book can have more people than one request holds. Keep whoever this scene names, then recent speakers,
// so a main character from chapter one is not forgotten after a hundred others.
function familiar(known: Person[], parts: Line[], text: string) {
  const cast = known.map(({ name, aliases }) => ({ name, aliases }));
  if (cast.length <= 100) return cast;
  const words = " " + key(text).replace(/[^\p{L}\p{M}'-]+/gu, " ") + " ";
  const last = new Map(parts.map((part, i) => [part.speaker, i + 1]));
  const named = (p: { name: string; aliases: string[] }) =>
    [p.name, p.name.split(" ")[0], ...p.aliases].some((a) =>
      words.includes(" " + key(a) + " "),
    );
  const rank = new Map(
    cast.map((p) => [
      p,
      (named(p) ? parts.length + 1 : 0) + (last.get(p.name) ?? 0),
    ]),
  );
  const chosen = new Set(
    [...cast].sort((a, b) => rank.get(b)! - rank.get(a)!).slice(0, 100),
  );
  return cast.filter((p) => chosen.has(p));
}

export function sceneRequest(
  passages: Passage[],
  parts: Line[],
  known: Person[],
) {
  const start = parts.length;
  let end = start;
  let size = 0;
  while (end < passages.length && end - start < 36 && size < 3000) {
    const line = passages[end].source;
    if (end > start + 2 && (passages[end].heading || chapter.test(line))) break;
    size += line.length;
    end++;
  }
  const items = passages.slice(start, end);
  const lines = items.map((p) => p.source);
  const dialogue = items.flatMap((p, i) =>
    (p.dialogue ?? /^["\u201c\u2018]/.test(p.source)) ? [i] : [],
  );
  const context = parts
    .slice(-12)
    .map(
      (part, i, arr) =>
        part.speaker +
        ": " +
        passages[start - arr.length + i].source +
        (part.reading && part.reading !== "natural"
          ? " (delivery: " + part.reading + ")"
          : ""),
    );
  const echoes = new Map<string, string>();
  const quoted = new Set(
    dialogue.map((i) => lines[i]).filter((s) => s.length >= 18),
  );
  if (quoted.size)
    parts.forEach((part, i) => {
      const source = passages[i].source;
      if (!quoted.has(source) || part.speaker === "Narrator") return;
      const old = echoes.get(source);
      echoes.set(
        source,
        old === undefined || old === part.speaker ? part.speaker : "",
      );
    });
  const ahead = passages.slice(end, end + 8).map((p) => p.source);
  return {
    lines,
    dialogue,
    context,
    echoes,
    known: familiar(known, parts, [...context, ...lines, ...ahead].join(" ")),
    ahead,
  };
}

const titled = (name: string) =>
  /^(?:mr|sir|lord|uncle|grandpa|grandfather)\b/i.test(name)
    ? "male"
    : /^(?:mrs|ms|miss|lady|aunt|grandma|grandmother)\b/i.test(name)
      ? "female"
      : undefined;

export function lookup(people: Person[], label: string) {
  const k = key(label);
  if (!valid(k)) return;
  const exact = people.find((p) => key(p.name) === k);
  if (exact) return exact;
  const bare = (name: string) =>
    key(name).replace(
      /^(?:mr|mrs|ms|miss|dr|professor|prof|captain|capt|doctor|officer|sir|lady|lord|chief|detective|inspector|uncle|aunt|grandma|grandpa|grandmother|grandfather)\.?\s+/i,
      "",
    );
  // Mr and Mrs Bennet share a surname, not a person.
  const couple = (name: string) =>
    titled(name) && titled(k) && titled(name) !== titled(k);
  const matches = people.filter(
    (p) =>
      !couple(p.name) &&
      (bare(p.name) === bare(k) ||
        p.aliases.some((a) => key(a) === k) ||
        (!role.test(k) &&
          (bare(p.name).split(" ").includes(bare(k)) ||
            bare(k).startsWith(bare(p.name) + " ")))),
  );
  if (matches.length === 1) return matches[0];
}

const verbs =
  "(?:said|asked|replied|whispered|shouted|answered|cried|called|explained|admitted|dictated|murmured|yelled|added|" +
  "sighed|remarked|muttered|mumbled|grumbled|exclaimed|continued|went on|repeated|agreed|insisted|declared|demanded|inquired|enquired|" +
  "suggested|warned|announced|interrupted|protested|pleaded|begged|snapped|growled|hissed|gasped|sobbed|stammered|screamed|roared|groaned)";
// "She replied that he had not" reports speech. It does not say who spoke the line beside it.
const reported = "(?! (?:that|if|whether|to|about|for|nothing)\\b)";
const tagStart = new RegExp(
  "^(?:" + verbs + "|returned|observed|began|resumed)\\s+(?!that\\b)",
  "i",
);
const tagEnd = new RegExp(
  "\\s+" + verbs + "\\b(?! (?:that|if|whether|nothing)\\b)",
  "i",
);

// Missing directions abstain. A recent feeling can support a disputed cue.
export function sceneReading(
  answers: { readings?: Record<string, PerformanceReading> }[],
  i: number,
  previous?: PerformanceReading,
): PerformanceReading {
  const votes = answers.flatMap((a) => a.readings?.[i] ?? []);
  const majority = votes.find(
    (r) => votes.filter((v) => r === v).length > votes.length / 2,
  );
  return (
    majority ?? (previous && votes.includes(previous) ? previous : "natural")
  );
}

type Answer = { cast: Person[]; speakers: Record<string, string> };

/** Keeps the speaker most answers agree on. "Joseph" and "Joseph Pinto" count as the same person. */
export function vote(answers: Answer[], dialogue: number[]): Answer {
  const words = (s: string) =>
    " " +
    key(s)
      .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
      .trim() +
    " ";
  const agree = (a: string, b: string) =>
    words(a).includes(words(b)) || words(b).includes(words(a));
  // One answer may say "Boy" where another says "Kabir". Count them together when a cast list links the two.
  const title = (label: string, cast: Person[]) => {
    if (cast.some((p) => key(p.name) === key(label))) return clean(label);
    const names = new Set(
      cast
        .filter((p) => p.aliases.some((a) => key(a) === key(label)))
        .map((p) => clean(p.name)),
    );
    return names.size === 1 ? [...names][0] : undefined;
  };
  const everyone = answers.flatMap((a) => a.cast);
  const speakers: Record<string, string> = {};
  for (const i of dialogue) {
    const said = answers.flatMap((a) => {
      const label = clean(a.speakers[i] ?? "");
      return label
        ? [title(label, a.cast) ?? title(label, everyone) ?? label]
        : [];
    });
    const votes = said.map((a) => said.filter((b) => agree(a, b)).length);
    const most = Math.max(...votes);
    speakers[i] =
      said
        .filter((_, k) => votes[k] === most)
        .sort((a, b) => b.length - a.length)[0] ?? "";
  }
  const cast = everyone.map((person) => {
    const profiles = answers.flatMap((answer) => {
      const matches = answer.cast.filter(
        (p) => key(p.name) === key(person.name),
      );
      return matches.length === 1 ? matches : [];
    });
    return profiles.length > 1
      ? { ...person, ...profileConsensus(profiles) }
      : person;
  });
  return { cast, speakers };
}

// Who does it: a pronoun, a name, or a short description such as "her grandmother".
const doer =
  "(?:(?:and|then|but) )*(?!no(?:body|ne| one)\\b)(?:he|she|they|it|(?:the|his|her|their|an?) (?:[\\p{L}'\u2019-]+ ){0,2}?[\\p{L}'\u2019-]+|\\p{Lu}[\\p{L}.'\u2019-]*(?: \\p{Lu}[\\p{L}.'\u2019-]*)*(?:['\u2019]s [\\p{L}-]+)?)";
const tagLine = new RegExp(
  "^(?:" +
    verbs +
    "|" +
    doer +
    "(?: [\\p{L}]+ly)? " +
    verbs +
    ")\\b" +
    reported,
  "iu",
);
const leadIn = new RegExp(
  "^" + doer + "(?: [\\p{L}]+ly)? " + verbs + "\\b[^.!?]*[,:]$",
  "iu",
);
const gesture =
  /^(?:he|she|they|[\p{L}'\u2019-]+) (?:nodded|smiled|grinned|frowned|shrugged|blinked)[.!]?$/iu;
const plainTag = new RegExp(
  "^(?:" + verbs + " (.+)|(.+) " + verbs + ")$",
  "iu",
);
function redundant(line: string, speaker: string, names: Set<string>) {
  const words = line
    .replace(/[.,:;!]$/, "")
    .replace(/ (?:softly|quietly|loudly|urgently|quickly)\b/i, "");
  const match = plainTag.exec(words);
  if (!match) return false;
  const who = match[1] || match[2];
  if (/^(he|she|they)$/i.test(who)) return true;
  // A role may appear with an article or as a shortened name. Only
  // remove it if it identifies the actor already performing the line.
  const role = (text: string) => key(text).replace(/^the /, "");
  const name = role(who);
  if (key(who) === key(speaker)) return true;
  const matches = (actor: string) =>
    (" " + role(actor) + " ").includes(" " + name + " ");
  return (
    matches(speaker) &&
    !Array.from(names).some((other) => other !== speaker && matches(other))
  );
}

const sentences = (s: string) =>
  s.split(/(?<!\b(?:Mr|Mrs|Ms|Dr|St|Prof)\.)(?<=[.!?])\s+(?=\p{Lu})/u);

const quietCue =
  /\b(?:whisper|murmur|mutter|mumbl|breathed|quietly|softly|under (?:his|her|their) breath)/i;
const loudCue = /\b(?:shout|yell|scream|roar|cried|called|exclaim|loudly)/i;

function attribution(passages: Passage[], i: number) {
  const after = passages[i + 1],
    before = passages[i - 1];
  const tail =
    after && !after.dialogue && !after.heading
      ? sentences(after.source)[0]
      : "";
  const lead =
    before && !before.dialogue && !before.heading
      ? sentences(before.source).at(-1)!
      : "";
  return tagLine.test(tail) ? tail : leadIn.test(lead) ? lead : "";
}

// Decide character delivery first. The narrator can then follow a whisper or
// the sudden quiet after a warning without copying a character's shout.
function performance<
  T extends {
    say?: string;
    direction?: Direction;
    speaker: string;
    reading?: Reading;
  },
>(parts: T[], passages: Passage[], recorded: number) {
  const result = parts.map((part, i) => {
    if (
      part.direction ||
      i < recorded ||
      !passages[i].dialogue ||
      part.speaker === "Narrator"
    )
      return part;
    const cue = attribution(passages, i);
    if (quietCue.test(cue)) return { ...part, reading: "hushed" as const };
    if (loudCue.test(cue) && (!part.reading || part.reading === "natural")) {
      return { ...part, reading: "urgent" as const };
    }
    return part;
  });
  for (let i = recorded; i < parts.length; i++) {
    const part = result[i];
    if (
      part.direction ||
      part.say === "" ||
      part.speaker !== "Narrator" ||
      passages[i].heading ||
      passages[i].dialogue
    )
      continue;
    const text = passages[i].source;
    const first = sentences(text)[0];
    const prior = result[i - 1]?.reading;
    const next = result[i + 1]?.reading;
    let reading = part.reading;
    if (tagLine.test(first) && quietCue.test(first)) reading = "hushed";
    else if (!reading || reading === "natural") {
      if (prior === "hushed" && tagLine.test(first)) reading = "hushed";
      else if (
        next === "hushed" &&
        /\b(?:silent|silence|quiet|stillness)\b/i.test(text)
      )
        reading = "hushed";
      else if (
        prior &&
        ["urgent", "tense", "frustrated"].includes(prior) &&
        tagLine.test(first)
      )
        reading = "tense";
      else if (
        prior &&
        ["delighted", "hurt", "warm"].includes(prior) &&
        tagLine.test(first)
      ) {
        reading = prior === "delighted" ? "warm" : prior;
      }
    }
    if (reading !== part.reading) result[i] = { ...part, reading };
  }
  return result;
}

/**
 * Plays the book like a stage play. Voices already show who is talking, so the narrator skips "said Leela" and
 * small gestures between lines, and still sets the scene. `say` holds the words left to read: "" means none.
 * Keep ambiguous attributions and tags where the narrator had to read the dialogue.
 * `recorded` lines already have audio, so they can be skipped but not shortened.
 */
export function direct<
  T extends {
    intent?: Inflection;
    direction?: Direction;
    speaker: string;
    text: string;
    say?: string;
    reading?: Reading;
    partner?: string;
  },
>(parts: T[], passages: Passage[], recorded = 0): T[] {
  const actors = new Set(
    parts.map((p) => p.speaker).filter((name) => name !== "Narrator"),
  );
  for (const part of parts) if (part.partner) actors.add(part.partner);
  const spoken = (i: number) => !!parts[i] && parts[i].speaker !== "Narrator";
  const directed = performance(parts, passages, recorded).map((part, i) => {
    if (
      part.direction ||
      part.say !== undefined ||
      passages[i].heading ||
      part.speaker !== "Narrator" ||
      passages[i].dialogue
    )
      return part;
    const before = spoken(i - 1),
      after = spoken(i + 1);
    const read = sentences(passages[i].source);
    const short = (line: string, words: number) =>
      line.split(" ").length <= words;
    if (
      before &&
      !(after && leadIn.test(read[0])) &&
      redundant(read[0], parts[i - 1].speaker, actors)
    )
      read.shift();
    if (
      read.length &&
      after &&
      leadIn.test(read.at(-1)!) &&
      redundant(read.at(-1)!, parts[i + 1].speaker, actors)
    )
      read.pop();
    // A nod can be the answer to a question, so keep it there.
    const answers = /\?["'\u201d\u2019]$/.test(passages[i - 1]?.source ?? "");
    if (
      read.length === 1 &&
      before &&
      after &&
      !answers &&
      gesture.test(read[0]) &&
      short(read[0], 5)
    )
      read.pop();
    const say = read.join(" ");
    const shortened = say && (i < recorded || part.text !== passages[i].source);
    return say === passages[i].source || shortened ? part : { ...part, say };
  });
  // "Don't go," said Mira, "not yet." Without the tag it is one sentence, so say it in one breath.
  for (let i = recorded; i + 2 < directed.length; i++) {
    const [start, tag, rest] = directed.slice(i, i + 3);
    if (
      start.intent !== rest.intent ||
      start.direction ||
      rest.direction ||
      !spoken(i) ||
      start.say !== undefined ||
      tag.say !== "" ||
      rest.say !== undefined ||
      rest.speaker !== start.speaker ||
      !passages[i + 2].dialogue ||
      !tagLine.test(tag.text) ||
      passages[i].page !== passages[i + 2].page ||
      start.text !== passages[i].source ||
      rest.text !== passages[i + 2].source ||
      start.text.length + rest.text.length > 480 ||
      start.partner ||
      rest.partner
    )
      continue;
    // Prefer the next unfinished sentence over joining it to a completed one.
    if (
      /[.!?]$/.test(tag.text) &&
      directed[i + 3]?.say === "" &&
      directed[i + 4]?.speaker === rest.speaker &&
      /[,;]["\u201d\u2019']$/.test(rest.text)
    )
      continue;
    // Short bursts of the same warning should share a breath, even when the
    // printed dialogue has a speech tag between exclamations.
    const warning =
      (rest.reading === start.reading ||
        !rest.reading ||
        rest.reading === "natural") &&
      (start.reading === "urgent" || start.reading === "tense") &&
      start.text.length + rest.text.length <= 120 &&
      /!["'”’]$/.test(start.text);
    const connected =
      start.reading === rest.reading &&
      start.text.length + rest.text.length <= 260 &&
      !/[?\u2026]["'\u201d\u2019]$/.test(start.text);
    if (
      rest.reading &&
      rest.reading !== "natural" &&
      rest.reading !== start.reading &&
      /[.!?]$/.test(tag.text)
    )
      continue;
    if (
      !connected &&
      !warning &&
      !/[,;\u2014-]["'\u201d\u2019]$/.test(start.text)
    )
      continue;
    // After "said Mira." the next words are a new sentence.
    const spokenStart = start.text
      .slice(0, -1)
      .replace(/,$/, /[.!?]$/.test(tag.text) ? "." : ",");
    directed[i] = {
      ...start,
      say: spokenStart + " " + rest.text.replace(/^["'\u201c\u2018]/, ""),
    };
    directed[i + 2] = { ...rest, say: "" };
  }
  return directed;
}

/** How a line should sound. The narrator no longer reads "she whispered", so the voice has to do it. */
export function delivery(
  parts: { direction?: Direction; speaker: string; reading?: Reading }[],
  passages: Passage[],
  i: number,
) {
  const { source, dialogue } = passages[i];
  const narrator = parts[i].speaker === "Narrator";
  const reading = parts[i].reading ?? "natural";
  // Keep the listener's chosen voice stable. Narration follows the scene more subtly.
  if (passages[i].heading) return { pace: 1, loudness: 1, temperature: 0.6 };
  const direction = parts[i].direction;
  const cue = narrator || direction ? "" : attribution(passages, i);
  const mood = quietCue.test(cue)
    ? "hushed"
    : loudCue.test(cue) && reading === "natural"
      ? "urgent"
      : /[\u2014-]["'\u201d\u2019]$/.test(source) && reading === "natural"
        ? "tense"
        : reading;
  const [pace, loudness, temperature] = {
    natural: [1, 1, 0.6],
    warm: [0.99, 1, 0.62],
    delighted: [1.02, 1.02, 0.65],
    uncertain: [0.99, 1, 0.61],
    tense: [1.01, 1, 0.63],
    urgent: [1.04, 1.05, 0.65],
    hurt: [0.97, 0.98, 0.62],
    hushed: [0.98, 0.94, 0.61],
    frustrated: [1.02, 1.03, 0.64],
  }[mood];
  if (direction) {
    const accent = !narrator && direction.emphasis && mood !== "hushed";
    if (!narrator && direction.intent && mood !== "hushed") {
      const target = acting[direction.intent];
      const force =
        accent &&
        direction.intent !== "threatening" &&
        direction.intent !== "pleading";
      return {
        pace: target.pace,
        loudness: target.loudness + (force ? 0.025 : 0),
        temperature: target.temperature + (force ? 0.025 : 0),
      };
    }
    // Keep the cast stable. A pause carries more weight than a large speed shift.
    const slow = mood === "hushed" || mood === "hurt" || mood === "uncertain";
    const tempo =
      direction.pace === "quick" && !slow
        ? 0.035
        : direction.pace === "slow" && mood !== "urgent"
          ? -0.035
          : 0;
    const intensity = narrator ? 0.65 : 1;
    const scale = (value: number) =>
      Math.round((1 + (value - 1) * intensity) * 1000) / 1000;
    return {
      pace: scale(pace + tempo),
      loudness: scale(loudness + (accent ? 0.035 : 0)),
      temperature: narrator
        ? (temperature + 0.6) / 2
        : temperature + (accent ? 0.055 : 0),
    };
  }
  if (narrator || !dialogue)
    return {
      pace: (1 + pace) / 2,
      loudness: (1 + loudness) / 2,
      temperature: (0.6 + temperature) / 2,
    };
  return { pace, loudness, temperature };
}

/** The silence after a line, in milliseconds. People answer quickly, and a new scene gets time to settle. */
export function beat(
  parts: {
    direction?: Direction;
    speaker: string;
    reading?: Reading;
    say?: string;
  }[],
  passages: Passage[],
  from: number,
  to: number,
) {
  if (!passages[to]) return 0;
  if (passages[from].heading) return 800;
  if (passages[to].heading) return 1100;
  const direction = parts[to]?.direction;
  if (direction) return direction.pause;
  // The next person cuts in, whether the book or the adapted line breaks off.
  if (
    /[\u2014-]["'\u201d\u2019]$/.test(passages[from].source) ||
    /[\u2014\u2013]["'\u201d\u2019]?$/.test(parts[from]?.say ?? "")
  )
    return 0;
  const a = parts[from]?.speaker,
    b = parts[to]?.speaker;
  if (
    b === "Narrator" &&
    parts[to]?.reading === "hushed" &&
    tagLine.test(passages[to].source)
  )
    return 80;
  if (
    a === "Narrator" &&
    parts[from]?.reading === "hushed" &&
    /\b(?:silence|silent|stillness)\b/i.test(passages[from].source)
  )
    return 700;
  const reply = parts[to]?.reading;
  if (
    reply === "urgent" ||
    reply === "frustrated" ||
    parts[from]?.reading === "urgent" ||
    (reply === "tense" && parts[from]?.reading === "frustrated")
  )
    return 65;
  if (a === b) return 95;
  if (reply === "hurt" || parts[from]?.reading === "hurt") return 380;
  if (reply === "uncertain") return 235;
  return a === "Narrator" || b === "Narrator" ? 145 : 135;
}

export function resolveScene(
  request: ReturnType<typeof sceneRequest>,
  result: Scene,
  memory: Person[],
) {
  const { dialogue, ahead, context } = request;
  // The rules below look for double quotes, so read ‘speech’ as “speech”. The spoken words stay as printed.
  const lines = request.lines.map((line, i) =>
    dialogue.includes(i)
      ? line.replace(/^['\u2018]/u, "\u201c").replace(/['\u2019]$/u, "\u201d")
      : line,
  );
  const evidence =
    " " +
    key([...context, ...lines, ...ahead].join(" ")).replace(
      /[^\p{L}\p{M}'-]+/gu,
      " ",
    ) +
    " ";
  const supported = (s: string) =>
    valid(s) &&
    evidence.includes(
      " " +
        key(s)
          .replace(/[^\p{L}\p{M}'-]+/gu, " ")
          .trim() +
        " ",
    );
  const people: Person[] = memory.map((p) => ({
    ...p,
    aliases: [...p.aliases],
  }));
  const local = new Map<string, Person>();
  for (const proposal of result.cast) {
    const labels = [proposal.name, ...proposal.aliases]
      .map(clean)
      .filter((s) => supported(s) || lookup(memory, s));
    if (!labels.length || !valid(clean(proposal.name))) continue;
    const name =
      labels.find((s) => !role.test(s) && /^\p{Lu}/u.test(s)) ?? labels[0];
    if (!plausible(name)) continue;
    let person = lookup(people, name);
    if (!person && !/^\p{Lu}/u.test(name)) {
      person = labels
        .filter((s) => !role.test(s))
        .map((s) => lookup(people, s))
        .find(Boolean);
    }
    if (!person) {
      person = {
        name,
        aliases: [],
        age: proposal.age,
        tone: proposal.tone,
        voiceHint: proposal.voiceHint,
      };
      people.push(person);
    }
    if (!person.age || person.age === "unknown") person.age = proposal.age;
    if (!person.voiceHint || person.voiceHint === "unknown")
      person.voiceHint = proposal.voiceHint;
    if (!person.tone || person.tone === "neutral") person.tone = proposal.tone;
    for (const label of labels) {
      if (!plausible(label)) continue;
      const prior = lookup(people, label);
      if (prior && prior !== person) continue;
      if (
        key(label) !== key(person.name) &&
        !person.aliases.includes(label) &&
        person.aliases.length < 12
      )
        person.aliases.push(label);
      local.set(key(label), person);
    }
  }
  const find = (s: string) => lookup(people, s) ?? local.get(key(s));
  // Explicit introductions supply a stable name even when the model labels
  // someone by their role before the reader learns their name.
  for (const line of lines) {
    for (const match of line.matchAll(
      /\b(?:[Hh]is|[Hh]er|[Tt]heir|[Mm]y) name (?:is|was) (\p{Lu}[\p{L}'-]+)/gu,
    )) {
      const name = match[1];
      const descriptor = line
        .slice(0, match.index)
        .match(/\b(boy|girl|man|woman|child)\b[^.!?]*\.\s*$/i)?.[1]
        ?.toLowerCase();
      let person = find(name);
      if (!person && descriptor) {
        person = find(descriptor);
        if (
          person &&
          !memory.some((m) => m.name === person!.name) &&
          role.test(person.name)
        )
          person.name = name;
      }
      if (!person) {
        person = { name, aliases: [] };
        people.push(person);
      }
      if (descriptor) {
        local.set(descriptor, person);
        if (!person.aliases.includes(descriptor) && person.aliases.length < 12)
          person.aliases.push(descriptor);
        if (["boy", "girl"].includes(descriptor)) person.age = "child";
        if (descriptor !== "child")
          person.voiceHint = ["boy", "man"].includes(descriptor)
            ? "male"
            : "female";
      }
    }
  }
  for (const { speaker } of result.lines) {
    if (
      !find(speaker) &&
      !role.test(speaker) &&
      supported(speaker) &&
      plausible(speaker) &&
      /^\p{Lu}[\p{L}.'-]*(?: \p{Lu}[\p{L}.'-]*){0,2}$/u.test(speaker)
    ) {
      people.push({ name: speaker, aliases: [] });
    }
  }
  // Link a title to its holder only when the introduction supplies evidence.
  for (const person of people) {
    const intro = lines.filter(
      (s, i) => !dialogue.includes(i) && s.includes(person.name),
    );
    for (const line of intro) {
      const after = line.slice(
        line.indexOf(person.name) + person.name.length,
        line.indexOf(person.name) + person.name.length + 160,
      );
      const title = after.match(
        /(?:\b(?:a|an|the)\s+(?:[\p{Ll}-]+ ){0,3})(captain|doctor|professor|inspector|officer|detective)\b/iu,
      )?.[1];
      if (title && !find(title) && person.aliases.length < 12)
        person.aliases.push(title);
    }
  }
  function relative(owner: Person, relationship: string) {
    const father = /^(dad|daddy|papa|father)$/i.test(relationship);
    const name = owner.name + (father ? "'s father" : "'s mother");
    const existing = find(name);
    if (existing) return existing;
    const person: Person = {
      name,
      aliases: [],
      age: "adult",
      voiceHint: father ? "male" : "female",
    };
    people.push(person);
    return person;
  }
  const speakers = lines.map((_, i) =>
    dialogue.includes(i) ? find(result.lines[i].speaker) : undefined,
  );
  const explicit = new Set<number>();
  const partners = new Map<number, Person>();
  for (const i of dialogue) {
    const tag = lines[i + 1] ?? ahead[0] ?? "";
    if (dialogue.includes(i + 1)) continue;
    const together = tag.match(
      new RegExp(
        "^" +
          verbs +
          " (.+?) and (.+?) (?:together|in unison|at once|simultaneously)\\b",
        "i",
      ),
    );
    if (together) {
      const a = find(together[1]),
        b = find(together[2]);
      if (a && b && a !== b) {
        speakers[i] = a;
        partners.set(i, b);
        explicit.add(i);
      }
      continue;
    }
    const before = tag.split(tagEnd)[0];
    const raw = tagStart.test(tag)
      ? tag
          .replace(tagStart, "")
          .split(/[,:;!?]|(?<!\b(?:Mr|Mrs|Ms|Dr|St|Prof|Capt))\./)[0]
      : before !== tag
        ? before
        : "";
    if (!raw) continue;
    const label = raw.trim().replace(/^the /i, "");
    let person = find(label);
    if (
      !person &&
      supported(label) &&
      /^(?:\p{Lu}[\p{L}'-]*)(?: \p{Lu}[\p{L}'-]*){0,2}$/u.test(label)
    ) {
      person = { name: label, aliases: [] };
      people.push(person);
    }
    if (
      !person &&
      /^(he|she|they)$/i.test(label) &&
      i >= 2 &&
      speakers[i - 2] &&
      /[,;]["\u201d]$/.test(lines[i - 2]) &&
      !/[.!?]\s/.test(lines[i - 1])
    )
      person = speakers[i - 2];

    // "she replied" cannot belong to a man. Give it to the last woman who spoke, and the other way round.
    const wanted = /^he$/i.test(label)
      ? "male"
      : /^she$/i.test(label)
        ? "female"
        : undefined;
    const gender = (p?: Person) =>
      p &&
      (titled(p.name) ?? (p.voiceHint === "unknown" ? undefined : p.voiceHint));
    if (
      !person &&
      wanted &&
      gender(speakers[i]) &&
      gender(speakers[i]) !== wanted
    )
      person = speakers
        .slice(0, i)
        .reverse()
        .find((p) => gender(p) === wanted);

    // A line delivered through a previously identified source keeps its
    // actor. Keep the source out of ordinary person-name matching.
    if (!person && /^said the /i.test(tag)) {
      const sources = people.filter((p) => p.sources?.includes(key(label)));
      if (sources.length === 1) person = sources[0];
    }
    if (person) {
      speakers[i] = person;
      explicit.add(i);
    }
    const continuation = lines[i + 2] ?? "";
    const splitSentence =
      /[,;]\s*["\u201d]$/.test(lines[i]) &&
      (/^["\u201c]\p{Ll}/u.test(continuation) ||
        !/[.!?]$/.test(tag) ||
        /^(?:he|she|they) /i.test(tag) ||
        tagEnd.test(tag));
    if (
      dialogue.includes(i + 2) &&
      speakers[i] &&
      tag.length < 90 &&
      !/[.!?]\s/.test(tag) &&
      (tagLine.test(tag) || /[,;\u2014-]["\u201d]$/.test(lines[i])) &&
      (/[,;:]$/.test(tag) || splitSentence)
    ) {
      speakers[i + 2] = speakers[i];
      explicit.add(i + 2);
    }
  }
  // Keep quoted fragments together across a split, including across batches.
  for (const i of dialogue) {
    if (!/^["\u201c\u2018']/u.test(lines[i])) {
      const previous = i
        ? speakers[i - 1]
        : find(context.at(-1)?.split(":")[0] ?? "");
      if (previous) {
        speakers[i] = previous;
        explicit.add(i);
      }
    }
    const intro = lines[i - 1] ?? "";
    if (dialogue.includes(i - 1)) continue;
    // A named speech tag immediately before a quote is a stronger cue than
    // the model's prediction, including "X said, ...".
    const cue = intro.split(/[.!?]\s+/).at(-1) ?? "";
    const kin = cue.match(/(?:^|\s)(\p{Lu}[\p{L}'-]+)'s (mother|father)\b/u);
    const owner = kin && find(kin[1]);
    if (owner && tagEnd.test(cue) && /[:,]$/.test(cue)) {
      speakers[i] = relative(owner, kin[2]);
      explicit.add(i);
      continue;
    }
    if (explicit.has(i)) continue;
    const actor = people.find((p) =>
      [p.name, ...p.aliases].some(
        (a) =>
          tagEnd.test(cue) &&
          (" " + key(cue.split(tagEnd)[0]) + " ").includes(" " + key(a) + " "),
      ),
    );
    if (actor && /[:,]$/.test(cue)) {
      speakers[i] = actor;
      explicit.add(i);
    }
  }

  // An identification immediately after a voice can disambiguate an
  // otherwise unnamed person, including in a recording or over a phone.
  for (const i of dialogue) {
    const actor = speakers[i];
    if (!actor || !explicit.has(i)) continue;
    const kin = clean(lines[i]).match(
      /^["\u201c]that(?:'s| is) my (mum|mom|mother|dad|papa|father)[,.!]?["\u201d]$/i,
    );
    if (kin && dialogue.includes(i - 1) && !explicit.has(i - 1))
      speakers[i - 1] = relative(actor, kin[1]);
    const address = lines[i].match(
      /^["\u201c](mum|mom|mother|dad|papa|father)[,!?.]["\u201d]$/i,
    );
    if (
      address &&
      dialogue.includes(i - 1) &&
      !explicit.has(i - 1) &&
      speakers[i - 1] !== actor
    )
      speakers[i - 1] = relative(actor, address[1]);
  }

  const mentioned = (s: string) => {
    const words = " " + key(s).replace(/[^\p{L}\p{M}'-]+/gu, " ") + " ";
    return people.filter((p) => {
      const firstName = p.name.split(" ")[0];
      const labels = [p.name, ...p.aliases];
      if (
        firstName.length > 2 &&
        !/^(Mrs|Miss|Prof|Sir|Lady|Captain|Doctor|Inspector)$/i.test(
          firstName,
        ) &&
        lookup(people, firstName) === p
      )
        labels.push(firstName);
      return labels.some((a) => words.includes(" " + key(a) + " "));
    });
  };
  // Resolve pronouns against a nearby action beat, then an established
  // conversation partner. Ignore other people introduced after the tag.
  for (const i of dialogue) {
    if (explicit.has(i)) continue;
    const tag = lines[i + 1] ?? "";
    const pronoun = tag.match(/^(he|she|they)\s+/i);
    if (!pronoun || !tagEnd.test(tag.split(/[.!?]/)[0])) continue;
    const beat = (lines[i - 1] ?? "").split(/[.!?]\s+/).at(-1) ?? "";
    const actors = mentioned(beat);
    const subject =
      actors.length === 1 && !dialogue.includes(i - 1) ? actors[0] : undefined;
    const earlier = speakers[i - 3];
    const answer =
      earlier &&
      explicit.has(i - 3) &&
      speakers[i - 2] === earlier &&
      /\?["\u201d]$/.test(lines[i - 2])
        ? earlier
        : undefined;
    const exchanged =
      speakers[i - 3] &&
      explicit.has(i - 5) &&
      speakers[i - 3] === speakers[i - 5] &&
      /\?["\u201d]$/.test(lines[i - 3]) &&
      dialogue.includes(i - 2)
        ? speakers[i - 3]
        : undefined;
    const actor = subject ?? answer ?? exchanged;
    if (!actor) continue;
    if (
      (pronoun[1].toLowerCase() === "she" && actor.voiceHint === "male") ||
      (pronoun[1].toLowerCase() === "he" && actor.voiceHint === "female")
    )
      continue;
    speakers[i] = actor;
    explicit.add(i);
    if (
      dialogue.includes(i + 2) &&
      !/[.!?]\s/.test(tag) &&
      /,["\u201d]$/.test(lines[i]) &&
      !explicit.has(i + 2)
    ) {
      speakers[i + 2] = actor;
      explicit.add(i + 2);
    }
  }

  // Infer turns only inside short, contiguous exchanges with two anchors.
  for (let k = 0; k < dialogue.length;) {
    const first = dialogue[k++];
    let end = first;
    while (dialogue[k] === end + 1) {
      end++;
      k++;
    }

    const intro = lines[first - 1] ?? "";
    const nearby = mentioned(intro);
    const prior = speakers[first - 2];
    if (
      prior &&
      !speakers[first] &&
      explicit.has(first - 2) &&
      tagStart.test(intro) &&
      !/[?]["\u201d]$/.test(lines[first - 2])
    )
      speakers[first] = prior;
    if (end === first) {
      if (
        !explicit.has(first) &&
        prior &&
        explicit.has(first - 2) &&
        /,["\u201d]$/.test(lines[first - 2]) &&
        tagStart.test(intro) &&
        intro.length < 40 &&
        !/[.!?]\s/.test(intro)
      )
        speakers[first] = prior;
      if (
        !explicit.has(first) &&
        prior &&
        /[?]["\u201d]$/.test(lines[first - 2] ?? "")
      ) {
        const address = lines[first - 4]?.match(
          /^["\u201c](\p{Lu}[\p{L}'-]+),["\u201d]$/u,
        );
        const listener = address && find(address[1]);
        if (listener && speakers[first - 4] === prior)
          speakers[first] = listener;
      }
      if (
        !explicit.has(first) &&
        nearby.length === 1 &&
        intro.split(" ").length <= 10 &&
        key(intro).startsWith(key(nearby[0].name) + " ") &&
        !tagEnd.test(intro)
      )
        speakers[first] = nearby[0];
      continue;
    }
    const interrupted = /[-\u2014]["\u201d]$/.test(lines[first]);
    if (interrupted && nearby.length === 2 && !explicit.has(first)) {
      const last = intro.split(/[.!?]\s+/).at(-1) ?? "";
      const listener = mentioned(last).sort(
        (a, b) => last.indexOf(a.name) - last.indexOf(b.name),
      )[0];
      const interrupter = nearby.find((p) => p !== listener);
      if (listener && interrupter) {
        speakers[first] = interrupter;
        speakers[first + 1] = listener;
      }
    }
    if (
      nearby.length === 1 &&
      !explicit.has(first) &&
      !tagStart.test(intro) &&
      /^(?:the )?[\p{L}'-]+\s+(?:turned|looked|reached|stopped|asked|smiled|nodded|took|put|stood)\b/iu.test(
        intro,
      )
    )
      speakers[first] = nearby[0];
    if (!speakers[first] && nearby.length === 1) speakers[first] = nearby[0];
    const question = (i: number) => /\?["\u201d]$/.test(lines[i] ?? "");
    if (
      prior &&
      !interrupted &&
      !explicit.has(first) &&
      !explicit.has(first + 1) &&
      question(first) &&
      question(first - 3) &&
      speakers[first - 3] &&
      speakers[first - 3] !== prior &&
      explicit.has(first - 2) &&
      !question(first - 2) &&
      intro.length < 40
    ) {
      speakers[first] = speakers[first - 3];
      speakers[first + 1] = prior;
    }
    if (
      !interrupted &&
      prior &&
      explicit.has(first - 2) &&
      !explicit.has(first + 1)
    ) {
      const other = speakers[first - 3];
      if (
        other &&
        other !== prior &&
        !explicit.has(first) &&
        tagStart.test(intro) &&
        intro.length < 45 &&
        (question(first) || question(first + 1)) &&
        !question(first - 2)
      ) {
        speakers[first] = other;
        speakers[first + 1] = prior;
      } else if (
        question(first - 2) &&
        question(first + 1) &&
        !question(first)
      ) {
        if (
          !explicit.has(first) &&
          speakers[first] === prior &&
          speakers[first + 1] !== prior
        )
          speakers[first] = speakers[first + 1];
        speakers[first + 1] = prior;
      }
    }
    if (
      !speakers[first + 1] &&
      !explicit.has(first + 1) &&
      speakers[first] !== prior &&
      explicit.has(first - 2) &&
      dialogue.includes(first + 2) &&
      !speakers[first + 2] &&
      !explicit.has(first + 2) &&
      question(first + 1)
    )
      speakers[first + 2] = speakers[first];
    if (
      prior &&
      !explicit.has(first + 1) &&
      speakers[first] !== prior &&
      (!speakers[first + 1] ||
        (speakers[first + 1] === speakers[first] &&
          nearby.length === 1 &&
          nearby[0] === speakers[first]))
    )
      speakers[first + 1] = prior;
    if (question(first) && !explicit.has(first + 1)) {
      const address = lines[first].match(/^["\u201c]([\p{L}.'-]+),/u);
      const listener = address && find(address[1]);
      if (listener && listener !== speakers[first])
        speakers[first + 1] = listener;
    }
    // In a long exchange a direct address identifies the listener, who
    // normally takes the adjacent turns, even when the model lost the thread.
    if (end - first >= 4 && !interrupted) {
      for (let j = first + 1; j < end; j++) {
        const address = lines[j].match(
          /^["\u201c](?:Yes, |No, )?(\p{Lu}[\p{L}'-]+),/u,
        );
        const listener = address && find(address[1]);
        if (
          !listener ||
          ![speakers[first], prior, ...nearby].includes(listener)
        )
          continue;
        const partners = new Set(
          speakers.slice(first, end + 1).filter((p) => p && p !== listener),
        );
        if (partners.size !== 1) continue;
        const [other] = partners;
        for (let i = first; i <= end; i++)
          if (!explicit.has(i)) speakers[i] = (j - i) % 2 ? listener : other;
      }
    }
    // A greeting naming the listener, followed by a greeting in reply,
    // anchors both ends of an otherwise untagged dialogue.
    const greet =
      /^["\u201c](?:hello|hi|hey|good (?:morning|evening)),\s*([\p{L}.'-]+)/iu;
    const greeted = lines[first].match(greet);
    const reply = lines[first + 1].match(greet);
    if (greeted && reply && !explicit.has(first + 1)) {
      const listener = find(greeted[1].replace(/\.$/, ""));
      if (listener) {
        speakers[first + 1] = listener;
        if (
          !explicit.has(first - 2) &&
          speakers[first - 2] &&
          lines[first - 2].startsWith('"' + reply[1].replace(/\.$/, ""))
        )
          speakers[first - 2] = listener;
        for (let i = first + 2; i <= end; i++) {
          if (explicit.has(i)) break;
          speakers[i] = speakers[i - 2];
        }
      }
    }
    // An action beat after a conversation can identify the previously
    // unnamed respondent. Require a named participant and direct address.
    if (end - first >= 3 && question(first) && speakers[first]) {
      const lead = speakers[first]!;
      const beat = (lines[end + 1] ?? "").split(/[.!?]\s+/)[0];
      const responders = mentioned(beat).filter((p) => p !== lead);
      const addressed = lines
        .slice(first + 1, end + 1)
        .some((s) => key(s).includes(", " + key(lead.name) + ","));
      if (
        addressed &&
        responders.length === 1 &&
        /\b(?:stared|looked|glanced|nodded|replied|answered|turned)\b/i.test(
          beat,
        )
      ) {
        for (let i = first + 1; i <= end; i++)
          if (!explicit.has(i))
            speakers[i] = (i - first) % 2 ? responders[0] : lead;
      }
    }
    const pair = [speakers[first], speakers[first + 1]];
    if (!pair[0] || !pair[1] || pair[0] === pair[1]) continue;
    const questions = Array.from(
      { length: end - first + 1 },
      (_, j) => first + j,
    ).filter(question);
    const alternating =
      questions.length >= 2 &&
      questions.every((i) => (i - questions[0]) % 2 === 0);
    for (let i = first + 2; i <= end; i++) {
      if (explicit.has(i) || (speakers[i] && !pair.includes(speakers[i])))
        break;
      if (
        interrupted ||
        alternating ||
        !speakers[i] ||
        (speakers[i] === speakers[i - 1] &&
          /[?\u2014-]["\u201d]$/.test(lines[i - 1]))
      )
        speakers[i] = pair[(i - first) % 2];
    }
  }
  // A role used as a form of address belongs to the listener. Bind it
  // only when exactly one established character fits the relationship.
  const family = [
    {
      terms: ["grandmother", "grandma", "granny", "nana"],
      honorific: /^(?:Mrs|Ms|Madam)\.?\s/i,
      gender: "female",
    },
    {
      terms: ["grandfather", "grandpa", "granddad"],
      honorific: /^Mr\.?\s/i,
      gender: "male",
    },
  ];
  for (const { terms, honorific, gender } of family) {
    if (!terms.some((t) => evidence.includes(" " + t + " "))) continue;
    const candidates = people.filter(
      (p) =>
        !role.test(p.name) &&
        (honorific.test(p.name) ||
          (p.age === "older" && p.voiceHint === gender)),
    );
    if (candidates.length !== 1) continue;
    const elder = candidates[0];
    for (const term of terms) {
      if (
        !evidence.includes(" " + term + " ") ||
        find(term) ||
        elder.aliases.length >= 12
      )
        continue;
      elder.aliases.push(term);
    }
  }
  for (const i of dialogue) {
    const direct = lines[i].match(/^["\u201c]([\p{L}'-]+),/u);
    const addressed = direct && find(direct[1]);
    const speech =
      dialogue.includes(i + 2) &&
      explicit.has(i + 2) &&
      speakers[i + 2] === speakers[i]
        ? i + 2
        : i;
    if (
      addressed &&
      dialogue.includes(speech + 1) &&
      !explicit.has(speech + 1) &&
      (explicit.has(i) || /\?["\u201d]$/.test(lines[speech]))
    ) {
      const lastNamed = lines
        .slice(0, i)
        .reverse()
        .find(
          (s, n) =>
            !dialogue.includes(i - 1 - n) &&
            mentioned(s).some((p) => p !== addressed),
        );
      if (!speakers[i] && lastNamed) {
        const recent = lastNamed
          .split(/[.!?]\s+/)
          .reverse()
          .find((s) => mentioned(s).some((p) => p !== addressed));
        const actors = mentioned(recent ?? "").filter((p) => p !== addressed);
        if (actors.length === 1) speakers[i] = actors[0];
      }
      if (speakers[i] && speakers[i] !== addressed) {
        speakers[speech + 1] = addressed;
        if (!speakers[speech + 2] && dialogue.includes(speech + 2))
          speakers[speech + 2] = speakers[i];
      }
    }
    if (explicit.has(i)) continue;
    const intro = lines[i - 1] ?? "";
    if (!dialogue.includes(i - 1)) {
      const last = intro.split(/[.!?]\s+/).at(-1) ?? "";
      const actors = mentioned(last);
      if (
        actors.length === 1 &&
        !tagEnd.test(last) &&
        !tagStart.test(last) &&
        /^(?:her |his |the )?[\p{L}'-]+\s+(?:had |has )?(?:thought|stopped|answered|began|sighed|leaned|continued|nodded|laughed|turned|opened|smiled)\b/iu.test(
          last,
        )
      )
        speakers[i] = actors[0];
      if (
        actors.length === 0 &&
        /\b(?:he|she|they)\b/i.test(last) &&
        /\b(?:turned|paused|smiled|nodded|hesitated)\b/i.test(last)
      ) {
        const pronoun = last.match(/\b(he|she|they)\b/i)?.[1].toLowerCase();
        const gender =
          pronoun === "he" ? "male" : pronoun === "she" ? "female" : undefined;
        const recent = speakers.slice(Math.max(0, i - 7), i).reverse();
        const previous = recent.find((p) => p && p.voiceHint === gender);
        if (gender && previous && !partners.has(i)) speakers[i] = previous;
        else if (!speakers[i]) speakers[i] = recent.find(Boolean);
      }
    }
    // A brief call followed by narration describing a relative's voice.
    if (
      /^["\u201c]\p{Lu}[\p{L}'-]+[.!?]["\u201d]$/u.test(lines[i]) &&
      !dialogue.includes(i + 1) &&
      /\b(voice|syllable|tone|whisper)\b/i.test(lines[i + 1] ?? "")
    ) {
      const relative = lines[i + 1].match(
        /\b(?:his|her|their) (grandmother|grandfather|mother|father)\b/i,
      );
      const source = relative && find(relative[1]);
      if (source) speakers[i] = source;
    }
    // Preserve the roles in an exchange of the form "You said..." / "I said...".
    if (
      /^["\u201c]you (said|told|promised|asked)\b/i.test(lines[i]) &&
      /^["\u201c]I (said|told|promised|asked)\b/i.test(lines[i + 1] ?? "") &&
      speakers[i - 2] &&
      speakers[i - 3] &&
      speakers[i - 2] !== speakers[i - 3]
    ) {
      speakers[i] = speakers[i - 3];
      if (!explicit.has(i + 1)) speakers[i + 1] = speakers[i - 2];
    }
    if (
      dialogue.includes(i - 2) &&
      dialogue.includes(i - 1) &&
      speakers[i - 2] &&
      speakers[i - 1] &&
      speakers[i - 2] !== speakers[i - 1] &&
      key(lines[i]).startsWith(
        key(lines[i - 2]).replace(/[.!?]["\u201d]$/u, "") + " ",
      )
    )
      speakers[i] = speakers[i - 2];
  }

  // Retain the interviewer across short question/answer pairs interrupted
  // by a speech tag. Do not override explicit attributions or a third party.
  const asks = (i: number) => /\?["\u201d]$/.test(lines[i] ?? "");
  for (const i of dialogue) {
    const tag = lines[i + 1] ?? "";
    if (
      !explicit.has(i) ||
      !speakers[i] ||
      !dialogue.includes(i + 2) ||
      tag.length > 50 ||
      !/^(?:said|asked|replied|answered)\b|^[\p{L}.'-]+ (?:said|asked|replied|answered)\b/iu.test(
        tag,
      )
    )
      continue;
    const speaker = speakers[i];
    if (asks(i) && !explicit.has(i + 2)) {
      // A direct reply normally comes from the person just questioned.
      const previous = speakers[i - 1];
      const addressed =
        previous && previous !== speaker
          ? previous
          : mentioned(lines[i - 1] ?? "").filter((p) => p !== speaker);
      const listener = Array.isArray(addressed)
        ? addressed.length === 1
          ? addressed[0]
          : undefined
        : addressed;
      const clarification =
        /^["\u201c](?:who|what|where|when|which|why|how)\?["\u201d]$/i.test(
          lines[i + 2],
        );
      if (
        listener &&
        (!speakers[i + 2] || speakers[i + 2] === speaker || clarification)
      )
        speakers[i + 2] = listener;
      if (
        listener &&
        asks(i + 2) &&
        dialogue.includes(i + 3) &&
        !explicit.has(i + 3) &&
        !asks(i + 3)
      )
        speakers[i + 3] = speaker;
    }
    if (
      asks(i) &&
      speakers[i - 1] &&
      explicit.has(i - 1) &&
      speakers[i - 1] !== speaker &&
      !explicit.has(i + 2) &&
      !asks(i + 2) &&
      lines[i + 2].length < 70
    )
      speakers[i + 2] = speakers[i - 1];
    if (asks(i + 2) && !explicit.has(i + 2) && /,["\u201d]$/.test(lines[i])) {
      const other = asks(i - 1)
        ? speakers[i - 1]
        : asks(i - 2) && explicit.has(i - 2)
          ? speakers[i - 2]
          : undefined;
      speakers[i + 2] = other && other !== speaker ? other : speaker;
      if (
        asks(i - 1) &&
        other &&
        other !== speaker &&
        dialogue.includes(i + 3) &&
        !explicit.has(i + 3)
      ) {
        speakers[i + 3] = speaker;
        if (
          dialogue.includes(i + 4) &&
          !explicit.has(i + 4) &&
          lines[i + 3].length < 40 &&
          !asks(i + 4)
        )
          speakers[i + 4] = other;
      }
    }
  }
  // Short follow-up questions between the same two people (A asks,
  // B answers, A asks again) can disambiguate a missing first answer.
  for (const i of dialogue) {
    if (
      explicit.has(i) ||
      !explicit.has(i - 2) ||
      !speakers[i - 2] ||
      !dialogue.includes(i + 1) ||
      !dialogue.includes(i + 2)
    )
      continue;
    if (
      /[?]["\u201d]$/.test(lines[i - 2]) &&
      /[?]["\u201d]$/.test(lines[i + 1]) &&
      speakers[i + 1] === speakers[i - 2] &&
      speakers[i + 2] &&
      speakers[i + 2] !== speakers[i - 2] &&
      lines[i].length < 70 &&
      lines[i + 2].length < 70
    )
      speakers[i] = speakers[i + 2];
  }
  // A short answer followed by a question and another short answer
  // belongs to the same respondent unless the prose says otherwise.
  for (const i of dialogue) {
    if (
      !asks(i) ||
      !explicit.has(i) ||
      !dialogue.includes(i + 4) ||
      !asks(i + 3) ||
      speakers[i] !== speakers[i + 3] ||
      !speakers[i + 2] ||
      speakers[i + 2] === speakers[i] ||
      explicit.has(i + 4) ||
      asks(i + 4) ||
      lines[i + 4].length > 70
    )
      continue;
    speakers[i + 4] = speakers[i + 2];
  }
  // A brief narrative beat may separate two pairs in an interview.
  for (const i of dialogue) {
    if (
      !asks(i) ||
      !speakers[i] ||
      !dialogue.includes(i + 2) ||
      !dialogue.includes(i + 3) ||
      !dialogue.includes(i + 4) ||
      dialogue.includes(i + 1) ||
      !asks(i + 3) ||
      asks(i + 2) ||
      asks(i + 4) ||
      !speakers[i + 2] ||
      speakers[i] === speakers[i + 2] ||
      explicit.has(i + 3) ||
      explicit.has(i + 4)
    )
      continue;
    const pair = [speakers[i], speakers[i + 2]];
    if (
      [speakers[i + 3], speakers[i + 4]].every((p) => !p || pair.includes(p))
    ) {
      speakers[i + 3] = speakers[i];
      speakers[i + 4] = speakers[i + 2];
    }
  }
  // When an explicitly tagged question continues an exchange, use the
  // established questioner for untagged follow-up questions in that exchange.
  for (const i of dialogue) {
    if (!explicit.has(i) || !asks(i) || !speakers[i]) continue;
    const reply = dialogue.includes(i + 1) ? i + 1 : i + 2;
    if (
      !dialogue.includes(reply) ||
      !dialogue.includes(reply + 1) ||
      asks(reply) ||
      !asks(reply + 1) ||
      explicit.has(reply + 1) ||
      speakers[reply] === speakers[i]
    )
      continue;
    const previous = speakers[i - 1];
    if (
      previous &&
      explicit.has(i - 1) &&
      previous !== speakers[i] &&
      !explicit.has(reply) &&
      !dialogue.includes(reply - 1)
    )
      speakers[reply] = previous;
    if (!speakers[reply]) continue;
    for (let j = reply + 1; dialogue.includes(j); j++) {
      if (explicit.has(j) || asks(j) !== Boolean((j - reply) % 2)) break;
      speakers[j] = asks(j) ? speakers[i] : speakers[reply];
    }
  }
  // A repeated recording or catchphrase can inherit a unique known voice.
  for (const i of dialogue) {
    if (explicit.has(i) || lines[i].length < 18) continue;
    const prior = request.echoes.get(lines[i]);
    if (prior && !speakers[i]) speakers[i] = find(prior);
    if (speakers[i]) continue;
    const phrase = (s: string) =>
      key(s)
        .replace(/[\p{P}\s]+/gu, " ")
        .trim();
    const before = lines[i - 1] ?? "";
    const after = lines[i + 1] ?? "";
    if (
      !/\b(?:again|repeat\w*|record\w*|replay\w*|voice|time)\b/i.test(
        before + " " + after,
      )
    )
      continue;
    const repeats = new Set(
      dialogue
        .filter(
          (j) =>
            j < i &&
            speakers[j] &&
            phrase(lines[j]).length >= 16 &&
            (phrase(lines[i]) + " ").startsWith(phrase(lines[j]) + " "),
        )
        .map((j) => speakers[j]),
    );
    if (repeats.size === 1) speakers[i] = [...repeats][0];
  }
  for (const i of dialogue) {
    const person = speakers[i];
    if (!person || dialogue.includes(i - 1)) continue;
    // A title above the scene can hold the clue: "The voice in the cupboard".
    const intro =
      (dialogue.includes(i - 2) ? "" : (lines[i - 2] ?? "") + " ") +
      (lines[i - 1] ?? "");
    const source = intro.match(
      /\bvoice (?:in|from|through|over|on) the ([\p{L}-]+)/iu,
    )?.[1];
    if (source && !find(source)) {
      person.sources = [
        ...new Set([...(person.sources ?? []), key(source)]),
      ].slice(-6);
    }
  }
  // A question followed by explicit silence isn't a change of speaker.
  // Carry the correction through chunks of that quote, never past a named reply.
  for (const i of dialogue) {
    if (
      i > 0 &&
      speakers[i - 1] &&
      dialogue.includes(i - 1) &&
      !/^["“‘']/.test(lines[i]) &&
      !/["”’']$/.test(lines[i - 1])
    ) {
      speakers[i] = speakers[i - 1];
      continue;
    }

    if (explicit.has(i) || partners.has(i)) continue;
    const previous = speakers[i - 2];
    if (
      previous &&
      asks(i - 2) &&
      /^(?:no ?one|nobody) (?:answered|replied|spoke)[.!]$/i.test(
        lines[i - 1] ?? "",
      ) &&
      /^["“‘'](?:I|We)\b/i.test(lines[i])
    ) {
      speakers[i] = previous;
    } else if (
      previous &&
      /^(?:he|she) looked down\b[^.!?]*[.]$/i.test(lines[i - 1] ?? "") &&
      /^["“‘']I\b/.test(lines[i]) &&
      previous.voiceHint === (/^he /i.test(lines[i - 1]) ? "male" : "female")
    ) {
      speakers[i] = previous;
    }
  }
  const output = result.lines.map(({ text, reading, intent }, i) => {
    const person = speakers[i];
    if (!person) return { speaker: "Narrator", text, reading };
    const { name, age, tone, voiceHint } = person;
    return {
      speaker: name,
      text,
      reading,
      ...(intent && { intent }),
      age,
      tone,
      voiceHint,
      partner: partners.get(i)?.name,
    };
  });
  const registry = people.filter(
    (p) =>
      memory.some((m) => m.name === p.name) ||
      speakers.includes(p) ||
      [...partners.values()].includes(p),
  );
  return { registry, output };
}
