"use client";

import { storageMessage } from "@/lib/books/storage";

import { useEffect, useRef, useState, useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ChevronDownIcon,
  ArrowRightIcon,
  CheckIcon,
  FileTextIcon,
  KeyRoundIcon,
  LoaderCircleIcon,
  PencilIcon,
} from "lucide-react";
import Link from "next/link";
import { cn } from "cn";
import { buildStory, extractStory, PicturesOnly } from "@/lib/books/read-book";
import { firstPages, inOrder, joinPages, openScan, pagePrice, readScan, unread, type Scan } from "@/lib/books/scan";
import { nextStep, sessionKeys, type Narration } from "@/lib/play/prepare";
import { extractCover, saveBook, savedEditions, bookId, type SavedEdition } from "@/lib/books/library";
import { Jacket, ShelfJacket } from "./book-cover";
import {
  GroupPhoto,
  KeyField,
  LanguageChoice,
  Lead,
  MainAction,
  Meta,
  Notice,
  Screen,
  ScreenTitle,
  TextAction,
} from "@/components/shared/screen";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { languages, type Language } from "@/lib/languages";
import { choices, trial, type Length } from "@/lib/play/whole-book";

type Step = "file" | "scan" | "reading" | "cover" | "details" | "preparing" | "ready" | "unreadable" | "wrong-key";

