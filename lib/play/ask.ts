/*
 * Stop the story and ask. The answer may only use what the listener has already heard, so nothing is spoiled. The route
 * uses the checks, and the player uses the requests.
 */
import type { Language } from "@/lib/languages";
import { key as plain } from "./people";

export type HeardLine = { speaker: string; text: string };
export type Question = {
  key: string;
  language: Language;
  question: string;
  heard: HeardLine[];
  /** People of the book who have not appeared yet. An answer that names one of them gives something away. */
  later: string[];
};

const words = (text: string) =>
  " " +
  plain(text)
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .trim() +
  " ";

/** Did the listener hear the words the answer is built on? Small copying mistakes are fine, new facts are not. */
export function supported(proof: string, heard: HeardLine[]) {
  const wanted = words(proof).trim().split(" ").filter(Boolean);
  if (wanted.length < 2) return false;
  return heard.some(({ speaker, text }) => {
    const line = words(speaker + " " + text);
    if (line.includes(" " + wanted.join(" ") + " ")) return true;
    const there = new Set(line.trim().split(" "));
    return wanted.length >= 5 && wanted.filter((word) => there.has(word)).length >= wanted.length * 0.85;
  });
}

/** True when an answer names somebody the listener has not met. Naming them in the question gives nothing away. */
export function spoils(answer: string, question: string, later: string[]) {
  const said = words(answer);
  const asked = words(question);
  return later.some((name) => said.includes(words(name)) && !asked.includes(words(name)));
}

/** The newest lines matter most. A very long book would otherwise make every question slow and expensive. */
export function recent(heard: HeardLine[], most = 60_000) {
  let letters = 0;
  const from = heard.findLastIndex(({ speaker, text }) => (letters += speaker.length + text.length) > most);
  return heard.slice(from + 1).slice(-1500);
}

async function send(
  body: object,
  signal: AbortSignal,
  problem = "We couldn’t answer your question. Your place is saved.",
) {
  const response = await fetch("/api/narrate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
    signal,
  }).catch((error) => {
    throw signal.aborted ? error : new Error("Check your connection and try again.");
  });
  if (response.ok) return response;
  if ([401, 403].includes(response.status)) throw new Error("Check your Sarvam key and try again.");
  if ([402, 429].includes(response.status)) throw new Error("Check your Sarvam credits, or wait a moment.");
  throw new Error(problem);
}

export async function askStory(
  { heard, ...question }: Question,
  signal: AbortSignal,
): Promise<{ answer: string; told: boolean }> {
  const response = await send({ ...question, heard: recent(heard) }, signal);
  return response.json();
}

/** Saaras writes down the question. The names help it to spell the people of this book. */
export async function hearQuestion(
  { key, language, recording, names }: { key: string; language: Language; recording: Blob; names: string[] },
  signal: AbortSignal,
): Promise<string> {
  const data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",").at(-1)!);
    reader.onerror = () => reject(new Error("We couldn’t read the recording."));
    reader.readAsDataURL(recording);
  });
  const type = recording.type.split(";")[0] || "audio/webm";
  const response = await send({ key, language, recording: data, type, names: names.slice(0, 50) }, signal);
  return (await response.json()).question;
}

export async function sayAnswer(
  body: { key: string; language: Language; text: string; voice: string },
  signal: AbortSignal,
) {
  return (await send(body, signal)).blob();
}

/** Lines that are already translated in this visit, so tapping them again costs nothing. */
const translated = new Map<string, string>();

/** One line of the story in another language, from Sarvam's translation models. */
export async function translateLine(
  body: { key: string; language: Language; line: string; from: Language; gender?: "male" | "female" },
  signal: AbortSignal,
): Promise<string> {
  const name = [body.language, body.gender, body.line].join("|");
  const known = translated.get(name);
  if (known) return known;
  const response = await send(body, signal, "We couldn’t translate this line. Please try again.");
  const { meaning } = await response.json();
  translated.set(name, meaning);
  return meaning;
}
