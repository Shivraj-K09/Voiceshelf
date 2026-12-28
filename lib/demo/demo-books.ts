import type { Language } from "@/lib/languages";
import type { CharacterKind } from "@/components/shared/character";

/* The free sample and the example books. People's own books never use anything from here except the drawings. */

export type CastMember = {
  name: string;
  role: string;
  kind: CharacterKind;
  color: string;
  /** Text and background used when this person speaks. */
  ink: string;
  tint: string;
};

const member = (
  name: string,
  role: string,
  kind: CharacterKind,
  color: string,
  ink = color,
  tint = `${color}27`,
): CastMember => ({ name, role, kind, color, ink, tint });

export const cast = {
  narrator: member("Narrator", "Tells the story", "spectacles", "#1e4d3b", "#1e4d3b", "#d7eddb"),
  nora: member("Nora", "Mr Hale’s daughter", "ribbon", "#f4502a", "#a62f18", "#ffe5d5"),
  hale: member("Mr Hale", "Nora’s father", "moustache", "#2f56d9", "#2f56d9", "#dde6ff"),
  stranger: member("Stranger", "Waits by the tracks", "hat", "#c9b6f7", "#70439a", "#ece5fd"),
  eli: member("Eli", "Rang the bell", "hat", "#c9b6f7", "#70439a", "#ece5fd"),
  mira: member("Mira", "Railway inspector", "spectacles", "#824638", "#824638", "#fce6c5"),
  ada: member("Ada", "Stationmaster", "cap", "#b94985", "#862456", "#f5dbe7"),
  arun: member("Arun", "Ticket clerk", "spectacles", "#4b528e"),
  bea: member("Bea", "Nora’s neighbour", "moustache", "#238373"),
  clara: member("Clara", "Owns the bookshop", "hat", "#e6bb63"),
  dev: member("Dev", "Night porter", "spectacles", "#a54433"),
  elias: member("Elias", "Train driver", "moustache", "#955597"),
  farah: member("Farah", "Runs the tea stall", "ribbon", "#23689a"),
  ida: member("Ida", "Mr Hale’s sister", "hat", "#83c7c0"),
  jonah: member("Jonah", "Telegraph operator", "ribbon", "#218265"),
  kiran: member("Kiran", "Nora’s cousin", "spectacles", "#784e86"),
  leela: member("Leela", "Local reporter", "hat", "#fbad92"),
  milo: member("Milo", "Clara’s son", "ribbon", "#ba5829"),
  omar: member("Omar", "Bridge keeper", "moustache", "#375b86"),
  ravi: member("Ravi", "Station guard", "spectacles", "#197784"),
  salma: member("Salma", "Town doctor", "hat", "#90b2f6"),
  theo: member("Theo", "Luggage porter", "moustache", "#795632"),
  montgomery: member("Prof. Montgomery", "Maps the marsh", "moustache", "#2f56d9", "#234bcc", "#dde6ff"),
} satisfies Record<string, CastMember>;

export type CastId = keyof typeof cast;

export type Line = {
  speaker: CastId;
  text: string;
  spoken?: string;
  translations?: Partial<Record<Exclude<Language, "en">, string>>;
  /** The speaker was cut off, so the line is shown faded. */
  interrupted?: boolean;
};

export type Scene = {
  at: string;
  /** Where the line starts again after a pause. */
  from: string;
  /** Who stands on the shelf. */
  onStage: CastId[];
  /** Two lines mean two people speak together. */
  lines: Line[];
  /** "Chapter 12", "Page 18 of 49". */
  place: string;
  /** How far through, shown at the end of the timeline. */
  progress: string;
  /** Playhead position, 0 to 100. */
  heard: number;
  /** Audio is prepared up to this time. */
  readyTo?: string;
  /** Show the book above its words, for quiet narration. */
  bookFirst?: boolean;
};

export type Answer = { question: string; answer: string };

export type Book = {
  title: string;
  shortTitle?: string;
  /** Characters listed in the cast library. */
  met: CastId[];
  scenes: Scene[];
  /** Shown on the last screen. */
  ending: { detail: string; onStage: CastId[] };
  /** Who speaks when: each voice colours the timeline up to a point, 0 to 100. */
  timeline: [CastId, number][];
  /** The first answer is the one a spoken question gets. */
  answers: Answer[];
  hindiAnswer?: Answer;
};

