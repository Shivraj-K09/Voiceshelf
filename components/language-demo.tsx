"use client";

import { useState, type ReactNode } from "react";
import { cn } from "cn";
import { languages, type Language } from "@/lib/story";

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

  return (
    <section id="languages" className="mx-auto grid max-w-416 scroll-mt-8 gap-10 px-5.5 pt-24 pb-18 text-center lg:grid-cols-2 lg:gap-8 lg:px-8 lg:pt-38 lg:pb-38 lg:text-left">
      <div className="lg:pt-23">
        {eyebrow}
        <h2 className="font-heading text-[2.75rem] leading-[1.03] font-extrabold tracking-[-0.01em] md:text-6xl lg:text-[5.875rem]">
          Let Nora say it <br />
          {place}
        </h2>
        <p className="mt-14 hidden text-[1.6875rem] leading-[1.3] font-medium lg:block">
          Switch between English, Hindi and Telugu.
          <br />
          Follow the original line while you listen.
        </p>
        <div role="group" aria-label="Language" className="mt-10 flex justify-center gap-1.75 lg:mt-16 lg:justify-start">
          {languages.map(({ code, name }) => (
            <button
              key={code}
              type="button"
              lang={code}
              aria-pressed={code === language}
              onClick={() => setLanguage(code)}
              className={cn(
                "h-12.25 w-27.5 rounded-full text-[1.0625rem] font-bold transition-colors lg:h-15.5 lg:w-40.75 lg:text-[1.375rem]",
                code === language ? "bg-foreground text-background" : "bg-[#eae6db] hover:bg-[#dfdacd]",
              )}
            >
              {name}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col items-center" aria-live="polite">
        <p
          lang={language}
          className="relative w-full text-lg font-bold lg:rounded-4xl lg:bg-[#ffdcd1] lg:px-6 lg:py-9 lg:text-center lg:text-4xl lg:leading-tight"
        >
          {line}
          <svg viewBox="0 0 47 29" className="absolute top-full left-12 -mt-px hidden w-12 text-[#ffdcd1] lg:block" aria-hidden>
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
