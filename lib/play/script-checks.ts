/* Checks a written script against the book, line by line. A line that fails goes back to the author's words. */
import { writtenIn, type Language } from "@/lib/languages";

type Turn = { speaker: string; text: string };
type Slot = Turn & { fixed: boolean };
const normalize = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}]+/gu, " ")
    .trim();
const reports =
  /\b(?:says?|asks?|replies|answers?|exclaims?|describes?|reveals?|explains?|compliments?|demands?|decides?|realizes?|notices?|offers?|chooses?|refuses?|insists?|wonders?)\b/i;

// Keep each numbered slot independent. Never shift a reply onto another actor.
export function checkScript(
  slots: Slot[],
  draft: (Turn | null)[] | null,
  language: Language,
  rejected: Record<number, string> = {},
) {
  const actors = new Set(slots.map((s) => s.speaker));
  if (!Array.isArray(draft)) return slots.map(() => null);
  const names = Array.from(actors, (n) => normalize(n).replace(/^the /, ""));
  return slots.map((slot, i) => {
    function reject(reason: string) {
      rejected[i] ??= reason;
      return null;
    }
    const line = draft[i];
    if (!line) return reject("missing_turn");
    if (!actors.has(line.speaker)) return reject("unknown_actor");
    if (slot.fixed && slot.speaker !== line.speaker) return reject("wrong_actor");
    if (typeof line.text !== "string") return reject("missing_text");
    const text = line.text.trim();
    if (!text || text.length > 800 || /[\[\]{}<>*()\r\n]|^[^.!?]{1,40}:|[,;:]$/u.test(text))
      return reject("invalid_spoken_text");
    if (writtenIn(language, slot.text) && !writtenIn(language, text)) return reject("wrong_script");
    if (text.length >= 790 && !/[.!?।…]$/u.test(text)) return reject("cut_off");
    const words = normalize(text);
    if (!words || /\b(\p{L}+)\s+\1\s+\1\b/iu.test(words)) return reject("repetition");
    if (
      i &&
      words.length > 12 &&
      words === normalize(draft[i - 1]?.text ?? "") &&
      normalize(slot.text) !== normalize(slots[i - 1].text)
    )
      return reject("duplicate");
    if (line.speaker !== "Narrator") {
      const opening = words.replace(/^the /, "");
      const self = normalize(line.speaker).replace(/^the /, "");
      if (
        opening.startsWith(self + " ") ||
        (names.some((name) => opening.startsWith(name + " ")) && reports.test(opening)) ||
        /^(?:he|she|they) (?:asks|says|replies|answers|explains|reveals|decides)\b/.test(opening)
      )
        return reject("summary");
      if (/^(?:said|asked|replied|answered|whispered|shouted) (?:the )?\S+/i.test(text)) return reject("speaker_tag");
    }
    // An interrupted line may lose its last words, not its meaning.
    if (/[\u2014\u2013-]$/.test(text)) {
      const meant = terms(slot.text);
      if (
        line.speaker === "Narrator" ||
        i === slots.length - 1 ||
        slots[i + 1].speaker === line.speaker ||
        common(terms(text), meant) * 10 < meant.size * 6
      )
        return reject("cut_short");
    }
    // Do not turn a short response into a new speech, or invent quantities.
    if (text.length > Math.max(140, slot.text.length * 2)) return reject("excess_length");
    const figures = slot.text.match(/\p{N}+/gu) ?? [];
    if (JSON.stringify(text.match(/\p{N}+/gu) ?? []) !== JSON.stringify(figures)) return reject("changed_numbers");
    return { speaker: line.speaker, text };
  });
}

// A fixed cast alone cannot prevent a reply from arriving several turns early.
// Compare distinctive words within one continuous scene, never across chapters.
const filler = new Set(
  "the and but you your yours for that this what with there here they their them she him her his was are had have has would could should will can how why when then from just not all say said about into out very get let see who don".split(
    " ",
  ),
);
function terms(text: string) {
  return new Set(
    normalize(text)
      .split(" ")
      .filter((word) => word.length >= 3 && !filler.has(word)),
  );
}
function common(a: Set<string>, b: Set<string>) {
  let count = 0;
  for (const word of a) if (b.has(word)) count++;
  return count;
}

