import type { Voice } from "./sarvam";
import type { Language } from "./story";

export type VoiceHint = "male" | "female" | "unknown";
export const ages = ["child", "teen", "adult", "older", "unknown"] as const;
export const tones = [
  "playful",
  "gentle",
  "calm",
  "bold",
  "intense",
  "neutral",
] as const;
export type Profile = {
  age?: (typeof ages)[number];
  tone?: (typeof tones)[number];
  voiceHint?: VoiceHint;
};
export type Assignment = Profile & { speaker: string; voice: Voice };

// Listening notes for the same short sentence in each language. These describe perceived
// delivery and casting suitability, not the performers' actual ages.
type Review = [
  Exclude<Profile["age"], "unknown" | undefined>,
  NonNullable<Profile["tone"]>,
  string,
];
const enReviews = new Map<Voice, Review>([
  ["nupur_en_kids", ["child", "playful", "Bright and direct"]],
  ["chhavi_hi_kids", ["child", "gentle", "Light, lilting and curious"]],
  [
    "advait_hi_character",
    ["adult", "playful", "Animated but mature in English dialogue"],
  ],
  ["ritu_hi_kids", ["teen", "playful", "Bouncy and expressive"]],
  ["ashok_hi_character", ["teen", "playful", "Exaggerated and theatrical"]],
  ["pooja_te_conversation", ["teen", "bold", "Quick and bright"]],
  ["dev_en_conversational", ["teen", "bold", "Youthful and energetic"]],
  ["rustom_en_suspense", ["older", "gentle", "Low, warm and measured"]],
  ["varun_en_suspense", ["older", "intense", "Deep, hushed and dramatic"]],
  ["anand_hi_documentary", ["older", "calm", "Deep and steady"]],
  ["roopa_hi_narration", ["older", "calm", "Measured and full-bodied"]],
  ["neha_en_latenight", ["older", "gentle", "Soft, slow and reassuring"]],
  ["kunal_hi_kids", ["adult", "intense", "Very low and drawn out"]],
  ["girish_en_documentary", ["adult", "calm", "Even and deliberate"]],
  ["ratan_hi_documentary", ["adult", "bold", "Firm and clear"]],
  ["tarun_te_narration", ["adult", "calm", "Steady and conversational"]],
  ["aditi_en_stories", ["adult", "calm", "Clear and composed"]],
  ["chandrika_en_stories", ["adult", "gentle", "Breathy and expressive"]],
  ["shilpa_hi_narration", ["adult", "bold", "Brisk and assertive"]],
  ["kavitha_te_narration", ["adult", "gentle", "Light and warm"]],
  ["simran_en_conversation", ["adult", "bold", "Direct and assured"]],
  ["mahesh_hi_documentary", ["adult", "bold", "Quick and clear"]],
  ["bimal_bn_suspense", ["adult", "intense", "Firm and focused"]],
  ["mukul_mr_stories", ["adult", "bold", "Lively and direct"]],
  ["sarang_en_narration", ["adult", "gentle", "Quiet and reflective"]],
  ["tanya_hi_narration", ["adult", "calm", "Clear and balanced"]],
  ["mrunal_mr_narration", ["adult", "gentle", "Soft and measured"]],
  ["rupali_mr_stories", ["adult", "playful", "Lively and emphatic"]],
  ["shubh_en_audiobook", ["adult", "gentle", "Low and warm"]],
  ["shubh_hi_stories_mixed", ["adult", "gentle", "Warm with a surprised lift"]],
  ["ratan_hi_latenight", ["older", "gentle", "Low, soft and intimate"]],
  ["mukul_hi_suspense", ["older", "intense", "Resonant and deliberate"]],
  ["roopa_en_conversational", ["adult", "calm", "Rounded and even"]],
  ["ishita_en_stories", ["adult", "bold", "Clear with a crisp attack"]],
  ["zarina_en_conversation", ["adult", "neutral", "Low and matter-of-fact"]],
  ["shalini_en_companion", ["teen", "gentle", "Light, airy and curious"]],
  ["aparna_en_companion", ["older", "gentle", "Warm with lingering pauses"]],
  ["sanchita_en_companion", ["adult", "bold", "Bright and insistent"]],
  ["ritu_en_latenight", ["teen", "gentle", "Soft with a youthful lift"]],
  ["amelia_en_conversational", ["adult", "gentle", "Soft and evenly paced"]],
  ["sophia_en_conversational", ["adult", "bold", "Firm and emphatic"]],
  ["payal_en_edtech", ["adult", "calm", "Measured and clear"]],
  ["shabana_en_edtech", ["teen", "bold", "Bright and forward"]],
  [
    "kavitha_te_conversation",
    ["adult", "gentle", "Soft with a thoughtful pause"],
  ],
  ["ritu_hi_conversation", ["teen", "neutral", "Light and conversational"]],
  ["shreya_hi_conversational", ["older", "bold", "Full, strong and emphatic"]],
  ["simran_hi_conversation", ["adult", "bold", "Crisp with a sharp opening"]],
  ["sarika_hi_conversation", ["adult", "calm", "Composed and brisk"]],
  [
    "kavya_hi_conversational",
    ["adult", "neutral", "Clear with a level cadence"],
  ],
  ["shalini_hi_companion", ["teen", "gentle", "Soft and hesitant"]],
  ["suman_hi_companion", ["adult", "gentle", "Quiet and breathy"]],
  ["sanchita_hi_romantic", ["adult", "gentle", "Hushed with long pauses"]],
  ["shruti_hi_edtech", ["adult", "bold", "Projected and precise"]],
  ["suhani_hi_social", ["teen", "playful", "High, lilting and expressive"]],
  ["priya_hi_recovery", ["older", "calm", "Low and composed"]],
  ["aarti_hi_customer", ["adult", "gentle", "Light and questioning"]],
  ["vandana_hi_ecomm", ["adult", "bold", "Strong and deliberate"]],
  ["chaitra_kn_conversation", ["teen", "neutral", "Clear and quick"]],
  ["suchitra_kn_narration", ["adult", "calm", "Even with careful emphasis"]],
  ["deven_en_conversation", ["teen", "bold", "Quick and energetic"]],
  ["shubh_en_narration", ["adult", "calm", "Resonant and evenly paced"]],
  ["kalpit_en_edtech", ["adult", "bold", "Precise and confident"]],
  ["ojas_en_social", ["adult", "bold", "Low and brisk"]],
  ["rohan_en_recovery", ["teen", "playful", "Lively with a rising emphasis"]],
  ["sunny_en_social", ["older", "intense", "Deep, slow and dramatic"]],
  ["ashwin_en_sports", ["adult", "gentle", "Soft with a surprised lift"]],
  ["nachiket_en_ads", ["adult", "gentle", "Hushed and reflective"]],
  ["amit_hi_conversational", ["adult", "neutral", "Direct and conversational"]],
  ["aayan_hi_conversational", ["adult", "calm", "Low and steady"]],
  ["kabir_hi_conversational", ["adult", "neutral", "Deep with an easy rhythm"]],
  ["rahul_hi_conversational", ["older", "bold", "Gravelly and direct"]],
  ["manan_hi_conversational", ["teen", "neutral", "Bright and brisk"]],
  ["ashutosh_hi_conversational", ["older", "gentle", "Soft and unhurried"]],
  ["sumit_hi_conversational", ["adult", "calm", "Full with a long pause"]],
  ["aditya_hi_conversational", ["teen", "bold", "Clear and emphatic"]],
  ["mani_hi_conversational", ["older", "intense", "Rough and deliberate"]],
  ["mohit_hi_conversational", ["adult", "neutral", "Light and quick"]],
  ["rehan_hi_social", ["teen", "playful", "High and lively"]],
  ["chirag_hi_social", ["adult", "bold", "Emphatic with a strong finish"]],
  ["vaibhav_hi_social", ["adult", "calm", "Relaxed and steady"]],
  ["vipul_hi_social", ["adult", "bold", "Bright and projected"]],
  ["aryaman_hi_ads", ["adult", "intense", "Urgent and breathy"]],
  ["aravind_ta_suspense", ["older", "intense", "Very deep and hushed"]],
  ["vijay_ta_narration", ["adult", "neutral", "Smooth and quick"]],
  ["gokul_ta_narration", ["adult", "calm", "Warm and even"]],
  [
    "arnab_bn_conversation",
    ["older", "playful", "Theatrical with stretched vowels"],
  ],
  ["bhavik_gu_conversation", ["adult", "neutral", "Low and understated"]],
  ["chetan_kn_conversation", ["adult", "bold", "Quick and confident"]],
  ["soham_mr_narration", ["adult", "calm", "Low and composed"]],
  ["nilesh_mr_conversation", ["adult", "gentle", "Soft and restrained"]],
  ["harpreet_pa_narration", ["adult", "calm", "Rounded and smooth"]],
  ["jaspal_pa_banking", ["adult", "bold", "Brisk and assured"]],
]);

