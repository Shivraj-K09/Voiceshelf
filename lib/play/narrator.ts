/* What the narrator reads aloud, how each line sounds, and the silence after it. */
import { feelings, performance as acting, type Direction, type Inflection } from "./direction";
import { key } from "./people";
import { leadIn, tagLine, verbs, type Reading } from "./speakers";

type Passage = { page?: number; source: string; dialogue?: boolean; heading?: boolean };

const gesture = /^(?:he|she|they|[\p{L}'\u2019-]+) (?:nodded|smiled|grinned|frowned|shrugged|blinked)[.!]?$/iu;
const plainTag = new RegExp("^(?:" + verbs + " (.+)|(.+) " + verbs + ")$", "iu");
function redundant(line: string, speaker: string, names: Set<string>) {
  const words = line.replace(/[.,:;!]$/, "").replace(/ (?:softly|quietly|loudly|urgently|quickly)\b/i, "");
  const match = plainTag.exec(words);
  if (!match) return false;
  const who = match[1] || match[2];
  if (/^(he|she|they)$/i.test(who)) return true;
  // A role may appear with an article or as a shortened name. Only
  // remove it if it identifies the actor already performing the line.
  const role = (text: string) => key(text).replace(/^the /, "");
  const name = role(who);
  if (key(who) === key(speaker)) return true;
  const matches = (actor: string) => (" " + role(actor) + " ").includes(" " + name + " ");
  return matches(speaker) && !Array.from(names).some((other) => other !== speaker && matches(other));
}

const sentences = (s: string) => s.split(/(?<!\b(?:Mr|Mrs|Ms|Dr|St|Prof)\.)(?<=[.!?])\s+(?=\p{Lu})/u);

const quietCue = /\b(?:whisper|murmur|mutter|mumbl|breathed|quietly|softly|under (?:his|her|their) breath)/i;
const loudCue = /\b(?:shout|yell|scream|roar|cried|called|exclaim|loudly)/i;

function attribution(passages: Passage[], i: number) {
  const after = passages[i + 1],
    before = passages[i - 1];
  const tail = after && !after.dialogue && !after.heading ? sentences(after.source)[0] : "";
  const lead = before && !before.dialogue && !before.heading ? sentences(before.source).at(-1)! : "";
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
    if (part.direction || i < recorded || !passages[i].dialogue || part.speaker === "Narrator") return part;
    const cue = attribution(passages, i);
    if (quietCue.test(cue)) return { ...part, reading: "hushed" as const };
    if (loudCue.test(cue) && (!part.reading || part.reading === "natural")) {
      return { ...part, reading: "urgent" as const };
    }
    return part;
  });
  for (let i = recorded; i < parts.length; i++) {
    const part = result[i];
    if (part.direction || part.say === "" || part.speaker !== "Narrator" || passages[i].heading || passages[i].dialogue)
      continue;
    const text = passages[i].source;
    const first = sentences(text)[0];
    const prior = result[i - 1]?.reading;
    const next = result[i + 1]?.reading;
    let reading = part.reading;
    if (tagLine.test(first) && quietCue.test(first)) reading = "hushed";
    else if (!reading || reading === "natural") {
      if (prior === "hushed" && tagLine.test(first)) reading = "hushed";
      else if (next === "hushed" && /\b(?:silent|silence|quiet|stillness)\b/i.test(text)) reading = "hushed";
      else if (prior && ["urgent", "tense", "frustrated"].includes(prior) && tagLine.test(first)) reading = "tense";
      else if (prior && ["delighted", "hurt", "warm"].includes(prior) && tagLine.test(first)) {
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
  const actors = new Set(parts.map((p) => p.speaker).filter((name) => name !== "Narrator"));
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
    const short = (line: string, words: number) => line.split(" ").length <= words;
    if (before && !(after && leadIn.test(read[0])) && redundant(read[0], parts[i - 1].speaker, actors)) read.shift();
    if (read.length && after && leadIn.test(read.at(-1)!) && redundant(read.at(-1)!, parts[i + 1].speaker, actors))
      read.pop();
    // A nod can be the answer to a question, so keep it there.
    const answers = /\?["'\u201d\u2019]$/.test(passages[i - 1]?.source ?? "");
    if (read.length === 1 && before && after && !answers && gesture.test(read[0]) && short(read[0], 5)) read.pop();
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
      (rest.reading === start.reading || !rest.reading || rest.reading === "natural") &&
      (start.reading === "urgent" || start.reading === "tense") &&
      start.text.length + rest.text.length <= 120 &&
      /!["'”’]$/.test(start.text);
    const connected =
      start.reading === rest.reading &&
      start.text.length + rest.text.length <= 260 &&
      !/[?\u2026]["'\u201d\u2019]$/.test(start.text);
    if (rest.reading && rest.reading !== "natural" && rest.reading !== start.reading && /[.!?]$/.test(tag.text))
      continue;
    if (!connected && !warning && !/[,;\u2014-]["'\u201d\u2019]$/.test(start.text)) continue;
    // After "said Mira." the next words are a new sentence.
    const spokenStart = start.text.slice(0, -1).replace(/,$/, /[.!?]$/.test(tag.text) ? "." : ",");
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
  // The narrator is calm and a little slower, and follows the scene only gently.
  const calm = { pace: 0.9, loudness: 1, temperature: 0.7, pitch: 0 };
  if (passages[i].heading) return calm;
  const direction = parts[i].direction;
  const cue = narrator || direction ? "" : attribution(passages, i);
  const mood = quietCue.test(cue)
    ? "hushed"
    : loudCue.test(cue) && reading === "natural"
      ? "urgent"
      : /[\u2014-]["'\u201d\u2019]$/.test(source) && reading === "natural"
        ? "tense"
        : reading;
  const feeling = direction?.intent && mood !== "hushed" ? acting[direction.intent] : feelings[mood];
  const round = (value: number) => Math.round(value * 1000) / 1000;
  if (narrator || !dialogue)
    return {
      ...calm,
      pace: round(calm.pace * (1 + (feeling.pace - 1) / 2)),
      loudness: round((1 + feeling.loudness) / 2),
    };
  // A slow or quick scene moves everyone a little. A quiet or hurt voice does not hurry.
  const held = mood === "hushed" || mood === "hurt" || mood === "uncertain";
  const tempo =
    direction?.pace === "quick" && !held ? 0.03 : direction?.pace === "slow" && mood !== "urgent" ? -0.03 : 0;
  const accent = !!direction?.emphasis && mood !== "hushed";
  return {
    pace: round(feeling.pace + tempo),
    loudness: round(feeling.loudness + (accent ? 0.03 : 0)),
    temperature: round(Math.min(0.92, feeling.temperature + (accent ? 0.04 : 0))),
    pitch: feeling.pitch,
  };
}

/** The silence after a line, in milliseconds. People answer quickly, and a new scene gets time to settle. */
export function beat(
  parts: {
    direction?: Direction;
    speaker: string;
    reading?: Reading;
    say?: string;
    text?: string;
    play?: boolean;
  }[],
  passages: Passage[],
  from: number,
  to: number,
) {
  if (!passages[to]) return 0;
  if (passages[from].heading) return 1000;
  if (passages[to].heading) return 1200;
  // Real speeches need a moment to land. A question is answered a little sooner.
  if (parts[from]?.play && parts[to]?.play) {
    if (parts[from].speaker === parts[to].speaker) return 350;
    return /\?["\u201d\u2019]?$/.test(parts[from].say ?? parts[from].text ?? "") ? 300 : 450;
  }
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
  if (b === "Narrator" && parts[to]?.reading === "hushed" && tagLine.test(passages[to].source)) return 150;
  // "said Mira" belongs to the line before it.
  if (b === "Narrator" && tagLine.test(passages[to].source)) return 120;
  if (
    a === "Narrator" &&
    parts[from]?.reading === "hushed" &&
    /\b(?:silence|silent|stillness)\b/i.test(passages[from].source)
  )
    return 1000;
  const reply = parts[to]?.reading;
  if (
    reply === "urgent" ||
    reply === "frustrated" ||
    parts[from]?.reading === "urgent" ||
    (reply === "tense" && parts[from]?.reading === "frustrated")
  )
    return 80;
  if (a === b) return 350;
  if (reply === "hurt" || parts[from]?.reading === "hurt") return 600;
  if (reply === "uncertain") return 420;
  return a === "Narrator" || b === "Narrator" ? 450 : 210;
}

const digits: Record<string, number> = { I: 1, V: 5, X: 10, L: 50, C: 100 };
const proper = /^(?=[IVXLC])C{0,3}(?:XC|XL|L?X{0,3})(?:IX|IV|V?I{0,3})$/;
/** 14 for "XIV", and nothing for "MILD" or "IIX". */
function roman(letters: string) {
  if (!proper.test(letters)) return;
  return [...letters].reduce((sum, c, i) => sum + (digits[c] < (digits[letters[i + 1]] ?? 0) ? -1 : 1) * digits[c], 0);
}
const small =
  "First Second Third Fourth Fifth Sixth Seventh Eighth Ninth Tenth Eleventh Twelfth Thirteenth Fourteenth Fifteenth Sixteenth Seventeenth Eighteenth Nineteenth Twentieth".split(
    " ",
  );

/**
 * A voice says "Chapter I" like the word "I". Only the place of the letters tells a number from a word: after "Chapter",
 * alone in front of a title, or after a king's name. Everywhere else they stay as they are. The page keeps its own look.
 */
export function romanAloud(text: string) {
  const title = text.length <= 90 && !/[.!?]["'\u201d\u2019]?$/u.test(text);
  return (
    text
      // "CHAPTER IV", "Part II", "World War II". "Part I liked best" is a word, because the sentence goes on in small letters.
      .replace(
        /\b(chapter|part|book|volume|vol\.|act|scene|section|canto|stave|letter|episode|war)(\s+)([IVXLC]+)\b(?!['\u2019])(?!\s+\p{Ll})/giu,
        (all, word, gap, letters) => {
          const number = letters === letters.toUpperCase() ? roman(letters) : undefined;
          return number ? word + gap + number : all;
        },
      )
      // "IV. The Rabbit Sends in a Little Bill", or a title that is only "IV".
      .replace(/^([IVXLC]+)(?=[.:]\s+\p{Lu}|\.?$)/u, (all, letters) => {
        const number = title || /^[IVXLC]+\.?$/.test(text) ? roman(letters) : undefined;
        return number && (letters !== "I" || text !== "I") ? String(number) : all;
      })
      // "Henry VIII" is a person. One letter alone could be a word or an initial, so it needs at least two.
      .replace(/(\p{Lu}\p{Ll}+) ([IVX]{2,5})\b(?!['\u2019])/gu, (all, name, letters) => {
        const number = roman(letters);
        return number && number <= small.length ? `${name} the ${small[number - 1]}` : all;
      })
  );
}
