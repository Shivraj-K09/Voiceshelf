"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  BookOpenIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  EllipsisIcon,
  LoaderCircleIcon,
  MessageCircleIcon,
  PauseIcon,
  PlayIcon,
  RotateCcwIcon,
  SkipBackIcon,
  SkipForwardIcon,
  SparklesIcon,
  WalletIcon,
  WifiOffIcon,
  XIcon,
} from "lucide-react";
import { cn } from "cn";
import { AskNarrator } from "./ask-narrator";
import { sessionKeys } from "@/lib/play/prepare";
import { initialCast } from "@/lib/voices/casting";
import { Jacket } from "@/components/books/book-cover";
import { Portrait } from "@/components/shared/character";
import { Logo, topBar } from "@/components/shared/logo";
import { PlayerPanels } from "./player-panels";
import {
  GroupPhoto,
  Lead,
  MainAction,
  Meta,
  Notice,
  Screen,
  ScreenTitle,
  TextAction,
} from "@/components/shared/screen";
import { Stage } from "./stage";
import { TranslatedLines } from "./translated-lines";
import { Button } from "@/components/ui/button";
import { useNarration } from "./use-demo-audio";
import { books, cast, type Book, type Scene } from "@/lib/demo/demo-books";
import { languages, type Language } from "@/lib/languages";

/** Everything the player can show. Any of these also works in the address, like `?view=chapters`. */
export type PlayerView =
  | "stage"
  | "read-along"
  | "ask"
  | "menu"
  | "speed"
  | "chapters"
  | "cast"
  | "language"
  | "go-to-page"
  | "switch-language"
  | "translation-failed"
  | "preparing"
  | "buffering"
  | "skip"
  | "two-voices"
  | "chapter-end"
  | "finished"
  | "save"
  | "no-space"
  | "no-credits"
  | "offline";

const panelViews = new Set<PlayerView>([
  "menu",
  "speed",
  "chapters",
  "cast",
  "language",
  "go-to-page",
  "switch-language",
  "translation-failed",
  "skip",
  "two-voices",
  "chapter-end",
]);

const READY_AHEAD = 15.5;

/** Starts fresh on every visit, but keeps its place when you come back with the browser's back button. */
export function Player({ slug }: { slug: string }) {
  return <PlayerScreen key={useRouter().bfcacheId} slug={slug} />;
}

