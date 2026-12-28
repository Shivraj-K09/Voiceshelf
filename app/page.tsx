import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowUpIcon, PlusIcon } from "lucide-react";
import { Spine, Spines, type Book } from "@/components/books/book-cover";
import { Character } from "@/components/shared/character";
import { Hero } from "@/components/home/hero";
import { LanguageDemo } from "@/components/home/language-demo";
import { Logo } from "@/components/shared/logo";
import { FollowingEyes, Reveal } from "@/components/home/page-motion";
import { SiteHeader } from "@/components/home/site-header";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { buttonVariants } from "@/components/ui/button";
import { cn, displayHeading } from "@/lib/utils";

const onlyWide = "max-md:hidden";

/* Books run from the outer edge towards the middle. The first two only show on very wide screens. */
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
  {
    question: "Which files can I add?",
    answer:
      "PDF, EPUB, DOCX and TXT. Scanned PDFs and photos of the pages work too. Sarvam reads the words on them first, for about ₹0.50 a page.",
  },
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

function MeetTheCast() {
  // The highlight sweeps across each quote like a marker pen.
  const quote =
    "w-fit rounded-md bg-no-repeat bg-[length:100%_100%] px-1.5 py-0.5 font-semibold transition-[background-size] duration-700 ease-glide waiting:bg-[length:0%_100%]";
  const rise = "transition-[translate] duration-700 ease-spring waiting:translate-y-[105%]";
  return (
    <Reveal
      id="how-it-works"
      className="mx-auto grid max-w-416 scroll-mt-8 items-center gap-14 px-5.5 pt-24 pb-22 text-center lg:grid-cols-2 lg:px-8 lg:pt-26 lg:pb-27 lg:text-left"
    >
      <div>
        <Eyebrow number="01">Meet the cast</Eyebrow>
        <h2 className={cn("text-[2.875rem] md:text-6xl lg:text-[6.125rem]", displayHeading)}>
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
          <h3 className="text-center font-story text-2xl font-bold tracking-tight lg:text-[2.625rem]">
            The Last Train
          </h3>
          <div className="mt-5 font-story text-[1.0625rem] font-medium lg:mt-14 lg:text-[1.4375rem] lg:leading-[1.3]">
            <p className="max-md:hidden">
              Nora reached the station a little after midnight. <br className="max-lg:hidden" />
              Her father was sitting alone on the bench.
            </p>
            <div className="relative mt-8 flex flex-col items-center gap-5 md:items-start lg:mt-10 lg:gap-6">
              <p className={cn(quote, "bg-[linear-gradient(var(--color-sky),var(--color-sky))] delay-200")}>
                “You should be asleep.”
              </p>
              <p className={cn(quote, "bg-[linear-gradient(#ffd3c4,#ffd3c4)] delay-700 max-md:hidden")}>
                “You told me the last train had already gone.”
              </p>
              <span aria-hidden className="absolute -top-14 -right-4 hidden text-cobalt lg:block">
                <span className="ml-24 block w-fit rotate-8 font-hand text-4xl leading-none tracking-normal transition delay-1000 duration-500 waiting:opacity-0">
                  Mr Hale
                </span>
                <svg viewBox="0 0 210 74" className="w-52.5">
                  <path
                    d="M197 4q-30 65-191 52m0 0l21-15m-21 15l21 15"
                    pathLength={1}
                    className="transition-[stroke-dashoffset] delay-1100 duration-700 [stroke-dasharray:1] waiting:[stroke-dashoffset:1]"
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
          <div className="mt-8 flex items-end justify-center gap-[2.2em] [clip-path:inset(-2rem_-2rem_0)] md:mt-14">
            <Character kind="spectacles" color="#1e4d3b" className={cn("h-[14.5em]", rise)} />
            <Character kind="moustache" color="#2f56d9" className={cn("h-[13.16em] delay-300", rise)} />
            <Character kind="ribbon" color="#f4502a" mood="talking" className={cn("h-[11.14em] delay-800", rise)} />
          </div>
        </div>
        <div className="h-1.75 rounded-full bg-foreground lg:h-2.5" />
      </div>
    </Reveal>
  );
}