// Only give a narrated speech to an actor when its subject is unambiguous.
// Physical action and discoveries remain with the narrator.
export function stageCast<T extends Slot>(slots: T[]): T[] {
  const actors = [...new Set(slots.filter((t) => t.fixed).map((t) => t.speaker))];
  return slots.map((slot) => {
    if (slot.fixed) return slot;
    const subject =
      /^(?:(?:so|then|and) )?(?:the )?(.+?) (?:asked|told|promised|begged|greeted|warned|replied|said|complained|explained)\b/i.exec(
        slot.text,
      )?.[1];
    const matches = actors.filter((actor) => subject && normalize(actor).replace(/^the /, "") === normalize(subject));
    const reported = matches.length === 1 ? matches[0] : slot.speaker;
    return { ...slot, speaker: reported, fixed: true };
  });
}

export function continuity(slots: Slot[], draft: (Turn | null)[], rejected: Record<number, string>) {
  const source = slots.map((s) => terms(s.text));
  const words = draft.map((t) => terms(t?.text ?? ""));
  const result = draft.slice();
  const recovered: Record<number, number> = {};
  const question = (s: string) => /[?？]/.test(s);
  function drop(i: number, reason: string) {
    if (result[i]) rejected[i] ??= reason;
    result[i] = null;
  }

  // Look for an exchange that has slipped forward. Require two independent
  // matches at the same offset, in order, with matching actors and question
  // boundaries. Never use a single shared word to infer an actor or a move.
  const ahead = draft.map((t, i) => {
    if (!t || t.speaker === "Narrator") return 0;
    const own = common(words[i], source[i]);
    const matches = slots.flatMap((s, j) => {
      if (j <= i || s.speaker !== t.speaker || question(s.text) !== question(t.text)) return [];
      const shared = common(words[i], source[j]);
      return shared >= Math.max(2, own + 2) && shared * 2 >= Math.min(words[i].size, source[j].size) ? [j - i] : [];
    });
    return matches.length === 1 ? matches[0] : 0;
  });
  for (let i = 0; i < slots.length; i++) {
    const offset = ahead[i];
    if (!offset || !result[i]) continue;
    let last = i;
    for (let j = i + 1; j + offset < slots.length && j <= last + 2; j++) {
      if (!draft[j] || draft[j]?.speaker !== slots[j + offset].speaker || slots[j + offset].speaker === "Narrator")
        break;
      if (ahead[j] === offset) last = j;
    }
    if (last === i) {
      drop(i, "early_disclosure");
      continue;
    }
    const end = last + offset;
    if (slots.slice(i, end + 1).some((s) => s.speaker === "Narrator")) {
      drop(i, "early_disclosure");
      continue;
    }
    for (let j = i; j <= end; j++) drop(j, "shifted_exchange");
    for (let j = i; j <= last; j++) {
      const to = j + offset;
      const t = draft[j]!;
      if (question(t.text) !== question(slots[to].text) || !common(words[j], source[to])) continue;
      result[to] = t;
      delete rejected[to];
      recovered[to] = j;
    }
    i = end;
  }

  // The same object often connects a discovery to its follow-up question.
  // Preserve it in both parts even if one was already restored from source.
  for (let i = 1; i < slots.length; i++) {
    if (slots[i - 1].speaker !== "Narrator" || !question(slots[i].text)) continue;
    const clue = [...source[i]].filter((w) => source[i - 1].has(w));
    if (!clue.length) continue;
    if (!clue.some((w) => words[i - 1].has(w))) drop(i - 1, "missing_setup");
    if (!clue.some((w) => words[i].has(w))) drop(i, "missing_question_subject");
  }
  for (let i = 0; i < slots.length; i++) {
    const line = result[i];
    if (line && question(slots[i].text) && !question(line.text)) {
      drop(i, "lost_question");
      continue;
    }
    // A condensed introduction may already include the next passage.
    // Restore the original boundary if its details will be heard again.
    if (line && slots[i].speaker === "Narrator" && slots[i + 1]?.speaker === "Narrator") {
      const next = terms((result[i + 1] ?? slots[i + 1]).text);
      const spill = [...words[i]].filter((w) => !source[i].has(w) && source[i + 1].has(w) && next.has(w));
      if (spill.length >= 2) {
        drop(i, "overlapping_setup");
        continue;
      }
    }
    // Check repeated explanations against what will actually play, including
    // original lines restored after a missing or rejected reply.
    for (let j = Math.max(0, i - 3); j < i; j++) {
      if (slots[j].speaker !== slots[i].speaker) continue;
      const a = terms((result[j] ?? slots[j]).text),
        b = terms((line ?? slots[i]).text);
      const overlap = common(a, b);
      if (overlap < 3 || overlap * 3 < 2 * Math.min(a.size, b.size) || common(source[j], source[i]) >= overlap)
        continue;
      if ((!line || common(a, source[j]) < common(a, source[i])) && result[j]) drop(j, "duplicate_explanation");
      else drop(i, "duplicate_explanation");
    }
  }
  return { result, recovered };
}

