"use client";

import { storageMessage } from "@/lib/books/storage";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowUpRightIcon,
  BookUpIcon,
  CameraIcon,
  FileTextIcon,
  KeyRoundIcon,
  PlayIcon,
  UploadIcon,
  XIcon,
} from "lucide-react";
import Link from "next/link";
import { cn } from "cn";
import { buildStory, extractStory, PicturesOnly, type Passage } from "@/lib/books/read-book";
import { firstPages, inOrder, joinPages, openScan, pagePrice, readScan, unread, type Scan } from "@/lib/books/scan";
import { nextStep, sessionKeys, type Narration } from "@/lib/play/prepare";
import { extractCover, saveBook, savedEditions, bookId, type SavedEdition } from "@/lib/books/library";
import { CastShelf, EmptyBook, RealBook } from "./book-cover";
import { Bookmark, clothFor, Levels, Night, useCoverColour } from "@/components/shared/scene";
import { Choice, field, KeyField, pageTitle, TopBar } from "@/components/shared/screen";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { languages, type Language } from "@/lib/languages";
import { choices, trial, type Length } from "@/lib/play/whole-book";

type Step = "file" | "scan" | "reading" | "cover" | "details" | "preparing" | "ready" | "unreadable";

const ACCEPTED = [".pdf", ".epub", ".docx", ".txt"];
const PHOTOS = [".jpg", ".jpeg", ".png", ".webp"];
const isPhoto = ({ name }: File) => PHOTOS.some((type) => name.toLowerCase().endsWith(type));
const KEY_PAGE = "https://indus.sarvam.ai";
const plans: Record<Length, string> = {
  half: "30-minute play",
  hour: "One-hour play",
  whole: "The whole play",
  exact: "Every word",
};
const longTime = (minutes: number) => {
  if (minutes < 50) return `${minutes} min`;
  const half = Math.round(minutes / 30) / 2;
  return `${half.toString().replace(".5", "½")} ${half === 1 ? "hour" : "hours"}`;
};

/** From choosing a file to pressing play. Starts over on every visit. */
export function AddBook() {
  return <AddBookSteps key={useRouter().bfcacheId} />;
}

