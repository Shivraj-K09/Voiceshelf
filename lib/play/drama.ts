/*
 * Writes a scene again as a radio play. People and what they say carry the story, and the narrator is almost silent.
 * One request writes a whole scene. Everything here checks that the answer is about the people of this book.
 */
import type { Passage } from "@/lib/books/read-book";
import { writtenIn, type Language } from "@/lib/languages";
import { kinds, type Kind, type VoiceHint } from "@/lib/voices/casting";
import { key, lookup, type Person } from "./people";

export type Line = { speaker: string; say: string };
export type Drama = { people: Person[]; lines: Line[] };

const long = 3800;

/** The next stretch to write: titles and bridges first, then a scene that ends where a paragraph ends. */
export function dramaScene(passages: Passage[], start: number) {
  let body = start;
  while (passages[body]?.heading || passages[body]?.bridge) body++;
  const paragraphs = passages.some((p) => p.opens);
  let end = body;
  let letters = 0;
  for (; end < passages.length; end++) {
    const passage = passages[end];
    if (passage.heading || passage.bridge) break;
    const between = paragraphs ? passage.opens : !(passage.dialogue && passages[end - 1]?.dialogue);
    if ((letters >= long && between) || letters >= long * 1.5) break;
    letters += passage.source.length;
  }
  const text = passages
    .slice(body, end)
    .map((p, i) => (i && p.opens ? "\n\n" : i ? " " : "") + p.source)
    .join("");
  return { body, end, text };
}

const plain = (s: string) => " " + key(s).replace(/[^\p{L}\p{M}\p{N}]+/gu, " ") + " ";
const titleCase = (s: string) =>
  s === s.toUpperCase() ? s.toLowerCase().replace(/(?<![\p{L}\p{M}'’])\p{Ll}/gu, (c) => c.toUpperCase()) : s;

/** "Augrh!" is a sound on paper and a strange noise from a computer voice. The words after it already carry the feeling. */
const noise =
  /(^|[.!?]\s+)(?:a+h+|o+h+|u+g+h+|a+u*g+r*h+|h+m+|h+a+|f+a+u+g+h+|p+a+h+|b+a+h+|e+h+)(?:[,!.]+\s*(?:a+h+|h+a+)?)*(?:[,!.]\s*|$)/giu;
const withoutNoise = (say: string) =>
  say
    .replace(noise, "$1")
    .trim()
    .replace(/(^|[.!?]\s+)(\p{Ll})/gu, (_, before, letter) => before + letter.toUpperCase());

/** The writer sometimes describes somebody with a word of its own. Then the notes from the whole book decide. */
function kindFromNotes({ tone, depth, nature = "" }: Partial<Person>): Kind {
  if (/\b(?:cruel|evil|menacing|ruthless|vicious|murderous|dangerous|villain)/i.test(nature)) return "dangerous";
  if (tone === "intense" && depth?.includes("deep")) return "dangerous";
  if (/\b(?:loving|caring|motherly|tender)\b/i.test(nature)) return "loving";
  if (/\bwise\b/i.test(nature)) return "wise";
  return "ordinary";
}

/** A voice sounds best with whole thoughts, so a very long speech is only cut between sentences. */
function breaths(say: string) {
  const list: string[] = [];
  for (const sentence of say.split(/(?<=[.!?\u0964])\s+/u)) {
    const last = list.at(-1);
    if (last !== undefined && last.length + sentence.length < 600) list[list.length - 1] = last + " " + sentence;
    else list.push(sentence);
  }
  return list.every((part) => part.length <= 800) ? list : undefined;
}

/** Reads "NAME | words" lines. Returns nothing when the scene is not good enough to pay a voice for. */
export function readDrama(answer: string, text: string, known: Person[], language: Language): Drama | undefined {
  const rows = answer
    .replace(/\r/g, "")
    .split("\n")
    .map((row) =>
      row
        .replace(/^[\s*#>-]+|\*+/g, "")
        .split("|")
        .map((part) => part.trim()),
    )
    .filter((row) => row.length > 1 && row[0] && row[0].length <= 60);
  const scene = plain(text);
  const people: Person[] = [];
  const who = (label: string) => {
    if (/^(?:the )?narrator$/i.test(label)) return "Narrator";
    const name = titleCase(label);
    const person = lookup(known, name) ?? lookup(people, name);
    if (person) return person.name;
    // Somebody new has to be in the scene, by name or by what the book calls them.
    const words = plain(name).trim().split(" ");
    if (!words.length || !words.every((word) => scene.includes(" " + word + " "))) return undefined;
    people.push({ name, aliases: [] });
    return name;
  };
  const about = new Map<string, Partial<Person>>();
  const lines: Line[] = [];
  for (const row of rows) {
    const cells = /^person$/i.test(row[0]) ? row.slice(1) : row;
    const facts = cells.slice(1).map((cell) => cell.toLowerCase());
    // "Shere Khan | man | adult | dangerous" describes somebody. Everything else is speech.
    if (!lines.length && facts.every((fact) => fact.length < 16 && !/[.!?\u0964]/u.test(fact))) {
      const kind = kinds.find((k) => facts.includes(k)) as Kind | undefined;
      const name = kind && who(cells[0]);
      if (!name || name === "Narrator") continue;
      const voiceHint: VoiceHint = facts.some((f) => /^(?:woman|girl|female)$/.test(f))
        ? "female"
        : facts.some((f) => /^(?:man|boy|male)$/.test(f))
          ? "male"
          : "unknown";
      const age = facts.includes("old") ? "older" : facts.includes("child") ? "child" : undefined;
      about.set(name, { kind, voiceHint, ...(age && { age }) });
      continue;
    }
    const speaker = who(cells[0]);
    // Notes for an actor are not words to say.
    const say = withoutNoise(
      cells
        .slice(1)
        .join(" ")
        .replace(/\([^)]*\)|\[[^\]]*\]/g, " ")
        .replace(/^["“‘]+|["”’]+$/g, "")
        .replace(/\s+/g, " ")
        .trim(),
    );
    if (!speaker) return undefined;
    if (!/\p{L}/u.test(say)) continue;
    const parts = breaths(say);
    if (!parts || !writtenIn(language, say)) return undefined;
    lines.push(...parts.map((part) => ({ speaker, say: part })));
  }
  const spoken = lines.reduce((sum, line) => sum + line.say.length, 0);
  const told = lines.reduce((sum, line) => sum + (line.speaker === "Narrator" ? line.say.length : 0), 0);
  const actors = new Set(lines.map((line) => line.speaker).filter((name) => name !== "Narrator"));
  if (!actors.size || lines.length < 2) return undefined;
  // Too short loses the story, too long invents one, and a narrator who tells everything is not a play.
  if (spoken < text.length * 0.15 || spoken > Math.max(400, text.length * 1.4) || told > spoken * 0.35)
    return undefined;
  const cast = [...actors].map((name) => {
    const old = lookup(known, name) ?? people.find((p) => p.name === name) ?? { name, aliases: [] };
    const fresh = about.get(name) ?? {};
    const sure = old.voiceHint && old.voiceHint !== "unknown";
    return {
      ...old,
      kind: old.kind ?? fresh.kind ?? kindFromNotes(old),
      voiceHint: sure ? old.voiceHint : (fresh.voiceHint ?? "unknown"),
      age: old.age && old.age !== "unknown" ? old.age : (fresh.age ?? old.age),
    };
  });
  return { people: cast, lines };
}
