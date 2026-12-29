import type { Voice } from "./sarvam";
import type { Language } from "@/lib/languages";

export type VoiceHint = "male" | "female" | "unknown";
export const ages = ["child", "teen", "adult", "older", "unknown"] as const;
/** How a listener imagines somebody: a tiger is very deep, a mouse is light. */
export const depths = ["very deep", "deep", "middle", "light"] as const;
/** What somebody is like in the story. It decides the style of their voice. */
export const kinds = ["dangerous", "loving", "wise", "brave", "clever", "funny", "scared", "ordinary"] as const;
export type Kind = (typeof kinds)[number];
export const tones = ["playful", "gentle", "calm", "bold", "intense", "neutral"] as const;
export type Profile = {
  age?: (typeof ages)[number];
  tone?: (typeof tones)[number];
  voiceHint?: VoiceHint;
  depth?: (typeof depths)[number];
  /** Known when the scene was written as a play. Then the voice comes from the style voices below. */
  kind?: Kind;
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
 * Others can drift between lines, so they only get a part when these are taken. The other languages follow Sarvam's advice.
 */
const languageCast: Record<Language, { narrator: Voice; trusted: Voice[] }> = {
  en: { narrator: "ratan", trusted: ["ratan", "ishita", "roopa", "ashutosh", "suhani"] },
  hi: { narrator: "shubh", trusted: ["shubh", "ashutosh", "priya", "suhani"] },
  te: { narrator: "shubh", trusted: ["shubh", "ratan", "neha", "priya"] },
  ta: { narrator: "ratan", trusted: ["ratan", "rohan", "ishita", "ritu"] },
  kn: { narrator: "shubh", trusted: ["shubh", "ratan", "neha", "ishita"] },
  ml: { narrator: "shubh", trusted: ["shubh", "pooja"] },
  bn: { narrator: "rehan", trusted: ["rehan", "roopa", "suhani"] },
  mr: { narrator: "ratan", trusted: ["ratan", "priya", "ritu"] },
  gu: { narrator: "ratan", trusted: ["ratan", "priya", "ritu"] },
  pa: { narrator: "mani", trusted: ["mani", "roopa", "suhani"] },
  od: { narrator: "shubh", trusted: ["shubh", "ritu", "pooja"] },
};

/** Books saved before Bulbul v3 keep their recorded voices, which have longer names such as "nupur_en_kids". */
const earlier = {
  en: ["shubh_en_audiobook", "nupur_en_kids", "rustom_en_suspense", "varun_en_suspense"],
  hi: ["shubh_hi_stories_mixed", "ritu_hi_kids", "ratan_hi_documentary", "ratan_hi_latenight"],
  te: ["kavitha_te_narration", "pooja_te_conversation", "tarun_te_narration", "mukul_hi_suspense"],
} as const satisfies Partial<Record<Language, readonly Voice[]>>;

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
const sounds = { "very deep": 0.8, deep: 0.9, middle: 1, light: 1.14 };
const typical = { child: 8, teen: 15, adult: 34, older: 70, unknown: 34 };

type Fit = { voice: Voice; pitch: number; miss: number };
/** How well an actor fits a person, and the small lift they need. The lower the miss, the better. */
function fit(person: Profile, { voice, gender, pitch, lively, seconds }: Actor, trusted: boolean): Fit {
  const years = person.years ?? typical[person.age ?? "unknown"];
  const hint = person.voiceHint === "unknown" ? undefined : person.voiceHint;
  const target = expected[hint ?? gender].find(([until]) => years <= until)![1] * sounds[person.depth ?? "middle"];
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
  if (voice === "varun") miss += person.tone === "intense" || person.depth === "very deep" ? -10 : 40;
  // Neha drifts from high to low between lines, so she sounded like two people.
  if (voice === "neha") miss += 30;
  // Trust what people liked, but only when the actor hardly has to change for the part.
  if (trusted && Math.abs(lift) <= 0.06) miss -= 3;
  return { voice, pitch: lift, miss };
}

/**
 * Bulbul v3 has only grown-up voices. These come from Bulbul v4 Flash, and sound closest to an old person
 * without any change to the sound. Each plays one part in a book. After that the measured voices take over.
 */
const special: { voice: Voice; gender?: "male" | "female"; from: number; until: number }[] = [
  { voice: "mani_hi_conversational", gender: "male", from: 60, until: 130 },
  { voice: "aparna_en_companion", gender: "female", from: 60, until: 130 },
];

/**
 * Voices for plays, from Bulbul v4 Flash. Each has an acting style, and a voice only fits the language it was made for:
 * a Hindi voice speaking English sounded very wrong. The number is the height in Hz, measured from whole speeches where we
 * have them, and from one short line for the others. It
 * keeps people apart, because nobody can follow two men who sound the same. Men above 200 Hz are left out: one jumped up
 * and down so much that the listener could not hear the words. Voices made for children's videos are left out too. In a
 * book they reach 400 Hz, and a child who speaks for ten minutes hurts the ear. A light grown-up voice plays the child,
 * as in most audiobooks. A language without enough of them uses the measured voices above.
 */
type Style = { voice: Voice; gender: "male" | "female"; pitch: number; kinds: Kind[]; age?: "older" };
const style = (voice: Voice, gender: Style["gender"], pitch: number, kinds: string, age?: Style["age"]): Style => ({
  voice,
  gender,
  pitch,
  kinds: kinds.split(" ").filter(Boolean) as Kind[],
  age,
});
const styles: Record<Language, Style[]> = {
  en: [
    style("varun_en_suspense", "male", 84, "dangerous"),
    style("rustom_en_suspense", "male", 107, "dangerous wise", "older"),
    style("shubh_en_audiobook", "male", 98, "ordinary loving brave"),
    style("sarang_en_narration", "male", 107, "clever wise ordinary"),
    style("girish_en_documentary", "male", 100, "wise loving", "older"),
    style("rohan_en_recovery", "male", 150, "scared funny brave loving ordinary"),
    style("ojas_en_social", "male", 94, "funny brave"),
    style("ishita_en_stories", "female", 231, "loving ordinary brave"),
    style("aditi_en_stories", "female", 200, "clever brave ordinary"),
    style("chandrika_en_stories", "female", 212, "wise loving", "older"),
    style("aparna_en_companion", "female", 155, "loving wise", "older"),
    style("neha_en_latenight", "female", 192, "dangerous clever"),
    style("simran_en_narration", "female", 162, "clever ordinary"),
    style("ishita_en_social", "female", 273, "funny"),
    style("sanchita_en_companion", "female", 197, "scared loving"),
  ],
  hi: [
    style("mukul_hi_suspense", "male", 117, "dangerous"),
    style("ratan_hi_latenight", "male", 130, "dangerous wise clever"),
    style("shubh_hi_stories_mixed", "male", 88, "ordinary loving brave"),
    style("mahesh_hi_documentary", "male", 102, "wise", "older"),
    style("mani_hi_conversational", "male", 101, "wise loving", "older"),
    style("sumit_hi_conversational", "male", 166, "clever funny"),
    style("rahul_hi_conversational", "male", 130, "ordinary brave"),
    style("tarun_hi_conversational", "male", 128, "scared funny"),
    style("ritu_hi_conversation", "female", 245, "ordinary clever"),
    style("sanchita_hi_romantic", "female", 231, "loving"),
    style("roopa_hi_narration", "female", 224, "wise brave"),
    style("suman_hi_companion", "female", 312, "loving wise", "older"),
    style("simran_hi_latenight", "female", 195, "dangerous"),
    style("shreya_hi_conversational", "female", 242, "funny clever brave"),
    style("shalini_hi_companion", "female", 205, "scared loving"),
  ],
  te: [
    style("tarun_te_narration", "male", 188, "ordinary brave loving"),
    style("kavitha_te_narration", "female", 261, "loving ordinary wise"),
    style("pooja_te_conversation", "female", 296, "clever funny brave scared"),
    style("chiranjeevi_te_stories", "male", 124, "brave dangerous wise ordinary"),
    style("venkat_te_narration", "male", 148, "ordinary loving wise"),
    style("charan_te_companion", "male", 142, "loving scared funny"),
    style("harika_te_stories_dramatic", "female", 242, "dangerous brave clever"),
    style("lavanya_te_narration", "female", 209, "wise clever ordinary"),
  ],
  ta: [
    style("aravind_ta_suspense", "male", 78, "dangerous"),
    style("senthil_ta_documentary", "male", 115, "wise loving", "older"),
    style("vijay_ta_narration", "male", 134, "ordinary brave loving"),
    style("gokul_ta_narration", "male", 137, "clever funny scared"),
    style("meenakshi_ta_narration", "female", 276, "loving ordinary brave wise"),
    style("nila_ta_customer", "female", 240, "clever funny"),
    style("thenmozhi_ta_customer", "female", 258, "scared ordinary"),
  ],
  kn: [
    style("prajwal_kn_narration", "male", 137, "ordinary brave wise loving"),
    style("chetan_kn_conversation", "male", 133, "clever dangerous funny"),
    style("yashas_kn_sales", "male", 158, "scared funny"),
    style("chaitra_kn_narration", "female", 212, "loving wise ordinary"),
    style("suchitra_kn_narration", "female", 197, "dangerous clever brave"),
    style("hamsa_kn_narration", "female", 229, "ordinary scared funny"),
  ],
  ml: [
    style("midhun_ml_companion", "male", 115, "ordinary loving wise brave dangerous"),
    style("sreejith_ml_customer", "male", 157, "clever funny scared"),
    style("anagha_ml_companion", "female", 235, "loving ordinary scared funny"),
    style("nimisha_ml_companion", "female", 183, "wise brave clever dangerous"),
  ],
  bn: [
    style("bimal_bn_suspense", "male", 103, "dangerous wise"),
    style("roopa_bn_conversational", "female", 222, "ordinary loving clever brave"),
  ],
  mr: [
    style("soham_mr_narration", "male", 119, "wise ordinary dangerous"),
    style("mukul_mr_stories", "male", 136, "brave loving clever"),
    style("nilesh_mr_conversation", "male", 130, "ordinary funny scared"),
    style("rupali_mr_stories", "female", 231, "loving wise brave"),
    style("ishita_mr_conversational", "female", 240, "clever funny ordinary"),
    style("neha_mr_narration", "female", 240, "dangerous scared"),
    style("mrunal_mr_narration", "female", 242, "ordinary brave"),
  ],
  gu: [
    style("bhavik_gu_conversation", "male", 136, "ordinary loving clever brave funny"),
    style("pooja_gu_conversational", "female", 286, "ordinary loving clever funny scared"),
  ],
  pa: [
    style("anand_pa_conversation", "male", 105, "ordinary dangerous brave"),
    style("harpreet_pa_narration", "male", 122, "wise loving", "older"),
  ],
  od: [
    style("soumya_or_stories", "male", 147, "ordinary brave clever funny"),
    style("prasanta_or_documentary", "male", 173, "wise loving", "older"),
    style("niranjan_or_companion", "male", 156, "loving scared"),
    style("barsha_or_stories", "female", 273, "ordinary brave clever funny"),
    style("rashmita_or_companion", "female", 279, "loving scared"),
  ],
};
const heights = new Map([...actors, ...Object.values(styles).flat()].map((a) => [a.voice, a.pitch]));

/** Above this height a voice is hard to listen to for long. */
const shrill = 300;

/** Style voices for somebody in a play, best first. Whoever sounds like a person we already have moves down. */
export function styleVoices(language: Language, person: Profile, cast: Assignment[]): Voice[] {
  const used = new Set(cast.map((a) => identity(a.voice)));
  const taken = cast.slice(1).map((a) => heights.get(a.voice) ?? 0);
  const age = person.age === "child" || (person.years ?? 99) <= 11 ? "child" : person.age === "older" ? "older" : "";
  const score = (s: Style) => {
    // Small and sly is not the same as frightening.
    const kind = person.kind === "dangerous" && person.depth === "light" ? "scared" : (person.kind ?? "ordinary");
    const place = s.kinds.indexOf(kind);
    // The reader of the whole book knows how somebody sounds. A sly little jackal does not get a tiger's voice.
    const middle = s.gender === "male" ? 115 : 210;
    const away = 12 * Math.log2(s.pitch / middle);
    const wrong =
      person.depth === "light" ? Math.max(0, 2 - away) : person.depth?.includes("deep") ? Math.max(0, away + 1) : 0;
    const near = Math.min(12, ...taken.map((height) => Math.abs(12 * Math.log2(height / s.pitch))));
    return (
      (place < 0 ? 30 : place * 6) +
      // A child is a light voice: a woman's, also for a small boy, but never a shrill one.
      (age === "child" ? Math.abs(12 * Math.log2(s.pitch / 240)) * 5 : 0) +
      (age === "older" ? (s.age === "older" ? -8 : 4) : s.age === "older" ? 5 : 0) +
      Math.max(0, 3 - near) * 5 +
      Math.min(8, wrong) * 5
    );
  };
  return styles[language]
    .filter((s) => !used.has(identity(s.voice)))
    .filter(
      (s) => !person.voiceHint || person.voiceHint === "unknown" || person.voiceHint === s.gender || age === "child",
    )
    .filter((s) => s.pitch < shrill)
    .map((s) => ({ voice: s.voice, score: score(s) }))
    .sort((a, b) => a.score - b.score)
    .map((s) => s.voice);
}

/** Old people take their time, and small children hurry a little. */
export function ageTempo(person: Profile) {
  const years = person.years ?? typical[person.age ?? "unknown"];
  return years >= 60 ? 0.9 : years <= 11 ? 1.03 : 1;
}

/** Sarvam writes Odia as "od" in requests and as "or" in the names of voices. */
const speaks = (voice: Voice, language: Language) => voice.split("_")[1] === (language === "od" ? "or" : language);

/** The best voices for a person, best first. An actor who already has a part is left out. */
export function rankedVoices(language: Language, person: Profile, used: Set<string>): Voice[] {
  const years = person.years ?? typical[person.age ?? "unknown"];
  const first = special
    .filter(({ voice, gender, from, until }) => {
      const fits = !gender || !person.voiceHint || person.voiceHint === "unknown" || person.voiceHint === gender;
      // They were only tried in the first three languages. Elsewhere they would speak with an accent.
      return language in earlier && years >= from && years <= until && fits && !used.has(identity(voice));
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
  if (!(language in earlier)) return initialCast(language);
  const old = earlier[language as keyof typeof earlier];
  const assignments: Assignment[] = [{ speaker: "Narrator", voice: old[0] }];
  const heard = new Set(recorded.map((part) => part.speaker));
  names.slice(1).forEach((speaker, index) => {
    if (heard.has(speaker)) assignments.push({ speaker, voice: old[1 + (index % 3)] });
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
  // In a play the words carry the feeling, so the voice keeps its own speed and height.
  const acted = !!profile.kind;
  const measured = rankedVoices(language, preferences, used).filter(
    (name) => !acted || !name.includes("_") || speaks(name, language),
  );
  let voice = (acted ? styleVoices(language, preferences, assignments)[0] : undefined) ?? measured[0];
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
    pitch: acted ? 0 : voicePitch(voice, preferences),
    tempo: acted ? 1 : ageTempo(preferences),
  });
  return voice;
}
