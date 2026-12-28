import { SarvamAIClient, type SarvamAI } from "sarvamai";

/** Voices from December 2026. Sarvam plays them, but the types of this SDK version do not have them yet. */
type NewVoice = `${string}_${"ta" | "kn" | "te" | "ml" | "or"}_${string}`;
export type Voice = SarvamAI.TextToSpeechSpeaker | NewVoice;

type SpeechRequest = {
  text: string;
  language: SarvamAI.TextToSpeechLanguage;
  voice: Voice;
  /** 1 is normal speed. */
  pace?: number;
  /** 1 is normal volume. */
  loudness?: number;
  /** Higher is more expressive, lower is steadier. Bulbul uses 0.6 by default. */
  temperature?: number;
  /** A small shift up or down. 0 is the actor's own voice. */
  pitch?: number;
};

/** Turns one line into an MP3 with Bulbul. Server only: the key must never reach the browser. */
export async function speak(
  { text, language, voice, pace = 1, loudness, temperature, pitch }: SpeechRequest,
  apiKey: string,
  signal?: AbortSignal,
) {
  const client = new SarvamAIClient({ apiSubscriptionKey: apiKey });
  const { audios } = await client.textToSpeech.convert(
    {
      text,
      language_code: language,
      speaker: voice as SarvamAI.TextToSpeechSpeaker,
      // Books saved earlier keep the model their voices belong to.
      model: voice.includes("_") ? "bulbul:v4-flash" : "bulbul:v3",
      pace,
      loudness,
      temperature,
      pitch,
      speech_sample_rate: 24000,
      output_audio_codec: "mp3",
    },
    { abortSignal: signal, maxRetries: 0 },
  );
  if (!audios[0]) throw new Error("Sarvam returned no audio.");
  return Buffer.from(audios[0], "base64");
}