// How people talk: "I'm", not "I am". General English only. A rule that fits one book or one sentence does not belong here.
const contractions: Record<string, string> = {
  "i am": "I'm",
  "i will": "I'll",
  "i would": "I'd",
  "you are": "you're",
  "you will": "you'll",
  "we are": "we're",
  "we will": "we'll",
  "they are": "they're",
  "they will": "they'll",
  "it is": "it's",
  "what is": "what's",
  "that is": "that's",
  "there is": "there's",
  "do not": "don't",
  "does not": "doesn't",
  cannot: "can't",
  "will not": "won't",
  "is not": "isn't",
  "would not": "wouldn't",
};
// Never before a last "it": nobody says "What's it?"
const contract = new RegExp("\\b(?:" + Object.keys(contractions).join("|") + ")\\b(?= [a-z])(?! it\\b[?.!,])", "gi");
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

function conversational(text: string) {
  return (
    text
      .replace(/^["“‘]|["”’]$/gu, "")
      .replace(/,$/, ".")
      .replace(/; /g, ". ")
      // Two joined lines can leave "choose!— What".
      .replace(/([.!?])\s*\u2014\s+(?=\p{Lu})/gu, "$1 ")
      .replace(/([.!?] )([a-z])/g, (_, end, c) => end + cap(c))
      .replace(/\b(I|You|We|They|He|She|It) (would|could|should|did|does|was|were) not (?=[a-z])/g, "$1 $2n't ")
      .replace(contract, (match, offset, original) => {
        // Keep stressed auxiliaries and conditional inversions intact.
        if (/\bas $/i.test(original.slice(0, offset))) return match;
        const short = contractions[match.toLowerCase()];
        return /^[A-Z]/.test(match) ? cap(short) : short;
      })
  );
}

export function spokenEdit(slots: Slot[], language: Language): (Turn | null)[] {
  if (language !== "en" || new Set(slots.filter((s) => s.fixed).map((s) => s.speaker)).size < 2) {
    return slots.map(() => null);
  }
  return slots.map(({ speaker, text, fixed }) => {
    const words = fixed ? conversational(text) : text;
    return words && normalize(words) !== normalize(text) ? { speaker, text: words } : null;
  });
}

// Use the existing casting votes before paying for any writing. Older cached
// analyses lack genre, so check for an enacted exchange with attribution.
export function sceneGenre(passages: { source: string; dialogue?: boolean }[], parts: Turn[], votes: string[] = []) {
  const fiction = votes.filter((v) => v === "fiction").length;
  const factual = votes.filter((v) => v === "nonfiction").length;
  if (factual >= 2) return "nonfiction";
  if (fiction >= 2) return "fiction";
  const prose = passages
    .filter((p) => !p.dialogue)
    .map((p) => p.source)
    .join(" ");
  if (
    /\b(?:interview transcript|learning objectives?|worked example|api reference|exercise \d|multiple choice|press conference)\b/i.test(
      prose,
    )
  )
    return "nonfiction";
  if (factual) return "uncertain";
  if (fiction) return "fiction";
  const actors = new Set(
    parts.filter((p, i) => passages[i]?.dialogue && p.speaker !== "Narrator").map((p) => p.speaker),
  );
  const tags = prose.match(
    /\b(?:said|asked|replied|answered|cried|whispered|shouted|murmured|exclaimed)\b|कहा|पूछा|बोला|అన్నాడు|అంది|అడిగాడు/giu,
  );
  return actors.size >= 2 && (tags?.length ?? 0) >= 2 ? "fiction" : "uncertain";
}

const sentences = (text: string) => text.split(/(?<=[.!?])\s+/);

