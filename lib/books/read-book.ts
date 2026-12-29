/* Reads a file and cuts it into passages: titles, narration and speech. */
import type { Language } from "@/lib/languages";
import type { Narration } from "@/lib/play/prepare";
import { chapter } from "@/lib/play/speakers";
import { initialCast } from "@/lib/voices/casting";

export type Passage = {
  sourceId?: number;
  page: number;
  source: string;
  dialogue?: boolean;
  heading?: boolean;
  /** The first passage of a paragraph. Missing when the file does not show its paragraphs, like most PDFs. */
  opens?: boolean;
  /** A poem or a song, printed in short lines. */
  verse?: boolean;
  /** Tells what a skipped scene was about. These words are ours, not the book's. */
  bridge?: boolean;
};
// An apostrophe inside a word never ends speech in single quotes. Prefer an end after punctuation,
// so “the boys’ hats” stays inside. Straight quotes need one, because they also start words like 'tis.
const speech = new RegExp(
  "(" +
    [
      /“[^”]+”/,
      /"[^"]+"/,
      /‘[^‘]*?[.,!?;:…—–-]’(?![\p{L}\p{N}])/u,
      /‘(?:[^‘’]|’(?=[\p{L}\p{N}]))+’/u,
      /(?<![\p{L}\p{N}\p{P}])'(?=\S)(?:(?!(?<=\s)'(?!(?:em|tis|twas|til|cause|bout)\b)).)*?[.,!?;:…—–-]'(?![\p{L}\p{N}])/u,
    ]
      .map((rule) => rule.source)
      .join("|") +
    ")",
  "gu",
);

