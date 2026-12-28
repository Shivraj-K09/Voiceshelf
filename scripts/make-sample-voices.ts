/**
 * Records the free sample once with Sarvam's Bulbul, so visitors can play it without a key.
 *
 *   bun scripts/make-sample-voices.ts          record clips that do not exist yet
 *   bun scripts/make-sample-voices.ts hi 3     record one clip again
 *
 * Needs SARVAM_API_KEY in .env.local.
 */
import { existsSync, readFileSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { speak, type Voice } from "../lib/voices/sarvam";
import { books, type CastId } from "../lib/demo/demo-books";
import { languages, type Language } from "../lib/languages";

const FOLDER = "public/audio/the-last-train";
const TIMING = "lib/demo/sample-timing.json";

type Part = { voice: Voice; pace?: number };

const parts: Record<Language, Partial<Record<CastId, Part>>> = {
  en: {
    narrator: { voice: "shubh_en_audiobook" },
    nora: { voice: "nupur_en_kids" },
    hale: { voice: "rustom_en_suspense", pace: 0.92 },
    stranger: { voice: "varun_en_suspense", pace: 0.85 },
  },
  hi: {
    narrator: { voice: "shubh_hi_stories_mixed" },
    nora: { voice: "ritu_hi_kids" },
    hale: { voice: "ratan_hi_documentary", pace: 0.95 },
    stranger: { voice: "ratan_hi_latenight", pace: 0.88 },
  },
  te: {
    narrator: { voice: "kavitha_te_narration" },
    nora: { voice: "pooja_te_conversation" },
    hale: { voice: "tarun_te_narration", pace: 0.92 },
    stranger: { voice: "mukul_hi_suspense", pace: 0.88 },
  },
  ta: {
    narrator: { voice: "gokul_ta_narration" },
    nora: { voice: "nila_ta_customer" },
    hale: { voice: "senthil_ta_documentary" },
    stranger: { voice: "aravind_ta_suspense" },
  },
  kn: {
    narrator: { voice: "chaitra_kn_narration" },
    nora: { voice: "hamsa_kn_narration" },
    hale: { voice: "prajwal_kn_narration" },
    stranger: { voice: "chetan_kn_conversation" },
  },
  ml: {
    narrator: { voice: "nimisha_ml_companion" },
    nora: { voice: "anagha_ml_companion" },
    hale: { voice: "sreejith_ml_customer" },
    stranger: { voice: "midhun_ml_companion" },
  },
  bn: {
    narrator: { voice: "rehan" },
    nora: { voice: "roopa_bn_conversational" },
    hale: { voice: "anand" },
    stranger: { voice: "bimal_bn_suspense" },
  },
  mr: {
    narrator: { voice: "rupali_mr_stories" },
    nora: { voice: "ishita_mr_conversational" },
    hale: { voice: "mukul_mr_stories" },
    stranger: { voice: "soham_mr_narration" },
  },
  gu: {
    narrator: { voice: "ratan" },
    nora: { voice: "pooja_gu_conversational" },
    hale: { voice: "bhavik_gu_conversation" },
    stranger: { voice: "varun" },
  },
  pa: {
    narrator: { voice: "roopa" },
    nora: { voice: "suhani" },
    hale: { voice: "harpreet_pa_narration" },
    stranger: { voice: "anand_pa_conversation" },
  },
  od: {
    narrator: { voice: "prasanta_or_documentary" },
    nora: { voice: "barsha_or_stories" },
    hale: { voice: "soumya_or_stories" },
    stranger: { voice: "varun" },
  },
};

/** Length in seconds, from the bit rate of the first MP3 frame. The clips have a constant bit rate. */
function duration(mp3: Buffer) {
  const start =
    mp3.toString("latin1", 0, 3) === "ID3" ? 10 + mp3.subarray(6, 10).reduce((size, byte) => (size << 7) | byte, 0) : 0;
  const newer = (mp3[start + 1] & 0x08) !== 0; // MPEG 1 rather than MPEG 2
  const rates = newer
    ? [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320]
    : [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];
  const rate = rates[mp3[start + 2] >> 4];
  if (mp3[start] !== 0xff || !rate) throw new Error("This does not look like an MP3.");
  return Number((((mp3.length - start) * 8) / (rate * 1000)).toFixed(2));
}

const apiKey = process.env.SARVAM_API_KEY;
if (!apiKey) throw new Error("Add SARVAM_API_KEY to .env.local first.");

const [onlyLanguage, onlyClip] = process.argv.slice(2);
const timing = {} as Record<Language, number[]>;
await mkdir(FOLDER, { recursive: true });

for (const { code } of languages) {
  timing[code] = await Promise.all(
    books["the-last-train"].scenes.map(async ({ lines: [line] }, index) => {
      const file = `${FOLDER}/${code}-${index + 1}.mp3`;
      const again = onlyLanguage === code && (!onlyClip || Number(onlyClip) === index + 1);
      if (existsSync(file) && !again) return duration(readFileSync(file));

      const part = parts[code][line.speaker];
      if (!part) throw new Error(`No ${code} voice for ${line.speaker}.`);
      const text = code === "en" ? line.text : line.translations?.[code];
      if (!text) throw new Error(`Line ${index + 1} has no ${code} text.`);
      const audio = await speak({ text, language: `${code}-IN`, ...part }, apiKey);
      await writeFile(file, audio);
      return duration(audio);
    }),
  );
  console.log(code, timing[code].reduce((sum, seconds) => sum + seconds, 0).toFixed(1), "seconds");
}

await writeFile(TIMING, `${JSON.stringify(timing, null, 2)}\n`);
