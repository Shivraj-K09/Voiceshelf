"use client";

import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PlayIcon, PlusIcon } from "lucide-react";
import { Spine, Spines, type Book } from "@/components/books/book-cover";
import { Character, type Mood } from "@/components/shared/character";
import { buttonVariants } from "@/components/ui/button";
import { cn, displayHeading } from "@/lib/utils";

const SAMPLE = "/listen/the-last-train";
const onlyWide = "max-md:hidden";

/* Books run from the outer edge towards the middle. The first few only show on very wide screens. */
const leftBooks: Book[] = [
  { title: "Persuasion", color: "#1e4d3b", size: [68, 330], className: onlyWide },
  { color: "#ffda55", size: [46, 268], className: onlyWide },
  { title: "Ulysses", color: "#c1d9ff", size: [66, 296], className: onlyWide },
  { title: "Candide", color: "#f4502a", size: [58, 252], className: onlyWide },
  { title: "Emma", color: "#234bcc", size: [66, 256], className: onlyWide },
  { color: "#ffb5a1", size: [48, 320], className: onlyWide },
  { title: "The Odyssey", color: "#ffda55", size: [75, 303], className: onlyWide },
  { title: "Jane Eyre", color: "#1e4d3b", size: [70, 372], className: onlyWide },
  { color: "#c9b6f7", size: [44, 264], className: onlyWide },
  { title: "Little Women", color: "#c1d9ff", size: [83, 333], className: onlyWide },
  { title: "Kim", color: "#f4502a", size: [51, 282], className: onlyWide },
  {
    title: "Treasure Island",
    color: "#ffda55",
    size: [66, 345],
    className: "md:mr-[2.2em] md:ml-[1em] md:origin-bottom-left md:-rotate-8",
  },
];
const rightBooks: Book[] = [
  { color: "#1e4d3b", size: [49, 278], className: onlyWide },
  { title: "The Time Machine", color: "#ffb5a1", size: [78, 378] },
  { title: "Heidi", color: "#f4502a", size: [65, 256], className: onlyWide },
  { color: "#ffda55", size: [38, 290], className: onlyWide },
  { title: "Frankenstein", color: "#234bcc", size: [82, 336], className: onlyWide },
  { title: "Pinocchio", color: "#c1d9ff", size: [67, 276], className: onlyWide },
  { title: "Hamlet", color: "#1e4d3b", size: [61, 244], className: onlyWide },
  { color: "#c9b6f7", size: [55, 316], className: onlyWide },
  { title: "Oliver Twist", color: "#ffda55", size: [78, 344], className: onlyWide },
  { title: "Faust", color: "#f4502a", size: [56, 262], className: onlyWide },
  { color: "#1b1b22", size: [44, 300], className: onlyWide },
  { title: "Middlemarch", color: "#c1d9ff", size: [70, 352], className: onlyWide },
  { title: "Siddhartha", color: "#ffb5a1", size: [62, 270], className: onlyWide },
];
/**
 * asleep: the resting page. peeking: someone is about to press the button.
 * awake: they pressed it. leaving: only the cast stays while the sample opens.
 */
type Act = "asleep" | "peeking" | "awake" | "leaving";

const actMood: Record<Act, Mood> = { asleep: "asleep", peeking: "peeking", awake: "startled", leaving: "idle" };

type SleeperProps = {
  name: string;
  act: Act;
  /** Where the letters float, and when the book arrives on the shelf. */
  snore: string;
  delay: string;
  children: (mood: Mood) => ReactNode;
};

