"use client";

import { storageMessage } from "@/lib/books/storage";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowUpRightIcon,
  BookUpIcon,
  CameraIcon,
  ChevronDownIcon,
  FileTextIcon,
  KeyRoundIcon,
  PlayIcon,
  UploadIcon,
  XIcon,
} from "lucide-react";
import Link from "next/link";
import { cn } from "cn";
import { buildStory, extractStory, PicturesOnly } from "@/lib/books/read-book";
import { firstPages, inOrder, joinPages, openScan, pagePrice, readScan, unread, type Scan } from "@/lib/books/scan";
import { nextStep, sessionKeys, type Narration } from "@/lib/play/prepare";
import { extractCover, saveBook, savedEditions, bookId, type SavedEdition } from "@/lib/books/library";
import { CastShelf, EmptyBook, OpeningBook, RealBook } from "./book-cover";
import { Bookmark, clothFor, Levels, Night, useCoverColour } from "@/components/shared/scene";
import { field, KeyField, pageTitle, TopBar } from "@/components/shared/screen";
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
            bookId: bookId(story),
            trial: trial(story.passages, length).needed,
          };
        }
        const record = { id: coverId, title, image: artwork, added: Date.now(), file: source };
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
    <Choice label={label} value={language} onChange={(value) => setLanguage(value as Language)}>
      {languages.map(({ code, name, english }) => (
        <option key={code} value={code} className="bg-ink">
          {code === "en" ? name : `${name} (${english})`}
        </option>
      ))}
    </Choice>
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
                <Choice label="How much to read" value={String(upTo)} onChange={(value) => setUpTo(Number(value))}>
                  {[firstPages, scan.total].map((pages) => (
                    <option key={pages} value={pages} className="bg-ink">
                      {pages === scan.total ? `All ${pages} pages` : `The first ${pages} pages`}, ₹{cost(pages)}
                    </option>
                  ))}
                </Choice>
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
          art={<OpeningBook title={title} colour={colour} className="text-[0.56rem] max-lg:mx-auto lg:text-base" />}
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
                <Choice label="How long" value={length} onChange={(value) => setLength(value as Length)}>
                  {offers.map((offer) => (
                    <option key={offer.length} value={offer.length} className="bg-ink">
                      {plans[offer.length]}
                      {offer.length === "half" || offer.length === "hour" ? "" : `, ${longTime(offer.minutes)}`}, ₹
                      {offer.rupees.toLocaleString("en-IN")}
                    </option>
                  ))}
                </Choice>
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
          art={<OpeningBook title={title} colour={colour} className="text-[0.56rem] max-lg:mx-auto lg:text-base" />}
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

/** One field with a list of choices. The browser's own list works best on phones. */
function Choice({
  label,
  value,
  onChange,
  children,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
}) {
  return (
    <label className="block min-w-0 text-[0.9375rem] font-semibold">
      {label}
      <span className="relative mt-2.25 block font-normal">
        <select
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className={cn(field, "appearance-none truncate pr-11")}
        >
          {children}
        </select>
        <ChevronDownIcon className="pointer-events-none absolute inset-y-0 right-4 my-auto size-4.75 text-muted-foreground" />
      </span>
    </label>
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
