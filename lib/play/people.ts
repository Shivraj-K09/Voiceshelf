/* Who is in the story: their names, nicknames, titles and families. */
import type { Profile } from "@/lib/voices/casting";

export type Person = Profile & {
  name: string;
  aliases: string[];
  sources?: string[];
  /** From reading the whole book: who they are to the others, what they are like, and how they talk. */
  who?: string;
  nature?: string;
  speech?: string;
};

export const clean = (s: string) =>
  s
    .normalize("NFKC")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/\s+/g, " ")
    .trim();
export const key = (s: string) => clean(s).toLowerCase();
const placeholder =
  /^(?:the narrator|narr\w*|none|no one|nobody|somebody|some(?:one)?|unknown.*|unresolved|speaker.*|character.*|prose|he|she|they|it|i|you|both|all|everyone|voice|other)$/iu;
export const valid = (s: string) =>
  /\p{L}/u.test(s) && s.length <= 80 && !placeholder.test(s) && /^[\p{L}\p{M} .'-]+$/u.test(s) && !/\band\b/i.test(s);
export const role =
  /^(?:(?:the|a|an) )?(?:boy|girl|man|woman|child|mother|father|mum|mom|dad|papa|grandmother|grandfather|nana|granny|grandpa|grandma|captain|stranger|lady|sir)$/i;
export const plausible = (s: string) =>
  valid(s) &&
  (role.test(s) ||
    /^(?:\p{Lu}[\p{L}.'-]*)(?: (?:\p{Lu}[\p{L}.'-]*|mother|father)){0,3}$/u.test(s) ||
    /[^\p{Script=Latin}\p{P} ]/u.test(s));

export const titled = (name: string) =>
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
  const couple = (name: string) => titled(name) && titled(k) && titled(name) !== titled(k);
  const matches = people.filter(
    (p) =>
      !couple(p.name) &&
      (bare(p.name) === bare(k) ||
        p.aliases.some((a) => key(a) === k) ||
        (!role.test(k) && (bare(p.name).split(" ").includes(bare(k)) || bare(k).startsWith(bare(p.name) + " ")))),
  );
  if (matches.length === 1) return matches[0];
}

/** Is somebody named here? "King" is not in "looking", and a gardener called Two is not in "two feet". */
export const namedIn = (text: string, name: string) =>
  new RegExp(
    `(?<![\\p{L}\\p{M}\\p{N}])${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{M}\\p{N}])`,
    "u",
  ).test(text);

type Met = { lines: string[]; dialogue: number[]; context: string[]; ahead: string[] };

/**
 * Everyone in a scene: those we know, and those it introduces. The model suggests names, and only names the text
 * supports are kept. Nobody in `memory` is changed.
 */
export function meetPeople(
  { lines, dialogue, context, ahead }: Met,
  proposed: Person[],
  labels: string[],
  memory: Person[],
) {
  const evidence = " " + key([...context, ...lines, ...ahead].join(" ")).replace(/[^\p{L}\p{M}'-]+/gu, " ") + " ";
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
  for (const proposal of proposed) {
    const names = [proposal.name, ...proposal.aliases].map(clean).filter((s) => supported(s) || lookup(memory, s));
    if (!names.length || !valid(clean(proposal.name))) continue;
    const name = names.find((s) => !role.test(s) && /^\p{Lu}/u.test(s)) ?? names[0];
    if (!plausible(name)) continue;
    let person = lookup(people, name);
    if (!person && !/^\p{Lu}/u.test(name)) {
      person = names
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
    if (!person.voiceHint || person.voiceHint === "unknown") person.voiceHint = proposal.voiceHint;
    if (!person.tone || person.tone === "neutral") person.tone = proposal.tone;
    for (const label of names) {
      if (!plausible(label)) continue;
      const prior = lookup(people, label);
      if (prior && prior !== person) continue;
      if (key(label) !== key(person.name) && !person.aliases.includes(label) && person.aliases.length < 12)
        person.aliases.push(label);
      local.set(key(label), person);
    }
  }
  const find = (s: string) => lookup(people, s) ?? local.get(key(s));
  // Explicit introductions supply a stable name even when the model labels
  // someone by their role before the reader learns their name.
  for (const line of lines) {
    for (const match of line.matchAll(/\b(?:[Hh]is|[Hh]er|[Tt]heir|[Mm]y) name (?:is|was) (\p{Lu}[\p{L}'-]+)/gu)) {
      const name = match[1];
      const descriptor = line
        .slice(0, match.index)
        .match(/\b(boy|girl|man|woman|child)\b[^.!?]*\.\s*$/i)?.[1]
        ?.toLowerCase();
      let person = find(name);
      if (!person && descriptor) {
        person = find(descriptor);
        if (person && !memory.some((m) => m.name === person!.name) && role.test(person.name)) person.name = name;
      }
      if (!person) {
        person = { name, aliases: [] };
        people.push(person);
      }
      if (descriptor) {
        local.set(descriptor, person);
        if (!person.aliases.includes(descriptor) && person.aliases.length < 12) person.aliases.push(descriptor);
        if (["boy", "girl"].includes(descriptor)) person.age = "child";
        if (descriptor !== "child") person.voiceHint = ["boy", "man"].includes(descriptor) ? "male" : "female";
      }
    }
  }
  for (const speaker of labels) {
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
    const intro = lines.filter((s, i) => !dialogue.includes(i) && s.includes(person.name));
    for (const line of intro) {
      const after = line.slice(
        line.indexOf(person.name) + person.name.length,
        line.indexOf(person.name) + person.name.length + 160,
      );
      const title = after.match(
        /(?:\b(?:a|an|the)\s+(?:[\p{Ll}-]+ ){0,3})(captain|doctor|professor|inspector|officer|detective)\b/iu,
      )?.[1];
      if (title && !find(title) && person.aliases.length < 12) person.aliases.push(title);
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

  const mentioned = (s: string) => {
    const words = " " + key(s).replace(/[^\p{L}\p{M}'-]+/gu, " ") + " ";
    return people.filter((p) => {
      const firstName = p.name.split(" ")[0];
      const labels = [p.name, ...p.aliases];
      if (
        firstName.length > 2 &&
        !/^(Mrs|Miss|Prof|Sir|Lady|Captain|Doctor|Inspector)$/i.test(firstName) &&
        lookup(people, firstName) === p
      )
        labels.push(firstName);
      return labels.some((a) => words.includes(" " + key(a) + " "));
    });
  };

  /** "Nana" belongs to the one person who can be a grandmother here. Two candidates, and nobody gets it. */
  function bindGrandparents() {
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
        (p) => !role.test(p.name) && (honorific.test(p.name) || (p.age === "older" && p.voiceHint === gender)),
      );
      if (candidates.length !== 1) continue;
      const elder = candidates[0];
      for (const term of terms) {
        if (!evidence.includes(" " + term + " ") || find(term) || elder.aliases.length >= 12) continue;
        elder.aliases.push(term);
      }
    }
  }

  return { people, find, mentioned, relative, supported, bindGrandparents };
}
