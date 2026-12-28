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

/** The sample in the languages that came later, line by line. */
const laterLanguages: Partial<Record<Exclude<Language, "en">, string[]>> = {
  ta: [
    "நள்ளிரவு கடந்து சிறிது நேரத்தில் நோரா ரயில் நிலையத்தை அடைந்தாள். அவளுடைய அப்பா பெஞ்சில் தனியாக உட்கார்ந்திருந்தார்.",
    "நீ இந்நேரம் தூங்கியிருக்க வேண்டும்.",
    "பிளாட்பார கடிகாரம் ஒன்பது இருபதில் நின்று போயிருந்தது.",
    "கடைசி ரயில் போய்விட்டது என்று சொன்னீர்களே.",
    "போய்விட்டது. அதைப் பார்க்காதே, நோரா.",
    "அப்படியென்றால் நீங்கள் இருவரும் ஏன் இன்னும் காத்திருக்கிறீர்கள்?",
    "அப்பா, அந்த ஆள் யார்?",
    "நீ ஒருபோதும் சந்திக்கக் கூடாது என்று நான் நினைத்த ஒருவர்.",
    "ரயிலின் கதவுகள் சத்தமே இல்லாமல் திறந்தன.",
  ],
  kn: [
    "ಮಧ್ಯರಾತ್ರಿ ಕಳೆದು ಸ್ವಲ್ಪ ಹೊತ್ತಿಗೆ ನೋರಾ ನಿಲ್ದಾಣ ತಲುಪಿದಳು. ಅವಳ ಅಪ್ಪ ಬೆಂಚಿನ ಮೇಲೆ ಒಬ್ಬರೇ ಕುಳಿತಿದ್ದರು.",
    "ನೀನು ಇಷ್ಟು ಹೊತ್ತಿಗೆ ಮಲಗಿರಬೇಕಿತ್ತು.",
    "ಪ್ಲಾಟ್‌ಫಾರ್ಮ್ ಗಡಿಯಾರ ಒಂಬತ್ತು ಇಪ್ಪತ್ತಕ್ಕೆ ನಿಂತುಹೋಗಿತ್ತು.",
    "ಕೊನೆಯ ರೈಲು ಆಗಲೇ ಹೋಯಿತು ಅಂತ ಹೇಳಿದ್ದಿರಿ.",
    "ಹೌದು, ಹೋಗಿದೆ. ಅದರ ಕಡೆ ನೋಡಬೇಡ, ನೋರಾ.",
    "ಹಾಗಾದರೆ ನೀವಿಬ್ಬರೂ ಇನ್ನೂ ಯಾಕೆ ಕಾಯುತ್ತಿದ್ದೀರಿ?",
    "ಅಪ್ಪಾ, ಆ ಮನುಷ್ಯ ಯಾರು?",
    "ನೀನು ಎಂದಿಗೂ ಭೇಟಿಯಾಗಬಾರದು ಅಂತ ನಾನು ಬಯಸಿದ್ದ ವ್ಯಕ್ತಿ.",
    "ರೈಲಿನ ಬಾಗಿಲುಗಳು ಸದ್ದಿಲ್ಲದೆ ತೆರೆದುಕೊಂಡವು.",
  ],
  ml: [
    "അർദ്ധരാത്രി കഴിഞ്ഞ് അല്പസമയത്തിനകം നോറ സ്റ്റേഷനിലെത്തി. അവളുടെ അച്ഛൻ ബെഞ്ചിൽ ഒറ്റയ്ക്ക് ഇരിക്കുകയായിരുന്നു.",
    "നീ ഇപ്പോൾ ഉറങ്ങേണ്ട സമയമാണ്.",
    "പ്ലാറ്റ്‌ഫോമിലെ ക്ലോക്ക് ഒമ്പത് ഇരുപതിന് നിലച്ചിരുന്നു.",
    "അവസാനത്തെ ട്രെയിൻ പോയെന്ന് അച്ഛൻ പറഞ്ഞല്ലോ.",
    "അത് പോയി. അങ്ങോട്ട് നോക്കരുത്, നോറ.",
    "പിന്നെ നിങ്ങൾ രണ്ടുപേരും ഇപ്പോഴും കാത്തിരിക്കുന്നത് എന്തിനാണ്?",
    "അച്ഛാ, ആ മനുഷ്യൻ ആരാണ്?",
    "നീ ഒരിക്കലും കണ്ടുമുട്ടരുതെന്ന് ഞാൻ ആഗ്രഹിച്ച ഒരാൾ.",
    "ട്രെയിനിന്റെ വാതിലുകൾ ശബ്ദമില്ലാതെ തുറന്നു.",
  ],
  bn: [
    "মাঝরাতের একটু পরে নোরা স্টেশনে পৌঁছাল। তার বাবা বেঞ্চে একা বসে ছিলেন।",
    "তোমার তো এখন ঘুমিয়ে থাকার কথা।",
    "প্ল্যাটফর্মের ঘড়িটা নটা কুড়িতে থেমে গিয়েছিল।",
    "তুমি তো বলেছিলে শেষ ট্রেন চলে গেছে।",
    "চলে গেছে। ওদিকে তাকিও না, নোরা।",
    "তাহলে আপনারা দুজন এখনও অপেক্ষা করছেন কেন?",
    "বাবা, ওই লোকটা কে?",
    "এমন একজন, যার সঙ্গে তোমার কোনোদিন দেখা হোক, আমি চাইনি।",
    "ট্রেনের দরজাগুলো নিঃশব্দে খুলে গেল।",
  ],
  mr: [
    "मध्यरात्र उलटून थोड्याच वेळात नोरा स्टेशनवर पोहोचली. तिचे बाबा बाकावर एकटेच बसले होते.",
    "तू आता झोपलेली असायला हवी होतीस.",
    "प्लॅटफॉर्मवरचं घड्याळ नऊ वाजून वीस मिनिटांवर थांबलं होतं.",
    "तुम्ही तर म्हणाला होतात की शेवटची ट्रेन गेली.",
    "हो, गेली. तिकडे बघू नकोस, नोरा.",
    "मग तुम्ही दोघं अजून कोणाची वाट बघताय?",
    "बाबा, तो माणूस कोण आहे?",
    "असा कोणीतरी, जो तुला कधीच भेटू नये असं मला वाटत होतं.",
    "ट्रेनचे दरवाजे आवाज न करता उघडले.",
  ],
  gu: [
    "અડધી રાત પછી થોડી વારમાં નોરા સ્ટેશને પહોંચી. તેના પપ્પા બાંકડા પર એકલા બેઠા હતા.",
    "તારે તો અત્યારે સૂઈ જવું જોઈતું હતું.",
    "પ્લેટફોર્મની ઘડિયાળ નવ વાગીને વીસ મિનિટે અટકી ગઈ હતી.",
    "તમે તો કહ્યું હતું કે છેલ્લી ટ્રેન જતી રહી છે.",
    "હા, જતી રહી છે. એ તરફ ન જો, નોરા.",
    "તો પછી તમે બંને હજી કેમ રાહ જોઈ રહ્યા છો?",
    "પપ્પા, એ માણસ કોણ છે?",
    "એવો માણસ, જેને તું ક્યારેય ન મળે એવું હું ઇચ્છતો હતો.",
    "ટ્રેનના દરવાજા અવાજ વગર ખૂલી ગયા.",
  ],
  pa: [
    "ਅੱਧੀ ਰਾਤ ਤੋਂ ਥੋੜ੍ਹੀ ਦੇਰ ਬਾਅਦ ਨੋਰਾ ਸਟੇਸ਼ਨ ਪਹੁੰਚੀ। ਉਸਦੇ ਪਾਪਾ ਬੈਂਚ ਉੱਤੇ ਇਕੱਲੇ ਬੈਠੇ ਸਨ।",
    "ਤੈਨੂੰ ਤਾਂ ਹੁਣ ਸੁੱਤੀ ਹੋਣਾ ਚਾਹੀਦਾ ਸੀ।",
    "ਪਲੇਟਫਾਰਮ ਦੀ ਘੜੀ ਨੌਂ ਵੱਜ ਕੇ ਵੀਹ ਮਿੰਟ ਉੱਤੇ ਰੁਕੀ ਹੋਈ ਸੀ।",
    "ਤੁਸੀਂ ਤਾਂ ਕਿਹਾ ਸੀ ਕਿ ਆਖ਼ਰੀ ਰੇਲ ਗੱਡੀ ਜਾ ਚੁੱਕੀ ਹੈ।",
    "ਹਾਂ, ਜਾ ਚੁੱਕੀ ਹੈ। ਉੱਧਰ ਨਾ ਦੇਖ, ਨੋਰਾ।",
    "ਫਿਰ ਤੁਸੀਂ ਦੋਵੇਂ ਅਜੇ ਤੱਕ ਕਿਉਂ ਉਡੀਕ ਕਰ ਰਹੇ ਹੋ?",
    "ਪਾਪਾ, ਉਹ ਆਦਮੀ ਕੌਣ ਹੈ?",
    "ਅਜਿਹਾ ਕੋਈ, ਜਿਸਨੂੰ ਮੈਂ ਚਾਹੁੰਦਾ ਸੀ ਕਿ ਤੂੰ ਕਦੇ ਨਾ ਮਿਲੇਂ।",
    "ਰੇਲ ਗੱਡੀ ਦੇ ਦਰਵਾਜ਼ੇ ਬਿਨਾਂ ਆਵਾਜ਼ ਦੇ ਖੁੱਲ੍ਹ ਗਏ।",
  ],
  od: [
    "ମଝିରାତି ପରେ ଅଳ୍ପ ସମୟରେ ନୋରା ଷ୍ଟେସନରେ ପହଞ୍ଚିଲା। ତା' ବାପା ବେଞ୍ଚ ଉପରେ ଏକା ବସିଥିଲେ।",
    "ତୋର ତ ଏବେ ଶୋଇଥିବା କଥା।",
    "ପ୍ଲାଟଫର୍ମର ଘଣ୍ଟା ନଅଟା କୋଡ଼ିଏରେ ବନ୍ଦ ହୋଇଯାଇଥିଲା।",
    "ତୁମେ ତ କହିଥିଲ ଶେଷ ଟ୍ରେନ୍ ଚାଲିଗଲାଣି।",
    "ହଁ, ଚାଲିଗଲାଣି। ସେଆଡ଼କୁ ଚାହାଁ ନାହିଁ, ନୋରା।",
    "ତା'ହେଲେ ତୁମେ ଦୁହେଁ ଏବେ ବି କାହିଁକି ଅପେକ୍ଷା କରିଛ?",
    "ବାପା, ସେ ଲୋକଟି କିଏ?",
    "ଏମିତି ଜଣେ, ଯାହାକୁ ତୁ କେବେ ଭେଟିବୁ ନାହିଁ ବୋଲି ମୁଁ ଚାହୁଁଥିଲି।",
    "ଟ୍ରେନ୍‌ର ଦୁଆରଗୁଡ଼ିକ ବିନା ଶବ୍ଦରେ ଖୋଲିଗଲା।",
  ],
};
for (const [language, lines] of Object.entries(laterLanguages))
  books["the-last-train"].scenes.forEach(({ lines: [line] }, i) => {
    line.translations = { ...line.translations, [language]: lines[i] };
  });