const ACCEPTED = [".pdf", ".epub", ".docx", ".txt"];
const PHOTOS = [".jpg", ".jpeg", ".png", ".webp"];
const isPhoto = ({ name }: File) => PHOTOS.some((type) => name.toLowerCase().endsWith(type));
const KEY_PAGE = "https://indus.sarvam.ai";
const stages = ["Read the whole book", "Find the people and cast the voices", "Record the first lines"];
const plans: Record<Length, string> = {
  half: "30-minute play",
  hour: "One-hour play",
  whole: "Every scene, as a play",
  exact: "Every word, as it is written",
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
  const [step, setStep] = useState<Step>((useSearchParams().get("step") as Step) ?? "file");
  const [file, setFile] = useState("The Jungle Book.txt");
  const [title, setTitle] = useState("The Jungle Book");
  const [language, setLanguage] = useState<Language>("en");
  const [key, setKey] = useState("");
  const [keyVisible, setKeyVisible] = useState(false);
  const [keyError, setKeyError] = useState("");
  const [dragging, setDragging] = useState(false);
  const [done, setDone] = useState(0);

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
  // How many parts of the book have been read, while the whole book is being read.
  const [read, setRead] = useState<[number, number]>();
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
    setFile(photos.length ? "Your pages" : chosen.name);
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
    setDone(0);
    setRead(undefined);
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
            bookId: bookId(story),
            trial: trial(story.passages, length).needed,
          };
        }
        const record = { id: coverId, title, image: artwork, added: Date.now(), file: source };
        if (!narration.clips.length) {
          phase = 1;
          if (!stage || narration.read) setDone(1);
          let unsaved = pending?.narration === narration && pending.unsaved;
          while (!narration.clips.length) {
            if (!unsaved)
              await nextStep(
                narration,
                key.trim(),
                signal,
                () => setDone(2),
                (now, total) => setRead([now, total]),
              );
            if (narration.read) setDone((step) => Math.max(step, 1));
            if (narration.clips.length) break;
            unsaved = false;
            signal.throwIfAborted();
            phase = 2;
            setPending({ id: coverId, narration, checkpoint, unsaved: true });
            await saveBook({ ...record, narration }, checkpoint);
            checkpoint = narration;
            narration = structuredClone(checkpoint);
            setPending({ id: coverId, narration, checkpoint });
            phase = 1;
          }
          setPending({ id: coverId, narration, checkpoint });
        }
        phase = 2;
        await saveBook({ ...record, narration }, checkpoint);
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

  const filePicker = (label: string, className?: string) => (
    <label
      className={cn(
        buttonVariants({ size: "pill" }),
        "cursor-pointer focus-within:ring-3 focus-within:ring-ring",
        className,
      )}
    >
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

  const keyField = (error = keyError) => (
    <KeyField
      value={key}
      onChange={(value) => {
        setKey(value);
        setKeyError("");
      }}
      visible={keyVisible}
      onToggle={() => setKeyVisible(!keyVisible)}
      error={error}
    />
  );

  switch (step) {
    case "file":
      return (
        <Screen key={step}>
          <ScreenTitle className="mt-10 text-[2rem] lg:mt-20 lg:text-[2.75rem]">Add your book</ScreenTitle>
          <p className="mt-3 text-base text-muted-foreground lg:text-lg">Turn your book into a full-cast audiobook.</p>
          <div
            onDragOver={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDragging(false);
              choose(event.dataTransfer.files);
            }}
            className={cn(
              "mt-9 flex w-full max-w-162 flex-col items-center rounded-[1.75rem] border-2 border-dashed border-[#dfb99f] bg-[#fff6ed] px-4 py-7 transition-colors lg:mt-12 lg:py-10",
              dragging && "border-primary bg-blush",
            )}
          >
            <GroupPhoto
              members={["narrator", "nora", "hale"]}
              mood="idle"
              className="w-40 text-[4.25rem] lg:w-48 lg:text-[5rem] [&>div:last-child]:h-1"
            />
            <p className="mt-6 text-lg font-bold lg:text-xl">Made for books and stories.</p>
            <p className="mt-1.5 max-w-112 text-sm leading-relaxed text-balance text-muted-foreground lg:text-base">
              Uploading other documents may give unexpected results. Preparing audio uses your Sarvam credits.
            </p>
            {filePicker("Choose a file", "mt-6 h-12 px-7 text-base lg:h-13 lg:px-8 lg:text-base")}
            <p className="mt-4 text-sm leading-relaxed text-balance text-muted-foreground">
              <span className="hidden md:inline">Or drop your file here &middot; </span>PDF, EPUB, DOCX, TXT, or photos
              of the pages
            </p>
          </div>
          <p className="mt-8 text-sm text-balance text-muted-foreground lg:text-base">
            You&apos;ll need a Sarvam API key for your own book.
          </p>
          <Link
            href="/listen/the-last-train"
            className={buttonVariants({ variant: "link", size: "text", className: "mt-3 lg:mt-3.5 lg:text-lg" })}
          >
            Try the free sample instead <ArrowRightIcon />
          </Link>
        </Screen>
      );

    case "scan": {
      if (!scan) return null;
      const known = scan.language && scan.language !== language ? {} : scan.known;
      const cost = (pages: number) => (unread({ known }, pages).length * pagePrice).toLocaleString("en-IN");
      const offers = scan.total > firstPages * 1.5 ? [firstPages, scan.total] : [];
      const photos = isPhoto(scan.files[0]);
      return (
        <Screen key={step}>
          <ScreenTitle className="mt-10 lg:mt-16 lg:text-[3.25rem]">
            {photos ? `${scan.total} ${scan.total === 1 ? "photo" : "photos"} of your book` : "This book is a scan"}
          </ScreenTitle>
          <Lead className="mt-5 text-balance lg:mt-6">
            {photos
              ? "Sarvam reads the words in your photos first. Then you choose how to listen."
              : "Its pages are pictures, so Sarvam reads the words first. Then you choose how to listen."}
          </Lead>
          <form
            className="mt-10 w-full max-w-149 text-left lg:mt-12"
            onSubmit={(event) => {
              event.preventDefault();
              readPages();
            }}
          >
            <p className="mb-4 text-lg font-bold lg:text-[1.375rem]">The book is written in</p>
            <LanguageChoice value={language} onChange={setLanguage} label="The book is written in" />
            {offers.length > 0 && (
              <fieldset className="mt-10 grid gap-2">
                <legend className="mb-3 text-lg font-bold lg:text-[1.375rem]">How much should we read?</legend>
                {offers.map((pages) => (
                  <label
                    key={pages}
                    className="flex cursor-pointer items-baseline justify-between gap-4 rounded-2xl bg-secondary px-4.5 py-3.5 transition-colors has-checked:bg-foreground has-checked:text-background has-focus-visible:ring-3 has-focus-visible:ring-ring"
                  >
                    <input
                      type="radio"
                      name="pages"
                      checked={pages === upTo}
                      onChange={() => setUpTo(pages)}
                      className="sr-only"
                    />
                    <strong>{pages === scan.total ? `All ${pages} pages` : `The first ${pages} pages`}</strong>
                    <span className="shrink-0 text-sm lg:text-base">₹{cost(pages)}</span>
                  </label>
                ))}
              </fieldset>
            )}
            <div className="mt-10 mb-3 flex items-center justify-between">
              <label htmlFor="sarvam-key" className="text-lg font-bold lg:text-[1.375rem]">
                Sarvam API key
              </label>
              <a
                href={KEY_PAGE}
                target="_blank"
                rel="noreferrer"
                className="font-bold text-primary underline-offset-4 hover:underline lg:text-[1.1875rem]"
              >
                Get a key ↗
              </a>
            </div>
            {keyField()}
            <Button type="submit" size="pill" className="mt-10 w-full">
              {cost(upTo) === "0" ? "Continue" : "Read the pages"}
            </Button>
            <p className="mt-4 text-center text-[0.9375rem] text-balance text-muted-foreground lg:text-lg">
              {cost(upTo) === "0"
                ? "These pages are already read, so this is free."
                : `Reading ${unread({ known }, upTo).length === 1 ? "this page" : `these ${unread({ known }, upTo).length} pages`} uses about ₹${cost(upTo)} of your Sarvam credits.`}
            </p>
          </form>
          <TextAction onClick={() => setStep("file")} className="mt-8">
            Choose another file
          </TextAction>
        </Screen>
      );
    }

    case "reading":
      return (
        <Screen key={step}>
          <GroupPhoto
            members={["narrator"]}
            mood="idle"
            className="mt-16 w-52 text-[8rem] lg:mt-20 lg:w-72 lg:text-[11rem]"
          />
          <ScreenTitle className="mt-10 lg:mt-12">Reading your pages</ScreenTitle>
          <p role="status" className="mt-5 text-[1.0625rem] text-muted-foreground lg:text-[1.3125rem]">
            {scanned[0]} of {scanned[1]} {scanned[1] === 1 ? "page" : "pages"}
          </p>
          <div className="mt-8 h-2.5 w-full max-w-76 overflow-hidden rounded-full bg-secondary lg:max-w-118.5">
            <div
              className="h-full origin-left rounded-full bg-leaf transition-transform duration-700 ease-glide"
              style={{ transform: `scaleX(${scanned[1] ? scanned[0] / scanned[1] : 1})` }}
            />
          </div>
          <Lead className="mt-8 text-balance">If you stop, the pages already read are kept on this device.</Lead>
          <TextAction
            onClick={() => {
              job.current?.abort();
              job.current = null;
              setStep("scan");
            }}
            className="mt-12 lg:mt-15"
          >
            Cancel
          </TextAction>
        </Screen>
      );

    case "cover":
      return (
        <Screen key={step}>
          <Notice
            art={<Jacket label="Scan" title={title.slice(0, 14)} color="#1e4d3b" className="h-48 lg:h-68.25" />}
            title="A cover for your book"
            form={
              <div className="mt-12 w-full max-w-141.25 text-left">
                <label htmlFor="book-title" className="font-bold lg:text-[1.3125rem]">
                  Book title
                </label>
                <div className="relative mt-2.5">
                  <Input
                    id="book-title"
                    value={title}
                    onChange={(event) => setTitle(event.target.value)}
                    className="h-15 rounded-[0.875rem] border-[#d9d5ca] bg-card px-4.5 text-[1.1875rem] md:text-[1.1875rem]"
                  />
                  <PencilIcon className="pointer-events-none absolute inset-y-0 right-6 my-auto size-4.75" />
                </div>
              </div>
            }
            actions={
              <>
                <MainAction
                  onClick={() => {
                    const name = title.trim() || "My book";
                    setTitle(name);
                    setFile(name);
                    setStep("details");
                  }}
                  className="max-w-none lg:max-w-141.25"
                >
                  Use this cover
                </MainAction>
                <TextAction onClick={() => setStep("file")}>Choose another file</TextAction>
              </>
            }
          >
            <Lead className="lg:max-w-158">We found no cover in your pages. This jacket is just for your shelf.</Lead>
          </Notice>
        </Screen>
      );

    case "details":
      return (
        <Screen key={step}>
          <form
            className="mt-14 w-full max-w-149 text-left lg:mt-22"
            onSubmit={(event) => {
              event.preventDefault();
              prepare();
            }}
          >
            <div className="flex items-center gap-5 border-b pb-7 lg:gap-7.5 lg:pb-7.5">
              <ShelfJacket title={title} image={artwork} className="h-28 lg:h-34.75" />
              <div className="min-w-0">
                <h2 className="truncate text-[1.4375rem] font-bold lg:text-[2.0625rem]">{file}</h2>
                <Button type="button" variant="link" size="text" className="px-0" onClick={() => setStep("file")}>
                  Change book
                </Button>
              </div>
            </div>
            {coverId && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                {reading ? (
                  <span role="status">Checking My books and reading your file...</span>
                ) : (
                  <>
                    {cover ? (
                      <button
                        type="button"
                        className="font-bold text-leaf underline"
                        onClick={() => setUseOriginal(!useOriginal)}
                      >
                        {useOriginal ? "Use default cover" : "Use original cover"}
                      </button>
                    ) : (
                      <span>Using a Voiceshelf cover</span>
                    )}
                    <span>Stored on this device.</span>
                  </>
                )}
              </div>
            )}
            {missed > 0 && (
              <p role="status" className="mt-6 rounded-2xl bg-secondary p-5">
                We couldn’t read {missed === 1 ? "1 page" : `${missed} pages`}, so a small part of the story may be
                missing.{" "}
                <button type="button" className="font-bold text-leaf underline" onClick={() => setStep("scan")}>
                  Try again
                </button>
              </p>
            )}
            <p className="mt-10 mb-4 text-lg font-bold lg:mt-14 lg:mb-3.5 lg:text-[1.375rem]">Listen in</p>
            <LanguageChoice value={language} onChange={setLanguage} />
            {existing ? (
              <div className="mt-8 rounded-2xl bg-secondary p-5" role="status">
                <p className="text-lg font-bold">Already in My books</p>
                <p className="mt-2 break-words">
                  {existing.hasAudio
                    ? `Open ${existing.title} with your saved voices and progress. Playing saved audio uses no credits.`
                    : "Your preparation is saved. Resume where you left off. Remaining steps use Sarvam credits."}
                </p>
                <Button type="submit" size="pill" className="mt-5 w-full">
                  Open saved book
                </Button>
              </div>
            ) : (
              !reading && (
                <>
                  {editions.length > 0 && (
                    <p className="mt-6 text-leaf">This version isn’t saved yet. Preparing it uses Sarvam credits.</p>
                  )}
                  <div className="mt-11 mb-3 flex items-center justify-between lg:mt-12.5">
                    <label htmlFor="sarvam-key" className="text-lg font-bold lg:text-[1.375rem]">
                      Sarvam API key
                    </label>
                    <a
                      href={KEY_PAGE}
                      target="_blank"
                      rel="noreferrer"
                      className="font-bold text-primary underline-offset-4 hover:underline lg:text-[1.1875rem]"
                    >
                      Get a key ↗
                    </a>
                  </div>
                  {keyField()}
                  <p className="mt-4 text-[0.9375rem] leading-[1.35] text-muted-foreground lg:text-lg lg:leading-[1.3]">
                    Your key is never saved. New to Sarvam? You get ₹100 of free credits, enough for your first play.
                  </p>
                  <Button type="submit" disabled={!story} size="pill" className="mt-12 w-full lg:mt-15">
                    {pending?.id === coverId &&
                    pending.narration.language === language &&
                    pending.narration.length === length
                      ? pending.checkpoint && !pending.narration.clips.length
                        ? "Resume preparation"
                        : "Retry save"
                      : taste?.needed
                        ? "Hear the first 3 minutes"
                        : "Hear the story"}
                  </Button>
                  {taste && chosen && (
                    <>
                      <p className="mt-4 text-center text-[0.9375rem] text-balance text-muted-foreground lg:text-lg">
                        {taste.needed
                          ? `This uses about ₹${taste.rupees} of your Sarvam credits. Then you decide if you want to hear more.`
                          : `The whole story uses about ₹${chosen.rupees} of your Sarvam credits.`}
                      </p>
                      <details className="group mt-6 text-center">
                        <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 rounded-md px-2 py-1 font-bold underline-offset-4 hover:underline focus-visible:ring-3 focus-visible:ring-ring">
                          Change the length
                          <ChevronDownIcon className="size-4.5 transition-transform group-open:rotate-180" />
                        </summary>
                        <fieldset className="mt-4 grid gap-2 text-left">
                          <legend className="sr-only">How long?</legend>
                          {offers.map((offer) => (
                            <label
                              key={offer.length}
                              className="flex cursor-pointer items-baseline justify-between gap-4 rounded-2xl bg-secondary px-4.5 py-3.5 transition-colors has-checked:bg-foreground has-checked:text-background has-focus-visible:ring-3 has-focus-visible:ring-ring"
                            >
                              <input
                                type="radio"
                                name="length"
                                value={offer.length}
                                checked={offer.length === length}
                                onChange={() => setLength(offer.length)}
                                className="sr-only"
                              />
                              <strong>{plans[offer.length]}</strong>
                              <span className="shrink-0 text-sm lg:text-base">
                                {offer.length === "half" || offer.length === "hour"
                                  ? ""
                                  : `${longTime(offer.minutes)}, `}
                                ₹{offer.rupees.toLocaleString("en-IN")}
                              </span>
                            </label>
                          ))}
                        </fieldset>
                      </details>
                    </>
                  )}
                </>
              )
            )}
          </form>
        </Screen>
      );

    case "preparing":
      return (
        <Screen key={step}>
          <ShelfJacket title={title} image={artwork} className="mt-12 h-36.5 lg:mt-14 lg:h-51.75" />
          <ScreenTitle className="mt-8 lg:mt-10">Preparing voices</ScreenTitle>
          <p className="mt-5 text-[1.0625rem] text-muted-foreground lg:text-[1.3125rem]">{file}</p>
          <ol className="mt-12 flex w-76 flex-col gap-6 text-left lg:mt-14 lg:w-118.5 lg:gap-9">
            {stages.map((label, index) => {
              const finished = index < done;
              const current = index === done;
              return (
                <li
                  key={label}
                  className={cn(
                    "flex items-center gap-4 text-[1.0625rem] lg:text-[1.3125rem]",
                    current ? "font-bold" : !finished && "text-muted-foreground",
                  )}
                  aria-current={current ? "step" : undefined}
                >
                  <span
                    className={cn(
                      "grid size-7.5 shrink-0 place-items-center rounded-full",
                      finished ? "bg-leaf text-white" : current ? "bg-blush text-primary" : "bg-secondary",
                    )}
                  >
                    {finished ? (
                      <CheckIcon className="size-4.5" />
                    ) : (
                      current && <LoaderCircleIcon className="size-5 motion-safe:animate-spin" />
                    )}
                  </span>
                  <span>
                    {label}
                    {index === 0 && current && read && read[1] > 1 && (
                      <span className="block text-base font-normal text-muted-foreground">
                        {read[0]} of {read[1]} parts
                      </span>
                    )}
                  </span>
                </li>
              );
            })}
          </ol>
          <p className="mt-20 text-muted-foreground lg:mt-30 lg:text-xl">The next pages load as you listen.</p>
          <TextAction
            onClick={() => {
              job.current?.abort();
              job.current = null;
              setStep("details");
            }}
            className="mt-8 lg:mt-15"
          >
            Cancel
          </TextAction>
        </Screen>
      );

    case "ready":
      return (
        <Screen key={step} title={file.replace(/\.\w+$/, "")} onBack={() => setStep("details")}>
          <ScreenTitle className="mt-14 lg:mt-17 lg:text-[4.25rem]">Here’s your narrator</ScreenTitle>
          <Lead className="mt-7 lg:mt-10 lg:max-w-none lg:text-[1.5625rem]">
            New characters join the shelf as you meet them in the story.
          </Lead>
          <GroupPhoto
            members={["narrator"]}
            mood="idle"
            className="mt-16 w-66.5 text-[13rem] lg:mt-17 lg:w-180 lg:text-[20.7rem]"
          />
          <p className="mt-8 text-[0.9375rem] text-muted-foreground lg:mt-12 lg:text-lg">Opening audio ready</p>
          <MainAction onClick={() => router.push(`/listen/upload?id=${coverId}`)} className="mt-3 lg:max-w-70">
            Start listening
          </MainAction>
          <Meta className="mt-11">
            {file.replace(/\.\w+$/, "")} · {languages.find(({ code }) => code === language)!.name} · AI voices
          </Meta>
        </Screen>
      );

    case "unreadable":
      return (
        <Screen key={step}>
          <Notice
            icon={FileTextIcon}
            title={file.toLowerCase().endsWith(".pdf") ? "Can’t read this PDF" : "Can’t read this file"}
            actions={
              <>
                {filePicker("Choose another file", "w-full max-w-71 lg:max-w-80")}
                <TextAction href="/listen/the-last-train">Try the free sample</TextAction>
              </>
            }
          >
            <Lead>Try an unlocked PDF, or an EPUB, DOCX or TXT. Photos of the pages work too.</Lead>
          </Notice>
        </Screen>
      );

    case "wrong-key":
      return (
        <Screen key={step}>
          <Notice
            icon={KeyRoundIcon}
            title="Check your API key"
            form={
              <div className="mt-11 w-full max-w-149.5">
                <label
                  htmlFor="sarvam-key"
                  className="mb-3 block text-left text-[1.0625rem] font-bold lg:text-[1.3125rem]"
                >
                  Sarvam API key
                </label>
                {keyField(keyError || "Invalid key")}
              </div>
            }
            actions={
              <>
                <MainAction onClick={prepare}>Check key</MainAction>
                <TextAction href={KEY_PAGE}>Get a key ↗</TextAction>
              </>
            }
          >
            <Lead>Sarvam couldn’t verify this key. Paste a valid key to keep going.</Lead>
          </Notice>
        </Screen>
      );
  }
}