const hiReviews = new Map<Voice, Review>([
  ["nupur_en_kids", ["child", "playful", "Bright and emphatic"]],
  ["chhavi_hi_kids", ["child", "gentle", "Curious rising lilt"]],
  ["advait_hi_character", ["child", "bold", "Forceful and animated"]],
  ["ritu_hi_kids", ["teen", "playful", "Light and bouncy"]],
  ["ashok_hi_character", ["teen", "playful", "Exaggerated and sing-song"]],
  ["pooja_te_conversation", ["teen", "neutral", "Quick and casual"]],
  ["dev_en_conversational", ["teen", "bold", "Energetic and direct"]],
  ["rustom_en_suspense", ["older", "gentle", "Low and hushed"]],
  ["varun_en_suspense", ["older", "intense", "Deep and tense"]],
  ["anand_hi_documentary", ["adult", "calm", "Firm and even"]],
  ["roopa_hi_narration", ["adult", "gentle", "Soft and questioning"]],
  ["neha_en_latenight", ["older", "gentle", "Warm and reflective"]],
  ["kunal_hi_kids", ["older", "intense", "Very low and stretched"]],
  ["girish_en_documentary", ["older", "calm", "Resonant and measured"]],
  ["ratan_hi_documentary", ["adult", "bold", "Projected and firm"]],
  ["tarun_te_narration", ["adult", "neutral", "Brisk and clear"]],
  ["aditi_en_stories", ["adult", "bold", "Crisp and bright"]],
  ["chandrika_en_stories", ["adult", "gentle", "Airy and intimate"]],
  ["shilpa_hi_narration", ["adult", "bold", "Firm and conversational"]],
  ["kavitha_te_narration", ["teen", "gentle", "Light and lilting"]],
  ["simran_en_conversation", ["teen", "bold", "Quick and questioning"]],
  ["mahesh_hi_documentary", ["adult", "bold", "Strong with a long pause"]],
  ["bimal_bn_suspense", ["adult", "neutral", "Low and quick"]],
  ["mukul_mr_stories", ["adult", "gentle", "Soft with a curious lift"]],
  ["sarang_en_narration", ["adult", "gentle", "Soft with warm emphasis"]],
  ["tanya_hi_narration", ["teen", "playful", "Bright and lilting"]],
  ["mrunal_mr_narration", ["teen", "gentle", "Light and warm"]],
  ["rupali_mr_stories", ["teen", "bold", "Strong youthful projection"]],
  ["shubh_en_audiobook", ["older", "gentle", "Deep and intimate"]],
  ["shubh_hi_stories_mixed", ["adult", "neutral", "Smooth and quick"]],
  ["ratan_hi_latenight", ["older", "intense", "Quiet and gravelly"]],
  ["mukul_hi_suspense", ["adult", "intense", "Low and focused"]],
  ["roopa_en_conversational", ["teen", "playful", "Curious and bright"]],
  ["ishita_en_stories", ["adult", "bold", "Firm with rising emphasis"]],
  ["zarina_en_conversation", ["adult", "neutral", "Low and measured"]],
  ["shalini_en_companion", ["teen", "gentle", "Light with long pauses"]],
  ["aparna_en_companion", ["adult", "gentle", "Quiet and quick"]],
  ["sanchita_en_companion", ["teen", "gentle", "Airy and inquisitive"]],
  ["ritu_en_latenight", ["teen", "gentle", "Soft with a catch"]],
  ["amelia_en_conversational", ["adult", "neutral", "Even and direct"]],
  ["sophia_en_conversational", ["adult", "bold", "Low and assertive"]],
  ["payal_en_edtech", ["adult", "calm", "Measured and clear"]],
  ["shabana_en_edtech", ["adult", "bold", "Crisp and emphatic"]],
  ["kavitha_te_conversation", ["adult", "gentle", "Light and relaxed"]],
  ["ritu_hi_conversation", ["teen", "bold", "Bright and insistent"]],
  ["shreya_hi_conversational", ["older", "bold", "Full and commanding"]],
  ["simran_hi_conversation", ["adult", "playful", "Expressive rising cadence"]],
  ["sarika_hi_conversation", ["adult", "neutral", "Low and brisk"]],
  ["kavya_hi_conversational", ["teen", "gentle", "Youthful and light"]],
  ["shalini_hi_companion", ["adult", "gentle", "Measured and questioning"]],
  ["suman_hi_companion", ["adult", "gentle", "Intimate and soft"]],
  ["sanchita_hi_romantic", ["adult", "calm", "Quiet and composed"]],
  ["shruti_hi_edtech", ["adult", "bold", "Loud and clipped"]],
  ["suhani_hi_social", ["teen", "playful", "Clear and animated"]],
  ["priya_hi_recovery", ["adult", "bold", "Firm and energetic"]],
  ["aarti_hi_customer", ["teen", "gentle", "Soft with a rising opening"]],
  ["vandana_hi_ecomm", ["adult", "playful", "Lively and inquisitive"]],
  ["chaitra_kn_conversation", ["adult", "neutral", "Clear and direct"]],
  ["suchitra_kn_narration", ["adult", "bold", "Bright with deliberate stress"]],
  ["deven_en_conversation", ["teen", "neutral", "Light with a long pause"]],
  ["shubh_en_narration", ["older", "calm", "Low and composed"]],
  ["kalpit_en_edtech", ["adult", "bold", "Clear and projected"]],
  ["ojas_en_social", ["adult", "neutral", "Crisp and fast"]],
  ["rohan_en_recovery", ["teen", "bold", "Youthful and emphatic"]],
  ["sunny_en_social", ["adult", "calm", "Smooth with a quiet finish"]],
  ["ashwin_en_sports", ["adult", "intense", "Urgent and breathy"]],
  ["nachiket_en_ads", ["adult", "gentle", "Soft with a rising opening"]],
  ["amit_hi_conversational", ["adult", "neutral", "Quick and understated"]],
  ["aayan_hi_conversational", ["adult", "calm", "Low and soft"]],
  ["kabir_hi_conversational", ["older", "calm", "Deep and deliberate"]],
  ["rahul_hi_conversational", ["older", "bold", "Rough and projected"]],
  ["manan_hi_conversational", ["teen", "neutral", "Light and conversational"]],
  ["ashutosh_hi_conversational", ["older", "calm", "Low and deliberate"]],
  ["sumit_hi_conversational", ["adult", "gentle", "Quiet and questioning"]],
  ["aditya_hi_conversational", ["adult", "bold", "Firm and direct"]],
  ["mani_hi_conversational", ["older", "intense", "Gravelly and focused"]],
  ["mohit_hi_conversational", ["teen", "bold", "Bright and assertive"]],
  ["rehan_hi_social", ["teen", "neutral", "Light and casual"]],
  ["chirag_hi_social", ["adult", "playful", "Animated with a rising pitch"]],
  ["vaibhav_hi_social", ["adult", "neutral", "Quick and even"]],
  ["vipul_hi_social", ["adult", "bold", "Projected and crisp"]],
  ["aryaman_hi_ads", ["adult", "intense", "Low and urgent"]],
  ["aravind_ta_suspense", ["older", "intense", "Deep and tense"]],
  ["vijay_ta_narration", ["adult", "calm", "Soft and even"]],
  ["gokul_ta_narration", ["teen", "neutral", "Youthful and quick"]],
  ["arnab_bn_conversation", ["older", "playful", "Exaggerated and expressive"]],
  ["bhavik_gu_conversation", ["adult", "gentle", "Soft and lilting"]],
  ["chetan_kn_conversation", ["adult", "neutral", "Direct and quick"]],
  ["soham_mr_narration", ["older", "bold", "Resonant and emphatic"]],
  ["nilesh_mr_conversation", ["adult", "calm", "Subdued and clear"]],
  ["harpreet_pa_narration", ["adult", "bold", "Strong and steady"]],
  ["jaspal_pa_banking", ["adult", "neutral", "Brisk and conversational"]],
]);

