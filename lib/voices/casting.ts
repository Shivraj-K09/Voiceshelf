import type { Voice } from "./sarvam";
import type { Language } from "@/lib/languages";

export type VoiceHint = "male" | "female" | "unknown";
export const ages = ["child", "teen", "adult", "older", "unknown"] as const;
export const tones = ["playful", "gentle", "calm", "bold", "intense", "neutral"] as const;
export type Profile = {
  age?: (typeof ages)[number];
  tone?: (typeof tones)[number];
  voiceHint?: VoiceHint;
  /** Real age, when the whole book has been read. "Child" alone cannot tell a boy of four from a girl of twelve. */
  years?: number;
};
/** `pitch` is the steady lift this actor uses for the whole book. */
export type Assignment = Profile & { speaker: string; voice: Voice; pitch?: number; tempo?: number };

type Actor = { voice: Voice; gender: "male" | "female"; pitch: number; lively: number; seconds: number; note: string };
const actor = (
  voice: Voice,
  gender: Actor["gender"],
  pitch: number,
  lively: number,
  seconds: number,
  note: string,
): Actor => ({ voice, gender, pitch, lively, seconds, note });

/**
 * Everyone who can speak for Bulbul v3. Measured from Sarvam's own samples, where all of them say the same sentence:
 * the height of the voice in Hz, how much it moves in semitones, and how many seconds the sentence took.
 */
const actors: Actor[] = [
  actor("kavitha", "female", 253, 2.9, 8.9, "Light and high"),
  actor("pooja", "female", 229, 3.9, 6.1, "Quick and bright"),
  actor("shruti", "female", 229, 3.3, 7.0, "Clear and forward"),
  actor("shreya", "female", 217, 3.7, 6.6, "Full and lively"),
  actor("ritu", "female", 216, 3.4, 6.8, "Soft and youthful"),
  actor("ishita", "female", 211, 3.6, 6.4, "Warm and lively"),
  actor("kavya", "female", 207, 2.3, 7.2, "Clear and level"),
  actor("roopa", "female", 203, 2.3, 8.5, "Rounded and dry"),
  actor("suhani", "female", 202, 3.2, 7.2, "Bright and lilting"),
  actor("tanya", "female", 197, 2.8, 7.8, "Balanced and clear"),
  actor("rupali", "female", 194, 3.6, 8.2, "Slow and expressive"),
  actor("simran", "female", 194, 3.0, 7.0, "Direct and assured"),
  actor("priya", "female", 186, 2.7, 7.4, "Low and composed"),
  actor("neha", "female", 183, 4.0, 9.4, "Very slow and breathy"),
  actor("dev", "male", 212, 3.7, 7.1, "A boyish voice"),
  actor("tarun", "male", 183, 4.0, 6.5, "Young and lively"),
  actor("rohan", "male", 170, 3.6, 7.4, "Young and rising"),
  actor("manan", "male", 153, 2.6, 6.9, "Bright and brisk"),
  actor("ashutosh", "male", 145, 3.4, 6.8, "Soft and friendly"),
  actor("sumit", "male", 137, 3.5, 5.8, "Quick and expressive"),
  actor("advait", "male", 137, 2.3, 6.3, "Even and clear"),
  actor("rahul", "male", 136, 3.0, 7.3, "Plain and direct"),
  actor("rehan", "male", 134, 3.4, 6.8, "Lively"),
  actor("vijay", "male", 127, 3.2, 7.2, "Smooth"),
  actor("amit", "male", 121, 2.3, 6.1, "Quick and level"),
  actor("aayan", "male", 118, 2.7, 5.2, "Quick and easy"),
  actor("shubh", "male", 118, 3.3, 5.8, "Low and warm"),
  actor("ratan", "male", 117, 2.8, 5.1, "Firm and clear"),
  actor("anand", "male", 117, 3.3, 7.2, "Deep and steady"),
  actor("sunny", "male", 115, 3.0, 7.0, "Deep and dramatic"),
  actor("gokul", "male", 114, 3.3, 7.7, "Warm and patient"),
  actor("soham", "male", 112, 3.3, 7.7, "Low and composed"),
  actor("mohit", "male", 109, 2.9, 7.6, "Low and calm"),
  actor("varun", "male", 107, 2.6, 7.7, "Dark, for villains"),
  actor("kabir", "male", 104, 2.7, 6.6, "Deep and easy"),
  actor("mani", "male", 100, 3.1, 8.1, "Rough and slow"),
  actor("aditya", "male", 100, 2.8, 8.4, "Very deep and slow"),
];
const byVoice = new Map(actors.map((a) => [a.voice, a]));

