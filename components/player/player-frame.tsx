"use client";

import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Menu,
  MenuContent,
  MenuItem,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuTrigger,
} from "@ui-sdk/react/menu";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  BookOpenIcon,
  EllipsisVerticalIcon,
  GaugeIcon,
  GlobeIcon,
  KeyboardIcon,
  LibraryIcon,
  Maximize2Icon,
  MessageCircleIcon,
  Music2Icon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
  RotateCcwIcon,
  SkipBackIcon,
  SkipForwardIcon,
  UsersIcon,
  XIcon,
} from "lucide-react";
import { cn } from "cn";
import { LastPages, RealBook, type CoverLook } from "@/components/books/book-cover";
import { Bookmark, Levels, Night, useCoverColour, useNight } from "@/components/shared/scene";
import { TopBar } from "@/components/shared/screen";
import { Button, buttonVariants } from "@/components/ui/button";

export type StoryLine = {
  name: string;
  text: string;
  lang?: string;
  /** The words of the book, when the voice says them in another language. */
  original?: string;
  /** A chapter title. Nobody's name stands over it. */
  heading?: boolean;
  /** How long it takes, next to the other lines. */
  length: number;
  /** When it begins, such as "0:12". */
  at?: string;
  ready: boolean;
};

type PlayerFrameProps = {
  book: CoverLook;
  kind: string;
  back: string;
  /** On the home page, inside its own box. This is where the full player is. */
  embedded?: string;
  lines: StoryLine[];
  /** The line on the page, and how much of it has been said, from 0 to 1. */
  now: number;
  said: number;
  playing: boolean;
  /** At both ends of the progress bar. */
  from: string;
  to: string;
  status?: string;
  speed: number;
  onSpeed: (speed: number) => void;
  /** Shown at the top, when the story can change its language. */
  language?: { name: string; onOpen: () => void };
  onCast: () => void;
  /** Set when the book has music. The credit has to stay near it. */
  music?: { on: boolean; onToggle: () => void; credit: ReactNode };
  onPlay: () => void;
  onReplay: () => void;
  onStep: (by: 1 | -1) => void;
  onSeek: (line: number) => void;
  asking: boolean;
  onAsk?: () => void;
  /** Stands in place of the words: a question, a price or a problem. */
  instead?: ReactNode;
  /** Goes under the words. It gets the current line, so a tap on it can do something. */
  under?: (line: ReactNode) => ReactNode;
  notice?: ReactNode;
  /** Set when the story is over. */
  ending?: { names: string[]; note?: ReactNode };
  children?: ReactNode;
};

/** What the keys do. The menu shows this list on a computer. */
const shortcuts: [keys: ReactNode[], does: string][] = [
  [["Space"], "Play or pause"],
  [
    [<ArrowLeftIcon key="left" aria-label="Left arrow" />, <ArrowRightIcon key="right" aria-label="Right arrow" />],
    "Previous or next line",
  ],
  [["R"], "Replay this line"],
  [["B"], "Read along"],
  [["A"], "Ask a question"],
  [["M"], "Music"],
  [["S"], "Speed"],
];

/**
 * Listens for the keys above, and for the buttons on a keyboard or headphones. It never takes a key from somebody who
 * is typing or using a menu. On the home page it waits until people have used the player, so Space still scrolls.
 */