const teReviews = new Map<Voice, Review>([
  ["nupur_en_kids", ["child", "playful", "Bright with a lifted finish"]],
  ["chhavi_hi_kids", ["child", "gentle", "Slow and questioning"]],
  ["advait_hi_character", ["child", "bold", "Clear and punchy"]],
  ["ritu_hi_kids", ["teen", "playful", "Airy and animated"]],
  ["ashok_hi_character", ["adult", "bold", "Loud and theatrical"]],
  ["pooja_te_conversation", ["adult", "calm", "Slow and deliberate"]],
  ["dev_en_conversational", ["teen", "bold", "Projected with a strong rhythm"]],
  ["rustom_en_suspense", ["older", "intense", "Very low and drawn out"]],
  ["varun_en_suspense", ["older", "intense", "Deep and close"]],
  ["anand_hi_documentary", ["older", "calm", "Low and measured"]],
  ["roopa_hi_narration", ["adult", "gentle", "Gentle rising inflection"]],
  ["neha_en_latenight", ["older", "gentle", "Breathy and soothing"]],
  ["kunal_hi_kids", ["older", "intense", "Very deep and slow"]],
  ["girish_en_documentary", ["adult", "calm", "Even and composed"]],
  ["ratan_hi_documentary", ["adult", "bold", "Firm with a clear pause"]],
  ["tarun_te_narration", ["adult", "neutral", "Plain and direct"]],
  ["aditi_en_stories", ["adult", "calm", "Clear and steady"]],
  ["chandrika_en_stories", ["adult", "gentle", "Soft and drawn out"]],
  ["shilpa_hi_narration", ["adult", "bold", "Clear and assertive"]],
  ["kavitha_te_narration", ["adult", "gentle", "Light and flowing"]],
  ["simran_en_conversation", ["teen", "playful", "Animated and questioning"]],
  ["mahesh_hi_documentary", ["older", "calm", "Low and even"]],
  ["bimal_bn_suspense", ["adult", "neutral", "Smooth and brisk"]],
  ["mukul_mr_stories", ["adult", "bold", "Resonant and direct"]],
  ["sarang_en_narration", ["older", "calm", "Low and deliberate"]],
  ["tanya_hi_narration", ["adult", "bold", "Clear and strong"]],
  ["mrunal_mr_narration", ["teen", "gentle", "Bright and warm"]],
  ["rupali_mr_stories", ["teen", "bold", "Youthful and assertive"]],
  ["shubh_en_audiobook", ["older", "gentle", "Hushed and reflective"]],
  ["shubh_hi_stories_mixed", ["adult", "neutral", "Level and fast"]],
  ["ratan_hi_latenight", ["adult", "calm", "Soft and steady"]],
  ["mukul_hi_suspense", ["adult", "bold", "Projected and emphatic"]],
  ["roopa_en_conversational", ["adult", "calm", "Quiet and deliberate"]],
  ["ishita_en_stories", ["teen", "playful", "Animated and bright"]],
  ["zarina_en_conversation", ["adult", "neutral", "Low and steady"]],
  ["shalini_en_companion", ["teen", "gentle", "Airy with long pauses"]],
  ["aparna_en_companion", ["older", "gentle", "Breathy and unhurried"]],
  ["sanchita_en_companion", ["teen", "neutral", "Clear and light"]],
  ["ritu_en_latenight", ["teen", "gentle", "Soft with a high lift"]],
  ["amelia_en_conversational", ["adult", "calm", "Slow and evenly spaced"]],
  ["sophia_en_conversational", ["adult", "neutral", "Low and casual"]],
  ["payal_en_edtech", ["adult", "bold", "Direct and confident"]],
  ["shabana_en_edtech", ["teen", "playful", "Youthful and lilting"]],
  ["kavitha_te_conversation", ["teen", "gentle", "Light and soft"]],
  ["ritu_hi_conversation", ["teen", "neutral", "Even with clear pauses"]],
  ["shreya_hi_conversational", ["older", "bold", "Strong and resonant"]],
  [
    "simran_hi_conversation",
    ["adult", "playful", "Animated with drawn vowels"],
  ],
  ["sarika_hi_conversation", ["adult", "calm", "Quiet and composed"]],
  ["kavya_hi_conversational", ["teen", "playful", "Lilting with long pauses"]],
  ["shalini_hi_companion", ["adult", "gentle", "Slow and mellow"]],
  ["suman_hi_companion", ["adult", "gentle", "Quiet and airy"]],
  ["sanchita_hi_romantic", ["adult", "calm", "Calm and quick"]],
  ["shruti_hi_edtech", ["adult", "bold", "Bright and authoritative"]],
  ["suhani_hi_social", ["teen", "neutral", "Light and even"]],
  ["priya_hi_recovery", ["older", "calm", "Low and reflective"]],
  ["aarti_hi_customer", ["teen", "gentle", "Light and curious"]],
  ["vandana_hi_ecomm", ["adult", "bold", "Clear with a strong opening"]],
  ["chaitra_kn_conversation", ["adult", "calm", "Quiet and even"]],
  ["suchitra_kn_narration", ["adult", "gentle", "Soft with a gentle lift"]],
  ["deven_en_conversation", ["teen", "neutral", "Youthful and measured"]],
  ["shubh_en_narration", ["older", "calm", "Deep and steady"]],
  ["kalpit_en_edtech", ["adult", "bold", "Forceful and direct"]],
  ["ojas_en_social", ["adult", "calm", "Low and smooth"]],
  ["rohan_en_recovery", ["teen", "bold", "Strong youthful emphasis"]],
  ["sunny_en_social", ["adult", "neutral", "Quick with a small lift"]],
  ["ashwin_en_sports", ["adult", "gentle", "Warm and breathy"]],
  ["nachiket_en_ads", ["adult", "gentle", "Quiet and close"]],
  ["amit_hi_conversational", ["adult", "calm", "Low and measured"]],
  ["aayan_hi_conversational", ["adult", "bold", "Direct and brisk"]],
  ["kabir_hi_conversational", ["older", "calm", "Resonant and calm"]],
  ["rahul_hi_conversational", ["older", "calm", "Low with a long pause"]],
  ["manan_hi_conversational", ["teen", "neutral", "Youthful and even"]],
  ["ashutosh_hi_conversational", ["older", "calm", "Low and unhurried"]],
  ["sumit_hi_conversational", ["adult", "bold", "Full and clear"]],
  ["aditya_hi_conversational", ["adult", "gentle", "Warm and soft"]],
  [
    "mani_hi_conversational",
    ["older", "intense", "Gravelly with slow emphasis"],
  ],
  ["mohit_hi_conversational", ["teen", "bold", "Bright with a strong rhythm"]],
  ["rehan_hi_social", ["teen", "playful", "Light and lively"]],
  ["chirag_hi_social", ["adult", "bold", "Loud and energetic"]],
  ["vaibhav_hi_social", ["teen", "neutral", "Young and clear"]],
  ["vipul_hi_social", ["teen", "bold", "Upbeat and assertive"]],
  ["aryaman_hi_ads", ["adult", "intense", "Low and focused"]],
  ["aravind_ta_suspense", ["older", "intense", "Deep and dramatic"]],
  ["vijay_ta_narration", ["adult", "neutral", "Level and measured"]],
  ["gokul_ta_narration", ["teen", "neutral", "Youthful and clear"]],
  ["arnab_bn_conversation", ["older", "playful", "Drawn out and theatrical"]],
  ["bhavik_gu_conversation", ["adult", "calm", "Soft and composed"]],
  ["chetan_kn_conversation", ["adult", "calm", "Low and measured"]],
  ["soham_mr_narration", ["older", "calm", "Deep and steady"]],
  [
    "nilesh_mr_conversation",
    ["older", "playful", "Slow with stretched vowels"],
  ],
  ["harpreet_pa_narration", ["adult", "calm", "Smooth and brisk"]],
  ["jaspal_pa_banking", ["teen", "neutral", "Clear and youthful"]],
]);