/**
 * Who tells the story, and who to trust first. English lists the actors people have heard in a full scene and liked.
 * Others can drift between lines, so they only get a part when these are taken. Hindi and Telugu follow Sarvam's advice.
 */
const languageCast: Record<Language, { narrator: Voice; trusted: Voice[] }> = {
  en: { narrator: "ratan", trusted: ["ratan", "ishita", "roopa", "ashutosh", "suhani"] },
  hi: { narrator: "shubh", trusted: ["shubh", "ashutosh", "priya", "suhani"] },
  te: { narrator: "shubh", trusted: ["shubh", "ratan", "neha", "priya"] },
};

/** Books saved before Bulbul v3 keep their recorded voices, which have longer names such as "nupur_en_kids". */
const earlier = {
  en: ["shubh_en_audiobook", "nupur_en_kids", "rustom_en_suspense", "varun_en_suspense"],
  hi: ["shubh_hi_stories_mixed", "ritu_hi_kids", "ratan_hi_documentary", "ratan_hi_latenight"],
  te: ["kavitha_te_narration", "pooja_te_conversation", "tarun_te_narration", "mukul_hi_suspense"],
} as const satisfies Record<Language, readonly Voice[]>;

export const voices = actors.map((a) => a.voice);
export const isVoice = (value: unknown): value is Voice =>
  typeof value === "string" && /^[a-z]+(?:_[a-z]+)*$/.test(value) && value.length < 60;
export const identity = (voice: Voice) => voice.split("_")[0];

export function voiceLabel(voice: Voice) {
  const name = identity(voice);
  const note = byVoice.get(voice)?.note ?? voice.split("_").slice(2).join(" ");
  return name[0].toUpperCase() + name.slice(1) + (note && " - " + note);
}

/** How high a voice people expect, by age. Children are high, and boys drop at about thirteen. */
const expected = {
  female: [
    [5, 300],
    [9, 280],
    [13, 250],
    [18, 225],
    [35, 208],
    [60, 198],
    [200, 185],
  ],
  male: [
    [5, 290],
    [9, 262],
    [13, 225],
    [18, 160],
    [35, 125],
    [60, 113],
    [200, 128],
  ],
} as const;
const typical = { child: 8, teen: 15, adult: 34, older: 70, unknown: 34 };

type Fit = { voice: Voice; pitch: number; miss: number };
/** How well an actor fits a person, and the small lift they need. The lower the miss, the better. */
function fit(person: Profile, { voice, gender, pitch, lively, seconds }: Actor, trusted: boolean): Fit {
  const years = person.years ?? typical[person.age ?? "unknown"];
  const hint = person.voiceHint === "unknown" ? undefined : person.voiceHint;
  const target = expected[hint ?? gender].find(([until]) => years <= until)![1];
  // A lift of 0.1 raises a voice by about 14 percent. More than 0.26 stops sounding like a person.
  const wanted = (target / pitch - 1) / 1.4;
  const lift = Math.round(Math.max(-0.06, Math.min(0.26, wanted)) * 50) / 50;
  const semitones = Math.abs(12 * Math.log2(target / (pitch * (1 + 1.4 * lift))));
  // Before a boy's voice breaks, a woman can play him. After that nobody would believe it.
  let miss = semitones * 6 + Math.abs(lift) * 60 + (hint && gender !== hint ? (years <= 12 ? 4 : 200) : 0);
  const bold = person.tone === "playful" || person.tone === "bold" || person.tone === "intense";
  const quiet = person.tone === "calm" || person.tone === "gentle";
  if (bold) miss += Math.max(0, 3.4 - lively) * 8;
  if (quiet) miss += Math.max(0, lively - 3.2) * 6;
  miss += Math.max(0, years >= 60 ? 6.8 - seconds : years <= 16 ? seconds - 7.4 : 0) * 5;
  if (voice === "varun") miss += person.tone === "intense" ? -10 : 40;
  // Neha drifts from high to low between lines, so she sounded like two people.
  if (voice === "neha") miss += 30;
  // Trust what people liked, but only when the actor hardly has to change for the part.
  if (trusted && Math.abs(lift) <= 0.06) miss -= 3;
  return { voice, pitch: lift, miss };
}

