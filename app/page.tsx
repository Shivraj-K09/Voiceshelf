import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowUpIcon, PlayIcon, PlusIcon } from "lucide-react";
import { cn } from "cn";
import { Spine } from "@/components/book-cover";
import { Character } from "@/components/character";
import { LanguageDemo } from "@/components/language-demo";
import { Logo } from "@/components/logo";
import { SiteHeader } from "@/components/site-header";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { buttonVariants } from "@/components/ui/button";

type Book = { title?: string; color: string; size: [number, number]; className?: string };

const heading = "font-heading leading-[1.03] font-extrabold tracking-[-0.01em]";
const onlyWide = "max-md:hidden";

/* Books run from the outer edge towards the middle. The first few only show on very wide screens. */
const heroLeft: Book[] = [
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
  { title: "Treasure Island", color: "#ffda55", size: [66, 345], className: "md:mr-[2.2em] md:ml-[1em] md:origin-bottom-left md:-rotate-8" },
];
const heroRight: Book[] = [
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
const endLeft: Book[] = [
  { title: "Candide", color: "#ffb5a1", size: [63, 288] },
  { title: "Faust", color: "#1e4d3b", size: [63, 214] },
  { title: "Emma", color: "#ffda55", size: [63, 165] },
  { color: "#c9b6f7", size: [63, 248] },
  { title: "Heidi", color: "#234bcc", size: [63, 331] },
  { title: "Kim", color: "#ffb5a1", size: [63, 229] },
  { title: "Hamlet", color: "#1e4d3b", size: [63, 312] },
  { title: "Jane Eyre", color: "#c1d9ff", size: [63, 210] },
  { color: "#ffda55", size: [63, 293] },
  { title: "Walden", color: "#c9b6f7", size: [63, 191] },
  { title: "Dracula", color: "#234bcc", size: [63, 274] },
  { title: "Gitanjali", color: "#ffb5a1", size: [63, 172] },
];
const endRight: Book[] = [
  { title: "Persuasion", color: "#1e4d3b", size: [63, 255] },
  { title: "Ulysses", color: "#c1d9ff", size: [63, 338] },
  { color: "#ffda55", size: [63, 236] },
  { title: "Oliver Twist", color: "#c9b6f7", size: [63, 319] },
  { title: "Candide", color: "#234bcc", size: [63, 217] },
  { title: "Faust", color: "#ffb5a1", size: [63, 300] },
  { title: "Moby-Dick", color: "#1e4d3b", size: [63, 198] },
  { color: "#c1d9ff", size: [63, 281] },
  { title: "Siddhartha", color: "#ffda55", size: [63, 179] },
  { title: "The Odyssey", color: "#c9b6f7", size: [63, 262] },
  { title: "Kim", color: "#234bcc", size: [63, 324] },
  { color: "#ffb5a1", size: [63, 226] },
];

const questions = [
  {
    question: "Do I need an API key?",
    answer:
      "The sample plays without a key. For your own books, use a Sarvam API key. Sarvam charges your account for the audio you generate.",
  },
  { question: "Which files can I add?", answer: "PDF, EPUB, DOCX and TXT. Scanned pages work too." },
  { question: "Is my key saved?", answer: "No. Your key stays in this tab and is gone when you close it." },
  { question: "Are the voices real people?", answer: "No. Every voice is AI, made with Sarvam." },
];

function Eyebrow({ number, children, className }: { number: string; children: ReactNode; className?: string }) {
  return (
    <p className={cn("mb-12 hidden text-lg font-extrabold tracking-[0.1em] text-cobalt uppercase lg:block", className)}>
      {number}
      <span className="mx-5" aria-hidden>
        /
      </span>
      {children}
    </p>
  );
}

function Spines({ books, className }: { books: Book[]; className?: string }) {
  return (
    <div className={cn("flex min-w-0 items-end", className)}>
      {books.map((book, index) => (
        <Spine key={index} {...book} />
      ))}
    </div>
  );
}

/** A sleeping character with two letters floating above it. */
function Sleeper({ children, snore }: { children: ReactNode; snore: string }) {
  return (
    <div className="relative shrink-0">
      <span
        aria-hidden
        className={cn(
          "absolute bottom-full mb-[0.15em] flex items-end font-hand text-[3em] leading-none motion-safe:animate-doze",
          snore,
        )}
      >
        <span className="rotate-9 text-[0.78em]">z</span>
        <span className="mb-[0.45em] -rotate-12">Z</span>
      </span>
      {children}
    </div>
  );
}

function SpeechBubble({ children, className, tail }: { children: ReactNode; className?: string; tail: string }) {
  return (
    <p className={cn("relative w-fit rounded-4xl text-center font-bold lg:text-[1.75rem] lg:leading-[1.3]", className)}>
      {children}
      <svg viewBox="0 0 47 29" className={cn("absolute top-full left-12 -mt-px w-9 lg:w-12", tail)} aria-hidden>
        <path d="M0 0h47L12 27z" fill="currentColor" />
      </svg>
    </p>
  );
}

function Hero() {
  return (
    <section className="overflow-x-clip text-center">
      <h1 className={cn("mt-14 text-[3.3125rem] md:text-7xl lg:mt-23 lg:text-[8.25rem]", heading)}>
        Press play on{" "}
        <span className="relative inline-block whitespace-nowrap">
          any book.
          <svg viewBox="0 0 545 28" className="absolute top-full left-0 w-full overflow-visible" aria-hidden>
            <path
              d="M3 21q218-27 531-9m-386 12q148-14 330-4"
              fill="none"
              stroke="var(--color-poppy)"
              strokeWidth={7}
              strokeLinecap="round"
            />
          </svg>
        </span>
      </h1>
      <p className="mx-auto mt-13 max-w-85 text-lg leading-[1.3] font-medium md:max-w-160 md:text-2xl lg:mt-20.5 lg:max-w-200 lg:text-[1.875rem] lg:leading-11">
        Give every character a voice. Listen in your language, and pause to ask questions without spoilers.
      </p>

      <div className="relative z-10 mx-auto mt-11 flex w-fit flex-col items-center gap-6 lg:mt-14.5">
        <Link
          href="/listen/the-last-train"
          className={buttonVariants({
            size: "pill",
            className:
              "bg-poppy px-7 shadow-[0_5px_0_var(--foreground)] hover:translate-y-0.5 hover:bg-poppy hover:shadow-[0_3px_0_var(--foreground)] lg:h-19.5 lg:w-71.5 lg:text-[1.4375rem]",
          })}
        >
          <PlayIcon className="mr-1 size-6" />
          Hear a sample
        </Link>
        <Link href="/add" className={buttonVariants({ variant: "ink", size: "pill-sm", className: "h-13 md:hidden" })}>
          <PlusIcon />
          Add your book
        </Link>
        <span aria-hidden className="absolute bottom-0 left-full ml-3 hidden w-60 text-left md:block">
          <span className="ml-9 block w-fit -rotate-6 font-hand text-4xl leading-none">Wake them up!</span>
          <svg viewBox="0 0 118 48" className="mt-3 w-29.5">
            <path
              d="M111 14q-58 55-105-6m0 0l3 25m-3-25l26 1"
              fill="none"
              stroke="currentColor"
              strokeWidth={3}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
      </div>

      <div className="mt-13 grid grid-cols-[1fr_auto_1fr] items-end border-b-8 border-foreground text-[0.544rem] md:-mt-8 md:text-[0.8rem] lg:-mt-10 lg:border-b-16 lg:text-base">
        <div className="flex min-w-0 items-end justify-end">
          <Spines books={heroLeft} className="justify-end" />
          <Sleeper snore="left-[36%]">
            <Character kind="spectacles" color="#1e4d3b" mood="asleep" className="h-[24.725em]" />
          </Sleeper>
          <Spine title="Walden" color="#c9b6f7" size={[53, 286]} />
          <Spine color="#1b1b22" size={[57, 245]} className={onlyWide} />
        </div>
        <div className="flex flex-col items-center font-story leading-none font-bold tracking-tight">
          <Character kind="ribbon" color="#f4502a" mood="talking" className="-mb-[4.6em] h-[19.4em] max-md:-mb-[3.6em] max-md:h-[18.6em]" />
          <span className="relative grid h-[3.5em] w-full place-items-center rounded-[0.5em] bg-cobalt px-[1.2em] text-white md:w-[18.25em]">
            <span className="text-[1.3em] max-md:text-[1.15em]">The Last Train</span>
          </span>
          <span className="grid h-[3.5em] w-full place-items-center rounded-[0.5em] bg-sun md:w-[18.25em]">
            <span className="text-[1.3em] max-md:text-[1.15em]">Gitanjali</span>
          </span>
        </div>
        <div className="flex min-w-0 items-end">
          <Spine title="Dracula" color="#ffb5a1" size={[54, 282]} className={onlyWide} />
          <Sleeper snore="left-[36%] md:left-[80%]">
            <Character kind="moustache" color="#2f56d9" mood="asleep" className="h-[21.94em]" />
          </Sleeper>
          <Spines books={heroRight} />
        </div>
      </div>
      <p className="py-5 text-[0.8125rem] font-bold uppercase lg:py-6.5 lg:text-base">
        <span className="max-md:hidden">
          The Last Train <span className="mx-3">•</span>{" "}
        </span>
        29-second sample <span className="mx-1.5 md:mx-3">•</span> No key needed
      </p>
    </section>
  );
}

function MeetTheCast() {
  const quote = "w-fit rounded-md px-1.5 py-0.5 font-semibold";
  return (
    <section
      id="how-it-works"
      className="mx-auto grid max-w-416 scroll-mt-8 items-center gap-14 px-5.5 pt-24 pb-22 text-center lg:grid-cols-2 lg:px-8 lg:pt-26 lg:pb-27 lg:text-left"
    >
      <div>
        <Eyebrow number="01">Meet the cast</Eyebrow>
        <h2 className={cn("text-[2.875rem] md:text-6xl lg:text-[6.125rem]", heading)}>
          One book.
          <br />A whole cast.
        </h2>
        <p className="mx-auto mt-8 max-w-92 text-[1.0625rem] leading-[1.3] font-medium md:max-w-140 md:text-xl lg:mx-0 lg:mt-13 lg:max-w-170 lg:text-[1.6875rem]">
          Add a PDF or ebook. Voiceshelf follows the dialogue and gives each character a distinct AI voice. New
          characters join as you meet them in the story.
        </p>
      </div>

      <div className="mx-auto w-full max-w-192.5 text-[0.62rem] md:text-base">
        <div className="mx-[1.8em] flex flex-col rounded-t-3xl border-2 border-b-0 border-foreground bg-card px-[2.9em] pt-[4em] shadow-[1.2rem_1rem_0_#f2ebd9] max-md:mx-2.25 max-md:px-6 max-md:pt-7 max-md:shadow-none">
          <h3 className="text-center font-story text-2xl font-bold tracking-tight lg:text-[2.625rem]">The Last Train</h3>
          <div className="mt-5 font-story text-[1.0625rem] font-medium lg:mt-14 lg:text-[1.4375rem] lg:leading-[1.3]">
            <p className="max-md:hidden">
              Nora reached the station a little after midnight. <br className="max-lg:hidden" />
              Her father was sitting alone on the bench.
            </p>
            <div className="relative mt-8 flex flex-col items-center gap-5 md:items-start lg:mt-10 lg:gap-6">
              <p className={cn(quote, "bg-sky")}>“You should be asleep.”</p>
              <p className={cn(quote, "bg-[#ffd3c4] max-md:hidden")}>“You told me the last train had already gone.”</p>
              <span aria-hidden className="absolute -top-14 -right-4 hidden text-cobalt lg:block">
                <span className="ml-24 block w-fit rotate-8 font-hand text-4xl leading-none tracking-normal">Mr Hale</span>
                <svg viewBox="0 0 210 74" className="w-52.5">
                  <path
                    d="M197 4q-30 65-191 52m0 0l21-15m-21 15l21 15"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={3}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </span>
            </div>
          </div>
          <div className="mt-8 flex items-end justify-center gap-[2.2em] md:mt-14">
            <Character kind="spectacles" color="#1e4d3b" className="h-[14.5em]" />
            <Character kind="moustache" color="#2f56d9" className="h-[13.16em]" />
            <Character kind="ribbon" color="#f4502a" mood="talking" className="h-[11.14em]" />
          </div>
        </div>
        <div className="h-1.75 rounded-full bg-foreground lg:h-2.5" />
      </div>
    </section>
  );
}

function PauseAndAsk() {
  return (
    <section id="ask" className="scroll-mt-8 bg-butter">
      <svg viewBox="0 0 1920 80" preserveAspectRatio="none" className="hidden h-20 w-full bg-background text-butter md:block" aria-hidden>
        <path d="M0 67q398-99 914-28t1006-19v62H0z" fill="currentColor" />
      </svg>
      <div className="grid text-center max-lg:pt-14 lg:grid-cols-[970fr_950fr] lg:text-left">
        <div className="relative flex items-end justify-center gap-[12em] border-b-6 border-foreground pt-36 text-[0.35rem] max-lg:order-2 max-lg:mt-4 md:pt-44 md:text-[0.7rem] lg:border-b-9 lg:pt-48.5 lg:text-base">
          <SpeechBubble
            tail="text-card"
            className="absolute! top-6 left-[max(1.3rem,calc(50%-20rem))] bg-card px-6 py-4 text-base lg:top-7.5 lg:left-31 lg:px-12 lg:py-7"
          >
            He’s Nora’s father.
            <span className="max-md:hidden">
              {" "}
              They’re <br />
              waiting at the station.
            </span>
          </SpeechBubble>
          <SpeechBubble
            tail="text-foreground"
            className="absolute! top-24 right-[max(0.8rem,calc(50%-20rem))] bg-foreground px-5 py-3 text-[0.9375rem] text-background lg:top-57.5 lg:right-12.5 lg:px-18 lg:py-6.5"
          >
            Who is Mr Hale?
          </SpeechBubble>
          <Character kind="spectacles" color="#1e4d3b" className="h-[24.7em]" />
          <Character kind="plain" color="#ffc84a" className="h-[14.25em]" />
        </div>
        <div className="px-5.5 lg:pt-10 lg:pl-17">
          <Eyebrow number="02" className="text-leaf">
            Pause and ask
          </Eyebrow>
          <h2 className={cn("text-[2.8125rem] md:text-6xl lg:text-[5.9375rem]", heading)}>Lost the plot?</h2>
          <p className="mx-auto mt-7 max-w-88 text-lg leading-[1.3] font-medium md:max-w-140 md:text-xl lg:mx-0 lg:mt-14 lg:max-w-160 lg:text-[1.6875rem]">
            Pause and ask the narrator. Answers use only what you’ve heard so far. When you’re ready, replay the line
            you paused.
          </p>
          <p className="mt-14 ml-6 hidden w-fit -rotate-4 font-hand text-[2.6875rem] tracking-normal lg:block">
            No spoilers. Promise.
          </p>
        </div>
      </div>
    </section>
  );
}

function GoodToKnow() {
  return (
    <section id="faq" className="mx-auto max-w-[106rem] scroll-mt-8 px-5.5 lg:px-8">
      <div className="grid gap-9 lg:grid-cols-[44.6rem_1fr] lg:gap-0 lg:border-t-2 lg:pt-23.5">
        <h2 className={cn("text-center text-4xl md:text-5xl lg:text-left lg:text-[4.8125rem]", heading)}>Good to know</h2>
        <Accordion defaultValue={[questions[0].question]} className="max-lg:border-t">
          {questions.map(({ question, answer }) => (
            <AccordionItem key={question} value={question} className="border-b border-[#c9c5ba]">
              <AccordionTrigger className="items-center py-4.25 text-[1.0625rem] font-bold lg:py-6 lg:text-[1.75rem] **:data-[slot=accordion-trigger-icon]:size-5 **:data-[slot=accordion-trigger-icon]:text-foreground lg:**:data-[slot=accordion-trigger-icon]:size-7">
                {question}
              </AccordionTrigger>
              <AccordionContent className="pb-5 text-base leading-[1.3] text-muted-foreground lg:pb-7 lg:text-[1.4375rem]">
                {answer}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </div>
    </section>
  );
}

function YourBookGoesHere() {
  return (
    <section className="overflow-x-clip pt-20 lg:pt-40">
      <h2 className={cn("text-center text-[2rem] md:text-6xl lg:text-[5.5625rem]", heading)}>Your book goes here.</h2>
      <div className="mt-8 grid grid-cols-[1fr_auto_1fr] items-end gap-[0.6em] border-b-6 border-foreground text-[0.558rem] md:mt-12 md:text-[0.75rem] lg:mt-23 lg:border-b-12 lg:text-base">
        <div className="flex min-w-0 items-end justify-end gap-[1em]">
          <Spines books={endLeft} className="justify-end max-md:hidden" />
          <Character kind="ribbon" color="#f4502a" mood="talking" className="h-[16.7em]" />
        </div>
        <div className="grid h-[12.9em] w-[23em] place-items-center rounded-2xl border-[0.1875rem] border-dashed border-foreground bg-[#fff6dd] md:h-[11.75em] md:w-[19.75em] md:rounded-[1.25rem]">
          <Link href="/add" className={buttonVariants({ variant: "ink", size: "pill-sm", className: "lg:h-17.75" })}>
            <PlusIcon />
            Add your book
          </Link>
        </div>
        <div className="flex min-w-0 items-end">
          <Character kind="spectacles" color="#1e4d3b" className="h-[23.65em]" />
          <Spines books={endRight} className="max-md:hidden" />
        </div>
      </div>
    </section>
  );
}

export default function HomePage() {
  return (
    <>
      <SiteHeader />
      <main>
        <Hero />
        <MeetTheCast />
        <PauseAndAsk />
        <LanguageDemo eyebrow={<Eyebrow number="03">Switch languages</Eyebrow>}>
          <div className="mt-8 flex w-full max-w-68 items-end justify-center border-b-6 border-foreground text-[0.36rem] md:max-w-183 md:text-[0.8rem] lg:mt-6 lg:border-b-12 lg:text-base">
            <Spine title="Emma" color="#234bcc" size={[83, 258]} className={onlyWide} />
            <Spine color="#ffda55" size={[59, 189]} className={onlyWide} />
            <Character kind="ribbon" color="#f4502a" mood="talking" className="h-[24.5em]" />
            <Spine title="Heidi" color="#c9b6f7" size={[69, 254]} className={onlyWide} />
            <Spine title="Walden" color="#1e4d3b" size={[84, 315]} className={onlyWide} />
          </div>
        </LanguageDemo>
        <GoodToKnow />
        <YourBookGoesHere />
      </main>
      <footer className="mx-auto grid max-w-448 grid-cols-[1fr_auto_1fr] items-center px-5.5 py-5 text-muted-foreground lg:px-8 lg:py-10">
        <Logo className="justify-self-start text-foreground max-md:invisible lg:text-[1.5rem]" />
        <p className="text-[0.8125rem] lg:text-[1.0625rem]">AI voices by Sarvam</p>
        <a
          href="#top"
          className="flex items-center gap-1.5 justify-self-end text-[1.1875rem] font-bold text-foreground underline-offset-4 hover:underline max-md:hidden"
        >
          Back to top <ArrowUpIcon className="size-4.5" />
        </a>
      </footer>
    </>
  );
}
