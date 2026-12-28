import { completed, type Heard } from "@/lib/play/story-record";
import type { StoredBook } from "./library";
import type { Narration } from "@/lib/play/prepare";

type Row = Omit<StoredBook, "file" | "narration" | "heard"> & {
  backend: "opfs" | "idb";
  revision: string;
  source: { name: string; type: string; lastModified: number };
  narration?: Omit<Narration, "clips" | "parts" | "index"> & {
    clips: string[];
    parts: (Omit<Narration["parts"][number], "partnerClip"> & { partnerClip?: string })[];
  };
};

function reason(error: unknown) {
  return error instanceof Error && /^[A-Za-z]+Error$/.test(error.name) ? error.name : "UnknownError";
}

export function storageMessage(error: unknown, action = "save progress") {
  const name = reason(error);
  console.warn("Voiceshelf storage", name);
  return (
    "Could not " +
    action +
    ". " +
    (name === "QuotaExceededError"
      ? "Free up device storage and retry."
      : name === "VersionError"
        ? "Reopen the book to load the latest changes."
        : "Please retry (" + name + ").")
  );
}

function transaction<T>(stores: string[], mode: IDBTransactionMode, run: (tx: IDBTransaction) => IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    const open = indexedDB.open("voiceshelf.books", 2);
    open.onupgradeneeded = () => {
      const db = open.result;
      if (!db.objectStoreNames.contains("books")) db.createObjectStore("books", { keyPath: "id" });
      db.createObjectStore("progress");
      db.createObjectStore("assets");
    };
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      try {
        const tx = db.transaction(stores, mode);
        let failure: DOMException | null = null;
        tx.onerror = (event) => {
          failure = (event.target as IDBRequest).error;
        };
        tx.onabort = () => {
          console.warn("Voiceshelf transaction aborted", stores, reason(failure), reason(tx.error));
          reject(failure ?? tx.error ?? new DOMException("", "AbortError"));
        };
        try {
          const request = run(tx);
          tx.oncomplete = () => resolve(request.result);
        } catch (error) {
          tx.abort();
          reject(error);
        }
      } catch (error) {
        reject(error);
      } finally {
        db.close();
      }
    };
  });
}

function read<T>(store: string, key: IDBValidKey): Promise<T | undefined> {
  return transaction([store], "readonly", (tx) => tx.objectStore(store).get(key));
}

// A seek changes position only. Merge finished turns in the same transaction
// so a second tab or a retry cannot erase previously heard ranges.
export function saveProgress(id: string, index: number, finished: number[] = []) {
  return transaction(["progress"], "readwrite", (tx) => {
    const progress = tx.objectStore("progress");
    const position = progress.put(index, id);
    if (finished.length) {
      const key = [id, "heard"];
      const read = progress.get(key);
      read.onsuccess = () => {
        const ranges = finished.reduce<Heard>(completed, read.result ?? []);
        progress.put(ranges, key);
      };
    }
    return position;
  });
}

function directoryName(id: string) {
  return "voiceshelf-" + encodeURIComponent(id);
}

async function directory(id: string, backend?: Row["backend"]) {
  if (backend === "idb") return;
  try {
    const root = await navigator.storage.getDirectory();
    return await root.getDirectoryHandle(directoryName(id), { create: !backend });
  } catch (error) {
    if (backend || reason(error) === "QuotaExceededError") throw error;
  }
}

function assets(id: string, dir?: FileSystemDirectoryHandle) {
  async function get(name: string) {
    if (dir) return (await dir.getFileHandle(name)).getFile();
    const data = await read<Blob>("assets", [id, name]);
    if (!data) throw new DOMException("", "NotFoundError");
    return data;
  }
  async function put(name: string, data: Blob) {
    if (dir) {
      const handle = await dir.getFileHandle(name, { create: true });
      const writer = await handle.createWritable();
      try {
        await writer.write(data);
        await writer.close();
      } catch (error) {
        await writer.abort().catch(() => {});
        throw error;
      }
    } else {
      await transaction(["assets"], "readwrite", (tx) => tx.objectStore("assets").put(data, [id, name]));
    }
    const copy = await get(name);
    if (copy.size !== data.size) throw new DOMException("", "DataError");
    for (let offset = 0; offset < data.size; offset += 1048576) {
      const chunk = async (blob: Blob) => new Uint8Array(await blob.slice(offset, offset + 1048576).arrayBuffer());
      const a = await chunk(data),
        b = await chunk(copy);
      if (!a.every((byte, i) => byte === b[i])) throw new DOMException("", "DataError");
    }
  }
  async function remove(name: string) {
    if (dir) await dir.removeEntry(name);
    else await transaction(["assets"], "readwrite", (tx) => tx.objectStore("assets").delete([id, name]));
  }
  return { get, put, remove };
}

async function locked<T>(id: string, task: () => Promise<T>): Promise<T> {
  return await navigator.locks.request("voiceshelf.book." + id, task);
}

