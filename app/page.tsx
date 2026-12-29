import Link from "next/link";
import {
  AudioLinesIcon,
  FileTextIcon,
  HardDriveIcon,
  KeyRoundIcon,
  LanguagesIcon,
  PlayIcon,
  PlusIcon,
  ShieldCheckIcon,
} from "lucide-react";
import { EmptyBook } from "@/components/books/book-cover";
import { Features, LivePlayer } from "@/components/home/features";
import { SiteHeader } from "@/components/home/site-header";
import { Logo } from "@/components/shared/logo";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const heading = "font-heading font-semibold tracking-[-0.028em] text-balance leading-[1.08]";
const section = "mx-auto w-full max-w-360 scroll-mt-6 px-5 lg:px-30";
const sectionTitle = cn("text-[1.75rem] lg:text-[2.5rem]", heading);

const questions = [
  {
    icon: KeyRoundIcon,
    tint: "#e4e8fb",
    ink: "#4457b8",
    question: "Do I need an API key?",
    answer:
      "The free story plays without one. Your own books use a Sarvam API key, and Sarvam charges your account for the audio.",
  },
  {
    icon: ShieldCheckIcon,
    tint: "#fde3dc",
    ink: "#c5432b",
    question: "Is my key safe?",
    answer: "It stays in the tab you’re using. We don’t save it, and it’s gone when you close the tab.",
  },
  {
    icon: FileTextIcon,
    tint: "#fff0c9",
    ink: "#94690a",
    question: "Which files can I add?",
    answer: "PDF, EPUB, DOCX and TXT. Scanned PDFs and photos of the pages work too, for about ₹0.50 a page.",
  },
  {
    icon: HardDriveIcon,
    tint: "#fff0c9",
    ink: "#94690a",
    question: "Where are my books kept?",
    answer: "On your own device, with the place you stopped. Come back and carry on from there.",
  },
  {
    icon: LanguagesIcon,
    tint: "#e4e8fb",
    ink: "#4457b8",
    question: "Which languages work?",
    answer: "English, Hindi, Telugu, Tamil, Kannada, Malayalam, Bengali, Marathi, Gujarati, Punjabi and Odia.",
  },
  {
    icon: AudioLinesIcon,
    tint: "#fde3dc",
    ink: "#c5432b",
    question: "Are the voices real people?",
    answer: "No. Every voice is AI, made with Sarvam.",
  },
];

function Hero() {
  return (
    <section className="relative overflow-hidden bg-[linear-gradient(#8fa6ee,#bdbdf2_38%,#e4c5e2_60%)] text-center lg:aspect-[1440/940] lg:bg-[url(/art/town.svg)] lg:bg-cover">
      <div className="relative z-1 flex flex-col items-center px-5 pt-22.5 text-[#1b2244] lg:pt-39">
        <h1 className={cn("text-[2.375rem] lg:text-[4rem]", heading)}>
          Every book has a cast.
          <br />
          Hear yours.
        </h1>
        <p className="mt-3.5 max-w-155 text-[1.0313rem] leading-normal text-balance lg:mt-5 lg:text-[1.1875rem]">
          Add any book. Voiceshelf finds the characters, gives each one a voice, and plays every page like a scene.
        </p>
        <div className="mt-6 flex w-full justify-center gap-2.5 max-sm:flex-col">
          <Link href="/add" className={buttonVariants({ variant: "dark", size: "bar" })}>
            <PlusIcon /> Add your book
          </Link>
          <a href="#listen" className={buttonVariants({ variant: "light", size: "bar" })}>
            <PlayIcon /> Hear a story
          </a>
        </div>
      </div>
      <div
        className="-mt-2 aspect-[390/340] bg-[url(/art/town.svg)] bg-size-[232%] bg-position-[44%_100%] [mask-image:linear-gradient(transparent,black_24%)] lg:hidden"
        aria-hidden
      />
    </section>
  );
}

