/**
 * Every language Voiceshelf can play. To add one, add it here, then give it voices in lib/voices/casting.ts
 * and translate the sample in lib/demo/demo-books.ts.
 */
const list = {
  en: { name: "English", english: "English", script: /\p{Script=Latin}/u },
  hi: { name: "हिन्दी", english: "Hindi", script: /\p{Script=Devanagari}/u },
  te: { name: "తెలుగు", english: "Telugu", script: /\p{Script=Telugu}/u },
  ta: { name: "தமிழ்", english: "Tamil", script: /\p{Script=Tamil}/u },
  kn: { name: "ಕನ್ನಡ", english: "Kannada", script: /\p{Script=Kannada}/u },
  ml: { name: "മലയാളം", english: "Malayalam", script: /\p{Script=Malayalam}/u },
  bn: { name: "বাংলা", english: "Bengali", script: /\p{Script=Bengali}/u },
  mr: { name: "मराठी", english: "Marathi", script: /\p{Script=Devanagari}/u },
  gu: { name: "ગુજરાતી", english: "Gujarati", script: /\p{Script=Gujarati}/u },
  pa: { name: "ਪੰਜਾਬੀ", english: "Punjabi", script: /\p{Script=Gurmukhi}/u },
  od: { name: "ଓଡ଼ିଆ", english: "Odia", script: /\p{Script=Oriya}/u },
};

export type Language = keyof typeof list;
export const languageCodes = Object.keys(list) as [Language, ...Language[]];
export const languages = languageCodes.map((code) => ({ code, ...list[code] }));

/** The name to use in a prompt. */
export const englishName = (language: Language) => list[language].english;

/** True when the text has letters of this language's script. */
export const writtenIn = (language: Language, text: string) => list[language].script.test(text);

/** The answer to a question about something that comes later in the book. */
export const untold: Record<Language, string> = {
  en: "The story has not told us that yet.",
  hi: "कहानी ने अभी तक यह नहीं बताया है।",
  te: "కథ ఇంకా ఆ విషయం చెప్పలేదు.",
  ta: "கதை இன்னும் அதைச் சொல்லவில்லை.",
  kn: "ಕಥೆ ಇನ್ನೂ ಅದನ್ನು ಹೇಳಿಲ್ಲ.",
  ml: "കഥ ഇതുവരെ അത് പറഞ്ഞിട്ടില്ല.",
  bn: "গল্পে এখনও সেটা বলা হয়নি।",
  mr: "गोष्टीत अजून ते सांगितलेलं नाही.",
  gu: "વાર્તામાં હજી એ કહેવાયું નથી.",
  pa: "ਕਹਾਣੀ ਨੇ ਅਜੇ ਤੱਕ ਇਹ ਨਹੀਂ ਦੱਸਿਆ।",
  od: "ଗପରେ ଏପର୍ଯ୍ୟନ୍ତ ତାହା କୁହାଯାଇନାହିଁ।",
};
