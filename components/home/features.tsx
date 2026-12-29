"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { CheckIcon, LanguagesIcon, PlayIcon, PlusIcon } from "lucide-react";
import { cn } from "cn";
import { EmptyBook, RealBook } from "@/components/books/book-cover";
import { SamplePlayer } from "@/components/player/book-player";
import { Logo, LogoMark } from "@/components/shared/logo";
import { Levels, Night } from "@/components/shared/scene";
import { buttonVariants } from "@/components/ui/button";
import { englishName, heardAtHome, languages, untold, type Language } from "@/lib/languages";

/** True once the element has come close to the screen. */
function useNear<T extends HTMLElement>(rootMargin: string) {
  const box = useRef<T>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        setNear(true);
        observer.disconnect();
      },
      { rootMargin },
    );
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, [rootMargin]);
  return [box, near] as const;
}

/** The real player, playing the free story. It loads just before people reach it. */
export function LivePlayer() {
  const [box, near] = useNear<HTMLDivElement>("700px");
  return (
    <div
      ref={box}
      className="mx-auto h-172 w-full max-w-310 overflow-hidden rounded-3xl text-left shadow-[0_2rem_5rem_#00000073] ring-1 ring-white/12 lg:h-174"
    >
      {near ? (
        <SamplePlayer embedded />
      ) : (
        <Night embedded quiet cover="#9c3a3c">
          {null}
        </Night>
      )}
    </div>
  );
}

/** One sound at a time for the whole grid. */
function useSound() {
  const audio = useRef<HTMLAudioElement>(null);
  const [on, setOn] = useState("");
  const stop = () => {
    audio.current?.pause();
    setOn("");
  };
  const play = (name: string, file: string) => {
    if (on === name) return stop();
    audio.current!.src = file;
    setOn(name);
    audio.current!.play().catch(() => setOn(""));
  };
  return { on, play, element: <audio ref={audio} onEnded={() => setOn("")} /> };
}

const cast = [
  {
    name: "Father Wolf",
    how: "Bold and steady",
    face: "father-wolf",
    line: "Man! A man’s cub. Look at him.",
    clip: 18,
    mark: "#dfe4f6",
  },
  {
    name: "Mother Wolf",
    how: "Warm and fearless",
    face: "mother-wolf",
    line: "Whatever comes, we do not run.",
    clip: 17,
    mark: "#fde0d8",
  },
  {
    name: "Tabaqui",
    how: "Nervous and sly",
    face: "tabaqui",
    line: "I saw it go in, I swear it!",
    clip: 23,
    mark: "#ffedc0",
  },
  {
    name: "Shere Khan",
    how: "Dark and dangerous",
    face: "shere-khan",
    line: "My quarry. Give it to me.",
    clip: 25,
    mark: "#d6ebe4",
  },
];

const asks = [
  { question: "Who is Tabaqui?", answer: "A jackal. He came to the cave to ask Father Wolf for food." },
  { question: "Is the tiger near?", answer: "Yes. Tabaqui says Shere Khan hunts in these hills now." },
  { question: "How does it end?", answer: untold.en },
];

type CellProps = {
  title: string;
  children: string;
  art: ReactNode;
  className: string;
  /** A soft light in the corner of the cell. */
  tint: string;
  order: number;
  id?: string;
};

/** One field of the grid. The fields come in one after another when the grid is reached. */
function Cell({ title, children, art, className, tint, order, id }: CellProps) {
  return (
    <div id={id} className={cn("group/cell relative isolate scroll-mt-8 overflow-hidden bg-white", className)}>
      <span
        className="absolute inset-0 -z-1 opacity-55 transition-opacity duration-500 group-hover/cell:opacity-100"
        style={{ background: `radial-gradient(34rem 20rem at 85% -10%, ${tint}, transparent)` }}
        aria-hidden
      />
      <div
        className="flex h-full flex-col gap-6 p-6 in-data-[near=false]:opacity-0 in-data-[near=true]:animate-[reveal_0.7s_var(--ease-glide)_backwards] lg:p-7.5"
        style={{ animationDelay: `${order * 90}ms` }}
      >
        <div className="flex min-h-68 grow flex-col justify-center">{art}</div>
        <div>
          <h3 className="text-[1.0625rem] font-semibold">{title}</h3>
          <p className="mt-1.5 text-[0.9375rem] leading-normal text-muted-foreground">{children}</p>
        </div>
      </div>
    </div>
  );
}

