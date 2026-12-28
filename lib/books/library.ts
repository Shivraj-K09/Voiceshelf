import type { Length } from "@/lib/play/whole-book";
import type { Heard } from "@/lib/play/story-record";
import { deleteBook, listBooks } from "./storage";
export { loadBook, saveBook } from "./storage";
import type { Narration } from "@/lib/play/prepare";
export type ShelfCover = { id: string; title: string; image?: string };
const storageKey = "voiceshelf.covers.v1";

function legacyCovers(): ShelfCover[] {
  const stored = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
  return Array.isArray(stored)
    ? stored.filter(
        (item) =>
          typeof item?.id === "string" &&
          typeof item.title === "string" &&
          (!item.image || String(item.image).startsWith("data:image/jpeg;base64,")),
      )
    : [];
}

export type StoredBook = ShelfCover & {
  narration?: Narration;
  heard?: Heard;
  file: File;
  added: number;
};

/** A short, steady name for a text. Two different books practically never share one. */
function fingerprint(text: string) {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    a = Math.imul(a ^ text.charCodeAt(i), 2654435761);
    b = Math.imul(b ^ text.charCodeAt(i), 1597334677);
  }
  return [text.length, a >>> 0, b >>> 0].map((n) => n.toString(36)).join("-");
}
export const bookId = (story: Pick<Narration, "passages">) => fingerprint(content(story));

// Compare the actual extracted text, including for older rows without a fingerprint.
// Keep punctuation and case so two different editions are not silently merged.
function content(narration: Pick<Narration, "passages">) {
  return narration.passages
    .map((p) => p.source)
    .join(" ")
    .normalize("NFC")
    .replace(/\s+/gu, " ")
    .trim();
}

export type SavedEdition = {
  id: string;
  title: string;
  hasAudio: boolean;
  stage: boolean;
  length: Length;
  language: Narration["language"];
};

export async function savedEditions(story: Narration): Promise<SavedEdition[]> {
  const records = await listBooks();
  const id = bookId(story);
  return records
    .sort((a, b) => b.added - a.added)
    .flatMap(({ id: record, title, narration }) =>
      narration &&
      (narration.clips.length ||
        narration.parts.length ||
        narration.preparation ||
        narration.reading ||
        narration.read) &&
      (narration.bookId ?? bookId(narration)) === id
        ? [
            {
              id: record,
              title,
              hasAudio: !!narration.clips.length,
              stage: !!narration.stage,
              length: narration.length ?? (narration.stage ? "whole" : "exact"),
              language: narration.language,
            },
          ]
        : [],
    );
}

export async function readCovers() {
  const rows = await listBooks();
  const books = rows
    .sort((a, b) => b.added - a.added)
    .map(({ id, title, image, narration }) => ({
      id,
      title,
      image,
      saved: true,
      progress: narration ? Math.floor((100 * narration.index) / narration.passages.length) : undefined,
      page: narration?.passages[narration.index]?.page,
    }));
  try {
    const old = legacyCovers().filter((item) => !books.some((book) => book.id === item.id));
    for (const item of old)
      books.push({
        ...item,
        image: item.image,
        saved: false,
        progress: undefined,
        page: undefined,
      });
  } catch {
    /* Legacy covers may be unavailable. */
  }
  return books;
}

export async function removeBook(id: string) {
  const old = legacyCovers();
  if (old.some((item) => item.id === id)) {
    localStorage.setItem(storageKey, JSON.stringify(old.filter((item) => item.id !== id)));
  }
  await deleteBook(id);
}

function thumbnail(canvas: HTMLCanvasElement) {
  return canvas.toDataURL("image/jpeg", 0.85);
}

async function pdfCover(file: File) {
  const pdf = await import("pdfjs-dist");
  pdf.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).href;
  const task = pdf.getDocument({ data: await file.arrayBuffer() });
  try {
    const doc = await task.promise;
    const page = await doc.getPage(1);
    const size = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({
      scale: 540 / Math.max(size.width, size.height),
    });
    const canvas = document.createElement("canvas");
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    await page.render({ canvas, viewport }).promise;
    // Text-only title pages and ordinary scans usually have a mostly white background.
    const pixels = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height).data;
    let ink = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      if (Math.min(pixels[i], pixels[i + 1], pixels[i + 2]) < 213) ink++;
    }
    if (ink < canvas.width * canvas.height * 0.16) return;
    return thumbnail(canvas);
  } finally {
    await task.destroy();
  }
}

function xml(source: string) {
  return new DOMParser().parseFromString(source, "application/xml");
}

async function archiveCover(file: File) {
  const { default: JSZip } = await import("jszip");
  const zip = await JSZip.loadAsync(file);
  const text = async (name: string) => (await zip.file(name)?.async("string")) ?? "";
  let path: string | undefined;
  if (/\.epub$/i.test(file.name)) {
    const opf = xml(await text("META-INF/container.xml"))
      .querySelector("rootfile")
      ?.getAttribute("full-path");
    if (!opf) return;
    const manifest = xml(await text(opf));
    const coverId = manifest.querySelector('meta[name="cover"]')?.getAttribute("content");
    const items = Array.from(manifest.querySelectorAll("item"));
    const cover =
      manifest.querySelector('item[properties~="cover-image"]') ??
      items.find((item) => coverId && item.id === coverId) ??
      items.find((item) => /cover\.(jpe?g|png|webp)$/i.test(item.getAttribute("href") ?? ""));
    const href = cover?.getAttribute("href");
    if (href) path = decodeURIComponent(new URL(href, "https://book.local/" + opf).pathname.slice(1));
  } else {
    const doc = xml(await text("word/document.xml"));
    const image = doc.getElementsByTagNameNS("*", "blip")[0];
    if (!image) return;
    const drawing = Array.from(doc.getElementsByTagNameNS("*", "drawing")).find((node) => node.contains(image));
    const extent = drawing?.getElementsByTagNameNS("*", "extent")[0];
    const firstPage = Array.from(doc.getElementsByTagNameNS("*", "p")).slice(0, 5);
    if (!firstPage.some((p) => p.contains(image)) || Number(extent?.getAttribute("cx") ?? 0) < 2500000) return;
    const rels = xml(await text("word/_rels/document.xml.rels"));
    const rel = Array.from(rels.querySelectorAll("Relationship")).find(
      (r) => r.getAttribute("Id") === image.getAttribute("r:embed"),
    );
    const target = rel?.getAttribute("Target");
    if (target) path = new URL(target, "https://book.local/word/document.xml").pathname.slice(1);
  }
  if (!path) return;
  const blob = await zip.file(path)?.async("blob");
  if (!blob) return;
  const bitmap = await createImageBitmap(blob);
  const scale = Math.min(1, 540 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width * scale;
  canvas.height = bitmap.height * scale;
  const context = canvas.getContext("2d")!;
  context.fillStyle = "white";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return thumbnail(canvas);
}

export async function extractCover(file: File) {
  if (/\.txt$/i.test(file.name)) return;
  return /\.pdf$/i.test(file.name) ? pdfCover(file) : archiveCover(file);
}