function PauseAndAsk() {
  const speak = "origin-bottom-left transition duration-500 ease-spring waiting:scale-50 waiting:opacity-0";
  return (
    <Reveal id="ask" className="scroll-mt-8 bg-butter">
      <svg
        viewBox="0 0 1920 80"
        preserveAspectRatio="none"
        className="hidden h-20 w-full bg-background text-butter md:block"
        aria-hidden
      >
        <path d="M0 67q398-99 914-28t1006-19v62H0z" fill="currentColor" />
      </svg>
      <div className="grid text-center max-lg:pt-14 lg:grid-cols-[970fr_950fr] lg:text-left">
        <div className="relative flex items-end justify-center gap-[12em] border-b-6 border-foreground pt-36 text-[0.35rem] max-lg:order-2 max-lg:mt-4 md:pt-44 md:text-[0.7rem] lg:border-b-9 lg:pt-48.5 lg:text-base">
          <SpeechBubble
            tail="text-card"
            className={cn(
              speak,
              "delay-1100 absolute! top-6 left-[max(1.3rem,calc(50%-20rem))] bg-card px-6 py-4 text-base lg:top-7.5 lg:left-31 lg:px-12 lg:py-7",
            )}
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
            className={cn(
              speak,
              "delay-200 absolute! top-24 right-[max(0.8rem,calc(50%-20rem))] bg-foreground px-5 py-3 text-[0.9375rem] text-background lg:top-57.5 lg:right-12.5 lg:px-18 lg:py-6.5",
            )}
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
          <h2 className={cn("text-[2.8125rem] md:text-6xl lg:text-[5.9375rem]", displayHeading)}>Lost the plot?</h2>
          <p className="mx-auto mt-7 max-w-88 text-lg leading-[1.3] font-medium md:max-w-140 md:text-xl lg:mx-0 lg:mt-14 lg:max-w-160 lg:text-[1.6875rem]">
            Pause and ask the narrator. Answers use only what you’ve heard so far. When you’re ready, replay the line
            you paused.
          </p>
          <p className="mt-14 ml-6 hidden w-fit -rotate-4 font-hand transition delay-1500 duration-500 waiting:-translate-x-4 waiting:opacity-0 text-[2.6875rem] tracking-normal lg:block">
            No spoilers. Promise.
          </p>
        </div>
      </div>
    </Reveal>
  );
}

function GoodToKnow() {
  return (
    <section id="faq" className="mx-auto max-w-[106rem] scroll-mt-8 px-5.5 lg:px-8">
      <div className="grid gap-9 lg:grid-cols-[44.6rem_1fr] lg:gap-0 lg:border-t-2 lg:pt-23.5">
        <h2 className={cn("text-center text-4xl md:text-5xl lg:text-left lg:text-[4.8125rem]", displayHeading)}>
          Good to know
        </h2>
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
    <Reveal className="overflow-x-clip pt-20 lg:pt-40">
      <h2 className={cn("text-center text-[2rem] md:text-6xl lg:text-[5.5625rem]", displayHeading)}>
        Your book goes here.
      </h2>
      <div className="mt-8 grid grid-cols-[1fr_auto_1fr] items-end gap-[0.6em] border-b-6 border-foreground text-[0.558rem] md:mt-12 md:text-[0.75rem] lg:mt-23 lg:border-b-12 lg:text-base">
        <div className="flex min-w-0 items-end justify-end gap-[1em]">
          <Spines books={endLeft} className="justify-end max-md:hidden" />
          <Character kind="ribbon" color="#f4502a" mood="talking" className="h-[16.7em]" />
        </div>
        <div className="grid h-[12.9em] w-[23em] place-items-center rounded-2xl border-[0.1875rem] border-dashed border-foreground bg-[#fff6dd] transition duration-500 ease-spring hover:bg-sun/60 waiting:scale-90 md:h-[11.75em] md:w-[19.75em] md:rounded-[1.25rem]">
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
    </Reveal>
  );
}

export default function HomePage() {
  return (
    <>
      <FollowingEyes />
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
