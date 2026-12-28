/*
 * Books without text: a scanned PDF, or photos of the pages. The browser draws each page as a picture, and Document AI
 * reads it. The route uses `pageText`, and the add-book screen uses the rest. Pages that were paid for are never read
 * twice: they stay in this browser until another book is scanned.
 */
import type { Language } from "@/lib/languages";
import { chapter } from "@/lib/play/speakers";

/** Rupees for one page. */
export const pagePrice = 0.5;
/** Enough to hear if the book works, before paying for all of it. */
export const firstPages = 40;

export type Pages = Record<number, string>;
export type Scan = {
  id: string;
  /** One PDF, or a photo for each page. */
  files: File[];
  /** Pages with text we already have. Page 1 is 0. */
  known: Pages;
  total: number;
  /** Which language the saved pages were read in. */
  language?: Language;
};

/** `bbox_norm` is left, top, right and bottom, from 0 to 1. */
type Block = { text?: string; layout_tag?: string; reading_order?: number; bbox_norm?: number[] };

// Page numbers, running titles and described pictures are not part of the story.
const furniture =
  /^(header|footer|foot-?note|page-?(number|header|footer)|folio|image|photo|picture|figure|chart|diagram|table|advertisement|signature|stamp|formula)/;

const clean = (text: string) =>
  text
    .replace(/<[^>]+>/g, " ")
    .replace(/^\s*#{1,6}\s+/gm, "")
    .replace(/\*{1,3}(?=\S)([^*]+?)\*{1,3}/g, "$1")
    .replace(/(\p{L})-\s*\n\s*(?=\p{Ll})/gu, "$1")
    .replace(/\s+/g, " ")
    .trim();

function paragraphs({ text = "", layout_tag = "", bbox_norm: box }: Block) {
  const parts = text
    .split(/\n\s*\n/)
    .map(clean)
    .filter((part) => part && !/^[\d\s.–—-]+$/.test(part));
  const tag = layout_tag.toLowerCase().replace(/[\s_]+/g, "-");
  if (!furniture.test(tag)) return parts;
  // Where a story begins, its big title can end up in one block with the small line at the top of the page.
  const tall = box !== undefined && box[3] - box[1] > 0.06;
  if (tag !== "header" || !tall) return [];
  return parts.length > 1 && !chapter.test(parts[0]) ? parts.slice(1) : parts;
}

/** The story on one page, with an empty line between paragraphs. */
export const pageText = (blocks: Block[]) =>
  blocks
    .toSorted((a, b) => (a.reading_order ?? 0) - (b.reading_order ?? 0))
    .flatMap(paragraphs)
    .join("\n\n");

/** A paragraph often runs on to the next page. Put its end back, so nobody stops in the middle of a sentence. */
export function joinPages(pages: string[]) {
  const joined = pages.slice();
  let last = -1;
  joined.forEach((page, i) => {
    if (!page.trim()) return;
    const before = joined[last]?.split("\n\n").at(-1) ?? "";
    const [first, ...rest] = page.split("\n\n");
    if (before.length > 60 && !/[.!?…।॥:]["'”’)]*$/u.test(before) && !chapter.test(first)) {
      const broken = /\p{L}-$/u.test(before) && /^\p{Ll}/u.test(first);
      joined[last] = broken ? joined[last].slice(0, -1) + first : joined[last] + " " + first;
      joined[i] = rest.join("\n\n");
      if (!rest.length) return;
    }
    last = i;
  });
  return joined;
}

/** Photos in the order they were taken: page 2 comes before page 10. */
export const inOrder = (photos: File[]) =>
  photos.toSorted((a, b) => a.name.localeCompare(b.name, "en", { numeric: true }) || a.lastModified - b.lastModified);

export const unread = ({ known }: Pick<Scan, "known">, upTo: number) =>
  Array.from({ length: upTo }, (_, page) => page).filter((page) => known[page] === undefined);

const place = "voiceshelf.scan";

/** Adds the pages that were read earlier. */
export function openScan(files: File[], total: number, known: Pages = {}): Scan {
  const id = files.map(({ name, size, lastModified }) => [name, size, lastModified].join(":")).join("|");
  try {
    const saved = JSON.parse(localStorage.getItem(place) ?? "null");
    if (saved?.id === id) return { id, files, total, known: { ...saved.pages, ...known }, language: saved.language };
  } catch {
    // Private windows can refuse storage. The pages then stay in memory.
  }
  return { id, files, total, known };
}

function keep({ id, known, language }: Scan) {
  try {
    localStorage.setItem(place, JSON.stringify({ id, language, pages: known }));
  } catch {
    // The browser is full or refuses storage.
  }
}

const longSide = 2000;

/** Draws pages one after another. A book can have hundreds, so only one is open at a time. */
async function* pictures({ files }: Scan, pages: number[], signal: AbortSignal) {
  const canvas = document.createElement("canvas");
  const jpeg = () => canvas.toDataURL("image/jpeg", 0.8).split(",")[1];
  if (/\.pdf$/i.test(files[0].name)) {
    const pdf = await import("pdfjs-dist");
    pdf.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).href;
    const task = pdf.getDocument({ data: await files[0].arrayBuffer() });
    try {
      const doc = await task.promise;
      for (const number of pages) {
        signal.throwIfAborted();
        const page = await doc.getPage(number + 1);
        const size = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: longSide / Math.max(size.width, size.height) });
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        await page.render({ canvas, viewport }).promise;
        page.cleanup();
        yield { number, picture: jpeg() };
      }
    } finally {
      await task.destroy();
    }
    return;
  }
  for (const number of pages) {
    signal.throwIfAborted();
    const photo = await createImageBitmap(files[number]).catch(() => {
      throw new Error(`We couldn’t open ${files[number].name}. Try a JPG or PNG photo.`);
    });
    const scale = Math.min(1, longSide / Math.max(photo.width, photo.height));
    canvas.width = photo.width * scale;
    canvas.height = photo.height * scale;
    const context = canvas.getContext("2d")!;
    context.fillStyle = "white";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(photo, 0, 0, canvas.width, canvas.height);
    photo.close();
    yield { number, picture: jpeg() };
  }
}