function PlayerScreen({ slug }: { slug: string }) {
  const story = books[slug];
  const free = slug === "the-last-train";
  const router = useRouter();
  const address = useSearchParams();

  const [index, setIndex] = useState(() =>
    Math.max(
      0,
      story.scenes.findIndex(({ at }) => at === address.get("at")),
    ),
  );
  const [view, setView] = useState<PlayerView>((address.get("view") as PlayerView) ?? "stage");
  const [playing, setPlaying] = useState(view === "stage" && !address.has("paused"));
  const [language, setLanguage] = useState<Language>((address.get("language") as Language) ?? "en");
  const [nextLanguage, setNextLanguage] = useState<Language>("hi");
  const [speed, setSpeed] = useState("1×");
  const [skipTo, setSkipTo] = useState("14:35");
  const [askSession, setAskSession] = useState(0);
  const [apiKey, setApiKey] = useState(() => sessionKeys.get("sample") ?? "");

  // The last panel stays in place while it slides away.
  const panelOpen = panelViews.has(view);
  const [panel, setPanel] = useState(view);
  if (panelOpen && panel !== view) setPanel(view);

  const waiting = view === "preparing" || view === "buffering";

  const narration = useNarration({
    recording: free ? slug : undefined,
    book: story,
    index,
    language,
    playing: playing && view === "stage",
    speed,
    onLineEnd: () => step(1),
    onBlocked: () => setPlaying(false),
  });
  const { book } = narration;
  const scene = book.scenes[index];

  const open = (next: PlayerView) => {
    setPlaying(false);
    if (next === "ask") setAskSession((session) => session + 1);
    setView(next);
  };
  const resume = () => {
    setView("stage");
    setPlaying(true);
  };
  const close = () => setView("stage");
  const replayLine = () => {
    narration.replay();
    resume();
  };

  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => {
      if (view === "preparing") setLanguage(nextLanguage);
      setView("stage");
      setPlaying(true);
    }, 2600);
    return () => clearTimeout(timer);
  }, [waiting, view, nextLanguage]);

  const keepKey = (key: string) => {
    sessionKeys.set("sample", key);
    setApiKey(key);
  };

  const step = (by: 1 | -1) => {
    if (view === "ask") close();
    if (by === 1 && index === book.scenes.length - 1) return open("finished");
    setIndex(Math.max(0, index + by));
  };

  const togglePlay = () => {
    const together = scene.lines.length > 1 && !scene.lines.some((line) => line.interrupted);
    if (view === "ask") return replayLine();
    if (playing && together) return open("two-voices");
    setPlaying(!playing);
  };

  /** Move to the closest prepared scene, or ask before preparing more. */
  const seek = (position: number) => {
    if (view === "ask") close();
    if (narration.seek) return setIndex(narration.seek(position));
    if (scene.readyTo && position > scene.heard + READY_AHEAD) {
      setSkipTo("14:35");
      return open("skip");
    }
    const nearby = book.scenes
      .map((item, at) => ({ at, distance: Math.abs(item.heard - position) }))
      .reduce((best, item) => (item.distance < best.distance ? item : best));
    setIndex(nearby.at);
  };

  const chooseLanguage = (choice: Language) => {
    if (choice === language) return close();
    if (free) {
      setLanguage(choice);
      return resume();
    }
    setNextLanguage(choice);
    setView("switch-language");
  };

  const chooseChapter = (number: number) => {
    if (number === 12) {
      setIndex(book.scenes.findIndex(({ at }) => at === "9:18"));
      return resume();
    }
    setSkipTo(`Chapter ${number}`);
    setView("skip");
  };

  const restart = () => {
    setIndex(0);
    resume();
  };

  const panels = (
    <PlayerPanels
      view={panel}
      open={panelOpen}
      book={book}
      scene={scene}
      free={free}
      language={language}
      speed={speed}
      nextLanguage={nextLanguage}
      skipTo={skipTo}
      show={open}
      close={close}
      onSpeed={(choice) => {
        setSpeed(choice);
        close();
      }}
      onLanguage={chooseLanguage}
      onSwitch={() => setView("preparing")}
      onChapter={chooseChapter}
      onReplay={replayLine}
    />
  );

  switch (view) {
    case "read-along":
      return <ReadAlong book={book} index={index} onClose={close} onReplay={replayLine} />;

    case "finished":
      return (
        <Screen closeHref={free ? "/" : "/books"}>
          <div className="my-auto flex w-full flex-col items-center py-6">
            <SparklesIcon className="size-7.5 animate-pop text-primary [animation-delay:900ms]" />
            <GroupPhoto members={book.ending.onStage} bow className="mt-5" />
            <ScreenTitle className="mt-9 lg:mt-10.5">The end</ScreenTitle>
            <p className="mt-6 text-[1.3125rem] font-bold lg:mt-8 lg:text-[1.75rem]">{book.shortTitle ?? book.title}</p>
            <Meta className="mt-1.5 lg:text-xl">{book.ending.detail}</Meta>
            <div className="mt-16 flex w-full flex-col items-center gap-2 lg:mt-26 lg:gap-4">
              <MainAction href="/add">{free ? "Add your book" : "Add another book"}</MainAction>
              <TextAction onClick={restart}>Listen again</TextAction>
              {!free && <TextAction href="/books">My books</TextAction>}
            </div>
          </div>
        </Screen>
      );

    case "save":
      return (
        <Screen closeHref="/books">
          <Notice
            art={<Jacket label="The Last" title="Train" className="h-42.5 lg:h-59.25" />}
            title="Save your place?"
            actions={
              <>
                <MainAction onClick={() => router.push("/books")}>Save and leave</MainAction>
                <TextAction href="/">Leave without saving</TextAction>
              </>
            }
          >
            <p className="text-[1.3125rem] font-bold lg:text-[1.75rem]">{book.shortTitle ?? book.title}</p>
            <Meta className="mt-1 lg:text-xl">
              {scene.place} · {scene.at}
            </Meta>
            <Lead className="mt-6 lg:mt-9">
              Keep this book and your place on this device. Your API key won’t be saved.
            </Lead>
          </Notice>
        </Screen>
      );

    case "no-space":
      return (
        <Screen closeHref="/books">
          <Notice
            art={<Portrait kind="spectacles" color={cast.narrator.color} className="size-34 lg:size-43.5" />}
            title="No space left"
            actions={
              <>
                <MainAction href="/books">Manage saved books</MainAction>
                <TextAction onClick={resume}>Keep listening</TextAction>
              </>
            }
          >
            <Lead className="lg:max-w-178">
              Your book is still open. Free up space on this device to save it, or keep listening in this tab.
            </Lead>
          </Notice>
        </Screen>
      );

    case "no-credits":
      return (
        <Screen closeHref="/books">
          <Notice
            icon={WalletIcon}
            title="More credits needed"
            actions={
              <>
                <MainAction onClick={resume}>Retry audio</MainAction>
                <TextAction href="https://indus.sarvam.ai">Open Sarvam ↗</TextAction>
              </>
            }
          >
            <Lead>
              Sarvam paused audio generation. Add credits to your Sarvam account, then retry from your saved line.
            </Lead>
          </Notice>
        </Screen>
      );

    case "offline":
      return (
        <Screen closeHref="/books">
          <Notice
            icon={WifiOffIcon}
            tone="calm"
            title="You’re offline"
            actions={
              <>
                <MainAction onClick={resume}>Try again</MainAction>
                <TextAction href="/books">My books</TextAction>
              </>
            }
          >
            <Lead>You’ve reached the end of the prepared audio at {scene.readyTo}. Reconnect to continue.</Lead>
          </Notice>
        </Screen>
      );
  }

  const noConnection = address.has("offline");
  const status = noConnection
    ? `Offline  ·  Audio available until ${scene.readyTo}`
    : !playing && !waiting && scene.readyTo && view === "stage"
      ? `Audio preparation stops at ${scene.readyTo}`
      : "";

  return (
    <div className="story-player flex min-h-dvh flex-col" data-asking={view === "ask"}>
      <PlayerHeader
        book={book}
        scene={scene}
        closeHref={free ? "/" : "/books"}
        paused={!playing && !waiting}
        onTitle={scene.place.startsWith("Page") ? () => open("go-to-page") : undefined}
      >
        <Button
          variant="soft"
          size="pill-sm"
          onClick={() => open("read-along")}
          className="gap-1.5 px-3.5 lg:h-14.75 lg:px-6 lg:text-xl"
        >
          <BookOpenIcon className="lg:mr-2" />
          Read along
        </Button>
        <Button
          variant="soft"
          size="icon-lg"
          className="size-10 rounded-full"
          aria-label="Menu"
          onClick={() => open("menu")}
        >
          <EllipsisIcon className="size-6" />
        </Button>
      </PlayerHeader>

      <main className="isolate mx-auto flex w-full max-w-448 grow flex-col items-center px-2.5 pb-6 lg:px-8 lg:pb-10">
        <div
          className={cn(
            "flex w-full grow flex-col items-center gap-10 lg:gap-4",
            scene.bookFirst && "flex-col-reverse justify-end pt-8 lg:pt-12",
          )}
        >
          <div
            className={cn(
              "flex w-full justify-center px-3.5 pt-8 lg:pt-13",
              scene.onStage.length > 6 && "pt-4 lg:-mb-3 lg:pt-3",
            )}
          >
            <TranslatedLines
              lines={scene.lines}
              language={language}
              ready={(line, target) => (target !== "en" && line.translations?.[target]) || line.text}
              apiKey={apiKey}
              onKey={keepKey}
              onPause={() => setPlaying(false)}
            />
          </div>
          <div className={cn("flex w-full justify-center", !scene.bookFirst && "mt-auto")}>
            <Stage scene={scene} speaking={playing} />
          </div>
        </div>

        <div className="story-controls mt-6 w-full max-w-310 px-2 lg:mt-1">
          <p className="mb-2.5 h-5 text-center text-[0.9375rem] whitespace-pre-wrap text-muted-foreground lg:mb-4 lg:text-[1.0625rem]">
            {status}
          </p>
          <Timeline book={book} scene={scene} onSeek={seek} />
          <div className="mt-6 grid grid-cols-2 items-center gap-y-5 lg:mt-7 lg:grid-cols-[1fr_auto_1fr]">
            <div className="col-span-2 flex min-h-18 items-center justify-center gap-6.5 lg:col-span-1 lg:col-start-2 lg:row-start-1">
              {waiting ? (
                <div role="status" className="text-center">
                  <p className="flex items-center justify-center gap-3 text-lg font-bold lg:text-[1.4375rem]">
                    <LoaderCircleIcon className="size-6 text-primary motion-safe:animate-spin" />
                    {view === "preparing"
                      ? `Preparing ${languages.find(({ code }) => code === nextLanguage)!.english} audio`
                      : "Loading the next lines"}
                  </p>
                  <p className="mt-1 text-muted-foreground lg:text-lg">
                    {view === "preparing" ? `Restart at ${scene.from}` : `Waiting at ${scene.at}`}
                    {view === "preparing" && (
                      <>
                        <span className="mx-2.5">·</span>
                        <button type="button" onClick={resume} className="underline-offset-4 hover:underline">
                          Cancel
                        </button>
                      </>
                    )}
                  </p>
                </div>
              ) : (
                <>
                  <Button
                    variant="ghost"
                    size="icon-lg"
                    className="size-12 rounded-full"
                    aria-label="Previous line"
                    disabled={index === 0}
                    onClick={() => step(-1)}
                  >
                    <SkipBackIcon className="size-6.5" />
                  </Button>
                  <Button
                    variant="ink"
                    size="icon-lg"
                    className="size-18 rounded-full"
                    aria-label={playing ? "Pause" : "Play"}
                    onClick={togglePlay}
                  >
                    <span key={String(playing)} className="animate-pop">
                      {playing ? <PauseIcon className="size-6.5" /> : <PlayIcon className="size-6.5" />}
                    </span>
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-lg"
                    className="size-12 rounded-full"
                    aria-label="Next line"
                    onClick={() => step(1)}
                  >
                    <SkipForwardIcon className="size-6.5" />
                  </Button>
                </>
              )}
            </div>
            <Button
              variant="ghost"
              size="text"
              aria-label={`Listen in: ${languages.find(({ code }) => code === language)!.english}`}
              onClick={() => open("language")}
              className="gap-2 justify-self-start px-1.5 lg:row-start-1 lg:text-[1.3125rem]"
            >
              {languages.find(({ code }) => code === language)!.name}
              <ChevronDownIcon className="size-4.5" />
            </Button>
            <Button
              variant={view === "ask" ? "ink" : "sun"}
              size="pill-sm"
              onClick={() => (view === "ask" ? replayLine() : open("ask"))}
              className="h-13.5 justify-self-end lg:col-start-3 lg:row-start-1"
            >
              {view === "ask" ? (
                <>
                  <PlayIcon /> Back to story
                </>
              ) : (
                <>
                  <MessageCircleIcon /> Pause and ask
                </>
              )}
            </Button>
          </div>
        </div>
      </main>
      <AskNarrator
        key={askSession}
        open={view === "ask"}
        language={language}
        place={scene.place + " · " + scene.at}
        heard={book.scenes.slice(0, index + 1).flatMap(({ lines }) =>
          lines.map((line) => ({
            speaker: cast[line.speaker].name,
            text: (language !== "en" && line.translations?.[language]) || line.text,
          })),
        )}
        later={[]}
        voice={initialCast(language)[0].voice}
        prepared={language === "en" ? book.answers : book.answers.map(({ question }) => ({ question }))}
        apiKey={apiKey}
        onKey={keepKey}
        onBack={replayLine}
        onClose={close}
      />
      {panels}
    </div>
  );
}