// Spoken polish comes after continuity checks. It cannot change speakers,
// reorder turns or replace a missing line with another actor's dialogue.
export function polishDialogue(slots: Slot[], checked: (Turn | null)[], fallback: (Turn | null)[], language: Language) {
  const selected = slots.map((s, i) => checked[i] ?? fallback[i] ?? { speaker: s.speaker, text: s.text });
  if (language !== "en") return selected;
  return selected.map((turn) => {
    const { speaker, text } = turn;
    // Quotes inside a line belong to someone else, so leave it as it is.
    if (speaker === "Narrator" || /["\u201c\u201d]/.test(text.slice(1, -1))) return turn;
    const line = conversational(text);
    return line && line.length <= 800 ? { speaker, text: line } : turn;
  });
}

const shortReplies = [
  ["hello", "hi", "hey"],
  ["goodbye", "bye", "farewell"],
  ["yes", "yeah", "yep"],
  ["no", "nope"],
  ["stop", "wait", "halt"],
  ["go", "run", "hurry"],
  ["help"],
];

// Review the actual spoken text. A rejected rewrite can only become its
// source, so even cascading corrections terminate after at most N drops.
export function reviewScene(
  source: Slot[],
  actors: Slot[],
  proposed: Turn[],
  spans: string[][],
  language: Language,
  disclosures: (lines: Turn[]) => Record<number, string>,
) {
  const rejected: Record<number, string> = {};
  const lines = proposed.slice();
  const negative = (s: string) =>
    /(?:\b(?:never|not|cannot|no|nothing|without|neither|nor)\b|n['’]t\b)/i.test(s) ||
    /(?:^|\s)(?:नहीं|मत|नही|లేదు|కాదు|వద్దు)(?=\s|[।.!?,]|$)/u.test(s);
  for (;;) {
    const reasons: Record<number, string> = {};
    const valid = checkScript(actors, lines, language, reasons);
    const { result, recovered } = continuity(actors, valid, reasons);
    Object.assign(reasons, disclosures(lines));
    let changed = false;
    for (const [i, line] of lines.entries()) {
      const original = source[i];
      if (original.text === line.text && original.speaker === line.speaker) continue;
      const text = line.text;
      const said = terms(text);
      if (!result[i] || i in recovered) reasons[i] ??= "continuity";
      if (negative(original.text) !== negative(text)) reasons[i] ??= "changed_negation";
      // The narrator may drop "after a while" or "if you had been watching", but never a rule.
      const rules =
        line.speaker === "Narrator"
          ? /\b(?:unless|except|must)\b/g
          : /\b(?:unless|only|until|before|after|if|except|must)\b/g;
      const conditions = language === "en" ? (original.text.toLowerCase().match(rules) ?? []) : [];
      if (conditions.length) {
        if (
          conditions.some(
            (word) => !normalize(text).split(" ").includes(word) && !(word === "must" && /\bhave to\b/i.test(text)),
          )
        )
          reasons[i] ??= "lost_condition";
      }
      // A narrator who shortens a long description keeps at least one of its pictures. An actor keeps every thought.
      const kept = line.speaker === "Narrator" && spans[i].some((span) => common(terms(span), said) >= 2);
      for (const span of spans[i]) {
        const anchor = terms(span);
        if (!kept && (anchor.size >= 3 || (spans[i].length > 1 && anchor.size)) && !common(anchor, said))
          reasons[i] ??= "missing_beat";
      }
      if (language === "en") {
        const reply = normalize(original.text);
        const sameIntent = shortReplies.find((group) => group.includes(reply));
        if (
          sameIntent &&
          !normalize(text)
            .split(" ")
            .some((word) => sameIntent.includes(word))
        )
          reasons[i] ??= "changed_reply";
      }
      if (
        line.speaker === "Narrator" &&
        sentences(text).some((sentence) => {
          // More than a third of the words must come from the book, or it is a new picture we made up.
          const own = terms(sentence);
          return own.size && common(own, terms(original.text)) * 3 <= own.size;
        })
      )
        reasons[i] ??= "unsupported_narration";
      if (
        /(?:^|\s)(?:SFX|INT|EXT|CUT TO|VOICEOVER):|(?:\p{L}[\p{L}\p{M}]*\s+){60}/u.test(text) ||
        /(?:[.!?।]\s*){5,}|[|#_~]/u.test(text)
      )
        reasons[i] ??= "read_aloud";
      if (!reasons[i]) continue;
      rejected[i] = reasons[i];
      lines[i] = { speaker: original.speaker, text: original.text };
      changed = true;
    }
    if (!changed) return { lines, rejected };
  }
}