function AddBookSteps() {
  const router = useRouter();
  const [step, setStep] = useState<Step>("file");
  const [title, setTitle] = useState("");
  const [language, setLanguage] = useState<Language>("en");
  const [key, setKey] = useState("");
  const [keyVisible, setKeyVisible] = useState(false);
  const [keyError, setKeyError] = useState("");
  const [dragging, setDragging] = useState(false);

  const selection = useRef(0);
  const [cover, setCover] = useState<string>();
  const [useOriginal, setUseOriginal] = useState(true);
  const [reading, setReading] = useState(false);
  const [source, setSource] = useState<File>();
  const [scan, setScan] = useState<Scan>();
  const [upTo, setUpTo] = useState(0);
  const [scanned, setScanned] = useState<[number, number]>([0, 0]);
  const [missed, setMissed] = useState(0);
  const [coverId, setCoverId] = useState("");
  const artwork = useOriginal ? cover : undefined;
  const [story, setStory] = useState<Narration>();
  const [editions, setEditions] = useState<SavedEdition[]>([]);
  const [length, setLength] = useState<Length>("whole");
  const stage = length !== "exact";
  const offers = useMemo(() => (story ? choices(story.passages) : []), [story]);
  const chosen = offers.find((offer) => offer.length === length);
  const taste = useMemo(() => (story ? trial(story.passages, length) : undefined), [story, length]);
  /** Everybody found so far, and how much of the work is done, from 0 to 1. */
  const [found, setFound] = useState<string[]>([]);
  const [ready, setReady] = useState(0);
  const existing = editions.find((e) => e.language === language && e.length === length);
  const [pending, setPending] = useState<{
    id: string;
    narration: Narration;
    checkpoint?: Narration;
    unsaved?: boolean;
  } | null>(null);
  const job = useRef<AbortController | null>(null);
  useEffect(() => () => job.current?.abort(), []);

  const choose = async (picked: FileList | null) => {
    const photos = inOrder(Array.from(picked ?? []).filter(isPhoto));
    const chosen = photos[0] ?? picked?.[0];
    if (!chosen) return;
    const current = ++selection.current;
    setScan(undefined);
    setMissed(0);
    setEditions([]);
    setStory(undefined);
    setSource(chosen);
    setTitle(photos.length ? "My book" : chosen.name.replace(/\.\w+$/, "").trim() || "Untitled");
    setCoverId(
      Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, "0")).join(""),
    );
    setCover(undefined);
    setUseOriginal(true);
    setKeyError("");
    if (photos.length) return startScan(openScan(photos, photos.length));
    setReading(true);
    setStep(ACCEPTED.some((type) => chosen.name.toLowerCase().endsWith(type)) ? "details" : "unreadable");
    if (!ACCEPTED.some((type) => chosen.name.toLowerCase().endsWith(type))) return;
    const parsed = await extractStory(chosen, language, new AbortController().signal).catch((error) =>
      error instanceof PicturesOnly ? error : undefined,
    );
    if (current !== selection.current) return;
    if (!parsed) return setStep("unreadable");
    if (parsed instanceof PicturesOnly) {
      setReading(false);
      return startScan(openScan([chosen], parsed.total, parsed.known));
    }
    if (parsed.title) setTitle(parsed.title);
    await accept(parsed, chosen, current);
  };

  const startScan = (book: Scan) => {
    setScan(book);
    if (book.language) setLanguage(book.language);
    setUpTo(book.total > firstPages * 1.5 ? firstPages : book.total);
    setStep("scan");
  };

  /** Turns the pages into a story. Pages that are already read are free. */
  const readPages = async () => {
    if (!scan || job.current) return;
    const current = selection.current;
    const wanted = unread(scan.language && scan.language !== language ? { known: {} } : scan, upTo).length;
    if (wanted && !key.trim()) return setKeyError("Paste your Sarvam key first.");
    setKeyError("");
    setScanned([0, wanted]);
    setStep("reading");
    const controller = new AbortController();
    job.current = controller;
    try {
      await readScan(scan, upTo, key.trim(), language, controller.signal, (now, total) => setScanned([now, total]));
      controller.signal.throwIfAborted();
      const pages = joinPages(Array.from({ length: upTo }, (_, page) => scan.known[page] ?? ""));
      const parsed = await Promise.resolve(pages)
        .then((text) => buildStory(text, language))
        .catch(() => {
          throw new Error("We found no story on these pages. Try clearer pictures.");
        });
      setMissed(unread(scan, upTo).length);
      const photos = isPhoto(scan.files[0]);
      // Photos have no single file to keep, so keep the words.
      const kept = photos ? new File([pages.join("\n\n")], "Pages.txt", { type: "text/plain" }) : scan.files[0];
      setSource(kept);
      setReading(true);
      // A real cover has a title and a picture, not a page full of words.
      const image = await accept(parsed, kept, current, pages[0].length < 200);
      if (current === selection.current && !controller.signal.aborted) setStep(image ? "details" : "cover");
    } catch (error) {
      if (controller.signal.aborted) return;
      setKeyError(error instanceof Error ? error.message : "We couldn’t read these pages. Try again.");
      setStep("scan");
    } finally {
      if (job.current === controller) job.current = null;
    }
  };

  /** Checks My books and looks for a cover. */
  const accept = async (parsed: Narration, chosen: File, current: number, covered = true) => {
    try {
      const saved = await savedEditions(parsed);
      const image = covered ? await extractCover(chosen).catch(() => undefined) : undefined;
      if (current !== selection.current) return;
      setStory(parsed);
      setEditions(saved);
      const prior = saved.find((e) => e.language === language) ?? saved[0];
      setLength(prior?.length ?? choices(parsed.passages)[0].length);
      if (prior) setLanguage(prior.language);
      setCover(image);
      return image;
    } catch {
      if (current === selection.current)
        setKeyError("Could not check My books. Enable browser storage and choose the file again.");
    } finally {
      if (current === selection.current) setReading(false);
    }
  };

  const openSaved = (id: string) => router.push("/listen/upload?id=" + encodeURIComponent(id) + "&saved");

  const prepare = async () => {
    if (!source || !story || job.current) return;
    if (existing) return openSaved(existing.id);
    if (!key.trim()) return setKeyError("Paste your Sarvam key first.");
    setFound([]);
    setReady(0.05);
    setStep("preparing");
    const controller = new AbortController();
    job.current = controller;
    const { signal } = controller;
    let phase = 2;
    try {
      // Recheck inside the lock: a second tab may have finished while this
      // form was open. Never submit a paid request if storage is unavailable.
      await navigator.locks.request("voiceshelf.prepare", { signal }, async () => {
        const saved = (await savedEditions(story)).find((e) => e.language === language && e.length === length);
        signal.throwIfAborted();
        let checkpoint = pending?.id === coverId ? pending.checkpoint : undefined;
        if (saved && !(saved.id === coverId && checkpoint)) return openSaved(saved.id);
        let narration = pending?.id === coverId ? pending.narration : undefined;
        if (!narration || narration.language !== language || narration.length !== length) {
          checkpoint = undefined;
          narration = {
            ...structuredClone(story),
            language,
            stage,
            length,
            trimmed: false,
            // Photos were just given a name by hand.
            title: story.title ?? (source.name === "Pages.txt" ? title : undefined),
            bookId: bookId(story),
            trial: trial(story.passages, length).needed,
          };
        }
        // The first pages often know the title better than the name of the file.
        const record = (from: Narration) => {
          if (from.title) setTitle(from.title);
          return { id: coverId, title: from.title ?? title, image: artwork, added: Date.now(), file: source };
        };
        if (!narration.clips.length) {
          phase = 1;
          let unsaved = pending?.narration === narration && pending.unsaved;
          while (!narration.clips.length) {
            if (!unsaved)
              await nextStep(
                narration,
                key.trim(),
                signal,
                () => setReady(0.85),
                (now, total, people) => {
                  setReady(0.05 + (0.6 * now) / total);
                  if (people.length) setFound(["Narrator", ...people]);
                },
              );
            setReady((share) => Math.max(share, 0.7));
            const people = narration.registry?.map(({ name }) => name) ?? narration.names.slice(1);
            if (people.length) setFound(["Narrator", ...people]);
            if (narration.clips.length) break;
            unsaved = false;
            signal.throwIfAborted();
            phase = 2;
            setPending({ id: coverId, narration, checkpoint, unsaved: true });
            await saveBook({ ...record(narration), narration }, checkpoint);
            checkpoint = narration;
            narration = structuredClone(checkpoint);
            setPending({ id: coverId, narration, checkpoint });
            phase = 1;
          }
          setPending({ id: coverId, narration, checkpoint });
        }
        phase = 2;
        await saveBook({ ...record(narration), narration }, checkpoint);
        signal.throwIfAborted();
        setPending(null);
        sessionKeys.set(coverId, key.trim());
        setStep("ready");
      });
    } catch (error) {
      if (signal.aborted) return;

      setKeyError(
        phase === 2
          ? storageMessage(error, "save this book")
          : error instanceof Error
            ? error.message
            : "Could not prepare this book.",
      );
      setStep("details");
    } finally {
      if (job.current === controller) job.current = null;
    }
  };

  const colour = useCoverColour({ title, image: artwork });

  const filePicker = (label: string) => (
    <label
      className={cn(
        buttonVariants({ variant: "light", size: "bar" }),
        "cursor-pointer focus-within:ring-3 focus-within:ring-ring",
      )}
    >
      <UploadIcon />
      {label}
      <input
        type="file"
        multiple
        accept={[...ACCEPTED, ...PHOTOS].join()}
        onChange={(event) => choose(event.target.files)}
        className="sr-only"
      />
    </label>
  );

  const keyField = (
    <div>
      <div className="mb-2.25 flex items-center justify-between text-[0.9375rem]">
        <label htmlFor="sarvam-key" className="font-semibold">
          Your Sarvam key
        </label>
        <a
          href={KEY_PAGE}
          target="_blank"
          rel="noreferrer"
          className="flex items-center gap-1 font-medium text-glow underline-offset-4 hover:underline"
        >
          Get a key <ArrowUpRightIcon className="size-4" />
        </a>
      </div>
      <KeyField
        value={key}
        onChange={(value) => {
          setKey(value);
          setKeyError("");
        }}
        visible={keyVisible}
        onToggle={() => setKeyVisible(!keyVisible)}
        error={keyError}
      />
      {!keyError && (
        <p className="mt-2.25 text-[0.9063rem] leading-normal text-muted-foreground">
          Your key is never saved. New to Sarvam? You get ₹100 of free credits.
        </p>
      )}
    </div>
  );
  const languageField = (label: string) => (
    <Choice
      label={label}
      value={language}
      onChange={(value) => setLanguage(value as Language)}
      options={languages.map(({ code, name, english }) => ({
        value: code,
        label: code === "en" ? name : `${name} (${english})`,
      }))}
    />
  );
  const cancel = (back: Step) => (
    <Button
      variant="dark"
      size="bar"
      className="max-lg:w-full"
      onClick={() => {
        job.current?.abort();
        job.current = null;
        setStep(back);
      }}
    >
      <XIcon /> Cancel
    </Button>
  );
  const closed = <RealBook title={title} image={artwork} colour={colour} className="w-21 lg:w-77.5" />;
  const another = () => setStep("file");

  switch (step) {
    case "file":
    case "unreadable": {
      const failed = step === "unreadable";
      return (
        <div
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={(event) => event.currentTarget.contains(event.relatedTarget as Node) || setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            choose(event.dataTransfer.files);
          }}
        >
          <Step
            at={0.5}
            art={
              <EmptyBook
                title="Your book here"
                className={cn(
                  "w-41 transition-transform duration-300 ease-glide max-lg:mx-auto lg:w-77.5",
                  dragging && "-translate-y-2 scale-105",
                )}
              />
            }
            title={failed ? "We can’t read this file" : dragging ? "Drop it here" : "Add your book"}
            lead={
              failed ? (
                "Try an unlocked PDF, an EPUB, Word or text file, or photos of the pages."
              ) : (
                <>
                  <span className="max-lg:hidden">Drop it anywhere on this page. </span>
                  We find the characters, give each one a voice, and play it like a scene.
                </>
              )
            }
          >
            <div className="flex gap-2.5 max-lg:flex-col">
              {filePicker(failed ? "Choose another file" : "Choose a file")}
              <Link href="/listen/the-jungle-book" className={buttonVariants({ variant: "dark", size: "bar" })}>
                <PlayIcon /> Play the free story
              </Link>
            </div>
            <ul className="space-y-2.5 text-[0.9688rem] text-muted-foreground">
              {[
                { icon: FileTextIcon, text: "PDF, EPUB, Word or text" },
                { icon: CameraIcon, text: "Or photos of the pages of a printed book" },
                { icon: KeyRoundIcon, text: "You’ll need your own Sarvam key" },
              ].map(({ icon: Icon, text }) => (
                <li key={text} className="flex items-center gap-3">
                  <Icon className="size-4.75 shrink-0" /> {text}
                </li>
              ))}
            </ul>
          </Step>
        </div>
      );
    }

    case "scan": {
      if (!scan) return null;
      const known = scan.language && scan.language !== language ? {} : scan.known;
      const cost = (pages: number) => (unread({ known }, pages).length * pagePrice).toLocaleString("en-IN");
      const photos = isPhoto(scan.files[0]);
      const free = cost(upTo) === "0";
      return (
        <Step
          at={1.3}
          colour={colour}
          art={closed}
          book={title}
          onChange={another}
          title={photos ? `${scan.total} ${scan.total === 1 ? "photo" : "photos"} of your book` : "This book is a scan"}
          lead={
            photos
              ? "Sarvam reads the words in your photos first. Then you choose how to listen."
              : "Its pages are pictures, so Sarvam reads the words first. Then you choose how to listen."
          }
        >
          <form
            className="space-y-5.5"
            onSubmit={(event) => {
              event.preventDefault();
              readPages();
            }}
          >
            <div className="grid gap-3.5 sm:grid-cols-2">
              {languageField("The book is written in")}
              {scan.total > firstPages * 1.5 && (
                <Choice
                  label="How much to read"
                  value={String(upTo)}
                  onChange={(value) => setUpTo(Number(value))}
                  options={[firstPages, scan.total].map((pages) => ({
                    value: String(pages),
                    label: `${pages === scan.total ? `All ${pages} pages` : `The first ${pages} pages`}, ₹${cost(pages)}`,
                  }))}
                />
              )}
            </div>
            {keyField}
            <Start label={free ? "Continue" : "Read the pages"}>
              {free ? "Already read, so this is free" : `Uses about ₹${cost(upTo)}`}
            </Start>
          </form>
        </Step>
      );
    }

    case "reading":
      return (
        <Step
          at={1.3 + (0.4 * scanned[0]) / Math.max(1, scanned[1])}
          colour={colour}
          art={<OpeningBook title={title} colour={colour} passages={story?.passages} />}
          title="Reading your pages"
          lead={
            <span role="status" className="flex items-center gap-2.5 text-glow">
              <Levels /> {scanned[0]} of {scanned[1]} {scanned[1] === 1 ? "page" : "pages"}
            </span>
          }
        >
          <p className="text-muted-foreground">If you stop, the pages already read are kept on this device.</p>
          {cancel("scan")}
        </Step>
      );

    case "cover":
      return (
        <Step
          at={1.6}
          colour={colour}
          art={closed}
          title="Name your book"
          lead="We found no cover in your pages, so we made one."
        >
          <form
            className="space-y-5.5"
            onSubmit={(event) => {
              event.preventDefault();
              setTitle(title.trim() || "My book");
              setStep("details");
            }}
          >
            <label className="block text-[0.9375rem] font-semibold">
              Book title
              <Input
                value={title}
                maxLength={80}
                onChange={(event) => setTitle(event.target.value)}
                className={cn(field, "mt-2.25 font-normal md:text-base")}
              />
            </label>
            <Start label="Use this cover" />
          </form>
        </Step>
      );

    case "details": {
      const resume =
        pending?.id === coverId && pending.narration.language === language && pending.narration.length === length;
      return (
        <Step
          at={1.5}
          colour={colour}
          art={closed}
          book={title}
          onChange={another}
          title={existing ? "You already have this book" : "How do you want to hear it?"}
        >
          <form
            className="space-y-5.5"
            onSubmit={(event) => {
              event.preventDefault();
              prepare();
            }}
          >
            {missed > 0 && (
              <p role="status" className="text-[0.9688rem] leading-normal">
                We couldn’t read {missed === 1 ? "1 page" : `${missed} pages`}, so a small part of the story may be
                missing.{" "}
                <button type="button" className="font-semibold underline" onClick={() => setStep("scan")}>
                  Try again
                </button>
              </p>
            )}
            <div className="grid gap-3.5 sm:grid-cols-2">
              {languageField("Listen in")}
              {offers.length > 0 && (
                <Choice
                  label="How long"
                  value={length}
                  onChange={(value) => setLength(value as Length)}
                  options={offers.map((offer) => {
                    const time =
                      offer.length === "half" || offer.length === "hour" ? "" : `, ${longTime(offer.minutes)}`;
                    return {
                      value: offer.length,
                      label: `${plans[offer.length]}${time}, ₹${offer.rupees.toLocaleString("en-IN")}`,
                    };
                  })}
                />
              )}
            </div>
            {reading ? (
              <p role="status" className="flex items-center gap-2.5 text-glow">
                <Levels /> Reading your file…
              </p>
            ) : existing ? (
              <>
                <p role="status" className="leading-normal text-muted-foreground">
                  {existing.hasAudio
                    ? "It opens with your saved voices and your place. Playing saved audio uses no credits."
                    : "It carries on where you stopped. The remaining steps use Sarvam credits."}
                </p>
                <Start label="Open my book" />
              </>
            ) : (
              <>
                {keyField}
                <Start
                  disabled={!story}
                  label={
                    resume
                      ? pending.checkpoint && !pending.narration.clips.length
                        ? "Carry on"
                        : "Try saving again"
                      : taste?.needed
                        ? "Hear the first 3 minutes"
                        : "Hear the story"
                  }
                >
                  {taste && chosen && `Uses about ₹${taste.needed ? taste.rupees : chosen.rupees}`}
                </Start>
              </>
            )}
            {cover && !reading && (
              <button
                type="button"
                className="text-[0.9063rem] text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                onClick={() => setUseOriginal(!useOriginal)}
              >
                {useOriginal ? "Use a plain cover" : "Use the book’s own cover"}
              </button>
            )}
          </form>
        </Step>
      );
    }

    case "preparing":
      return (
        <Step
          at={2 + ready}
          colour={colour}
          art={<OpeningBook title={title} colour={colour} passages={story?.passages} />}
          title="Opening your book"
          lead="Finding everyone in the story and giving each one a voice."
        >
          <CastShelf names={found} />
          {cancel("details")}
        </Step>
      );

    case "ready":
      return (
        <Step
          at={3}
          colour={colour}
          art={<RealBook title={title} image={artwork} colour={colour} className="w-41 max-lg:mx-auto lg:w-77.5" />}
          title="Your book is ready"
          lead="The next pages load while you listen."
        >
          <Button
            variant="light"
            size="bar"
            className="max-lg:w-full"
            onClick={() => router.push(`/listen/upload?id=${coverId}`)}
          >
            <PlayIcon /> Start listening
          </Button>
        </Step>
      );
  }
}