type PlayerHeaderProps = {
  book: Pick<Book, "title" | "shortTitle">;
  scene: Scene;
  closeHref: string;
  paused?: boolean;
  onTitle?: () => void;
  children: React.ReactNode;
};

export function PlayerHeader({ book, scene, closeHref, paused, onTitle, children }: PlayerHeaderProps) {
  const router = useRouter();
  const name = (
    <>
      <span className="truncate lg:hidden">{book.shortTitle ?? book.title}</span>
      <span className="truncate max-lg:hidden">{book.title}</span>
    </>
  );
  const nameStyle = "flex max-w-full items-center gap-1.5 text-[1.0625rem] leading-tight font-bold lg:text-[1.75rem]";
  return (
    <header
      className={cn(
        topBar,
        "relative grid-cols-[auto_1fr_auto] gap-1 px-2.5 after:absolute after:inset-x-2.5 after:bottom-0 after:border-b after:border-border lg:grid-cols-[1fr_auto_1fr] lg:after:inset-x-8",
      )}
    >
      <button
        type="button"
        onClick={() => router.push(closeHref)}
        aria-label="Leave the player"
        className="grid size-10 place-items-center lg:hidden"
      >
        <ChevronLeftIcon className="size-6" />
      </button>
      <Logo className="max-lg:hidden" />
      <div className="relative min-w-0 lg:flex lg:items-baseline lg:gap-3.5">
        {onTitle ? (
          <button type="button" onClick={onTitle} className={nameStyle}>
            {name}
            <ChevronDownIcon className="size-4 shrink-0 lg:hidden" />
          </button>
        ) : (
          <h1 className={nameStyle}>{name}</h1>
        )}
        <p className="relative flex gap-2 text-sm whitespace-nowrap text-muted-foreground lg:text-xl">
          {scene.place}
          {/* On large screens this hangs off the end, so the title stays put when it appears. */}
          <span role="status" className="font-bold text-leaf lg:absolute lg:bottom-0 lg:left-full lg:ml-3.5">
            {paused && <span className="block animate-arrive">Paused</span>}
          </span>
        </p>
      </div>
      <div className="flex items-center gap-1.5 justify-self-end lg:gap-5.5">{children}</div>
    </header>
  );
}

