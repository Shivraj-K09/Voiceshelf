import { chapter, delivery, direct, sceneRequest, resolveScene, type Person } from "./scene";
import { assignVoice, initialCast, type Assignment, type Profile } from "./casting";
import type { Language } from "./story";

export type Passage = { page: number; source: string; dialogue?: boolean; heading?: boolean };
export type Part = Profile & { speaker: string; partner?: string; partnerClip?: Blob; text: string; /** The words to speak, when they differ from the text. "" is skipped. */ say?: string };
export type Narration = {
  language: Language;
  passages: Passage[];
  parts: Part[];
  registry?: Person[];
  names: string[];
  assignments: Assignment[];
  clips: Blob[];
  durations: number[];
  index: number;
};

// Deliberately lost on refresh. Never spread these values into a stored record.
export const sessionKeys = new Map<string, string>();

// An apostrophe inside a word never ends speech in single quotes. Prefer an end after punctuation,
// so “the boys’ hats” stays inside. Straight quotes need one, because they also start words like 'tis.
const speech = new RegExp("(" + [
  /“[^”]+”/, /"[^"]+"/,
  /‘[^‘]*?[.,!?;:…—–-]’(?![\p{L}\p{N}])/u, /‘(?:[^‘’]|’(?=[\p{L}\p{N}]))+’/u,
  /(?<![\p{L}\p{N}\p{P}])'(?=\S)(?:(?!(?<=\s)'(?!(?:em|tis|twas|til|cause|bout)\b)).)*?[.,!?;:…—–-]'(?![\p{L}\p{N}])/u,
].map(rule => rule.source).join("|") + ")", "gu");

