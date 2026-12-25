import { SarvamAIClient, type SarvamAI } from "sarvamai";

export type Voice = SarvamAI.TextToSpeechSpeaker;

type SpeechRequest = {
  text: string;
  language: SarvamAI.TextToSpeechLanguage;
  voice: Voice;
  /** 1 is normal speed. */
  pace?: number;
};

/** Turns one line into an MP3 with Bulbul. Server only: the key must never reach the browser. */
export async function speak({ text, language, voice, pace = 1 }: SpeechRequest, apiKey: string) {
  const client = new SarvamAIClient({ apiSubscriptionKey: apiKey });
  const { audios } = await client.textToSpeech.convert({
    text,
    language_code: language,
    speaker: voice,
    model: "bulbul:v4-flash",
    pace,
    speech_sample_rate: 24000,
    output_audio_codec: "mp3",
  });
  if (!audios[0]) throw new Error("Sarvam returned no audio.");
  return Buffer.from(audios[0], "base64");
}