function useShortcuts(props: PlayerFrameProps, onRead: () => void) {
  const frame = useRef<HTMLDivElement>(null);
  const clicked = useRef(false);
  const used = useRef(false);
  const press = useEffectEvent((event: KeyboardEvent) => {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target instanceof HTMLElement ? event.target : document.body;
    const slider = target.matches("input[type=range]");
    if (target.closest("input, textarea, select, [contenteditable=true], [role=menu], [role=listbox]") && !slider)
      return;
    // A question may be open beside the story, but a window on top of it has its own keys.
    if (document.querySelector("dialog:modal, [aria-modal=true]")) return;
    if (props.embedded && !used.current && !frame.current?.contains(target)) return;
    const over = !!props.ending;
    const actions: Record<string, (() => void) | undefined | false> = {
      " ": props.onPlay,
      k: props.onPlay,
      ArrowLeft: !over && !slider && props.now > 0 && (() => props.onStep(-1)),
      ArrowRight: !over && !slider && (() => props.onStep(1)),
      r: !over && props.onReplay,
      b: !over && onRead,
      a: !over && props.onAsk,
      m: !over && props.music?.onToggle,
      s: !over && (() => props.onSpeed(nextSpeed(props.speed))),
    };
    const action = actions[event.key.length === 1 ? event.key.toLowerCase() : event.key];
    if (!action) return;
    // Space presses the button somebody reached with Tab. After a click it plays or pauses, as people expect.
    const button = event.key === " " && target.closest<HTMLElement>("button, a");
    if (button && !clicked.current) return;
    if (button) button.blur();
    event.preventDefault();
    if (!event.repeat || event.key.startsWith("Arrow")) action();
  });
  const media = useEffectEvent((action: MediaSessionAction) => {
    if (action === "nexttrack") return !props.ending && props.onStep(1);
    if (action === "previoustrack") return !props.ending && props.now > 0 && props.onStep(-1);
    if (props.playing === (action === "pause")) props.onPlay();
  });
  useEffect(() => {
    const listen = (event: KeyboardEvent) => {
      if (event.key === "Tab") clicked.current = false;
      press(event);
    };
    const point = (event: PointerEvent) => {
      clicked.current = true;
      used.current = !!frame.current?.contains(event.target as Node);
    };
    window.addEventListener("keydown", listen);
    window.addEventListener("pointerdown", point);
    return () => {
      window.removeEventListener("keydown", listen);
      window.removeEventListener("pointerdown", point);
    };
  }, []);
  const { title } = props.book;
  const { playing } = props;
  useEffect(() => {
    if (!playing || !("mediaSession" in navigator)) return;
    navigator.mediaSession.metadata = new MediaMetadata({ title, artist: "Voiceshelf" });
    for (const action of ["play", "pause", "nexttrack", "previoustrack"] as const)
      navigator.mediaSession.setActionHandler(action, () => media(action));
  }, [playing, title]);
  return frame;
}