const sentenceEnd = /(?<!\b(?:Mr|Mrs|Ms|Dr|St|Prof|Capt))[.!?।]["'”’]?(?=\s)/gu;

/** Where to cut a long text: after a sentence if possible, so a voice never stops halfway through one. */
function cut(rest: string) {
  if (rest.length <= 200) return rest.length;
  const ends = Array.from(rest.slice(0, 320).matchAll(sentenceEnd), match => match.index + match[0].length);
  const end = ends.findLast(at => at <= 200 && at > 40) ?? ends.find(at => at > 40);
  if (end) return end;
  if (rest.length <= 320) return rest.length;
  const comma = rest.slice(0, 200).lastIndexOf(", ") + 1;
  return comma > 70 ? comma : rest.slice(0, 200).lastIndexOf(" ") > 60 ? rest.slice(0, 200).lastIndexOf(" ") : 200;
}

export function splitPage(text: string, page: number): Passage[] {
  const passages: Passage[] = [];
  let lines = text.split(/\r?\n/).map(line => line.replace(/\s+/g, " ").trim()).filter(Boolean);
  // A title page can wrap its title over a few lines.
  const title = lines.join(" ");
  if (page === 1 && title.length <= 60 && !/[.!?]["'”’]?$/u.test(title)) lines = [title];
  // A title stands on its own line, so it can open the scene instead of running into the story.
  const isHeading = (line: string, i: number) => line.length <= 60 && !/[.!?,;:]["'”’]?$/u.test(line) && /^[\p{Lu}\d]/u.test(line) &&
    (chapter.test(line) || (page === 1 && i === 0));
  let prose: string[] = [];
  const flush = () => {
    for (const [i, fragment] of prose.join(" ").split(speech).entries()) {
      let rest = fragment.trim();
      const dialogue = i % 2 === 1 || /^["\u201C]/u.test(rest);
      while (rest) {
        const end = cut(rest);
        const source = rest.slice(0, end).trim();
        if (/[\p{L}\p{N}]/u.test(source)) passages.push({ page, source, dialogue });
        rest = rest.slice(end).trim();
      }
    }
    prose = [];
  };
  lines.forEach((line, i) => {
    if (!isHeading(line, i)) return void prose.push(line);
    flush();
    passages.push({ page, source: line, dialogue: false, heading: true });
  });
  flush();
  return passages;
}

async function readPages(file: File, signal: AbortSignal) {
  if (/\.txt$/i.test(file.name)) return [await file.text()];
  if (/\.(epub|docx)$/i.test(file.name)) {
    const { default: JSZip } = await import("jszip");
    const zip = await JSZip.loadAsync(file);
    const xml = async (path: string) => new DOMParser().parseFromString(
      await zip.file(path)!.async("string"), "application/xml");
    if (/\.docx$/i.test(file.name)) {
      return [Array.from((await xml("word/document.xml")).getElementsByTagNameNS("*","p"), p => p.textContent).join("\n")];
    }
    const path = (await xml("META-INF/container.xml")).querySelector("rootfile")!.getAttribute("full-path")!;
    const manifest = await xml(path);
    const pages = [];
    for (const ref of manifest.querySelectorAll("spine itemref")) {
      signal.throwIfAborted();
      const href = manifest.getElementById(ref.getAttribute("idref")!)!.getAttribute("href")!;
      const chapter = decodeURIComponent(new URL(href, "https://local.invalid/" + path).pathname.slice(1));
      pages.push((await xml(chapter)).querySelector("body")?.textContent ?? "");
    }
    return pages;
  }
  const pdf = await import("pdfjs-dist");
  pdf.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).href;
  const task = pdf.getDocument({ data: await file.arrayBuffer() });
  try {
    const doc = await task.promise;
    const pages = [];
    for (let i = 1; i <= doc.numPages; i++) {
      signal.throwIfAborted();
      const page = await doc.getPage(i);
      const { items } = await page.getTextContent();
      const text = items.map(item => "str" in item ? item.str + (item.hasEOL ? "\n" : "") : "").join("");
      pages.push(text.replace(/(\p{L})-\n(?=\p{Ll})/gu, "$1").replace(/^\s*\d+\s*$/gm, ""));
      page.cleanup();
    }
    return pages;
  } finally {
    await task.destroy();
  }
}

export async function extractStory(file: File, language: Language, signal: AbortSignal): Promise<Narration> {
  const pages = await readPages(file, signal);
  const passages = pages.flatMap((text, i) => splitPage(text, i + 1));
  if (!passages.length) throw new Error("No readable text");
  return { language, passages, parts: [], names: ["Narrator"], assignments: initialCast(language), clips: [], durations: [], index: 0 };
}

async function request(body: object, signal: AbortSignal) {
  signal.throwIfAborted();
  const response = await fetch("/api/narrate", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body), cache: "no-store", signal,
  }).catch(() => { throw new Error("Check your connection and try again."); });
  if (response.ok) return response;
  if ([401,403].includes(response.status)) throw new Error("Check your Sarvam key and access, then try again.");
  if ([429,402].includes(response.status)) throw new Error("Check your Sarvam credits or wait a moment and try again.");
  throw new Error("Sarvam couldn't prepare this passage. Please try again.");
}

export function measure(clip: Blob, text: string): Promise<number> {
  return new Promise(resolve => {
    const element = new Audio();
    const url = URL.createObjectURL(clip);
    const finish = () => {
      clearTimeout(timer);
      element.onloadedmetadata = element.onerror = null;
      URL.revokeObjectURL(url);
      resolve(Number.isFinite(element.duration) && element.duration > 0
        ? element.duration : Math.max(1, text.length / 12));
    };
    const timer = setTimeout(finish, 1500);
    element.preload = "metadata";
    element.onloadedmetadata = element.onerror = finish;
    element.src = url;
  });
}

export async function nextClip(book: Narration, key: string, signal: AbortSignal, onSpeaking?: () => void) {
  const { language, passages, clips, parts, names } = book;
  const start = clips.length;
  if (!parts[start]) {
    const registry = book.registry ?? names.slice(1).map(name => ({ name, aliases: [] }));
    const scene = sceneRequest(passages, parts, registry);
    const { known, context, lines, dialogue, ahead } = scene;
    const result = await request({ key, language, known, context, lines, dialogue, ahead }, signal);
    const { output, registry: updated } = resolveScene(scene, await result.json(), registry);
    book.registry = updated;
    for (const part of output) {
      if (!names.includes(part.speaker)) names.push(part.speaker);
      if (part.partner && !names.includes(part.partner)) names.push(part.partner);
      parts.push(part);
    }
    parts.splice(start, Infinity, ...direct(parts, passages).slice(start));
  }
  onSpeaking?.();
  const { speaker, say } = parts[start];
  if (say === "") {
    book.durations.push(0);
    clips.push(new Blob([], { type: "audio/mpeg" }));
    return;
  }
  const text = say ?? parts[start].text;
  const manner = delivery(parts, passages, start);
  const clues = parts.slice(start).filter(p => p.speaker === speaker);
  const voiceHint = clues.find(p => p.voiceHint && p.voiceHint !== "unknown")?.voiceHint;
  const age = clues.find(p => p.age && p.age !== "unknown")?.age;
  const tone = clues.find(p => p.tone && p.tone !== "neutral")?.tone;
  const voice = assignVoice(book.assignments, language, speaker, voiceHint, parts, { age, tone });
  const clip = await renderVoice(language, key, voice, text, signal, manner);
  signal.throwIfAborted();
  let duration = await measure(clip, text);
  const partner = parts[start].partner;
  if (partner) {
    const profile = book.registry?.find(p => p.name === partner);
    const other = assignVoice(book.assignments, language, partner, profile?.voiceHint, parts,
      { age: profile?.age, tone: profile?.tone });
    const partnerClip = await renderVoice(language, key, other, text, signal, manner);
    duration = Math.max(duration, await measure(partnerClip, text));
    parts[start] = { ...parts[start], partnerClip };
  }
  signal.throwIfAborted();
  book.durations.push(duration);
  clips.push(clip);
}

export async function renderVoice(language: Language, key: string, voice: Assignment["voice"], text: string, signal: AbortSignal,
  manner?: ReturnType<typeof delivery>) {
  // A comma before the closing quote belongs to the tag. Left in, the voice sounds as if it was cut off.
  const words = text.replace(/^["'\u201c\u2018]/, "").replace(/["'\u201d\u2019]$/, "").replace(/,$/, ".");
  const response = await request({ language, key, voice, text: words, ...manner }, signal);
  return response.blob();
}