// The lock covers staging and publication. A legacy row remains readable until commit.
// Stable initial names let a retry overwrite incomplete copies after a tab closes.
async function publish(book: StoredBook, old?: Row, previous?: Narration) {
  const { id, title, image, added, file, narration } = book;
  const dir = await directory(id, old?.backend);
  const files = assets(id, dir);
  const revision = crypto.randomUUID();
  const staged: string[] = [],
    obsolete: string[] = [];
  async function stage(label: string, blob: Blob, prior?: string, original?: Blob) {
    if (prior && original === blob) return prior;
    const extension = blob.type === "audio/mpeg" ? ".mp3" : blob.type.includes("wav") ? ".wav" : "";
    const name = (old ? revision + "-" : "") + label + extension;
    staged.push(name);
    await files.put(name, blob);
    if (prior) obsolete.push(prior);
    return name;
  }
  const row: Row = {
    id,
    title,
    image,
    added,
    revision,
    backend: dir ? "opfs" : "idb",
    source: { name: file.name, type: file.type, lastModified: file.lastModified },
  };
  try {
    if (!old) await stage("source", file);
    if (narration) {
      const { clips, parts, index, ...rest } = narration;
      const data: NonNullable<Row["narration"]> = { ...rest, clips: [], parts: [] };
      for (const [i, clip] of clips.entries()) {
        data.clips.push(await stage("line-" + i, clip, old?.narration?.clips[i], previous?.clips[i]));
      }
      for (const [i, part] of parts.entries()) {
        const { partnerClip, ...line } = part;
        const prior = old?.narration?.parts[i]?.partnerClip;
        if (prior && !partnerClip) obsolete.push(prior);
        data.parts.push({
          ...line,
          partnerClip: partnerClip
            ? await stage("partner-" + i, partnerClip, prior, previous?.parts[i]?.partnerClip)
            : undefined,
        });
      }
      row.narration = data;
      await transaction(["books", "progress"], "readwrite", (tx) => {
        if (!old) tx.objectStore("progress").put(index, id);
        return tx.objectStore("books").put(row);
      });
    } else {
      await transaction(["books"], "readwrite", (tx) => tx.objectStore("books").put(row));
    }
  } catch (error) {
    await Promise.allSettled(staged.map(files.remove));
    throw error;
  }
  await Promise.allSettled(obsolete.map(files.remove));
  return row;
}

const revisions = new WeakMap<Blob[], string>();

export function saveBook(book: StoredBook, previous?: Narration) {
  return locked(book.id, async () => {
    const old = await read<Row | StoredBook>("books", book.id);
    const current = old && "backend" in old ? old : undefined;
    if ((old || previous) && (!current || !previous || revisions.get(previous.clips) !== current.revision)) {
      throw new DOMException("", "VersionError");
    }
    const row = await publish(book, current, previous);
    if (book.narration) revisions.set(book.narration.clips, row.revision);
  });
}

export function loadBook(id: string) {
  return locked(id, async (): Promise<StoredBook | undefined> => {
    const entry = await read<Row | StoredBook>("books", id);
    if (!entry) return;
    const row = "backend" in entry ? entry : await publish(entry);
    const files = assets(id, await directory(id, row.backend));
    const file = new File([await files.get("source")], row.source.name, row.source);
    const { title, image, added, narration } = row;
    const book: StoredBook = { id, title, image, added, file };
    if (narration) {
      const clips: Blob[] = [];
      // Bound simultaneous file handles and database connections for long books.
      for (let i = 0; i < narration.clips.length; i += 16) {
        clips.push(...(await Promise.all(narration.clips.slice(i, i + 16).map(files.get))));
      }
      const parts = await Promise.all(
        narration.parts.map(async ({ partnerClip, ...line }) => ({
          ...line,
          partnerClip: partnerClip ? await files.get(partnerClip) : undefined,
        })),
      );
      revisions.set(clips, row.revision);
      book.heard = (await read<Heard>("progress", [id, "heard"])) ?? [];
      book.narration = { ...narration, clips, parts, index: (await read<number>("progress", id)) ?? 0 };
    }
    return book;
  });
}

export async function listBooks() {
  const rows: (Row | StoredBook)[] = await transaction(["books"], "readonly", (tx) => tx.objectStore("books").getAll());
  return Promise.all(
    rows.map(async (row) => {
      const index = "backend" in row ? ((await read<number>("progress", row.id)) ?? 0) : (row.narration?.index ?? 0);
      return { ...row, narration: row.narration && { ...row.narration, index } };
    }),
  );
}

export function deleteBook(id: string) {
  return locked(id, async () => {
    const row = await read<Row | StoredBook>("books", id);
    const root = row && "backend" in row && row.backend === "opfs" ? await navigator.storage.getDirectory() : undefined;
    await transaction(["books", "progress", "assets"], "readwrite", (tx) => {
      tx.objectStore("assets").delete(IDBKeyRange.bound([id], [id, []]));
      tx.objectStore("progress").delete(id);
      tx.objectStore("progress").delete([id, "heard"]);
      return tx.objectStore("books").delete(id);
    });
    if (root) await root.removeEntry(directoryName(id), { recursive: true });
  });
}