/** What the pages of the opening book say: a few hundred letters each, from well inside the book. */
function pagesOf(passages: Passage[] = []) {
  const pages: Passage[][] = [];
  let page: Passage[] = [];
  let letters = 0;
  // The first lines are often a licence, so start a little later.
  for (const passage of passages.slice(Math.floor(passages.length * 0.12), 2000)) {
    if (letters + passage.source.length > 430 && page.length) {
      pages.push(page);
      page = [];
      letters = 0;
      if (pages.length === 40) break;
    }
    page.push(passage);
    letters += passage.source.length;
  }
  return page.length ? [...pages, page] : pages;
}

const markers = ["#ffd46e", "#c3ccff", "#a6e6d0", "#ffb9a8"];

/** One printed page. What people say lights up, line by line, as if somebody reads along with a marker. */
function PrintedPage({ lines, side, lit }: { lines?: Passage[]; side: "left" | "right"; lit?: boolean }) {
  const quotes = lines?.map((line, i) => lines.slice(0, i).filter((l) => l.dialogue).length) ?? [];
  return (
    <div
      className={cn(
        "absolute inset-0 overflow-hidden px-[1.9em] pt-[2.1em] text-[#2b3040]",
        side === "left"
          ? "rounded-l-[0.25em] bg-[linear-gradient(90deg,#f3ebdc,#fcf8f0_55%,#f1e8d8_88%,#c9ba9f)]"
          : "rounded-r-[0.25em] bg-[linear-gradient(90deg,#bfb094,#ede3d2_10%,#fcf8f0_40%,#f6efe2)]",
      )}
    >
      {lines ? (
        <p className="font-story text-[0.86em] leading-[1.62] hyphens-auto">
          {lines.map((line, i) => (
            <span key={i} className={line.heading ? "my-[0.5em] block text-center font-semibold" : undefined}>
              {line.dialogue ? (
                <mark
                  className={cn(
                    "rounded-[0.15em] bg-transparent bg-no-repeat text-inherit [background-size:0%_100%] [box-decoration-break:clone]",
                    lit && "animate-marker",
                  )}
                  style={{
                    backgroundImage: `linear-gradient(${markers[quotes[i] % 4]}, ${markers[quotes[i] % 4]})`,
                    animationDelay: `${0.3 + quotes[i] * 0.55}s`,
                  }}
                >
                  {line.source}
                </mark>
              ) : (
                line.source
              )}{" "}
            </span>
          ))}
        </p>
      ) : (
        // Photos of a book have no words yet, so the lines fill up while they are read.
        <div className="space-y-[0.95em] pt-[0.4em]">
          {[96, 100, 91, 98, 62, 97, 100, 88, 95, 40].map((width, i) => (
            <span
              key={i}
              className="block h-[0.42em] overflow-hidden rounded-full bg-[#2b3040]/10"
              style={{ width: `${width}%` }}
            >
              {lit && (
                <span
                  className="block h-full origin-left animate-ink rounded-full bg-[#2b3040]/45"
                  style={{ animationDelay: `${i * 0.35}s` }}
                />
              )}
            </span>
          ))}
        </div>
      )}
      <span className="absolute inset-x-0 bottom-0 h-[3.4em] bg-linear-to-t from-[#f8f2e6] to-transparent" />
    </div>
  );
}

