/* Who says each line. The model proposes, and these rules check it against the text. */
import { inflections, type Inflection } from "./direction";
import { clean, key, meetPeople, titled, type Person } from "./people";
import { profileConsensus, type Profile } from "@/lib/voices/casting";

type Passage = {
  page?: number;
  source: string;
  dialogue?: boolean;
  heading?: boolean;
  opens?: boolean;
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
/** `sure` holds the speakers Sarvam Prism is at least 90% sure of. */
type Scene = { cast: Person[]; lines: Line[]; sure?: Record<string, string> };

export const chapter = /^(?:chapter\s+\S+|\d+\.\s+\p{Lu}|(?:part|book)\s+[IVX\d]+|[*]{3})/iu;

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
    if (part && part.say !== "" && (part.speaker !== "Narrator" || part.partner)) {
      turns++;
      for (const name of [part.speaker, part.partner]) if (name && name !== "Narrator") present.add(name);
    }
    if (passages[i].heading || (part?.speaker === "Narrator" && chapter.test(passages[i].source))) break;
  }
  return present.size ? names.filter((name) => present.has(name)) : ["Narrator"];
}

// A long book can have more people than one request holds. Keep whoever this scene names, then recent speakers,
// so a main character from chapter one is not forgotten after a hundred others.
function familiar(known: Person[], parts: Line[], text: string) {
  const cast = known.map(({ name, aliases }) => ({ name, aliases }));
  if (cast.length <= 100) return cast;
  const words = " " + key(text).replace(/[^\p{L}\p{M}'-]+/gu, " ") + " ";
  const last = new Map(parts.map((part, i) => [part.speaker, i + 1]));
  const named = (p: { name: string; aliases: string[] }) =>
    [p.name, p.name.split(" ")[0], ...p.aliases].some((a) => words.includes(" " + key(a) + " "));
  const rank = new Map(cast.map((p) => [p, (named(p) ? parts.length + 1 : 0) + (last.get(p.name) ?? 0)]));
  const chosen = new Set([...cast].sort((a, b) => rank.get(b)! - rank.get(a)!).slice(0, 100));
  return cast.filter((p) => chosen.has(p));
}

export function sceneRequest(passages: Passage[], parts: Line[], known: Person[]) {
  const start = parts.length;
  let end = start;
  let size = 0;
  while (end < passages.length && end - start < 36 && size < 3000) {
    const line = passages[end].source;
    if (end > start + 2 && (passages[end].heading || chapter.test(line))) break;
    size += line.length;
    end++;
  }
  // Stop between paragraphs, so one person's words are never cut in two.
  if (end < passages.length && !passages[end].opens) {
    const stop = passages.slice(start, end).findLastIndex((p) => p.opens);
    if (stop > 2) end = start + stop;
  }
  const items = passages.slice(start, end);
  // Which lines open a paragraph. Empty when the file did not show its paragraphs.
  const opens = items.flatMap((p, i) => (p.opens ? [i] : []));
  const lines = items.map((p) => p.source);
  const dialogue = items.flatMap((p, i) => ((p.dialogue ?? /^["\u201c\u2018]/.test(p.source)) ? [i] : []));
  const context = parts
    .slice(-12)
    .map(
      (part, i, arr) =>
        part.speaker +
        ": " +
        passages[start - arr.length + i].source +
        (part.reading && part.reading !== "natural" ? " (delivery: " + part.reading + ")" : ""),
    );
  const echoes = new Map<string, string>();
  const quoted = new Set(dialogue.map((i) => lines[i]).filter((s) => s.length >= 18));
  if (quoted.size)
    parts.forEach((part, i) => {
      const source = passages[i].source;
      if (!quoted.has(source) || part.speaker === "Narrator") return;
      const old = echoes.get(source);
      echoes.set(source, old === undefined || old === part.speaker ? part.speaker : "");
    });
  const ahead = passages.slice(end, end + 8).map((p) => p.source);
  return {
    lines,
    opens,
    dialogue,
    context,
    echoes,
    known: familiar(known, parts, [...context, ...lines, ...ahead].join(" ")),
    ahead,
  };
}

export const verbs =
  "(?:said|asked|replied|whispered|shouted|answered|cried|called|explained|admitted|dictated|murmured|yelled|added|" +
  "sighed|remarked|muttered|mumbled|grumbled|exclaimed|continued|went on|repeated|agreed|insisted|declared|demanded|inquired|enquired|" +
  "says|asks|replies|whispers|shouts|(?:would|used to) (?:say|ask|answer|reply|call|cry)|" +
  "suggested|warned|announced|interrupted|protested|pleaded|begged|snapped|growled|hissed|gasped|sobbed|stammered|screamed|roared|groaned)";
// "She replied that he had not" reports speech. It does not say who spoke the line beside it.
const reported = "(?! (?:that|if|whether|to|about|for|nothing)\\b)";
const tagStart = new RegExp("^(?:" + verbs + "|returned|observed|began|resumed)\\s+(?!that\\b)", "i");
const tagEnd = new RegExp("\\s+" + verbs + "\\b(?! (?:that|if|whether|nothing)\\b)", "i");

// Missing directions abstain. A recent feeling can support a disputed cue.
export function sceneReading(
  answers: { readings?: Record<string, PerformanceReading> }[],
  i: number,
  previous?: PerformanceReading,
): PerformanceReading {
  const votes = answers.flatMap((a) => a.readings?.[i] ?? []);
  const majority = votes.find((r) => votes.filter((v) => r === v).length > votes.length / 2);
  return majority ?? (previous && votes.includes(previous) ? previous : "natural");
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
  const agree = (a: string, b: string) => words(a).includes(words(b)) || words(b).includes(words(a));
  // One answer may say "Boy" where another says "Kabir". Count them together when a cast list links the two.
  const title = (label: string, cast: Person[]) => {
    if (cast.some((p) => key(p.name) === key(label))) return clean(label);
    const names = new Set(cast.filter((p) => p.aliases.some((a) => key(a) === key(label))).map((p) => clean(p.name)));
    return names.size === 1 ? [...names][0] : undefined;
  };
  const everyone = answers.flatMap((a) => a.cast);
  const speakers: Record<string, string> = {};
  for (const i of dialogue) {
    const said = answers.flatMap((a) => {
      const label = clean(a.speakers[i] ?? "");
      return label ? [title(label, a.cast) ?? title(label, everyone) ?? label] : [];
    });
    const votes = said.map((a) => said.filter((b) => agree(a, b)).length);
    const most = Math.max(...votes);
    speakers[i] = said.filter((_, k) => votes[k] === most).sort((a, b) => b.length - a.length)[0] ?? "";
  }
  const cast = everyone.map((person) => {
    const profiles = answers.flatMap((answer) => {
      const matches = answer.cast.filter((p) => key(p.name) === key(person.name));
      return matches.length === 1 ? matches : [];
    });
    return profiles.length > 1 ? { ...person, ...profileConsensus(profiles) } : person;
  });
  return { cast, speakers };
}

// Who does it: a pronoun, a name, or a short description such as "her grandmother".
const doer =
  "(?:(?:and|then|but) )*(?!no(?:body|ne| one)\\b)(?:he|she|they|it|(?:the|his|her|their|an?) (?:[\\p{L}'\u2019-]+ ){0,2}?[\\p{L}'\u2019-]+|\\p{Lu}[\\p{L}.'\u2019-]*(?: \\p{Lu}[\\p{L}.'\u2019-]*)*(?:['\u2019]s [\\p{L}-]+)?)";
export const tagLine = new RegExp("^(?:" + verbs + "|" + doer + "(?: [\\p{L}]+ly)? " + verbs + ")\\b" + reported, "iu");
export const leadIn = new RegExp("^" + doer + "(?: [\\p{L}]+ly)? " + verbs + "\\b[^.!?]*[,:]$", "iu");

type Talk = ReturnType<typeof startTalk>;

/** The model's answer, and everything the steps below share while they check it. */
function startTalk(request: ReturnType<typeof sceneRequest>, result: Scene, memory: Person[]) {
  const { dialogue, ahead, context, echoes, opens = [] } = request;
  // The rules below look for double quotes, so read ‘speech’ as “speech”. The spoken words stay as printed.
  const lines = request.lines.map((line, i) =>
    dialogue.includes(i) ? line.replace(/^['\u2018]/u, "\u201c").replace(/['\u2019]$/u, "\u201d") : line,
  );
  const met = meetPeople(
    { lines, dialogue, context, ahead },
    result.cast,
    result.lines.map((line) => line.speaker),
    memory,
  );
  const speakers = lines.map((_, i) => (dialogue.includes(i) ? met.find(result.lines[i].speaker) : undefined));
  /** Lines the text itself settles. Later steps may not change them. */
  const explicit = new Set<number>();
  /** The second person, when two speak together. */
  const partners = new Map<number, Person>();
  const asks = (i: number) => /\?["\u201d]$/.test(lines[i] ?? "");
  return { ...met, lines, opens, dialogue, context, ahead, echoes, speakers, explicit, partners, asks };
}

/** "Stop," said Mira. A name or a pronoun beside the line is the strongest clue. */
function readTags(talk: Talk) {
  const { lines, opens, dialogue, ahead, people, speakers, explicit, partners, find, supported } = talk;
  for (const i of dialogue) {
    const tag = lines[i + 1] ?? ahead[0] ?? "";
    // A new paragraph after the quote is not about who said it.
    if (dialogue.includes(i + 1) || opens.includes(i + 1)) continue;
    const together = tag.match(
      new RegExp("^" + verbs + " (.+?) and (.+?) (?:together|in unison|at once|simultaneously)\\b", "i"),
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
    // Only the first sentence can be a tag: "Asha sat down. All she said was:" leads to the next quote.
    const first = tag.split(/(?<!\b(?:Mr|Mrs|Ms|Dr|St|Prof|Capt))[.!?]\s/)[0];
    const before = first.split(tagEnd)[0];
    const raw = tagStart.test(tag)
      ? tag.replace(tagStart, "").split(/[,:;!?]|(?<!\b(?:Mr|Mrs|Ms|Dr|St|Prof|Capt))\./)[0]
      : before !== first
        ? before
        : "";
    if (!raw) continue;
    const label = raw.trim().replace(/^the /i, "");
    let person = find(label);
    if (!person && supported(label) && /^(?:\p{Lu}[\p{L}'-]*)(?: \p{Lu}[\p{L}'-]*){0,2}$/u.test(label)) {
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
    const wanted = /^he$/i.test(label) ? "male" : /^she$/i.test(label) ? "female" : undefined;
    const gender = (p?: Person) => p && (titled(p.name) ?? (p.voiceHint === "unknown" ? undefined : p.voiceHint));
    if (!person && wanted && gender(speakers[i]) && gender(speakers[i]) !== wanted)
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
}

/** Then Mira said, "Stop." Also keeps the pieces of one long quote with one person. */
function readLeadIns(talk: Talk) {
  const { lines, dialogue, context, people, speakers, explicit, find, relative } = talk;
  for (const i of dialogue) {
    if (!/^["\u201c\u2018']/u.test(lines[i])) {
      const previous = i ? speakers[i - 1] : find(context.at(-1)?.split(":")[0] ?? "");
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
    // "A roar came up from the rocks, the voice of Asha crying:"
    const heard = /:$/.test(cue) && cue.match(/\bvoice of ((?:the )?\p{Lu}[\p{L}'-]*(?: \p{Lu}[\p{L}'-]*)*)/u);
    const voice = heard && find(heard[1]);
    if (voice) {
      speakers[i] = voice;
      explicit.add(i);
      continue;
    }
    // In "Perhaps Asha had told him; but he said" the speaker is "he", so a name further back proves nothing.
    const doing = tagEnd.test(cue) ? cue.split(tagEnd)[0] : "";
    const clause = doing.split(/[;:\u2014]|--/).at(-1)!;
    const subject = " " + key(/\b(?:he|she|they)$/i.test(clause) ? clause : doing) + " ";
    const actor = people.find((p) => [p.name, ...p.aliases].some((a) => subject.includes(" " + key(a) + " ")));
    if (actor && /[:,]$/.test(cue)) {
      speakers[i] = actor;
      explicit.add(i);
    }
  }
}

/** Writers start a new paragraph for a new speaker, so the quotes inside one paragraph belong together. */
function keepParagraphs(talk: Talk) {
  const { lines, opens, dialogue, speakers, explicit, mentioned } = talk;
  if (!opens.length) return;
  for (const [n, i] of dialogue.entries()) {
    const before = dialogue[n - 1];
    if (before === undefined || i === before + 1 || opens.some((o) => o > before && o <= i)) continue;
    const between = lines.slice(before + 1, i).join(" ");
    const beat = between.split(/[.!?]\s+/).at(-1)!;
    // "Stop," said Mira. Ravi laughed. "Why?" Someone else acts just before the second line.
    if (/[:]$/.test(between) || (beat !== between && mentioned(beat).some((p) => p !== speakers[before]))) continue;
    if (explicit.has(i) && explicit.has(before)) continue;
    const [from, to] = explicit.has(i) ? [i, before] : [before, i];
    if (!speakers[from]) continue;
    speakers[to] = speakers[from];
    if (explicit.has(from)) explicit.add(to);
  }
}

/** Prism settles a line when the text beside it does not. */
function trustPrism(talk: Talk, sure: Record<string, string> = {}) {
  for (const i of talk.dialogue) {
    const person = sure[i] && !talk.explicit.has(i) ? talk.find(sure[i]) : undefined;
    if (!person) continue;
    talk.speakers[i] = person;
    talk.explicit.add(i);
  }
}

/** "That's my mum," and "Dad!" tell us who just spoke. */
function hearFamily(talk: Talk) {
  const { lines, dialogue, speakers, explicit, relative } = talk;
  // An identification immediately after a voice can disambiguate an
  // otherwise unnamed person, including in a recording or over a phone.
  for (const i of dialogue) {
    const actor = speakers[i];
    if (!actor || !explicit.has(i)) continue;
    const kin = clean(lines[i]).match(/^["\u201c]that(?:'s| is) my (mum|mom|mother|dad|papa|father)[,.!]?["\u201d]$/i);
    if (kin && dialogue.includes(i - 1) && !explicit.has(i - 1)) speakers[i - 1] = relative(actor, kin[1]);
    const address = lines[i].match(/^["\u201c](mum|mom|mother|dad|papa|father)[,!?.]["\u201d]$/i);
    if (address && dialogue.includes(i - 1) && !explicit.has(i - 1) && speakers[i - 1] !== actor)
      speakers[i - 1] = relative(actor, address[1]);
  }
}

/** "Stop," she said. Looks for the nearest action, then for the person being talked to. Ignores people who arrive later. */
function followPronouns(talk: Talk) {
  const { lines, dialogue, speakers, explicit, mentioned } = talk;
  for (const i of dialogue) {
    if (explicit.has(i)) continue;
    const tag = lines[i + 1] ?? "";
    const pronoun = tag.match(/^(he|she|they)\s+/i);
    if (!pronoun || !tagEnd.test(tag.split(/[.!?]/)[0])) continue;
    const beat = (lines[i - 1] ?? "").split(/[.!?]\s+/).at(-1) ?? "";
    const actors = mentioned(beat);
    const subject = actors.length === 1 && !dialogue.includes(i - 1) ? actors[0] : undefined;
    const earlier = speakers[i - 3];
    const answer =
      earlier && explicit.has(i - 3) && speakers[i - 2] === earlier && /\?["\u201d]$/.test(lines[i - 2])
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
    if (dialogue.includes(i + 2) && !/[.!?]\s/.test(tag) && /,["\u201d]$/.test(lines[i]) && !explicit.has(i + 2)) {
      speakers[i + 2] = actor;
      explicit.add(i + 2);
    }
  }
}

/** People take turns. Works through each run of lines with no narration in between. */
function takeTurns(talk: Talk) {
  const { dialogue } = talk;
  for (let k = 0; k < dialogue.length;) {
    const first = dialogue[k++];
    let end = first;
    while (dialogue[k] === end + 1) {
      end++;
      k++;
    }
    openExchange(talk, first, end);
    if (end > first) tradeLines(talk, first, end);
  }
}

/** Who starts, and who answers. */
function openExchange(talk: Talk, first: number, end: number) {
  const { lines, dialogue, speakers, explicit, find, mentioned, asks } = talk;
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
    if (!explicit.has(first) && prior && /[?]["\u201d]$/.test(lines[first - 2] ?? "")) {
      const address = lines[first - 4]?.match(/^["\u201c](\p{Lu}[\p{L}'-]+),["\u201d]$/u);
      const listener = address && find(address[1]);
      if (listener && speakers[first - 4] === prior) speakers[first] = listener;
    }
    if (
      !explicit.has(first) &&
      nearby.length === 1 &&
      intro.split(" ").length <= 10 &&
      key(intro).startsWith(key(nearby[0].name) + " ") &&
      !tagEnd.test(intro)
    )
      speakers[first] = nearby[0];
    return;
  }
  const interrupted = /[-\u2014]["\u201d]$/.test(lines[first]);
  if (interrupted && nearby.length === 2 && !explicit.has(first)) {
    const last = intro.split(/[.!?]\s+/).at(-1) ?? "";
    const listener = mentioned(last).sort((a, b) => last.indexOf(a.name) - last.indexOf(b.name))[0];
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
    /^(?:the )?[\p{L}'-]+\s+(?:turned|looked|reached|stopped|asked|smiled|nodded|took|put|stood)\b/iu.test(intro)
  )
    speakers[first] = nearby[0];
  if (!speakers[first] && nearby.length === 1) speakers[first] = nearby[0];
  if (
    prior &&
    !interrupted &&
    !explicit.has(first) &&
    !explicit.has(first + 1) &&
    asks(first) &&
    asks(first - 3) &&
    speakers[first - 3] &&
    speakers[first - 3] !== prior &&
    explicit.has(first - 2) &&
    !asks(first - 2) &&
    intro.length < 40
  ) {
    speakers[first] = speakers[first - 3];
    speakers[first + 1] = prior;
  }
  if (!interrupted && prior && explicit.has(first - 2) && !explicit.has(first + 1)) {
    const other = speakers[first - 3];
    if (
      other &&
      other !== prior &&
      !explicit.has(first) &&
      tagStart.test(intro) &&
      intro.length < 45 &&
      (asks(first) || asks(first + 1)) &&
      !asks(first - 2)
    ) {
      speakers[first] = other;
      speakers[first + 1] = prior;
    } else if (asks(first - 2) && asks(first + 1) && !asks(first)) {
      if (!explicit.has(first) && speakers[first] === prior && speakers[first + 1] !== prior)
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
    asks(first + 1)
  )
    speakers[first + 2] = speakers[first];
  if (
    prior &&
    !explicit.has(first + 1) &&
    speakers[first] !== prior &&
    (!speakers[first + 1] ||
      (speakers[first + 1] === speakers[first] && nearby.length === 1 && nearby[0] === speakers[first]))
  )
    speakers[first + 1] = prior;
  if (asks(first) && !explicit.has(first + 1)) {
    const address = lines[first].match(/^["\u201c]([\p{L}.'-]+),/u);
    const listener = address && find(address[1]);
    if (listener && listener !== speakers[first]) speakers[first + 1] = listener;
  }
}

/** Who has the lines after that. Names, greetings and what happens next can settle a long chat. */
function tradeLines(talk: Talk, first: number, end: number) {
  const { lines, speakers, explicit, find, mentioned, asks } = talk;
  const intro = lines[first - 1] ?? "";
  const nearby = mentioned(intro);
  const prior = speakers[first - 2];
  const interrupted = /[-\u2014]["\u201d]$/.test(lines[first]);
  // In a long exchange a direct address identifies the listener, who
  // normally takes the adjacent turns, even when the model lost the thread.
  if (end - first >= 4 && !interrupted) {
    for (let j = first + 1; j < end; j++) {
      const address = lines[j].match(/^["\u201c](?:Yes, |No, )?(\p{Lu}[\p{L}'-]+),/u);
      const listener = address && find(address[1]);
      if (!listener || ![speakers[first], prior, ...nearby].includes(listener)) continue;
      const partners = new Set(speakers.slice(first, end + 1).filter((p) => p && p !== listener));
      if (partners.size !== 1) continue;
      const [other] = partners;
      for (let i = first; i <= end; i++) if (!explicit.has(i)) speakers[i] = (j - i) % 2 ? listener : other;
    }
  }
  // A greeting naming the listener, followed by a greeting in reply,
  // anchors both ends of an otherwise untagged dialogue.
  const greet = /^["\u201c](?:hello|hi|hey|good (?:morning|evening)),\s*([\p{L}.'-]+)/iu;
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
  if (end - first >= 3 && asks(first) && speakers[first]) {
    const lead = speakers[first]!;
    const beat = (lines[end + 1] ?? "").split(/[.!?]\s+/)[0];
    const responders = mentioned(beat).filter((p) => p !== lead);
    const addressed = lines.slice(first + 1, end + 1).some((s) => key(s).includes(", " + key(lead.name) + ","));
    if (
      addressed &&
      responders.length === 1 &&
      /\b(?:stared|looked|glanced|nodded|replied|answered|turned)\b/i.test(beat)
    ) {
      for (let i = first + 1; i <= end; i++) if (!explicit.has(i)) speakers[i] = (i - first) % 2 ? responders[0] : lead;
    }
  }
  const pair = [speakers[first], speakers[first + 1]];
  if (!pair[0] || !pair[1] || pair[0] === pair[1]) return;
  const questions = Array.from({ length: end - first + 1 }, (_, j) => first + j).filter(asks);
  const alternating = questions.length >= 2 && questions.every((i) => (i - questions[0]) % 2 === 0);
  for (let i = first + 2; i <= end; i++) {
    if (explicit.has(i) || (speakers[i] && !pair.includes(speakers[i]))) break;
    if (
      interrupted ||
      alternating ||
      !speakers[i] ||
      (speakers[i] === speakers[i - 1] && /[?\u2014-]["\u201d]$/.test(lines[i - 1]))
    )
      speakers[i] = pair[(i - first) % 2];
  }
}

/** "Mira, where is it?" The next line is probably hers. Also reads what someone does just before they speak. */
function answerAddressed(talk: Talk) {
  const { lines, dialogue, speakers, explicit, partners, find, mentioned } = talk;
  for (const i of dialogue) {
    const direct = lines[i].match(/^["\u201c]([\p{L}'-]+),/u);
    const addressed = direct && find(direct[1]);
    const speech = dialogue.includes(i + 2) && explicit.has(i + 2) && speakers[i + 2] === speakers[i] ? i + 2 : i;
    if (
      addressed &&
      dialogue.includes(speech + 1) &&
      !explicit.has(speech + 1) &&
      (explicit.has(i) || /\?["\u201d]$/.test(lines[speech]))
    ) {
      const lastNamed = lines
        .slice(0, i)
        .reverse()
        .find((s, n) => !dialogue.includes(i - 1 - n) && mentioned(s).some((p) => p !== addressed));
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
        if (!speakers[speech + 2] && dialogue.includes(speech + 2)) speakers[speech + 2] = speakers[i];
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
        const gender = pronoun === "he" ? "male" : pronoun === "she" ? "female" : undefined;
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
      const relative = lines[i + 1].match(/\b(?:his|her|their) (grandmother|grandfather|mother|father)\b/i);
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
      key(lines[i]).startsWith(key(lines[i - 2]).replace(/[.!?]["\u201d]$/u, "") + " ")
    )
      speakers[i] = speakers[i - 2];
  }
}

/** Someone asking a row of questions keeps asking them, even across "he asked". */
function keepInterviewer(talk: Talk) {
  const { lines, dialogue, speakers, explicit, mentioned, asks } = talk;
  for (const i of dialogue) {
    const tag = lines[i + 1] ?? "";
    if (
      !explicit.has(i) ||
      !speakers[i] ||
      !dialogue.includes(i + 2) ||
      tag.length > 50 ||
      !/^(?:said|asked|replied|answered)\b|^[\p{L}.'-]+ (?:said|asked|replied|answered)\b/iu.test(tag)
    )
      continue;
    const speaker = speakers[i];
    if (asks(i) && !explicit.has(i + 2)) {
      // A direct reply normally comes from the person just questioned.
      const previous = speakers[i - 1];
      const addressed =
        previous && previous !== speaker ? previous : mentioned(lines[i - 1] ?? "").filter((p) => p !== speaker);
      const listener = Array.isArray(addressed) ? (addressed.length === 1 ? addressed[0] : undefined) : addressed;
      const clarification = /^["\u201c](?:who|what|where|when|which|why|how)\?["\u201d]$/i.test(lines[i + 2]);
      if (listener && (!speakers[i + 2] || speakers[i + 2] === speaker || clarification)) speakers[i + 2] = listener;
      if (listener && asks(i + 2) && dialogue.includes(i + 3) && !explicit.has(i + 3) && !asks(i + 3))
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
      const other = asks(i - 1) ? speakers[i - 1] : asks(i - 2) && explicit.has(i - 2) ? speakers[i - 2] : undefined;
      speakers[i + 2] = other && other !== speaker ? other : speaker;
      if (asks(i - 1) && other && other !== speaker && dialogue.includes(i + 3) && !explicit.has(i + 3)) {
        speakers[i + 3] = speaker;
        if (dialogue.includes(i + 4) && !explicit.has(i + 4) && lines[i + 3].length < 40 && !asks(i + 4))
          speakers[i + 4] = other;
      }
    }
  }
}

/** Matches short answers with the person who was asked. */
function pairAnswers(talk: Talk) {
  const { lines, dialogue, speakers, explicit, asks } = talk;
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
    if ([speakers[i + 3], speakers[i + 4]].every((p) => !p || pair.includes(p))) {
      speakers[i + 3] = speakers[i];
      speakers[i + 4] = speakers[i + 2];
    }
  }
}

/** A named question sets who asks and who answers in the untagged lines after it. */
function continueQuestions(talk: Talk) {
  const { dialogue, speakers, explicit, asks } = talk;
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
}

/** A recording or a catchphrase heard before belongs to the same person. */
function recogniseRepeats(talk: Talk) {
  const { lines, dialogue, echoes, speakers, explicit, find } = talk;
  for (const i of dialogue) {
    if (explicit.has(i) || lines[i].length < 18) continue;
    const prior = echoes.get(lines[i]);
    if (prior && !speakers[i]) speakers[i] = find(prior);
    if (speakers[i]) continue;
    const phrase = (s: string) =>
      key(s)
        .replace(/[\p{P}\s]+/gu, " ")
        .trim();
    const before = lines[i - 1] ?? "";
    const after = lines[i + 1] ?? "";
    if (!/\b(?:again|repeat\w*|record\w*|replay\w*|voice|time)\b/i.test(before + " " + after)) continue;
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
}

/** "The voice in the cupboard": remember where a voice comes from, so the cupboard can speak later. */
function placeVoices(talk: Talk) {
  const { lines, dialogue, speakers, find } = talk;
  for (const i of dialogue) {
    const person = speakers[i];
    if (!person || dialogue.includes(i - 1)) continue;
    // A title above the scene can hold the clue: "The voice in the cupboard".
    const intro = (dialogue.includes(i - 2) ? "" : (lines[i - 2] ?? "") + " ") + (lines[i - 1] ?? "");
    const source = intro.match(/\bvoice (?:in|from|through|over|on) the ([\p{L}-]+)/iu)?.[1];
    if (source && !find(source)) {
      person.sources = [...new Set([...(person.sources ?? []), key(source)])].slice(-6);
    }
  }
}

/** Silence after a question is not a new speaker. Never goes past a named reply. */
function keepAfterSilence(talk: Talk) {
  const { lines, dialogue, speakers, explicit, partners, asks } = talk;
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
      /^(?:no ?one|nobody) (?:answered|replied|spoke)[.!]$/i.test(lines[i - 1] ?? "") &&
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
}

/** Checks the model's speakers against the text. The order matters: the surest clues come first. */
export function resolveScene(request: ReturnType<typeof sceneRequest>, result: Scene, memory: Person[]) {
  const talk = startTalk(request, result, memory);
  readTags(talk);
  readLeadIns(talk);
  keepParagraphs(talk);
  trustPrism(talk, result.sure);
  hearFamily(talk);
  followPronouns(talk);
  takeTurns(talk);
  talk.bindGrandparents();
  answerAddressed(talk);
  keepInterviewer(talk);
  pairAnswers(talk);
  continueQuestions(talk);
  recogniseRepeats(talk);
  placeVoices(talk);
  keepAfterSilence(talk);
  keepParagraphs(talk);

  const { people, speakers, partners } = talk;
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
    (p) => memory.some((m) => m.name === p.name) || speakers.includes(p) || [...partners.values()].includes(p),
  );
  return { registry, output };
}