function Listen() {
  return (
    <section
      id="listen"
      className="overflow-hidden bg-[url(/art/stars.svg),linear-gradient(#303a74,#232b5c_45%,#141937)] bg-cover px-4 pt-12 pb-16 text-center text-white lg:px-15 lg:pt-16 lg:pb-26"
    >
      <h2 className={sectionTitle}>Press play and follow along</h2>
      <p className="mx-auto mt-2.5 mb-7 max-w-80 text-[1.0313rem] leading-normal text-white/80 lg:mb-11 lg:max-w-none lg:text-[1.0625rem]">
        This is the real player. Listen, read each line as you hear it, and stop to ask.
      </p>
      <LivePlayer />
    </section>
  );
}

function HowItWorks() {
  return (
    <section id="how-it-works" className={cn(section, "pt-16 lg:pt-28")}>
      <div className="flex items-end justify-between gap-10">
        <h2 className={sectionTitle}>
          From a printed page
          <br />
          to a room full of voices
        </h2>
        <p className="max-w-98 text-[1.0313rem] leading-normal text-muted-foreground max-lg:hidden">
          You add the book. Voiceshelf works out who is speaking, how they sound, and when to pause.
        </p>
      </div>
      <Features />
    </section>
  );
}

function Stories() {
  const card =
    "group relative isolate flex aspect-[350/290] flex-col justify-end overflow-hidden rounded-3xl p-5.5 text-white outline-offset-4 sm:aspect-[588/400] lg:p-7.5";
  const label = "mt-1 max-w-88 text-[0.9688rem] leading-normal text-white/80";
  const go =
    "grid size-13 shrink-0 place-items-center rounded-full bg-white text-ink shadow-lg transition-transform duration-300 ease-glide group-hover:scale-110 lg:size-15";
  return (
    <section id="stories" className={cn(section, "pt-16 lg:pt-34")}>
      <div className="flex justify-between gap-x-10 gap-y-2 max-lg:flex-col lg:items-end">
        <h2 className={sectionTitle}>Start with a story</h2>
        <p className="text-[1.0313rem] leading-normal text-muted-foreground">
          One is ready to play, with no account and no key. <br className="max-lg:hidden" />
          The next one is yours.
        </p>
      </div>
      <div className="mt-6.5 grid gap-4 lg:mt-10 lg:grid-cols-2 lg:gap-5">
        <Link href="/listen/the-jungle-book" className={card}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/art/wide-jungle.svg"
            alt=""
            loading="lazy"
            className="absolute inset-0 -z-1 size-full object-cover object-[50%_30%] transition-transform duration-900 ease-glide group-hover:scale-105"
          />
          <span className="absolute inset-x-0 bottom-0 -z-1 h-3/5 bg-linear-to-t from-[#1e1030] to-transparent" />
          <span className="absolute top-5.5 left-5.5 rounded-lg bg-black/45 px-2.5 py-1.5 text-[0.8125rem] font-medium tabular-nums lg:top-7 lg:left-7">
            Free, 4:32
          </span>
          <span className="flex items-end justify-between gap-5">
            <span>
              <h3 className="font-heading text-[1.5rem] font-semibold tracking-tight lg:text-[1.75rem]">
                The Jungle Book
              </h3>
              <p className={label}>On a warm night, a wolf family finds a small boy in the forest.</p>
            </span>
            <span className={go}>
              <PlayIcon className="ml-0.5 size-5.5" />
            </span>
          </span>
        </Link>
        <Link href="/add" className={cn(card, "bg-[#36457f]")}>
          <span className="absolute inset-x-0 bottom-0 -z-2 aspect-[1440/440] w-[150%] bg-[url(/art/land.svg)] bg-size-[100%_100%] bg-no-repeat transition-transform duration-900 ease-glide group-hover:-translate-x-[3%]" />
          <span className="absolute inset-x-0 bottom-0 -z-1 h-3/5 bg-linear-to-t from-[#141937] to-transparent" />
          <span className="absolute top-[7%] left-1/2 -z-1 sm:top-[9%] -translate-x-1/2 transition-transform duration-500 ease-glide group-hover:-translate-y-2.5">
            <EmptyBook title="Your book here" className="w-25 sm:w-37 lg:w-40" />
          </span>
          {["PDF", "EPUB", "Word", "Photos"].map((kind, i) => (
            <span
              key={kind}
              className={cn(
                "absolute -z-1 rounded-lg border border-white/20 bg-white/12 px-2.5 py-1.5 text-[0.8125rem] font-medium transition-transform duration-700 ease-glide",
                [
                  "top-[16%] left-[9%] -rotate-6 group-hover:translate-x-3",
                  "top-[36%] left-[15%] rotate-3 group-hover:translate-x-4",
                  "top-[14%] right-[10%] rotate-6 group-hover:-translate-x-3",
                  "top-[35%] right-[14%] -rotate-3 group-hover:-translate-x-4",
                ][i],
              )}
            >
              {kind}
            </span>
          ))}
          <span className="flex items-end justify-between gap-5">
            <span>
              <h3 className="font-heading text-[1.5rem] font-semibold tracking-tight lg:text-[1.75rem]">
                Add your own book
              </h3>
              <p className={label}>The one you never finished is a good choice.</p>
            </span>
            <span className={go}>
              <PlusIcon className="size-6" />
            </span>
          </span>
        </Link>
      </div>
    </section>
  );
}