/** The one player for every book: free stories and people's own. */
export function PlayerFrame(props: PlayerFrameProps) {
  const { book, kind, back, embedded, lines, now, said, playing, status, asking, instead, under, notice, ending } =
    props;
  const colour = useCoverColour(book);
  const [reading, setReading] = useState(false);
  const frame = useShortcuts(props, () => setReading(!reading));
  const line = lines[now];
  const who = status ?? (playing && line ? `${line.name} is speaking` : asking ? "Paused to ask" : "Paused");

  return (
    <Night
      cover={colour}
      dawn={!!ending}
      quiet={(reading || !!embedded) && !ending}
      embedded={!!embedded}
      className={cn("max-lg:[--ground:13.125rem]", !embedded && "h-dvh lg:min-h-150")}
    >
      <div ref={frame} className="flex h-full flex-col">
        <TopBar
          back={back}
          start={
            embedded && (
              <Link
                href={embedded}
                className="-ml-2 flex h-11 items-center gap-2.5 rounded-md px-2 text-[0.9375rem] font-medium hover:opacity-80"
              >
                <Maximize2Icon className="size-4.5" /> Full screen
              </Link>
            )
          }
        >
          {!ending && (
            <>
              <Button
                variant="quiet"
                size="text"
                onClick={() => props.onSpeed(nextSpeed(props.speed))}
                aria-label={`Speed: ${props.speed}×`}
              >
                <GaugeIcon className="max-lg:hidden" />
                {props.speed}×
              </Button>
              {props.language && (
                <Button
                  variant="quiet"
                  size="text"
                  onClick={props.language.onOpen}
                  aria-label={`Listen in: ${props.language.name}`}
                >
                  <GlobeIcon className="max-lg:size-5.25" />
                  <span className="max-lg:hidden">{props.language.name}</span>
                </Button>
              )}
              <MoreMenu {...props} />
            </>
          )}
        </TopBar>

        {ending ? (
          <main className="flex min-h-0 grow animate-arrive flex-col items-center gap-8 overflow-y-auto px-3 pt-4 lg:justify-center lg:gap-12 lg:pt-0 lg:pb-6">
            <LastPages title={book.title} names={ending.names} colour={colour} />
            <div className="flex w-full gap-2.5 px-2.5 max-lg:flex-col lg:justify-center">
              <Link href="/add" className={buttonVariants({ variant: "light", size: "bar" })}>
                <PlusIcon /> Add your book
              </Link>
              <Button variant="dark" size="bar" onClick={props.onPlay}>
                <RotateCcwIcon /> Listen again
              </Button>
            </div>
            {ending.note}
          </main>
        ) : (
          <main
            className={cn(
              "flex min-h-0 grow flex-col px-5.5 transition-[padding] duration-400 ease-glide lg:flex-row lg:items-center lg:justify-center lg:gap-24 lg:px-12",
              asking && "lg:gap-14 lg:pr-126",
            )}
          >
            {!reading && (
              <div className="flex shrink-0 items-center gap-5.5 pt-1.5 max-lg:pb-3">
                <RealBook
                  {...book}
                  colour={colour}
                  className={cn(
                    "w-21 transition-[width] duration-400 ease-glide",
                    asking ? "lg:w-62.5" : embedded ? "lg:w-68" : "lg:w-77.5",
                  )}
                />
                <div className="min-w-0 lg:hidden">
                  <h1 className="line-clamp-3 text-[1.3125rem] leading-tight font-semibold">{book.title}</h1>
                  <p className="mt-1.5 text-[0.9375rem] text-muted-foreground">{kind}</p>
                </div>
              </div>
            )}
            <div
              className={cn(
                "flex min-h-0 w-full flex-col max-lg:grow lg:max-h-full",
                reading ? "lg:max-w-245 lg:self-stretch" : "lg:max-w-155",
              )}
            >
              {instead ?? (line && <Words {...{ lines, now, said, playing, reading, under }} />)}
              {notice}
            </div>
          </main>
        )}

        <footer className="shrink-0 px-5.5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] lg:px-12 lg:pb-9">
          <div className="grid grid-cols-2 items-center gap-x-4.5 lg:grid-cols-[auto_1fr_auto]">
            <StoryBar {...props} className="col-span-2 lg:order-2 lg:col-span-1" />
            <p className="min-w-11 text-[0.875rem] font-semibold tabular-nums lg:order-1">{props.from}</p>
            <p className="min-w-11 text-right text-[0.875rem] text-muted-foreground tabular-nums lg:order-3">
              {props.to}
            </p>
          </div>
          <div className="mt-3 grid min-h-13 items-center gap-2 lg:mt-7 lg:grid-cols-[1fr_auto_1fr]">
            <div className="min-w-0 max-lg:hidden">
              <p className="truncate text-[1.1875rem] font-semibold tracking-tight">{book.title}</p>
              <p className="mt-0.5 truncate text-[0.9688rem] text-muted-foreground" role="status">
                {ending ? "Finished" : who}
              </p>
            </div>
            {!ending && (
              <>
                <div className="flex gap-1.5 min-[24rem]:gap-2">
                  <Button variant="dark" size="square" aria-label="Replay this line" onClick={props.onReplay}>
                    <RotateCcwIcon />
                  </Button>
                  <Button
                    variant="dark"
                    size="square"
                    aria-label="Previous line"
                    disabled={!now}
                    onClick={() => props.onStep(-1)}
                  >
                    <SkipBackIcon />
                  </Button>
                  <Button
                    variant="light"
                    size="bar"
                    className="min-w-0 grow max-lg:px-3 lg:w-32"
                    onClick={props.onPlay}
                  >
                    {playing ? <PauseIcon /> : <PlayIcon />}
                    {playing ? "Pause" : "Play"}
                  </Button>
                  <Button variant="dark" size="square" aria-label="Next line" onClick={() => props.onStep(1)}>
                    <SkipForwardIcon />
                  </Button>
                  <Button
                    variant={reading ? "light" : "dark"}
                    size="square"
                    aria-label="Read along"
                    aria-pressed={reading}
                    onClick={() => setReading(!reading)}
                  >
                    <BookOpenIcon />
                  </Button>
                </div>
                {props.onAsk && (
                  <Button variant="dark" size="bar" className="lg:justify-self-end" onClick={props.onAsk}>
                    {asking ? <XIcon /> : <MessageCircleIcon />}
                    {asking ? "Close" : "Ask a question"}
                  </Button>
                )}
              </>
            )}
          </div>
        </footer>
      </div>
      {props.children}
    </Night>
  );
}

const speeds = [0.75, 1, 1.25, 1.5, 2];
const nextSpeed = (speed: number) => speeds[(speeds.indexOf(speed) + 1) % speeds.length];