/** A dozing character. Press it and it wakes up for a few seconds. */
function Sleeper({ name, act, snore, delay, children }: SleeperProps) {
  const [ownMood, setOwnMood] = useState<Mood>();
  const mood = act === "asleep" ? (ownMood ?? "asleep") : actMood[act];

  useEffect(() => {
    if (!ownMood) return;
    const timer = setTimeout(
      () => setOwnMood(ownMood === "startled" ? "idle" : undefined),
      ownMood === "startled" ? 900 : 4500,
    );
    return () => clearTimeout(timer);
  }, [ownMood]);

  return (
    <button
      type="button"
      aria-label={`Wake ${name}`}
      onClick={() => setOwnMood("startled")}
      className={cn("relative block shrink-0 animate-shelve rounded-t-lg outline-offset-4", delay)}
    >
      <span
        aria-hidden
        className={cn(
          "absolute bottom-full mb-[0.15em] flex origin-bottom-left animate-doze items-end font-hand text-[3em] leading-none transition duration-300",
          mood !== "asleep" && "scale-150 opacity-0",
          snore,
        )}
      >
        <span className="rotate-9 text-[0.78em]">z</span>
        <span className="mb-[0.45em] -rotate-12">Z</span>
      </span>
      <span className={cn("block origin-bottom", mood === "startled" && "animate-hop")}>{children(mood)}</span>
    </button>
  );
}