// Keep the original IDs for books with audio generated before saved casting.
const legacy = {
  en: [
    "shubh_en_audiobook",
    "nupur_en_kids",
    "rustom_en_suspense",
    "varun_en_suspense",
  ],
  hi: [
    "shubh_hi_stories_mixed",
    "ritu_hi_kids",
    "ratan_hi_documentary",
    "ratan_hi_latenight",
  ],
  te: [
    "kavitha_te_narration",
    "pooja_te_conversation",
    "tarun_te_narration",
    "mukul_hi_suspense",
  ],
} as const satisfies Record<Language, readonly Voice[]>;

// Prefer storytelling and conversational reads. A persona's language is a
// preference, not a restriction. The SDK type checks every ID at build time.
const female: Voice[] = [
  "ritu_hi_kids",
  "aditi_en_stories",
  "chandrika_en_stories",
  "simran_en_conversation",
  "roopa_en_conversational",
  "ishita_en_stories",
  "zarina_en_conversation",
  "shalini_en_companion",
  "nupur_en_kids",
  "aparna_en_companion",
  "sanchita_en_companion",
  "neha_en_latenight",
  "ritu_en_latenight",
  "amelia_en_conversational",
  "sophia_en_conversational",
  "payal_en_edtech",
  "shabana_en_edtech",
  "kavitha_te_conversation",
  "pooja_te_conversation",
  "ritu_hi_conversation",
  "shreya_hi_conversational",
  "simran_hi_conversation",
  "sarika_hi_conversation",
  "kavya_hi_conversational",
  "roopa_hi_narration",
  "shilpa_hi_narration",
  "tanya_hi_narration",
  "shalini_hi_companion",
  "suman_hi_companion",
  "chhavi_hi_kids",
  "sanchita_hi_romantic",
  "shruti_hi_edtech",
  "suhani_hi_social",
  "priya_hi_recovery",
  "aarti_hi_customer",
  "vandana_hi_ecomm",
  "rupali_mr_stories",
  "chaitra_kn_conversation",
  "suchitra_kn_narration",
  "mrunal_mr_narration",
];
const male: Voice[] = [
  "mukul_mr_stories",
  "dev_en_conversational",
  "rustom_en_suspense",
  "deven_en_conversation",
  "varun_en_suspense",
  "sarang_en_narration",
  "girish_en_documentary",
  "shubh_en_narration",
  "kalpit_en_edtech",
  "ojas_en_social",
  "rohan_en_recovery",
  "sunny_en_social",
  "ashwin_en_sports",
  "nachiket_en_ads",
  "tarun_te_narration",
  "ashok_hi_character",
  "advait_hi_character",
  "amit_hi_conversational",
  "aayan_hi_conversational",
  "kabir_hi_conversational",
  "ratan_hi_documentary",
  "mukul_hi_suspense",
  "rahul_hi_conversational",
  "manan_hi_conversational",
  "ashutosh_hi_conversational",
  "sumit_hi_conversational",
  "aditya_hi_conversational",
  "mani_hi_conversational",
  "mohit_hi_conversational",
  "anand_hi_documentary",
  "mahesh_hi_documentary",
  "kunal_hi_kids",
  "rehan_hi_social",
  "chirag_hi_social",
  "vaibhav_hi_social",
  "vipul_hi_social",
  "aryaman_hi_ads",
  "aravind_ta_suspense",
  "vijay_ta_narration",
  "gokul_ta_narration",
  "bimal_bn_suspense",
  "arnab_bn_conversation",
  "bhavik_gu_conversation",
  "chetan_kn_conversation",
  "soham_mr_narration",
  "nilesh_mr_conversation",
  "harpreet_pa_narration",
  "jaspal_pa_banking",
];