/** Opens right under its button, and the story goes on. */
function MoreMenu({ speed, onSpeed, onCast, language, music }: PlayerFrameProps) {
  const night = useNight();
  const router = useRouter();
  const item =
    "flex h-11 cursor-pointer items-center gap-3 rounded-[0.625rem] px-3 text-[0.9375rem] font-medium outline-none data-highlighted:bg-white/10 [&>svg]:size-4.5 [&>svg]:shrink-0 [&>svg]:text-white/65";
  const line = <MenuSeparator className="mx-3 my-2 h-px bg-white/12" />;
  return (
    <Menu>
      <MenuTrigger
        render={<Button variant="quiet" size="text" aria-label="More" className="px-0 max-lg:-mr-2.5 lg:-mr-3" />}
      >
        <span className="grid size-10 place-items-center rounded-full transition-colors in-data-open:bg-white/15 hover:bg-white/10">
          <EllipsisVerticalIcon className="size-5.25 lg:size-5" />
        </span>
      </MenuTrigger>
      <MenuContent
        align="end"
        sideOffset={8}
        style={night}
        className="night z-50 max-h-(--available-height) w-84 max-w-[calc(100vw-1.5rem)] overflow-y-auto [scrollbar-width:none] origin-(--transform-origin) rounded-2xl border border-glow/25 bg-[color-mix(in_srgb,var(--tint)_68%,black)] p-2 shadow-[0_1.25rem_3rem_#00000066] transition-[opacity,scale] duration-150 ease-glide outline-none data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0"
      >
        <MenuItem value="cast" className={item} onSelect={onCast}>
          <UsersIcon /> Cast and voices
        </MenuItem>
        {language && (
          <MenuItem value="language" className={item} onSelect={language.onOpen}>
            <GlobeIcon /> Listen in
            <span className="ml-auto text-[0.875rem] font-normal text-muted-foreground">{language.name}</span>
          </MenuItem>
        )}
        {music && (
          <MenuItem value="music" closeOnSelect={false} className={item} onSelect={music.onToggle}>
            <Music2Icon /> Music
            <span
              className={cn(
                "ml-auto flex h-5.5 w-9.5 items-center rounded-full p-0.5 transition-colors duration-200",
                music.on ? "bg-glow" : "bg-white/20",
              )}
            >
              <span
                className={cn(
                  "size-4.5 rounded-full bg-white shadow-sm transition-transform duration-200 ease-glide",
                  music.on && "translate-x-4 bg-ink",
                )}
              />
              <span className="sr-only">{music.on ? "on" : "off"}</span>
            </span>
          </MenuItem>
        )}
        {line}
        <p className="flex items-center gap-3 px-3 pt-1.5 text-[0.9375rem] font-medium">
          <GaugeIcon className="size-4.5 text-white/65" /> Speed
        </p>
        <MenuRadioGroup
          value={String(speed)}
          onValueChange={(value) => onSpeed(Number(value))}
          className="grid grid-cols-5 gap-1.5 px-3 pt-3.5 pb-2.5"
        >
          {speeds.map((choice) => (
            <MenuRadioItem
              key={choice}
              value={String(choice)}
              className="grid h-10 cursor-pointer place-items-center rounded-[0.625rem] bg-white/8 text-[0.875rem] font-medium text-white/80 tabular-nums transition-colors outline-none data-checked:bg-glow data-checked:font-semibold data-checked:text-ink data-highlighted:not-data-checked:bg-white/18 data-highlighted:data-checked:ring-2 data-highlighted:data-checked:ring-white/60"
            >
              {choice}×
            </MenuRadioItem>
          ))}
        </MenuRadioGroup>
        {line}
        <MenuItem value="books" className={item} onSelect={() => router.push("/books")}>
          <LibraryIcon /> My books
        </MenuItem>
        <MenuItem value="add" className={item} onSelect={() => router.push("/add")}>
          <PlusIcon /> Add a book
        </MenuItem>
        <div className="max-lg:hidden">
          {line}
          <p className="flex items-center gap-3 px-3 pt-1.5 text-[0.9375rem] font-medium">
            <KeyboardIcon className="size-4.5 text-white/65" /> Shortcuts
          </p>
          <dl className="grid grid-cols-[auto_1fr] items-center gap-x-3.5 gap-y-2 px-3 pt-3 pb-2.5 text-[0.875rem]">
            {shortcuts.map(
              ([keys, does]) =>
                (does !== "Music" || music) && (
                  <div key={does} className="contents">
                    <dt className="flex gap-1">
                      {keys.map((name, i) => (
                        <kbd
                          key={i}
                          className="grid h-6.5 min-w-6.5 place-items-center rounded-md bg-white/10 px-1.5 font-sans font-medium [&>svg]:size-3.75"
                        >
                          {name}
                        </kbd>
                      ))}
                    </dt>
                    <dd className="text-muted-foreground">{does}</dd>
                  </div>
                ),
            )}
          </dl>
        </div>
        {music && <div className="px-3 pt-2 pb-1.5 [&_p]:text-[0.75rem]">{music.credit}</div>}
      </MenuContent>
    </Menu>
  );
}