function Questions() {
  const icon = (Icon: typeof KeyRoundIcon, tint: string, ink: string) => (
    <span
      className="grid size-10 shrink-0 place-items-center rounded-[0.625rem]"
      style={{ background: tint, color: ink }}
    >
      <Icon className="size-4.75" />
    </span>
  );
  return (
    <section id="questions" className={cn(section, "py-16 lg:py-34")}>
      <h2 className={sectionTitle}>Good to know</h2>
      <dl className="mt-10 hidden gap-x-12 gap-y-12 lg:grid lg:grid-cols-3">
        {questions.map(({ icon: Icon, tint, ink, question, answer }) => (
          <div key={question}>
            {icon(Icon, tint, ink)}
            <dt className="mt-4 text-[1.0313rem] font-semibold">{question}</dt>
            <dd className="mt-2 text-[0.9375rem] leading-[1.6] text-muted-foreground">{answer}</dd>
          </div>
        ))}
      </dl>
      <Accordion defaultValue={[questions[0].question]} className="mt-3 lg:hidden">
        {questions.map(({ icon: Icon, tint, ink, question, answer }) => (
          <AccordionItem key={question} value={question}>
            <AccordionTrigger className="items-center gap-3.5 py-3.5 text-[1.0313rem] font-semibold hover:no-underline">
              {icon(Icon, tint, ink)}
              {question}
            </AccordionTrigger>
            <AccordionContent className="pr-8 pb-4 pl-13.5 text-[0.9688rem] leading-normal text-muted-foreground">
              {answer}
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </section>
  );
}

export default function HomePage() {
  return (
    <div className="overflow-x-clip [--logo-a:#4457b8] [--logo-b:#e0452b] [--logo-c:#e2a21c]">
      <SiteHeader />
      <main>
        <Hero />
        <Listen />
        <HowItWorks />
        <Stories />
        <Questions />
        <section className="border-t bg-secondary">
          <div className="mx-auto flex max-w-360 items-center justify-between px-5 lg:px-30">
            <div className="py-11 max-lg:w-full lg:py-29">
              <h2 className={sectionTitle}>
                Which book is waiting
                <br />
                on your shelf?
              </h2>
              <p className="mt-4 text-[1.0625rem] text-muted-foreground max-lg:hidden">
                Add it now and hear the first scene.
              </p>
              <Link
                href="/add"
                className={buttonVariants({ variant: "dark", size: "bar", className: "mt-5 max-lg:w-full lg:mt-6" })}
              >
                <PlusIcon /> Add your book
              </Link>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/art/spot-shelf.svg" alt="" loading="lazy" className="-my-6 h-115 w-auto max-lg:hidden" />
          </div>
        </section>
      </main>
      <footer className="border-t text-[0.875rem] text-muted-foreground">
        <div className="mx-auto flex h-21 max-w-360 items-center justify-between px-5 lg:px-30">
          <Logo className="text-foreground" />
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
        </div>
      </footer>
    </div>
  );
}