type Batch = { number: number; picture: string }[];

// The same pages keep the same job name, so trying again after a lost connection does not pay twice.
const jobs = new Map<string, string>();

async function readBatch(batch: Batch, scan: Scan, key: string, language: Language, signal: AbortSignal) {
  const name = [scan.id, language, ...batch.map(({ number }) => number)].join("|");
  const job = jobs.get(name) ?? crypto.randomUUID();
  jobs.set(name, job);
  const response = await fetch("/api/narrate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ key, language, scan: batch.map(({ picture }) => picture), job }),
    cache: "no-store",
    signal,
  }).catch((error) => {
    throw signal.aborted ? error : new Error("Check your connection and try again. Pages already read are saved.");
  });
  if (!response.ok) {
    // This job is over, so the next try needs a new one.
    if (response.status !== 504) jobs.delete(name);
    if ([401, 403].includes(response.status)) throw new Error("Check your Sarvam key and try again.");
    if (response.status === 402) throw new Error("Your Sarvam credits ran out. Pages already read are saved.");
    if (response.status === 429) throw new Error("Sarvam is busy. Wait a moment and try again.");
    throw new Error("We couldn’t read some pages. Try again. Pages already read are saved.");
  }
  const { pages } = (await response.json()) as { pages: (string | null)[] };
  batch.forEach(({ number }, i) => {
    if (typeof pages[i] === "string") scan.known[number] = pages[i];
  });
  if (pages.some((page) => page === null)) jobs.delete(name);
}

/** Reads the pages up to `upTo`. Adds them to the scan as they come, so a stop in the middle loses nothing. */
export async function readScan(
  scan: Scan,
  upTo: number,
  key: string,
  language: Language,
  signal: AbortSignal,
  onPages: (read: number, total: number) => void,
) {
  if (scan.language && scan.language !== language) for (const page of Object.keys(scan.known)) delete scan.known[+page];
  scan.language = language;
  const wanted = unread(scan, upTo);
  const left = () => wanted.length - unread(scan, upTo).length;
  onPages(0, wanted.length);
  const running = new Set<Promise<void>>();
  let problem: unknown;
  let batch: Batch = [];
  const flush = async () => {
    if (!batch.length) return;
    const work = readBatch(batch, scan, key, language, signal)
      .then(() => {
        keep(scan);
        onPages(left(), wanted.length);
      })
      .catch((error) => {
        problem ??= error;
      })
      .finally(() => running.delete(work));
    running.add(work);
    batch = [];
    if (running.size >= 3) await Promise.race(running);
  };
  try {
    // The host refuses a request over 4.5 MB.
    let size = 0;
    for await (const page of pictures(scan, wanted, signal)) {
      if (batch.length && (batch.length >= 8 || size + page.picture.length > 3_800_000)) {
        await flush();
        size = 0;
      }
      if (problem) break;
      batch.push(page);
      size += page.picture.length;
    }
    if (!problem) await flush();
  } catch (error) {
    problem ??= error;
  }
  // Pages on their way are already paid for, so wait for them even after a problem.
  await Promise.all(running);
  if (problem) throw problem;
}