const sizeFor = (length: number) =>
  length > 260
    ? "text-[1.1875rem] lg:text-[1.375rem]"
    : length > 150
      ? "text-[1.375rem] lg:text-[1.625rem]"
      : length > 70
        ? "text-[1.5rem] lg:text-[1.875rem]"
        : "text-[1.75rem] lg:text-[2.1875rem]";

/** The words of the line that is spoken now. They light up as the voice reaches them. */
function LineNow({ line, said, story }: { line: StoryLine; said: number; story?: boolean }) {
  const words = line.text.split(/(?<=\s)/);
  const reached = said * line.text.length;
  return (
    <p
      lang={line.lang}
      className={cn(
        story ? "font-story font-medium" : "font-heading font-semibold tracking-[-0.016em]",
        line.heading && "text-balance",
        sizeFor(line.text.length),
        "leading-[1.28] text-pretty",
      )}
    >
      {words.map((word, i) => {
        const lit = words.slice(0, i).join("").length <= reached;
        return (
          <span key={i} className={cn("transition-colors duration-300", !lit && "text-white/45")}>
            {word}
          </span>
        );
      })}
    </p>
  );
}

type WordsProps = Pick<PlayerFrameProps, "lines" | "now" | "said" | "playing" | "under"> & { reading: boolean };

/** What was said just before and what is said now. Reading along shows everything heard so far, like a script. */
function Words({ lines, now, said, playing, reading, under }: WordsProps) {
  const box = useRef<HTMLDivElement>(null);
  const line = lines[now];
  useEffect(() => {
    const element = box.current!;
    element.scrollTo({ top: element.scrollHeight, behavior: "smooth" });
  }, [now, reading]);
  const before = lines
    .slice(0, now)
    .map((item, i) => ({ ...item, i }))
    .slice(reading ? -80 : -2);
  const current = (
    <>
      <LineNow line={line} said={said} story={reading} />
      {line.original && <p className="mt-3 text-[1.0625rem] leading-normal text-muted-foreground">{line.original}</p>}
    </>
  );
  return (
    <div
      ref={box}
      tabIndex={reading ? 0 : undefined}
      aria-label={reading ? "What you’ve heard" : undefined}
      className={cn(
        "min-h-0 overflow-y-auto overscroll-contain [mask-image:linear-gradient(transparent,black_1.5rem)] pt-6 pb-2 [scrollbar-width:none]",
        reading ? "space-y-5 lg:my-auto lg:space-y-7.5" : "space-y-4 lg:space-y-7",
      )}
    >
      {before.map((item) => (
        <div
          key={item.i}
          className={cn(
            reading
              ? "opacity-78 lg:grid lg:grid-cols-[8.5rem_1fr] lg:items-baseline lg:gap-8"
              : now - item.i === 1
                ? "opacity-75"
                : "opacity-55 [@media(height<44rem)]:hidden",
          )}
        >
          <p className={cn("text-[0.9063rem] font-semibold", reading && "text-muted-foreground lg:text-right")}>
            {item.name}
          </p>
          <p
            lang={item.lang}
            className={cn(
              reading ? "font-story text-[1.2813rem] lg:text-[1.5625rem]" : "mt-1 text-[1.0313rem] lg:text-[1.2813rem]",
              !reading && "line-clamp-3",
              "leading-[1.38]",
            )}
          >
            {item.text}
          </p>
        </div>
      ))}
      <div
        key={now}
        className={cn("animate-arrive", reading && "lg:grid lg:grid-cols-[8.5rem_1fr] lg:items-baseline lg:gap-8")}
      >
        {!line.heading ? (
          <p
            className={cn(
              "flex items-center gap-2.25 text-[0.9375rem] font-semibold text-glow",
              reading && "lg:justify-end",
            )}
          >
            <Levels moving={playing} />
            {line.name}
          </p>
        ) : (
          reading && <span className="max-lg:hidden" />
        )}
        <div className="mt-2">{under ? under(current) : current}</div>
      </div>
    </div>
  );
}

