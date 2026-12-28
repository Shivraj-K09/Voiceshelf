/**
 * Every language Voiceshelf can play. To add one, add it here, then give it voices in lib/voices/casting.ts
 * and translate the sample in lib/demo/demo-books.ts.
 */
const list = {
  en: { name: "English", english: "English", script: /\p{Script=Latin}/u },
  hi: { name: "हिन्दी", english: "Hindi", script: /\p{Script=Devanagari}/u },
  te: { name: "తెలుగు", english: "Telugu", script: /\p{Script=Telugu}/u },
};

export type Language = keyof typeof list;
export const languageCodes = Object.keys(list) as [Language, ...Language[]];
export const languages = languageCodes.map((code) => ({ code, ...list[code] }));

/** The name to use in a prompt. */
export const englishName = (language: Language) => list[language].english;

/** True when the text has letters of this language's script. */
export const writtenIn = (language: Language, text: string) => list[language].script.test(text);