export const supportedVoices = new Set<Voice>([
  ...female,
  ...male,
  ...Object.values(legacy).flat(),
]);
// Require a separate review set when a listening language is added.
const reviews: Record<Language, ReadonlyMap<Voice, Review>> = {
  en: enReviews,
  hi: hiReviews,
  te: teReviews,
};
export const voiceReview = (voice: Voice, language: Language) =>
  reviews[language].get(voice);
export const identity = (voice: Voice) => voice.split("_")[0];

export function voiceLabel(voice: Voice, language: Language) {
  const [actor, , ...style] = voice.split("_");
  return (
    actor[0].toUpperCase() +
    actor.slice(1) +
    " - " +
    (voiceReview(voice, language)?.[2] ?? style.join(" "))
  );
}

// Shortlist from the language-specific listening notes. Prefer lighter
// performances when the only remaining choices for a child sound older.
const youthful: Record<Language, ReadonlySet<Voice>> = {
  en: new Set([
    "rohan_en_recovery",
    "dev_en_conversational",
    "suhani_hi_social",
    "shalini_en_companion",
  ]),
  hi: new Set(["suhani_hi_social", "ritu_hi_kids"]),
  te: new Set(["suhani_hi_social", "ishita_en_stories"]),
};

export function rankedVoices(
  language: Language,
  profile: Profile,
  used: Set<string>,
) {
  const { age, tone, voiceHint } = profile;
  const score = (voice: Voice) => {
    const review = voiceReview(voice, language);
    // Every style was reviewed in the requested language. A style name
    // like "kids" describes an audience and may still sound very adult.
    let value = voice.includes("_" + language + "_") ? 10 : 0;
    const style = voice.split("_").slice(2).join("_");
    if (
      /conversation|story|stories|character|companion|kids|suspense/.test(style)
    )
      value += 12;
    else if (/news|advert|promo|sales|ads|edtech|banking/.test(style))
      value -= 12;
    if (
      voiceHint &&
      voiceHint !== "unknown" &&
      (voiceHint === "female" ? female : male).includes(voice)
    )
      value += 64;
    if (!review) return value;
    const [sound, delivery] = review;
    const target = !age || age === "unknown" ? "adult" : age;
    value += {
      child: { child: 64, teen: 40, adult: -60, older: -90 },
      teen: { child: 12, teen: 50, adult: 0, older: -50 },
      adult: { child: -60, teen: -5, adult: 36, older: -4 },
      older: { child: -90, teen: -55, adult: 0, older: 48 },
    }[target][sound];
    const character = tone ?? "neutral";
    if (delivery === character) value += 22;
    else if (
      (character === "bold" && delivery === "intense") ||
      (character === "intense" && delivery === "bold")
    )
      value += 12;
    else if (
      (character === "gentle" && delivery === "calm") ||
      (character === "calm" && delivery === "gentle")
    )
      value += 10;
    else if (character === "neutral" && delivery === "calm") value += 5;
    if (target === "child" && sound === "teen" && youthful[language].has(voice))
      value += 16;
    return value;
  };
  return [...new Set([...female, ...male])]
    .filter((v) => !used.has(identity(v)))
    .sort((a, b) => score(b) - score(a));
}