function Timeline({ book, scene, onSeek }: { book: Book; scene: Scene; onSeek: (position: number) => void }) {
  const { heard, readyTo } = scene;
  const parts = book.timeline.map(([speaker, end], part) => {
    const start = part ? book.timeline[part - 1][1] : 0;
    return { color: cast[speaker].color, start, width: Math.min(end, heard) - start };
  });
  const ready = Math.min(READY_AHEAD, 100 - heard);

  return (
    <div>
      <div className="relative h-1.5">
        <div className="absolute inset-0 rounded-full bg-border" />
        {parts
          .filter(({ width }) => width > 0)
          .map(({ color, start, width }) => (
            <span
              key={start}
              className="absolute inset-y-0 rounded-full border-r-2 border-background transition-[width] duration-500 ease-glide"
              style={{ left: `${start}%`, width: `${width}%`, backgroundColor: color }}
            />
          ))}
        {readyTo && (
          <span
            className="absolute inset-y-0 rounded-r-full bg-leaf-line transition-[left,width] duration-500 ease-glide"
            style={{ left: `${heard}%`, width: `${ready}%` }}
          />
        )}
        <input
          type="range"
          min={0}
          max={100}
          value={heard}
          onChange={(event) => onSeek(event.target.valueAsNumber)}
          aria-label="Position in the book"
          aria-valuetext={`${scene.at}, ${scene.progress}`}
          className="peer absolute inset-x-0 -inset-y-4 w-full cursor-pointer opacity-0"
        />
        <span
          className="pointer-events-none absolute top-1/2 size-4 -translate-1/2 rounded-full bg-foreground transition-[left,scale] duration-500 ease-glide peer-hover:scale-125 peer-focus-visible:ring-3 peer-focus-visible:ring-ring"
          style={{ left: `clamp(0.5rem, ${heard}%, calc(100% - 0.5rem))` }}
        />
      </div>
      <div className="mt-2.5 grid grid-cols-[1fr_auto_1fr] text-sm whitespace-pre text-muted-foreground lg:text-[1.0625rem]">
        <span>{scene.at}</span>
        <span className="font-semibold text-leaf">{readyTo && `Ready to ${readyTo}`}</span>
        <span className="text-right">{scene.progress}</span>
      </div>
    </div>
  );
}

