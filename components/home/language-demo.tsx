"use client";

import { useEffect, useState, type ReactNode } from "react";
import { cn } from "cn";
import { SlidingPill, pillOption } from "@/components/shared/screen";
import { languages, type Language } from "@/lib/languages";

const ORIGINAL = "You told me the last train had already gone.";

const demo: Record<Language, { place: string; line: string }> = {
  en: { place: "in English.", line: ORIGINAL },
  hi: { place: "in Hindi.", line: "आपने तो कहा था कि आख़िरी ट्रेन जा चुकी है।" },
  te: { place: "in Telugu.", line: "ఆఖరి రైలు వెళ్ళిపోయిందని చెప్పావు కదా." },
};

/** Home page section where Nora repeats one line in the chosen language. */
export function LanguageDemo({ eyebrow, children }: { eyebrow: ReactNode; children: ReactNode }) {
  const [language, setLanguage] = useState<Language>("hi");
  const { place, line } = demo[language];
  const chosen = languages.findIndex(({ code }) => code === language);

  // Nora moves her mouth for as long as the line would take.
  const [speaking, setSpeaking] = useState(false);
  useEffect(() => {
    if (!speaking) return;
    const timer = setTimeout(() => setSpeaking(false), 2200);
    return () => clearTimeout(timer);
  }, [speaking, language]);

  return (
    <section
      id="languages"
      className="mx-auto grid max-w-416 scroll-mt-8 gap-10 px-5.5 pt-24 pb-18 text-center lg:grid-cols-2 lg:gap-8 lg:px-8 lg:pt-38 lg:pb-38 lg:text-left"
    >
      <div className="lg:pt-23">
        {eyebrow}
        <h2 className="font-heading text-[2.75rem] leading-[1.03] font-extrabold tracking-[-0.01em] md:text-6xl lg:text-[5.875rem]">
          Let Nora say it <br />
          <span key={place} className="inline-block animate-arrive">
            {place}
          </span>
        </h2>
        <p className="mt-14 hidden text-[1.6875rem] leading-[1.3] font-medium lg:block">
          Switch between English, Hindi and Telugu.
          <br />
          Follow the original line while you listen.
        </p>
        <div
          role="group"
          aria-label="Language"
          className="relative isolate mx-auto mt-10 grid w-fit grid-cols-3 gap-1.75 lg:mx-0 lg:mt-16"
        >
          <SlidingPill index={chosen} gap="0.4375rem" />
          {languages.map(({ code, name }) => (
            <button
              key={code}
              type="button"
              lang={code}
              aria-pressed={code === language}
              onClick={() => {
                setLanguage(code);
                setSpeaking(true);
              }}
              className={cn(
                pillOption,
                "h-12.25 w-27.5 text-[1.0625rem] font-bold before:bg-[#eae6db] lg:h-15.5 lg:w-40.75 lg:text-[1.375rem]",
                code === language ? "text-background" : "hover:before:bg-[#dfdacd]",
              )}
            >
              {name}
            </button>
          ))}
        </div>
      </div>

      <div className="group/voice flex flex-col items-center" data-speaking={speaking} aria-live="polite">
        <p
          key={language}
          lang={language}
          className="relative w-full origin-bottom animate-pop text-lg font-bold lg:rounded-4xl lg:bg-[#ffdcd1] lg:px-6 lg:py-9 lg:text-center lg:text-4xl lg:leading-tight"
        >
          {line}
          <svg
            viewBox="0 0 47 29"
            className="absolute top-full left-12 -mt-px hidden w-12 text-[#ffdcd1] lg:block"
            aria-hidden
          >
            <path d="M0 0h47L12 27z" fill="currentColor" />
          </svg>
        </p>
        <p className="mt-3 text-[0.9375rem] text-muted-foreground lg:mt-14 lg:font-story lg:text-[1.5625rem]">
          {language === "en" ? "The original line" : `“${ORIGINAL}”`}
        </p>
        {children}
      </div>
    </section>
  );
}