const sentenceEnd = /(?<!\b(?:Mr|Mrs|Ms|Dr|St|Prof|Capt))[.!?।]["'”’]?(?=\s)/gu;

/** Files that know which lines are titles put this in front of them. Nobody types it. */
const mark = "\u0001";

/** Where to cut a long text: after a sentence if possible, so a voice never stops halfway through one. */
function cut(rest: string) {
  if (rest.length <= 260) return rest.length;
  const window = rest.slice(0, 480);
  const ends = Array.from(window.matchAll(sentenceEnd), (match) => match.index + match[0].length);
  const end = ends.findLast((at) => at <= 260 && at > 40) ?? ends.find((at) => at > 40);
  if (end) return end;
  if (rest.length <= 480) return rest.length;
  const clause = Array.from(window.matchAll(/[,;:\u2014](?=\s)/gu)).at(-1);
  if (clause && clause.index > 120) return clause.index + 1;
  const space = window.lastIndexOf(" ");
  return space > 60 ? space : window.length;
}

/**
 * A contents page is a list of titles, and nobody wants to hear it. Its lines come back later as real titles, so they
 * also tell us where the chapters start.
 */
function skipContents(lines: string[]) {
  const titles = new Set<string>();
  const at = lines.findIndex((line) => /^(?:table of )?contents[.:]?$/i.test(line.replace(mark, "")));
  if (at < 0) return { lines, titles };
  const plain = (line: string) =>
    line
      .replace(mark, "")
      .replace(/[\s.\u2026]*\d*$/u, "")
      .toLowerCase();
  const last = new Map(lines.map((line, i) => [plain(line), i]));
  let end = at + 1;
  for (let i = end; i < lines.length; i++) {
    if (!lines[i]) continue;
    if (lines[i].length > 90 || last.get(plain(lines[i])) === i || titles.has(plain(lines[i]))) break;
    titles.add(plain(lines[i]));
    end = i + 1;
  }
  return titles.size < 2
    ? { lines, titles: new Set<string>() }
    : { lines: [...lines.slice(0, at), ...lines.slice(end)], titles };
}

export function splitPage(text: string, page: number): Passage[] {
  const passages: Passage[] = [];
  const { lines: all, titles } = skipContents(
    text.split(/\r?\n/).map((line) =>
      line
        .replace(/\s+/g, " ")
        // Plain text files write italics as _word_.
        .replace(/(?<![\p{L}\p{N}_])_([^_]+)_(?![\p{L}\p{N}_])/gu, "$1")
        .trim(),
    ),
  );
  let lines = all.filter(Boolean);
  const marked = new Set<number>();
  lines = lines.map((line, i) => (line.startsWith(mark) ? (marked.add(i), line.slice(1).trim()) : line));
  // An empty line between two others is a new paragraph.
  const breaks = new Set<number>();
  let count = 0;
  all.forEach((line, i) => {
    if (line && count++ && !all[i - 1]) breaks.add(count - 1);
  });
  // A title page can wrap its title over a few lines.
  const title = lines.join(" ");
  if (page === 1 && title.length <= 60 && !/[.!?]["'”’]?$/u.test(title)) {
    lines = [title];
    breaks.clear();
    marked.clear();
  }
  // A title stands on its own line, so it can open the scene instead of running into the story.
  const isHeading = (line: string, i: number) =>
    titles.has(line.toLowerCase()) ||
    // Some files use the look of a title for whole paragraphs.
    (marked.has(i) && line.length <= 90 && /[\p{L}\p{N}]/u.test(line)) ||
    (line.length <= 60 &&
      !/[.!?,;:]["'”’]?$/u.test(line) &&
      /^[\p{Lu}\d]/u.test(line) &&
      (chapter.test(line) || (page === 1 && i === 0)));
  let prose: string[] = [];
  const opens = () => breaks.size > 0 && { opens: true };
  const flush = () => {
    const first = passages.length;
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
    if (passages[first]) Object.assign(passages[first], opens());
    const verse =
      breaks.size > 0 && prose.length > 2 && prose.every((line) => line.length < 56 && /^[\p{Lu}“"‘']/u.test(line));
    if (verse) for (const passage of passages.slice(first)) passage.verse = true;
    prose = [];
  };
  // A speech can run over several paragraphs. Only the last one closes its quotes.
  const speaking = () => {
    const said = prose.join(" ");
    return said.lastIndexOf("\u201c") > said.lastIndexOf("\u201d");
  };
  lines.forEach((line, i) => {
    if (breaks.has(i) && !speaking()) flush();
    // "By Rudyard Kipling" under the title belongs to the title.
    const byline =
      passages.length === 1 && passages[0].heading && !prose.length && /^by \p{Lu}[^.!?]{1,50}$/iu.test(line);
    if (!byline && !isHeading(line, i)) return void prose.push(line);
    flush();
    passages.push({ page, source: line, dialogue: false, heading: true, ...opens() });
  });
  flush();
  return passages;
}

/** A PDF whose pages are pictures. `known` holds the few pages that do have text. */
export class PicturesOnly extends Error {
  constructor(
    readonly total: number,
    readonly known: Record<number, string>,
  ) {
    super("No text in this file");
  }
}

/** The pages, and the title if the file knows it. */
async function readPages(file: File, signal: AbortSignal): Promise<[string[], string?]> {
  if (/\.txt$/i.test(file.name)) return [[await file.text()]];
  if (/\.(epub|docx)$/i.test(file.name)) {
    const { default: JSZip } = await import("jszip");
    const zip = await JSZip.loadAsync(file);
    const xml = async (path: string) =>
      new DOMParser().parseFromString(await zip.file(path)!.async("string"), "application/xml");
    if (/\.docx$/i.test(file.name)) {
      const paragraphs = Array.from(
        (await xml("word/document.xml")).getElementsByTagNameNS("*", "p"),
        (p) => p.textContent,
      );
      return [[paragraphs.join("\n\n")]];
    }
    const path = (await xml("META-INF/container.xml")).querySelector("rootfile")!.getAttribute("full-path")!;
    const manifest = await xml(path);
    const pages = [];
    for (const ref of manifest.querySelectorAll("spine itemref")) {
      signal.throwIfAborted();
      const href = manifest.getElementById(ref.getAttribute("idref")!)!.getAttribute("href")!;
      const chapter = decodeURIComponent(new URL(href, "https://local.invalid/" + path).pathname.slice(1));
      const body = (await xml(chapter)).querySelector("body");
      // A title can be printed over two lines, but it is said in one breath.
      body?.querySelectorAll("h1, h2, h3, h4, h5, h6").forEach((title) => {
        title.querySelectorAll("br").forEach((line) => line.replaceWith(" "));
        const text = title.textContent.replace(/\s+/g, " ").trim();
        if (text) title.textContent = "\n\n" + mark + text;
      });
      body
        ?.querySelectorAll("p, div, li, tr, blockquote, h1, h2, h3, h4, h5, h6")
        .forEach((block) => block.append("\n\n"));
      body?.querySelectorAll("br").forEach((line) => line.append("\n"));
      pages.push(body?.textContent ?? "");
    }
    const title = manifest.getElementsByTagNameNS("*", "title")[0]?.textContent.replace(/\s+/g, " ").trim();
    return [pages, title || undefined];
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
      const text = items.map((item) => ("str" in item ? item.str + (item.hasEOL ? "\n" : "") : "")).join("");
      // Empty lines in a PDF are about layout, not paragraphs.
      pages.push(
        text
          .replace(/(\p{L})-\n(?=\p{Ll})/gu, "$1")
          .replace(/^\s*\d+\s*$/gm, "")
          .replace(/\n\s*\n/g, "\n"),
      );
      page.cleanup();
    }
    // Some scans carry a short stamp on every page, such as the name of a library.
    const known = Object.fromEntries(
      pages.flatMap((text, i) => ((text.match(/\p{L}/gu)?.length ?? 0) >= 25 ? [[i, text]] : [])),
    );
    if (Object.keys(known).length < pages.length / 2) throw new PicturesOnly(pages.length, known);
    return [pages];
  } finally {
    await task.destroy();
  }
}

export async function extractStory(file: File, language: Language, signal: AbortSignal): Promise<Narration> {
  const [pages, title] = await readPages(file, signal);
  return { ...buildStory(pages, language), title };
}

export function buildStory(pages: string[], language: Language): Narration {
  const passages = pages.flatMap((text, i) => splitPage(text, i + 1));
  if (!passages.length) throw new Error("No readable text");
  passages.forEach((p, sourceId) => {
    p.sourceId = sourceId;
  });
  return {
    language,
    passages,
    parts: [],
    names: ["Narrator"],
    assignments: initialCast(language),
    clips: [],
    durations: [],
    index: 0,
  };
}
