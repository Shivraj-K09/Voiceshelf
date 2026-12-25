import type { CSSProperties } from "react";
import { AudioLinesIcon, CornerDownRightIcon } from "lucide-react";
import { cn } from "cn";
import { Character, drawings } from "@/components/character";
import { cast, type CastId, type Language, type Line, type Scene } from "@/lib/story";

function translate(line: Line, language: Language) {
  return language === "en" ? undefined : line.translations?.[language];
}

function SpeakerName({ line, className }: { line: Line; className?: string }) {
  const { name, ink } = cast[line.speaker];
  const Icon = line.interrupted ? CornerDownRightIcon : AudioLinesIcon;
  return (
    <p
      className={cn("flex items-center gap-2 font-extrabold", className)}
      style={{ color: line.interrupted ? "var(--muted-foreground)" : ink }}
    >
      <Icon className="size-[1.05em]" aria-hidden />
      {line.speaker === "stranger" ? "The stranger" : name}
    </p>
  );
}

/** The words being spoken now. Two lines are stacked, each with its own name. */
export function SpokenLines({ lines, language }: { lines: Line[]; language: Language }) {
  if (lines.length > 1) {
    return (
      <div className="stagger w-full max-w-263.5 divide-y text-left">
        {lines.map((line) => {
          const translated = translate(line, language);
          return (
            <div key={line.speaker} className="py-4 first:pt-0 lg:py-5.5">
              <SpeakerName line={line} className="text-base lg:text-[1.375rem]" />
              <p
                lang={translated ? language : undefined}
                className={cn(
                  "mt-2 font-story text-[1.3125rem] font-medium md:text-3xl lg:mt-2.5 lg:text-[2.4375rem]",
                  "leading-[1.29]",
                  line.interrupted && "text-muted-foreground",
                )}
              >
                {translated ?? line.text}
              </p>
              {translated && <p className="text-[0.9375rem] text-muted-foreground lg:text-[1.4375rem]">{line.text}</p>}
            </div>
          );
        })}
      </div>
    );
  }

  const [line] = lines;
  const translated = translate(line, language);
  return (
    <div className="stagger flex w-full max-w-376 flex-col items-center text-center">
      <SpeakerName line={line} className="text-lg lg:text-[1.5625rem]" />
      <p
        lang={translated ? language : undefined}
        className={cn(
          "mt-6 font-story text-[1.5625rem] font-medium text-balance md:text-4xl lg:mt-8",
          translated ? "lg:text-[2.6rem]" : "lg:text-[3.0625rem]",
          "leading-[1.29]",
        )}
      >
        {translated ?? line.text}
      </p>
      {translated && (
        <p className="mt-4 font-story text-[1.0625rem] leading-[1.29] text-balance text-muted-foreground lg:mt-8 lg:text-[1.6875rem]">
          {line.text}
        </p>
      )}
    </div>
  );
}

function SpeakingMark({ color }: { color: string }) {
  return (
    <svg
      viewBox="-2 0 46 32"
      className="mb-[0.1em] w-[0.17em] transition-opacity duration-300 group-data-[speaking=false]/voice:opacity-0 group-data-[speaking=true]/voice:animate-burst"
      aria-hidden>
      <path d="M7 26L1 12M21 18V2M35 26l6-14" fill="none" stroke={color} strokeWidth={5} strokeLinecap="round" />
    </svg>
  );
}

/**
 * The shelf with everyone in the scene. Places never change while people talk: only the speaker grows.
 * One em is the height of the person speaking.
 */
export function Stage({ scene, speaking }: { scene: Scene; speaking: boolean }) {
  const { onStage, lines } = scene;
  const voices = new Set<CastId>(lines.filter((line) => !line.interrupted).map((line) => line.speaker));
  const crowd = onStage.length > 6;
  const alone = onStage.length === 1 && onStage[0] === "narrator";
  const perRow = crowd ? 10 : onStage.length;
  const rows = crowd ? [onStage.slice(0, perRow), onStage.slice(perRow)] : [onStage];

  return (
    <div
      className={cn(
        "flex w-full flex-col items-center",
        crowd ? "gap-3 text-[4.1875rem] md:text-[7rem] lg:gap-7 lg:text-[12.5rem]" : "text-[8.5625rem] md:text-[13rem] lg:text-[15.375rem]",
        alone && "text-[11.5rem] md:text-[17rem] lg:text-[20.6875rem]",
      )}
    >
      {rows.map((row) => (
        <ul
          key={row[0]}
          aria-label="On stage"
          className={cn("relative grid w-full", crowd ? "max-w-430 grid-cols-5 gap-y-3 lg:grid-cols-[repeat(var(--count),1fr)]" : "grid-cols-[repeat(var(--count),1fr)]")}
          style={
            {
              "--count": row.length,
              maxWidth: crowd ? undefined : `${(alone ? 35 : onStage.length === 2 ? 27.7 : onStage.length > 4 ? 15.6 : 17.6) * row.length}rem`,
            } as CSSProperties
          }
        >
          {row.map((id, index) => {
            const { name, kind, color, ink, tint } = cast[id];
            const talking = voices.has(id);
            const height = talking || alone ? 1 : drawings[kind].idle * (crowd ? 1.05 : 1);
            return (
              <li
                key={id}
                data-speaking={talking && speaking}
                className={cn("group/spot group/voice relative flex flex-col items-center justify-end", crowd && talking && "rounded-xl pt-2 lg:rounded-4xl lg:pt-3")}
                style={crowd && talking ? { backgroundColor: tint } : undefined}
              >
                {talking && !alone && !crowd && <SpeakingMark color={ink} />}
                <span
                  className="block transition-[height] duration-500 ease-spring [clip-path:inset(-2rem_-2rem_0)]"
                  style={{ height: `${height}em` }}
                >
                  <span className="block h-full animate-shelve" style={{ animationDelay: `${index * 60}ms` }}>
                    <Character kind={kind} color={color} mood={talking ? "talking" : "idle"} className="h-full" />
                  </span>
                </span>
                <span className="relative z-10 -mx-px h-1.75 w-[calc(100%+2px)] bg-foreground group-first/spot:rounded-l-full group-last/spot:rounded-r-full lg:h-2.75" />
                {alone ? (
                  <span className="sr-only">{name}</span>
                ) : (
                  <span
                    className={cn(
                      "my-1 max-w-full truncate rounded-full px-2 py-1 transition-colors duration-300 lg:my-1.5 lg:px-7 lg:py-1.5",
                      crowd ? "text-[0.8125rem] lg:px-2 lg:text-lg" : "text-[0.8125rem] md:text-lg lg:text-xl",
                      talking ? "font-extrabold" : "font-semibold text-muted-foreground",
                    )}
                    style={talking ? { color: ink, backgroundColor: crowd ? undefined : tint } : undefined}
                  >
                    {name}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      ))}
    </div>
  );
}