export function Features() {
  const [grid, near] = useNear<HTMLDivElement>("0px 0px -18% 0px");
  const sound = useSound();
  const [language, setLanguage] = useState<Language>("hi");
  const [shown, setShown] = useState(true);
  return (
    <div
      ref={grid}
      data-near={near}
      className="mt-6 grid gap-px overflow-hidden rounded-3xl border bg-border shadow-[0_1.5rem_4rem_-1.5rem_#1b224426] lg:mt-10 lg:grid-cols-12"
    >
      {sound.element}
      <Cell
        order={0}
        tint="#e9ecfb"
        className="lg:col-span-7"
        title="Every line finds its speaker"
        art={
          <ul className="-mx-3 -my-1">
            {cast.map(({ name, how, face, line, clip, mark }, i) => {
              const on = sound.on === name;
              return (
                <li key={name} className="border-b border-border/80 py-1 last:border-0">
                  <button
                    type="button"
                    aria-pressed={on}
                    aria-label={`${on ? "Stop" : "Hear"} ${name}: ${line}`}
                    onClick={() => sound.play(name, `/audio/the-jungle-book/${clip}.mp3`)}
                    className={cn(
                      "group/row flex w-full items-center gap-4 rounded-xl px-3 py-2.5 text-left transition-colors duration-200 max-lg:flex-row-reverse",
                      on ? "bg-white/90 shadow-[0_0.25rem_1.25rem_#1b22441c]" : "hover:bg-white/80",
                    )}
                  >
                    <span className="min-w-0 grow font-story text-[1.0625rem] leading-snug lg:text-[1.2188rem]">
                      <span className="mb-1 block font-sans text-[0.875rem] font-semibold lg:hidden">{name}</span>
                      {/* The marker goes over each line as the grid comes in. */}
                      <span
                        className="rounded-md box-decoration-clone bg-no-repeat px-2 py-1 transition-[background-size] duration-800 ease-glide"
                        style={{
                          backgroundImage: `linear-gradient(${mark},${mark})`,
                          backgroundSize: near ? "100% 100%" : "0% 100%",
                          transitionDelay: `${350 + i * 170}ms`,
                        }}
                      >
                        “{line}”
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-3 lg:w-49">
                      <span className="relative size-12 shrink-0 overflow-hidden rounded-xl">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={`/art/face-${face}.svg`}
                          alt=""
                          className={cn(
                            "size-full transition-transform duration-300 ease-glide group-hover/row:scale-110",
                            on && "scale-110",
                          )}
                        />
                        <span
                          className={cn(
                            "absolute inset-0 grid place-items-center bg-ink/60 text-white transition-opacity duration-200 group-hover/row:opacity-100 group-focus-visible/row:opacity-100",
                            !on && "opacity-0",
                          )}
                        >
                          {on ? <Levels /> : <PlayIcon className="ml-0.5 size-4.5 fill-current" />}
                        </span>
                      </span>
                      <span className="text-[0.8125rem] text-muted-foreground max-lg:hidden">
                        <span className="block text-[0.9063rem] font-semibold text-foreground">{name}</span>
                        {how}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        }
      >
        A voice is chosen for each person from their age, mood and place in the story. Press one to hear it.
      </Cell>

      <Cell
        order={1}
        tint="#ffe6de"
        className="lg:col-span-5"
        title="Pause and ask, without spoilers"
        art={<AskDemo />}
      >
        Ask by voice or text. The answer knows only what you’ve heard so far.
      </Cell>

      <Cell
        order={2}
        id="languages"
        tint="#fff1cf"
        className="lg:col-span-4"
        title="Eleven languages"
        art={
          <div
            role="group"
            aria-label="Hear a line in"
            className="-mx-3 h-68 overflow-y-auto [mask-image:linear-gradient(black_82%,transparent)] [scrollbar-width:none]"
          >
            {languages.map(({ code, name, english }) => {
              const on = sound.on === code;
              const picked = code === language;
              return (
                <button
                  key={code}
                  type="button"
                  aria-pressed={picked}
                  onClick={() => {
                    setLanguage(code);
                    setShown(true);
                    sound.play(code, `/audio/languages/${code}.mp3`);
                  }}
                  className={cn(
                    "group/row flex h-11.5 w-full items-center justify-between rounded-xl border border-transparent px-3 text-left transition-colors",
                    picked ? "border-border bg-white shadow-[0_0.125rem_0.625rem_#1b224414]" : "hover:bg-white/80",
                  )}
                >
                  <span lang={code} className="text-[1.0313rem] font-medium">
                    {name}
                  </span>
                  <span className="grid text-right text-[0.8125rem] text-muted-foreground *:col-start-1 *:row-start-1">
                    {picked ? (
                      <span className="grid h-5 place-items-center justify-self-end text-foreground">
                        {on ? <Levels /> : <CheckIcon className="size-4" />}
                      </span>
                    ) : (
                      <>
                        <span className="transition-opacity group-hover/row:opacity-0">
                          {code === "en" ? "Original" : english}
                        </span>
                        <PlayIcon className="size-4 self-center justify-self-end fill-current text-foreground opacity-0 transition-opacity group-hover/row:opacity-100" />
                      </>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        }
      >
        Switch between English and ten Indian languages. Press one to hear it.
      </Cell>

      <Cell
        order={3}
        tint="#e2f1ec"
        className="lg:col-span-4"
        title="Tap a line to understand it"
        art={
          <button
            type="button"
            aria-expanded={shown}
            onClick={() => setShown(!shown)}
            className="group/line rounded-2xl text-center outline-offset-8"
          >
            <span className="font-story text-[1.4375rem] leading-snug decoration-[#7fb3a2] decoration-2 underline-offset-6 group-hover/line:underline">
              “{heardAtHome.en}”
            </span>
            <span
              className={cn("block transition duration-400 ease-glide", !shown && "translate-y-3 scale-95 opacity-0")}
            >
              <span className="mt-5 block rounded-2xl border bg-white p-4.5 text-left shadow-[0_0.75rem_2rem_#1b22441f]">
                <span
                  key={language}
                  lang={language}
                  className="block min-h-14 animate-arrive text-[1.1875rem] leading-normal font-medium"
                >
                  {heardAtHome[language]}
                </span>
                <span className="mt-3 flex items-center justify-between text-[0.8125rem] text-muted-foreground">
                  <span className="flex items-center gap-1.5">
                    <LanguagesIcon className="size-3.75" /> {englishName(language)}
                  </span>
                  Story paused
                </span>
              </span>
            </span>
          </button>
        }
      >
        Read it in your language. The story waits for you.
      </Cell>

      <Cell
        order={4}
        tint="#e9ecfb"
        className="lg:col-span-4"
        title="Old paper books too"
        art={<ScanDemo near={near} />}
      >
        Take photos of the pages. Voiceshelf reads the words, then performs them.
      </Cell>
    </div>
  );
}

/** The question jumps when you ask it, and the answer comes in under the book. */
function AskDemo() {
  const [asked, setAsked] = useState(0);
  const layer = "absolute inset-0 size-full object-contain";
  return (
    <>
      <div className="relative mx-auto h-48 w-full lg:h-54" aria-hidden>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/art/ask-book.svg" alt="" className={layer} />
        <span key={asked} className="absolute inset-0 animate-[hop_0.6s_var(--ease-glide)]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/art/ask-bubble.svg"
            alt=""
            className={cn(layer, "animate-[float_3.6s_ease-in-out_infinite_alternate]")}
          />
        </span>
      </div>
      <div className="mt-4 rounded-2xl border bg-white p-4 shadow-[0_0.75rem_2rem_#1b22441a]" aria-live="polite">
        <p key={asked} className="flex animate-arrive gap-2.5 text-[0.9688rem] leading-normal lg:min-h-11.5">
          <LogoMark className="mt-1.25 h-3.75 w-4.5 shrink-0" />
          {asks[asked].answer}
        </p>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {asks.map(({ question }, i) => (
          <button
            key={question}
            type="button"
            aria-pressed={i === asked}
            onClick={() => setAsked(i)}
            className={cn(
              "h-9.5 rounded-[0.625rem] border px-3 text-[0.8438rem] font-medium transition-colors",
              i === asked ? "border-ink bg-ink text-white" : "bg-white hover:border-[#b9bed0]",
            )}
          >
            {question}
          </button>
        ))}
      </div>
    </>
  );
}

/** A phone goes from page to page and reads. It follows the pointer, and moves by itself without one. */
function ScanDemo({ near }: { near: boolean }) {
  const [held, setHeld] = useState<number>();
  const follow = (event: PointerEvent<HTMLDivElement>) => {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    setHeld(Math.max(0, Math.min(1, (event.clientX - left - width * 0.25) / (width * 0.5))));
  };
  // One page to the left on the drawing.
  const away = held === undefined ? undefined : 1 - held;
  const layer = "absolute inset-0 size-full";
  return (
    <div
      onPointerMove={follow}
      onPointerLeave={() => setHeld(undefined)}
      className="flex h-68 items-center justify-center"
      aria-hidden
    >
      <div className="relative aspect-[486/380] w-full max-w-76">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/art/scan-book.svg" alt="" className={layer} />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/art/scan-phone.svg"
          alt=""
          className={cn(
            layer,
            "transition-transform duration-300 ease-out",
            near && away === undefined && "animate-[scan_5s_ease-in-out_infinite_alternate]",
          )}
          style={away === undefined ? undefined : { transform: `translate(${away * -24}%, ${away * -17.7}%)` }}
        />
      </div>
    </div>
  );
}

/* From the middle outwards. The last ones only show on wide screens. */
const left = [
  { title: "Emma", colour: "#8e3b46", width: 9.5 },
  { title: "Treasure Island", colour: "#b07a26", width: 10.5 },
  { title: "Kim", colour: "#2f6f8f", width: 8.75 },
  { title: "Little Women", colour: "#7a4b8c", width: 10 },
  { title: "Dracula", colour: "#33406f", width: 9.25 },
];
const right = [
  { title: "The Secret Garden", colour: "#2c7a69", width: 10.25 },
  { title: "Gitanjali", colour: "#c26a2e", width: 9 },
  { title: "Peter Pan", colour: "#3f8a8f", width: 9.75 },
  { title: "Heidi", colour: "#a5484f", width: 8.75 },
  { title: "Oliver Twist", colour: "#5c6b3a", width: 10.25 },
];

/** The end of the page: a full shelf with one place left, for the book of the visitor. */
export function Closing() {
  const [box, near] = useNear<HTMLDivElement>("0px 0px -20% 0px");
  const side = (books: typeof left, by: -1 | 1) => (
    <span
      className={cn(
        "flex w-0 items-end gap-2.5 transition-transform duration-500 ease-glide lg:gap-4.5",
        by < 0
          ? "flex-row-reverse group-hover/shelf:-translate-x-2.5 lg:group-hover/shelf:-translate-x-4"
          : "group-hover/shelf:translate-x-2.5 lg:group-hover/shelf:translate-x-4",
      )}
    >
      {books.map(({ title, colour, width }, i) => (
        <span
          key={title}
          className="shrink-0 in-data-[near=false]:opacity-0 in-data-[near=true]:animate-shelve"
          style={{ width: `calc(${width} * var(--book))`, animationDelay: `${150 + i * 90}ms` }}
        >
          <RealBook title={title} colour={colour} className="w-full" />
        </span>
      ))}
    </span>
  );
  return (
    <section ref={box} data-near={near} className="text-white">
      <Night embedded quiet cover="#36457f" className="[--ground:15rem] lg:[--ground:13rem]">
        <div className="px-5 pt-18 text-center lg:pt-28">
          <h2 className="font-heading text-[2.125rem] leading-[1.08] font-semibold tracking-[-0.028em] text-balance lg:text-[3.5rem]">
            Which book is waiting
            <br />
            on your shelf?
          </h2>
          <p className="mx-auto mt-3.5 max-w-76 text-[1.0313rem] leading-normal text-white/80 lg:mt-5 lg:max-w-none lg:text-[1.1875rem]">
            Give it a cast, and hear the first scene come alive.
          </p>
        </div>

        <Link
          href="/add"
          aria-label="Add your book"
          className="group/shelf relative mt-12 block [--book:0.72rem] outline-none lg:mt-16 lg:[--book:1rem]"
        >
          <span className="absolute bottom-0 left-1/2 h-[150%] w-[min(46rem,120%)] -translate-x-1/2 bg-[radial-gradient(closest-side,#aebcff52,transparent)] transition-opacity duration-500 group-hover/shelf:opacity-60" />
          <span className="relative flex items-end justify-center gap-4.5 lg:gap-8">
            {side(left, -1)}
            <span className="block shrink-0 transition-transform duration-500 ease-glide group-hover/shelf:-translate-y-4 group-focus-visible/shelf:-translate-y-4">
              <span className="block animate-[float_3.2s_ease-in-out_infinite_alternate]">
                <EmptyBook title="Your book here" className="w-[calc(11.5*var(--book))]" />
              </span>
            </span>
            {side(right, 1)}
          </span>
          <span className="relative mt-0.5 block h-2.5 bg-linear-to-b from-glow to-[color-mix(in_srgb,var(--glow)_60%,black)] shadow-[0_1rem_2rem_#00000080] lg:h-3.5" />
        </Link>

        <div className="mt-11 flex justify-center gap-2.5 px-5 max-sm:flex-col lg:mt-14">
          <Link href="/add" className={buttonVariants({ variant: "light", size: "bar" })}>
            <PlusIcon /> Add your book
          </Link>
          <a href="#listen" className={buttonVariants({ variant: "dark", size: "bar" })}>
            <PlayIcon /> Hear a story
          </a>
        </div>
        <footer className="mx-auto mt-14 flex h-20 max-w-360 items-center justify-between px-5 text-[0.875rem] text-white/75 lg:mt-20 lg:px-30">
          <Logo className="text-white" />
          <div className="flex gap-6.5">
            <span>AI voices by Sarvam</span>
            <a
              href="https://github.com/Shivraj-K09/Voiceshelf"
              target="_blank"
              rel="noreferrer"
              className="underline-offset-4 hover:underline max-sm:hidden"
            >
              GitHub
            </a>
            <a href="#top" className="underline-offset-4 hover:underline max-sm:hidden">
              Back to top
            </a>
          </div>
        </footer>
      </Night>
    </section>
  );
}