type OpeningBookProps = { title: string; colour: string; passages?: Passage[]; className?: string };

/** The reader's own book, open, with its pages turning while we get it ready. */
export function OpeningBook({ title, colour, passages, className }: OpeningBookProps) {
  const pages = useMemo(() => pagesOf(passages), [passages]);
  const [turned, setTurned] = useState(0);
  const at = (i: number) => (pages.length ? pages[i % pages.length] : undefined);
  const half = "absolute inset-y-0 w-1/2";
  return (
    <div
      className={cn("relative h-[22.5em] w-[33em] shrink-0 text-[0.62rem] max-lg:mx-auto lg:text-[0.98rem]", className)}
      aria-hidden
    >
      <div className="absolute inset-x-[4%] -bottom-[1.6em] h-[3.4em] rounded-full bg-black/45 blur-[1.4em]" />
      <div
        className="absolute -inset-[0.55em] rounded-[0.6em] shadow-[inset_0_0_0_0.08em_#ffffff24]"
        style={{ backgroundColor: `color-mix(in srgb, ${colour} 58%, black)` }}
      />
      {/* The pages under the open ones. */}
      <div className="absolute inset-0 translate-y-[0.3em] rounded-[0.3em] bg-[#cfc5b2] shadow-[-0.18em_0_0_#e6dcc8,0.18em_0_0_#e6dcc8]" />
      <div key={turned} className="absolute inset-0 [perspective:80em] [transform-style:preserve-3d]">
        <div className={cn(half, "left-0")}>
          {turned ? (
            <PrintedPage lines={at(turned * 2 - 1)} side="left" lit />
          ) : (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-[1.1em] rounded-l-[0.25em] bg-[linear-gradient(90deg,#f3ebdc,#fcf8f0_55%,#f1e8d8_88%,#c9ba9f)] px-[1.8em] text-center text-[#26304f]">
              <span className="absolute inset-[1.1em] border-[0.08em] border-[#26304f]/25" />
              <p className="line-clamp-5 font-story text-[1.75em] leading-[1.15] font-medium text-balance">{title}</p>
              <span className="h-px w-[2.4em] bg-current opacity-40" />
            </div>
          )}
        </div>
        <div className={cn(half, "right-0")}>
          <PrintedPage lines={at(turned * 2 + 2)} side="right" />
        </div>
        <div
          className={cn(half, "right-0 origin-left animate-turn [transform-style:preserve-3d]")}
          onAnimationEnd={(event) => event.target === event.currentTarget && setTurned(turned + 1)}
        >
          <div className="absolute inset-0 [backface-visibility:hidden]">
            <PrintedPage lines={at(turned * 2)} side="right" lit />
          </div>
          <div className="absolute inset-0 [transform:rotateY(180deg)] [backface-visibility:hidden]">
            <PrintedPage lines={at(turned * 2 + 1)} side="left" />
          </div>
        </div>
      </div>
    </div>
  );
}

/** The one button that moves on, with its price beside it. */
function Start({ label, disabled, children }: { label: string; disabled?: boolean; children?: ReactNode }) {
  return (
    <div className="flex items-center gap-x-5 gap-y-2.5 max-lg:flex-col">
      <Button type="submit" variant="light" size="bar" className="max-lg:w-full" disabled={disabled}>
        <PlayIcon /> {label}
      </Button>
      {children && <p className="text-[0.9688rem] text-muted-foreground">{children}</p>}
    </div>
  );
}

const names = ["Choose your book", "Language and key", "Getting ready"];

type StepProps = {
  /** How far along the three steps, from 0 to 3. */
  at: number;
  colour?: string;
  art: ReactNode;
  /** The title goes beside a small cover on phones, with a way to choose another book. */
  book?: string;
  onChange?: () => void;
  title: string;
  lead?: ReactNode;
  children: ReactNode;
};

/** Every step has the same place for the book, the words and the bar at the bottom. */
function Step({ at, colour = clothFor(""), art, book, onChange, title, lead, children }: StepProps) {
  const now = Math.min(2, Math.floor(at));
  return (
    <Night cover={book || at >= 1 ? colour : "#36457f"} quiet={!!onChange} className="[--ground:6rem]">
      <div className="flex min-h-dvh flex-col">
        <TopBar>
          {onChange && (
            <Button variant="quiet" size="text" className="text-white/75 max-lg:hidden" onClick={onChange}>
              <BookUpIcon /> Choose another book
            </Button>
          )}
        </TopBar>
        <main className="flex grow flex-col gap-7 px-5.5 pt-1.5 pb-8 lg:flex-row lg:items-center lg:justify-center lg:gap-20 lg:px-12">
          <div className="flex shrink-0 items-center gap-5.5">
            {art}
            {book && (
              <div className="min-w-0 lg:hidden">
                <p className="line-clamp-3 text-[1.3125rem] leading-tight font-semibold">{book}</p>
                <button type="button" className="mt-1 h-9 text-[0.9375rem] font-medium text-glow" onClick={onChange}>
                  Choose another book
                </button>
              </div>
            )}
          </div>
          <div key={title} className="w-full animate-arrive space-y-6 lg:max-w-140 lg:space-y-7.5">
            <div>
              <h1
                className={cn(
                  onChange ? "text-[1.625rem] lg:text-[2.125rem]" : "text-[2rem] lg:text-[2.625rem]",
                  pageTitle,
                )}
              >
                {title}
              </h1>
              {lead && (
                <div className="mt-2.5 text-[1.0313rem] leading-normal text-muted-foreground lg:mt-3.5 lg:text-lg">
                  {lead}
                </div>
              )}
            </div>
            {children}
          </div>
        </main>
        <footer className="px-5.5 pb-7 lg:px-12 lg:pb-12">
          <div className="relative flex h-8.5 items-center gap-1.5" aria-hidden>
            {names.map((name, i) => (
              <span key={name} className="h-1.25 grow basis-0 overflow-hidden rounded-full bg-white/20">
                <span
                  className="block h-full bg-glow transition-[width] duration-900 ease-in-out"
                  style={{ width: `${Math.max(0, Math.min(1, at - i)) * 100}%` }}
                />
              </span>
            ))}
            <Bookmark
              className="absolute top-1 -translate-x-1/2 transition-[left] duration-900 ease-in-out"
              style={{ left: `calc((100% - 0.75rem) * ${at / 3} + ${now * 0.375}rem)` }}
            />
          </div>
          <ol className="mt-1 grid grid-cols-3 gap-1.5 text-[0.9375rem]">
            {names.map((name, i) => (
              <li
                key={name}
                aria-current={i === now ? "step" : undefined}
                className={cn(
                  "whitespace-nowrap",
                  i === now ? "font-semibold" : "text-muted-foreground max-lg:invisible",
                )}
              >
                {name}
              </li>
            ))}
          </ol>
        </footer>
      </div>
    </Night>
  );
}