/** Only the words heard so far, so nothing ahead is given away. */
function ReadAlong({
  book,
  index,
  onClose,
  onReplay,
}: {
  book: Book;
  index: number;
  onClose: () => void;
  onReplay: () => void;
}) {
  const scene = book.scenes[index];
  const heard = book.scenes.slice(0, index + 1).filter(({ place }) => place === scene.place);

  return (
    <div className="flex h-dvh flex-col">
      <PlayerHeader book={book} scene={scene} closeHref="/books">
        <Button variant="soft" size="pill-sm" onClick={onClose} className="lg:h-14.75 lg:w-52.5 lg:text-xl">
          <XIcon className="lg:mr-3" />
          Close
        </Button>
      </PlayerHeader>
      <main className="mx-auto flex min-h-0 w-full max-w-262.5 grow flex-col px-6.5 pb-5">
        <ol
          className="stagger flex grow flex-col gap-9 overflow-y-auto pt-7 pb-6 lg:gap-11 lg:pt-14"
          tabIndex={0}
          aria-label="What you’ve heard"
        >
          {heard.flatMap(({ at, from, lines }, sceneIndex) =>
            lines.map(({ speaker, text }, lineIndex) => {
              const now = sceneIndex === heard.length - 1 && lineIndex === lines.length - 1;
              const { name, ink } = cast[speaker];
              return (
                <li
                  key={`${at}-${speaker}`}
                  ref={now ? (item) => item?.scrollIntoView({ block: "nearest" }) : undefined}
                  aria-current={now || undefined}
                  className="scroll-mb-6 border-l-4 border-transparent pl-2.5"
                  style={now && heard.length > 1 ? { borderColor: ink } : undefined}
                >
                  <div className="flex justify-between text-[1.0625rem] lg:text-[1.375rem]">
                    <p className="font-bold" style={{ color: ink }}>
                      {name}
                    </p>
                    <time className="text-[0.9375rem] text-muted-foreground lg:text-[1.1875rem]">
                      {lines.length > 1 && lineIndex ? at : from}
                    </time>
                  </div>
                  <p className="mt-2 font-story text-xl leading-[1.29] font-medium lg:mt-3 lg:text-[1.9375rem]">
                    {text}
                  </p>
                </li>
              );
            }),
          )}
        </ol>
        <div className="flex items-center justify-between border-t py-6 lg:py-9">
          <Button variant="link" size="text" className="px-0 lg:text-xl" onClick={onReplay}>
            <RotateCcwIcon className="size-4.75" />
            Replay line
          </Button>
          <Meta>Paused at {scene.at}</Meta>
        </div>
        <Button
          variant="ink"
          size="pill-sm"
          onClick={onReplay}
          className="h-13.75 self-center px-7 lg:h-16.25 lg:px-10"
        >
          <PlayIcon />
          Back to the story
        </Button>
      </main>
    </div>
  );
}
