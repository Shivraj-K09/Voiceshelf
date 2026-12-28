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

const signalCast: CastId[] = ["mira", "nora", "hale", "ada", "stranger"];
const everyone: CastId[] = [
  "elias",
  "ida",
  "mira",
  "farah",
  "dev",
  "kiran",
  "jonah",
  "milo",
  "leela",
  "ravi",
  "bea",
  "salma",
  "theo",
  "nora",
  "ada",
  "hale",
  "clara",
  "omar",
  "arun",
  "eli",
];

const chapter = (number: number, scenes: Omit<Scene, "place">[]): Scene[] =>
  scenes.map((scene) => ({ ...scene, place: `Chapter ${number}`, progress: `Ch. ${number}  ·  ${scene.progress}` }));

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

  "night-signal": {
    title: "Night Signal",
    met: [
      "nora",
      "hale",
      "stranger",
      "mira",
      "ada",
      "arun",
      "bea",
      "clara",
      "dev",
      "elias",
      "farah",
      "ida",
      "jonah",
      "kiran",
      "leela",
      "milo",
      "omar",
      "ravi",
      "salma",
      "theo",
    ],
    ending: { detail: "All chapters complete", onStage: ["mira", "nora", "hale", "ada", "stranger"] },
    timeline: [
      ["narrator", 11],
      ["nora", 16.7],
      ["hale", 26.2],
      ["narrator", 34.8],
      ["nora", 54],
      ["stranger", 62],
      ["ada", 72],
      ["narrator", 84],
      ["nora", 100],
    ],
    answers: [
      {
        question: "What did Nora hear?",
        answer: "Someone called her name from the last carriage when the clock stopped.",
      },
      {
        question: "Does Nora catch the train?",
        answer: "That would give the story away. So far, Nora is still at the station.",
      },
      {
        question: "Where was Nora born?",
        answer: "We haven’t heard where she was born. We know she’s at the station now.",
      },
    ],
    hindiAnswer: { question: "आवाज़ कहाँ से आई थी?", answer: "नोरा को आख़िरी डिब्बे से किसी की आवाज़ सुनाई दी।" },
    scenes: [
      ...chapter(1, [
        {
          at: "0:03",
          from: "0:00",
          readyTo: "3:03",
          heard: 0,
          progress: "0%",
          onStage: ["narrator"],
          lines: [{ speaker: "narrator", text: "At midnight, the station clock stopped." }],
        },
        {
          at: "0:08",
          from: "0:05",
          readyTo: "3:08",
          heard: 1,
          progress: "1%",
          onStage: ["nora"],
          lines: [{ speaker: "nora", text: "Dad, can you hear that bell?" }],
        },
        {
          at: "0:13",
          from: "0:10",
          readyTo: "3:13",
          heard: 2,
          progress: "2%",
          onStage: ["nora", "hale"],
          lines: [{ speaker: "hale", text: "That bell hasn’t rung in years." }],
        },
        {
          at: "0:19",
          from: "0:15",
          readyTo: "3:19",
          heard: 3,
          progress: "3%",
          onStage: ["nora", "hale"],
          lines: [{ speaker: "narrator", text: "Nora and her father followed the sound to platform six." }],
        },
      ]),
      ...chapter(12, [
        {
          at: "9:01",
          from: "9:00",
          readyTo: "12:01",
          heard: 47,
          progress: "47%",
          onStage: ["mira", "nora", "hale", "ada"],
          lines: [{ speaker: "nora", text: "Who’s there?" }],
        },
        {
          at: "9:05",
          from: "9:03",
          readyTo: "12:05",
          heard: 47,
          progress: "47%",
          onStage: signalCast,
          lines: [{ speaker: "stranger", text: "I have your father’s ticket." }],
        },
        {
          at: "9:18",
          from: "9:13",
          readyTo: "12:18",
          heard: 48,
          progress: "48%",
          onStage: signalCast,
          lines: [
            {
              speaker: "nora",
              text: "When the clock stopped, I heard him call my name from the last carriage.",
              translations: {
                hi: "घड़ी रुकी तो आख़िरी डिब्बे से मैंने उसे मेरा नाम पुकारते सुना।",
                te: "గడియారం ఆగినప్పుడు చివరి బోగీ నుంచి అతను నా పేరు పిలవడం విన్నాను.",
              },
            },
          ],
        },
        {
          at: "9:27",
          from: "9:27",
          readyTo: "12:27",
          heard: 49,
          progress: "49%",
          onStage: signalCast,
          lines: [
            { speaker: "nora", text: "He stood beside me.", translations: { hi: "वह मेरे पास खड़ा था।" } },
            { speaker: "ada", text: "The signals failed.", translations: { hi: "सिग्नल बंद हो गए थे।" } },
          ],
        },
        {
          at: "9:32",
          from: "9:29",
          readyTo: "12:32",
          heard: 49,
          progress: "49%",
          onStage: signalCast,
          lines: [
            { speaker: "nora", text: "I turned to ask him how he could possibly be—", interrupted: true },
            { speaker: "ada", text: "Don’t say it out loud." },
          ],
        },
        {
          at: "9:42",
          from: "9:38",
          readyTo: "12:42",
          heard: 50,
          progress: "50%",
          onStage: ["mira", "nora", "hale", "ada", "eli"],
          lines: [{ speaker: "eli", text: "My name is Eli. I rang the bell." }],
        },
        {
          at: "9:50",
          from: "9:46",
          readyTo: "12:50",
          heard: 51,
          progress: "51%",
          onStage: ["narrator"],
          lines: [{ speaker: "narrator", text: "Across the tracks, the signal box went dark." }],
        },
        {
          at: "9:55",
          from: "9:53",
          readyTo: "12:55",
          heard: 51,
          progress: "51%",
          onStage: ["mira", "ada"],
          lines: [{ speaker: "ada", text: "Mira, turn the lights back on." }],
        },
        {
          at: "10:20",
          from: "10:18",
          readyTo: "13:20",
          heard: 53,
          progress: "53%",
          onStage: everyone,
          lines: [{ speaker: "ada", text: "All twenty of us are here." }],
        },
        {
          at: "19:20",
          from: "19:16",
          heard: 100,
          progress: "100%",
          onStage: ["mira", "nora", "hale", "ada", "eli"],
          lines: [{ speaker: "nora", text: "The signal turned green at last." }],
        },
      ]),
    ],
  },

  "field-notes": {
    title: "Field Notes • A Railway Inspector’s Journal",
    shortTitle: "Field Notes",
    met: ["montgomery"],
    ending: { detail: "All pages complete", onStage: ["narrator", "montgomery"] },
    timeline: [["narrator", 100]],
    answers: [{ question: "Where are we?", answer: "At the edge of the marsh, just after dawn." }],
    scenes: [
      {
        at: "9:18",
        from: "9:14",
        readyTo: "12:18",
        heard: 37,
        progress: "37% read",
        place: "Page 18 of 49",
        onStage: ["narrator"],
        bookFirst: true,
        lines: [{ speaker: "narrator", text: "At dawn, the marsh was already alive with birds." }],
      },
      {
        at: "9:43",
        from: "9:40",
        readyTo: "12:43",
        heard: 39,
        progress: "39% read",
        place: "Page 19 of 49",
        onStage: ["montgomery"],
        lines: [{ speaker: "montgomery", text: "We’ll need a larger map of the marsh." }],
      },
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