/** The sample has real audio, so `useNarration` fills in its times from the clips. */
const sampleScene = (
  onStage: CastId[],
  speaker: CastId,
  text: string,
  translations: NonNullable<Line["translations"]>,
): Scene => ({
  at: "0:00",
  from: "0:00",
  onStage,
  lines: [{ speaker, text, translations }],
  place: "Free sample",
  progress: "",
  heard: 0,
});

export const books: Record<string, Book> = {
  "the-last-train": {
    title: "The Last Train",
    met: ["nora", "hale"],
    ending: { detail: "Free sample", onStage: ["nora", "hale", "stranger"] },
    timeline: [],
    answers: [{ question: "Who is Mr Hale?", answer: "He’s Nora’s father. They’re at the station together." }],
    scenes: [
      sampleScene(
        ["narrator"],
        "narrator",
        "Nora reached the station a little after midnight. Her father was sitting alone on the bench.",
        {
          hi: "नोरा आधी रात के कुछ देर बाद स्टेशन पहुँची। उसके पिता बेंच पर अकेले बैठे थे।",
          te: "అర్ధరాత్రి దాటిన కాసేపటికి నోరా స్టేషన్‌కు చేరుకుంది. ఆమె తండ్రి బెంచీ మీద ఒంటరిగా కూర్చుని ఉన్నాడు.",
        },
      ),
      sampleScene(["nora", "hale"], "hale", "You should be asleep.", {
        hi: "तुम्हें तो सो जाना चाहिए था।",
        te: "నువ్వు ఈపాటికి నిద్రపోవాలి.",
      }),
      sampleScene(["nora", "hale"], "narrator", "The platform clock had stopped at twenty past nine.", {
        hi: "प्लेटफ़ॉर्म की घड़ी नौ बजकर बीस मिनट पर रुकी हुई थी।",
        te: "ప్లాట్‌ఫారం గడియారం తొమ్మిది గంటల ఇరవై నిమిషాల దగ్గర ఆగిపోయింది.",
      }),
      sampleScene(["nora", "hale"], "nora", "You told me the last train had already gone.", {
        hi: "आपने तो कहा था कि आख़िरी ट्रेन जा चुकी है।",
        te: "ఆఖరి రైలు వెళ్ళిపోయిందని చెప్పావు కదా.",
      }),
      sampleScene(["nora", "hale"], "hale", "It has. Don’t look at it, Nora.", {
        hi: "हाँ, जा चुकी है। उधर मत देखो, नोरा।",
        te: "వెళ్ళిపోయింది. అటు చూడకు, నోరా.",
      }),
      sampleScene(["nora", "hale", "stranger"], "stranger", "Then why are you both still waiting?", {
        hi: "तो फिर आप दोनों अब तक किसका इंतज़ार कर रहे हैं?",
        te: "మరి మీరిద్దరూ ఇంకా ఎవరి కోసం ఎదురుచూస్తున్నారు?",
      }),
      sampleScene(["nora", "hale", "stranger"], "nora", "Father, who is that man?", {
        hi: "पिताजी, वह आदमी कौन है?",
        te: "నాన్నా, ఆ మనిషి ఎవరు?",
      }),
      sampleScene(["nora", "hale", "stranger"], "hale", "Someone I hoped you would never meet.", {
        hi: "कोई ऐसा, जिससे मैं चाहता था कि तुम कभी न मिलो।",
        te: "నువ్వు ఎప్పటికీ కలవకూడదని నేను కోరుకున్న మనిషి.",
      }),
      sampleScene(["nora", "hale", "stranger"], "narrator", "The train doors opened without a sound.", {
        hi: "ट्रेन के दरवाज़े बिना आवाज़ के खुल गए।",
        te: "రైలు తలుపులు చప్పుడు లేకుండా తెరుచుకున్నాయి.",
      }),
    ],
  },
};

export const chapters = [
  { number: 10, title: "The letter", detail: "Finished", state: "done" },
  { number: 11, title: "Platform six", detail: "Finished", state: "done" },
  { number: 12, title: "The old clock", detail: "9:18  ·  Ready to 12:18", state: "current" },
  { number: 13, title: "", detail: "Not prepared", state: "waiting" },
  { number: 14, title: "", detail: "Not prepared", state: "waiting" },
] as const;

export const speeds = ["0.75×", "1×", "1.25×", "1.5×", "2×"];