/** One piece for every line, and a bookmark. Point at a piece to see what was said. What comes later stays a secret. */
function StoryBar({
  lines,
  now,
  said,
  ending,
  onSeek,
  className,
}: Pick<PlayerFrameProps, "lines" | "now" | "said" | "ending" | "onSeek"> & { className?: string }) {
  const track = useRef<HTMLDivElement>(null);
  const [over, setOver] = useState<number>();
  const [far, setFar] = useState(now);
  if (now > far) setFar(now);

  const total = lines.reduce((sum, { length }) => sum + length, 0) || 1;
  // The gaps take room too, so everything is measured in shares of the lines.
  const gap = 0.25;
  const room = `(100% - ${(lines.length - 1) * gap}rem)`;
  const place = (share: number, gaps: number) => `calc(${room} * ${share.toFixed(5)} + ${gaps * gap}rem)`;
  const start = (i: number) => lines.slice(0, i).reduce((sum, { length }) => sum + length, 0) / total;
  const mark = ending ? "100%" : place(start(now) + ((lines[now]?.length ?? 0) / total) * said, now);

  function lineAt({ clientX }: ReactPointerEvent<HTMLDivElement>) {
    const pieces = Array.from(track.current!.children) as HTMLElement[];
    const found = pieces.findIndex((piece) => clientX <= piece.getBoundingClientRect().right + 2);
    return found < 0 ? lines.length - 1 : found;
  }
  const seek = (i: number) => {
    // Nothing is recorded yet past the last ready line.
    const last = lines.findLastIndex(({ ready }) => ready);
    if (last >= 0) onSeek(Math.min(i, last));
  };
  const shown = over === undefined ? undefined : lines[over];
  const known = over !== undefined && over <= far;

  return (
    <div
      className={cn("relative h-8.5 cursor-pointer touch-none", className)}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        setOver(lineAt(event));
      }}
      onPointerMove={(event) => (event.pointerType !== "touch" || event.pressure > 0) && setOver(lineAt(event))}
      onPointerLeave={() => setOver(undefined)}
      onPointerCancel={() => setOver(undefined)}
      onPointerUp={(event) => {
        seek(lineAt(event));
        if (event.pointerType === "touch") setOver(undefined);
      }}
    >
      <input
        type="range"
        min={1}
        max={Math.max(1, lines.length)}
        value={now + 1}
        onChange={(event) => seek(event.target.valueAsNumber - 1)}
        aria-label="Line of the story"
        aria-valuetext={`Line ${now + 1} of ${lines.length}`}
        className="peer pointer-events-none absolute inset-0 w-full opacity-0"
      />
      <div ref={track} className="absolute inset-0 flex items-center gap-1" aria-hidden>
        {lines.map(({ length }, i) => (
          <span
            key={i}
            className={cn(
              "h-1.25 min-w-0 overflow-hidden rounded-full bg-white/20 transition-[height,opacity] duration-200",
              over === i ? "h-2.25 bg-white/40" : over !== undefined && "opacity-40",
            )}
            style={{ flex: `${length} 1 0` }}
          >
            <span
              className={cn(
                "block h-full transition-[width,background-color] duration-300 ease-linear",
                over === i ? "bg-white" : "bg-glow",
              )}
              style={{ width: ending || i < now ? "100%" : i === now ? `${said * 100}%` : 0 }}
            />
          </span>
        ))}
      </div>
      <Bookmark
        className={cn(
          "pointer-events-none absolute top-1 -translate-x-1/2 [transition:left_300ms_linear,opacity_200ms] peer-focus-visible:ring-3 peer-focus-visible:ring-ring",
          over !== undefined && "opacity-55",
        )}
        style={{ left: mark }}
      />
      {shown && (known || shown.at) && (
        <div
          className="pointer-events-none absolute bottom-full z-10 mb-1 w-max max-w-[min(26rem,86vw)] animate-arrive rounded-xl border border-white/15 bg-ink px-4 py-2.5 text-[0.9375rem] shadow-xl"
          style={{
            left: `clamp(0px, ${place(start(over!) + shown.length / total / 2, over!)}, 100%)`,
            translate: `-${((start(over!) + shown.length / total / 2) * 100).toFixed(1)}% 0`,
          }}
        >
          {known ? (
            <>
              <p className="flex justify-between gap-8 text-[0.875rem]">
                <span className="font-semibold text-glow">{shown.name}</span>
                <span className="text-muted-foreground tabular-nums">{shown.at}</span>
              </p>
              <p lang={shown.lang} className="mt-1 line-clamp-2">
                {shown.text}
              </p>
            </>
          ) : (
            <p className="tabular-nums">{shown.at}</p>
          )}
        </div>
      )}
    </div>
  );
}