export function Hero() {
  const router = useRouter();
  const [act, setAct] = useState<Act>("asleep");
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const waking = act === "awake" || act === "leaving";

  // Next.js keeps this page in memory after leaving it, so put everyone back to sleep on the way out.
  useLayoutEffect(
    () => () => {
      timers.current.forEach(clearTimeout);
      timers.current = [];
      setAct("asleep");
    },
    [],
  );

  const wakeUp = (event: MouseEvent) => {
    const newTab = event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
    // A second press skips the show.
    if (newTab || waking || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    event.preventDefault();
    setAct("awake");
    timers.current = [setTimeout(() => setAct("leaving"), 950), setTimeout(() => router.push(SAMPLE), 1550)];
  };
  const peek = () => setAct((now) => (now === "asleep" ? "peeking" : now));
  const doze = () => setAct((now) => (now === "peeking" ? "asleep" : now));

  const shelfBook =
    act === "leaving" ? "animate-sink" : act === "awake" ? "origin-bottom animate-hop" : "animate-shelve";
  const step = act === "leaving" ? 16 : 45;
  const fade = cn("transition duration-500 ease-glide", act === "leaving" && "-translate-y-5 opacity-0");

  return (
    <section className="overflow-x-clip text-center">
      <h1 className={cn("mt-9 text-[3.3125rem] md:text-7xl lg:mt-15.5 lg:text-[8.25rem]", displayHeading, fade)}>
        Press play on{" "}
        <span className="relative inline-block whitespace-nowrap">
          any book.
          <svg viewBox="0 0 545 28" className="absolute top-full left-0 w-full overflow-visible" aria-hidden>
            <path
              d="M3 21q218-27 531-9m-386 12q148-14 330-4"
              pathLength={1}
              className="animate-draw [animation-delay:500ms] [stroke-dasharray:1]"
              fill="none"
              stroke="var(--color-poppy)"
              strokeWidth={7}
              strokeLinecap="round"
            />
          </svg>
        </span>
      </h1>
      <p
        className={cn(
          "mx-auto mt-13 max-w-85 text-lg leading-[1.3] font-medium md:max-w-160 md:text-2xl lg:mt-20.5 lg:max-w-200 lg:text-[1.875rem] lg:leading-11",
          fade,
        )}
      >
        Give every character a voice. Listen in your language, and pause to ask questions without spoilers.
      </p>

      <div className={cn("relative z-10 mx-auto mt-11 flex w-fit flex-col items-center gap-6 lg:mt-14.5", fade)}>
        <Link
          href={SAMPLE}
          onClick={wakeUp}
          onPointerEnter={(event) => event.pointerType !== "touch" && peek()}
          onPointerLeave={doze}
          onFocus={peek}
          onBlur={doze}
          className={buttonVariants({
            size: "pill",
            className: cn(
              "bg-poppy px-7 shadow-[0_5px_0_var(--foreground)] hover:translate-y-0.5 hover:bg-poppy hover:shadow-[0_3px_0_var(--foreground)] active:translate-y-1.25! active:shadow-none lg:h-19.5 lg:w-71.5 lg:text-[1.4375rem]",
              waking && "translate-y-1.25! shadow-none!",
            ),
          })}
        >
          <PlayIcon
            className={cn("mr-1 size-6 transition-transform duration-300 ease-spring", act !== "asleep" && "scale-125")}
          />
          Hear a sample
        </Link>
        <Link href="/add" className={buttonVariants({ variant: "ink", size: "pill-sm", className: "h-13 md:hidden" })}>
          <PlusIcon />
          Add your book
        </Link>
        <span
          aria-hidden
          className="absolute bottom-0 left-full ml-3 hidden w-60 animate-arrive text-left [animation-delay:900ms] md:block"
        >
          <span
            key={String(waking)}
            className={cn("ml-9 block w-fit -rotate-6 font-hand text-4xl leading-none", waking && "animate-pop")}
          >
            {waking ? "Good morning!" : "Wake them up!"}
          </span>
          <svg
            viewBox="0 0 118 48"
            className={cn("mt-3 w-29.5 transition-opacity duration-300", waking && "opacity-0")}
          >
            <path
              d="M111 14q-58 55-105-6m0 0l3 25m-3-25l26 1"
              pathLength={1}
              className="animate-draw [animation-delay:1100ms] [stroke-dasharray:1]"
              fill="none"
              stroke="currentColor"
              strokeWidth={3}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
      </div>

      <div className="mt-13 text-[0.544rem] md:-mt-8 md:text-[0.8rem] lg:-mt-10 lg:text-base">
        {/* The clip hides books below the shelf, so they can rise from it and sink into it. */}
        <div className="grid grid-cols-[1fr_auto_1fr] items-end [clip-path:inset(-30rem_-100vw_0)]">
          <div className="flex min-w-0 items-end justify-end">
            <Spines books={leftBooks} middle="right" step={step} bookClassName={shelfBook} className="justify-end" />
            <Sleeper name="the narrator" act={act} snore="left-[36%]" delay="[animation-delay:60ms]">
              {(mood) => <Character kind="spectacles" color="#1e4d3b" mood={mood} className="h-[24.725em]" />}
            </Sleeper>
            <Spine title="Walden" color="#c9b6f7" size={[53, 286]} className={shelfBook} />
            <Spine color="#1b1b22" size={[57, 245]} className={cn(onlyWide, shelfBook)} />
          </div>
          <div className="flex animate-shelve flex-col items-center font-story leading-none font-bold tracking-tight">
            <span
              data-speaking={waking}
              className={cn(
                "group/voice -mb-[4.6em] block origin-bottom max-md:-mb-[3.6em]",
                act === "awake" && "animate-hop",
              )}
            >
              <Character kind="ribbon" color="#f4502a" mood="talking" className="h-[19.4em] max-md:h-[18.6em]" />
            </span>
            <span className="relative grid h-[3.5em] w-full place-items-center rounded-[0.5em] bg-cobalt px-[1.2em] text-white md:w-[18.25em]">
              <span className="text-[1.3em] max-md:text-[1.15em]">The Last Train</span>
            </span>
            <span className="relative grid h-[3.5em] w-full place-items-center rounded-[0.5em] bg-sun md:w-[18.25em]">
              <span className="text-[1.3em] max-md:text-[1.15em]">Gitanjali</span>
            </span>
          </div>
          <div className="flex min-w-0 items-end">
            <Spine title="Dracula" color="#ffb5a1" size={[54, 282]} className={cn(onlyWide, shelfBook)} />
            <Sleeper name="Mr Hale" act={act} snore="left-[36%] md:left-[80%]" delay="[animation-delay:120ms]">
              {(mood) => <Character kind="moustache" color="#2f56d9" mood={mood} className="h-[21.94em]" />}
            </Sleeper>
            <Spines books={rightBooks} step={step} bookClassName={shelfBook} />
          </div>
        </div>
        <div className="h-2 bg-foreground lg:h-4" />
      </div>
      <p className={cn("py-5 text-[0.8125rem] font-bold uppercase lg:py-6.5 lg:text-base", fade)}>
        <span className="max-md:hidden">
          The Last Train <span className="mx-3">•</span>{" "}
        </span>
        28-second sample <span className="mx-1.5 md:mx-3">•</span> No key needed
      </p>
    </section>
  );
}