/**
 * Bulbul v3 has only grown-up voices. These come from Bulbul v4 Flash, and sound closest to an old person or a small
 * child without any change to the sound. Each plays one part in a book. After that the measured voices take over.
 */
const special: { voice: Voice; gender?: "male" | "female"; from: number; until: number }[] = [
  { voice: "mani_hi_conversational", gender: "male", from: 60, until: 130 },
  { voice: "aparna_en_companion", gender: "female", from: 60, until: 130 },
  { voice: "nupur_en_kids", from: 0, until: 11 },
];

/** Old people take their time, and small children hurry a little. */
export function ageTempo(person: Profile) {
  const years = person.years ?? typical[person.age ?? "unknown"];
  return years >= 60 ? 0.9 : years <= 11 ? 1.03 : 1;
}

/** The best voices for a person, best first. An actor who already has a part is left out. */
export function rankedVoices(language: Language, person: Profile, used: Set<string>): Voice[] {
  const years = person.years ?? typical[person.age ?? "unknown"];
  const first = special
    .filter(({ voice, gender, from, until }) => {
      const fits = !gender || !person.voiceHint || person.voiceHint === "unknown" || person.voiceHint === gender;
      return years >= from && years <= until && fits && !used.has(identity(voice));
    })
    .map((s) => s.voice);
  const rest = actors
    .filter((a) => !used.has(identity(a.voice)))
    .map((a) => fit(person, a, languageCast[language].trusted.includes(a.voice)))
    .sort((a, b) => a.miss - b.miss)
    .map((f) => f.voice);
  return [...first, ...rest];
}

/** The lift an actor needs to play this person. Voices from before Bulbul v3 are left alone. */
export function voicePitch(voice: Voice, person: Profile) {
  const found = byVoice.get(voice);
  return found ? fit(person, found, false).pitch : 0;
}

// One vote per analysis. A tie is unknown, never a random first answer.
export function profileConsensus(profiles: Profile[]): Profile {
  function majority<T extends string>(values: (T | undefined)[], unknown: T): T {
    const known = values.filter((v) => v && v !== unknown);
    return known.find((v) => known.filter((other) => other === v).length > known.length / 2) ?? unknown;
  }
  return {
    age: majority(
      profiles.map((p) => p.age),
      "unknown",
    ),
    tone: majority(
      profiles.map((p) => p.tone),
      "neutral",
    ),
    voiceHint: majority(
      profiles.map((p) => p.voiceHint),
      "unknown",
    ),
  };
}

export function initialCast(language: Language): Assignment[] {
  return [{ speaker: "Narrator", voice: languageCast[language].narrator }];
}

export function restoreCast(language: Language, names: string[], recorded: { speaker: string }[]) {
  const assignments: Assignment[] = [{ speaker: "Narrator", voice: earlier[language][0] }];
  const heard = new Set(recorded.map((part) => part.speaker));
  names.slice(1).forEach((speaker, index) => {
    if (heard.has(speaker)) assignments.push({ speaker, voice: earlier[language][1 + (index % 3)] });
  });
  return assignments;
}

export function assignVoice(
  assignments: Assignment[],
  language: Language,
  speaker: string,
  hint: VoiceHint = "unknown",
  history: { speaker: string }[] = [],
  profile: Profile = {},
): Voice {
  const existing = assignments.find((a) => a.speaker === speaker);
  if (existing) return existing.voice;

  const used = new Set(assignments.map((a) => identity(a.voice)));
  const preferences = { ...profile, voiceHint: hint };
  let voice = rankedVoices(language, preferences, used)[0];
  if (!voice) {
    // Beyond the available actors, avoid recent dialogue partners and leads.
    const byName = new Map(assignments.map((a) => [a.speaker, identity(a.voice)]));
    const weights = new Map<string, number>();
    history.forEach(({ speaker }, i) => {
      const actor = byName.get(speaker);
      if (actor) weights.set(actor, (weights.get(actor) ?? 0) + (i >= history.length - 20 ? history.length + 1 : 1));
    });
    const narrator = identity(assignments[0].voice);
    voice = rankedVoices(language, preferences, new Set([narrator])).sort(
      (a, b) => (weights.get(identity(a)) ?? 0) - (weights.get(identity(b)) ?? 0),
    )[0];
  }
  assignments.push({
    ...preferences,
    speaker,
    voice,
    pitch: voicePitch(voice, preferences),
    tempo: ageTempo(preferences),
  });
  return voice;
}