// One vote per analysis. A tie is unknown, never a random first answer.
export function profileConsensus(profiles: Profile[]): Profile {
  function majority<T extends string>(
    values: (T | undefined)[],
    unknown: T,
  ): T {
    const known = values.filter((v) => v && v !== unknown);
    return (
      known.find(
        (v) => known.filter((other) => other === v).length > known.length / 2,
      ) ?? unknown
    );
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
  return [{ speaker: "Narrator", voice: legacy[language][0] }];
}

export function restoreCast(
  language: Language,
  names: string[],
  recorded: { speaker: string }[],
) {
  const assignments = initialCast(language);
  const heard = new Set(recorded.map((part) => part.speaker));
  names.slice(1).forEach((speaker, index) => {
    if (heard.has(speaker))
      assignments.push({ speaker, voice: legacy[language][1 + (index % 3)] });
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
    const byName = new Map(
      assignments.map((a) => [a.speaker, identity(a.voice)]),
    );
    const weights = new Map<string, number>();
    history.forEach(({ speaker }, i) => {
      const actor = byName.get(speaker);
      if (actor)
        weights.set(
          actor,
          (weights.get(actor) ?? 0) +
            (i >= history.length - 20 ? history.length + 1 : 1),
        );
    });
    const narrator = identity(assignments[0].voice);
    voice = rankedVoices(language, preferences, new Set([narrator])).sort(
      (a, b) =>
        (weights.get(identity(a)) ?? 0) - (weights.get(identity(b)) ?? 0),
    )[0];
  }
  assignments.push({ ...preferences, speaker, voice });
  return voice;
}
