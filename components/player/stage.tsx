"use client";

import { useState, type CSSProperties } from "react";
import { AnimatePresence, LazyMotion, domAnimation, useReducedMotion } from "motion/react";
import * as m from "motion/react-m";
import { AudioLinesIcon, CornerDownRightIcon } from "lucide-react";
import { cn } from "cn";
import { Character, drawings } from "@/components/shared/character";
import { cast, type CastId, type Line, type Scene } from "@/lib/demo/demo-books";
import { type Language } from "@/lib/languages";

function translate(line: Line, language: Language) {
  return line.spoken ?? (language === "en" ? undefined : line.translations?.[language]);
}

function SpeakerName({ line, className, members }: { members: typeof cast; line: Line; className?: string }) {
  const { name, ink, role } = members[line.speaker];
  const Icon = line.interrupted ? CornerDownRightIcon : AudioLinesIcon;
  return (
    <p
      className={cn("flex flex-wrap items-center gap-x-2 font-extrabold", className)}
      style={{ color: line.interrupted ? "var(--muted-foreground)" : ink }}
    >
      <span className="flex items-center gap-2">
        <Icon className="size-[1.05em] shrink-0" aria-hidden />
        {members === cast && line.speaker === "stranger" ? "The stranger" : name}
      </span>
      {/* Who they are, in people's own books: "Tara's grandfather". */}
      {members !== cast && role && <span className="text-[0.8em] font-medium text-muted-foreground">{role}</span>}
    </p>
  );
}

/** The words being spoken now. Two lines are stacked, each with its own name. */
export function SpokenLines({
  lines,
  language,
  members = cast,
  onTap,
}: {
  members?: typeof cast;
  lines: Line[];
  language: Language;
  /** A shortcut for the button under the words, which also works with a keyboard. */
  onTap?: () => void;
}) {
  const tappable = onTap && "cursor-pointer";
  if (lines.length > 1) {
    return (
      <div className="stagger w-full max-w-263.5 divide-y text-left">
        {lines.map((line) => {
          const translated = translate(line, language);
          return (
            <div key={line.speaker} className="py-4 first:pt-0 lg:py-5.5">
              <SpeakerName members={members} line={line} className="text-base lg:text-[1.375rem]" />
              <p
                onClick={onTap}
                lang={translated ? language : undefined}
                className={cn(
                  tappable,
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
      <SpeakerName members={members} line={line} className="justify-center text-lg lg:text-[1.5625rem]" />
      <p
        onClick={onTap}
        lang={translated ? language : undefined}
        className={cn(
          tappable,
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
      aria-hidden
    >
      <path d="M7 26L1 12M21 18V2M35 26l6-14" fill="none" stroke={color} strokeWidth={5} strokeLinecap="round" />
    </svg>
  );
}

/** Shared by the names and the shelf above them, so the shelf stays at one height. */
const nameHeight = "h-9 md:h-11 lg:h-13.5";
const boardOffset = "bottom-9 md:bottom-11 lg:bottom-13.5";
/** `--cast` fades the names when everyone leaves, `--name` when one person comes or goes. */
const nameOpacity = { opacity: "calc(var(--cast, 1) * var(--name, 1))" };

/**
 * The shelf with everyone in the scene, played like a stage. Places never change while people talk: only the speaker grows.
 * When someone enters, the others step aside. When the scene changes, everyone leaves before the next person comes on.
 * One em is the height of the person speaking.
 */
export function Stage({ scene, speaking, members = cast }: { members?: typeof cast; scene: Scene; speaking: boolean }) {
  const still = useReducedMotion();
  const { onStage, lines } = scene;
  const voices = new Set<CastId>(lines.filter((line) => !line.interrupted).map((line) => line.speaker));
  const crowd = onStage.length > 6;
  const alone = onStage.length === 1 && onStage[0] === "narrator";
  const perRow = crowd ? 10 : onStage.length;
  const rows = crowd ? [onStage.slice(0, perRow), onStage.slice(perRow)] : [onStage];

  const room = alone ? 35 : onStage.length === 2 ? 27.7 : onStage.length > 4 ? 15.6 : 17.6;
  // The shelf grows as someone comes on, but waits for people to leave before it shrinks.
  const width = room * onStage.length;
  const [shelf, setShelf] = useState({ width, shrinking: false });
  if (shelf.width !== width) setShelf({ width, shrinking: width < shelf.width });
  const move = { duration: still ? 0 : 0.6, ease: [0.22, 1, 0.36, 1] as const };
  const sink = { duration: still ? 0 : 0.4, ease: "easeIn" as const };
  const offStage = { flexGrow: 0, maxWidth: "0rem", "--name": 0 };

  return (
    <LazyMotion features={domAnimation} strict>
      <div className="relative w-full">
        {!crowd && (
          <m.span
            aria-hidden
            className={cn("absolute inset-x-0 mx-auto h-1.75 rounded-full bg-foreground lg:h-2.75", boardOffset)}
            initial={false}
            animate={{ maxWidth: `${width}rem` }}
            transition={{ ...move, delay: shelf.shrinking && !still ? 0.3 : 0 }}
          />
        )}
        <AnimatePresence mode="wait" initial={false}>
          <m.div
            key={alone ? "narrator" : "cast"}
            initial={{ "--sink": "0%", "--cast": 1 }}
            animate={{ "--sink": "0%", "--cast": 1 }}
            exit={{ "--sink": "105%", "--cast": 0 }}
            transition={sink}
            className={cn(
              "flex w-full flex-col items-center",
              crowd
                ? "gap-3 text-[4.1875rem] md:text-[7rem] lg:gap-7 lg:text-[12.5rem]"
                : "text-[8.5625rem] md:text-[13rem] lg:text-[15.375rem]",
              alone && "text-[11.5rem] md:text-[17rem] lg:text-[20.6875rem]",
            )}
          >
            {rows.map((row, rowIndex) => (
              <ul
                key={rowIndex}
                aria-label="On stage"
                className={cn(
                  "relative w-full",
                  crowd
                    ? "grid max-w-430 grid-cols-5 gap-y-3 lg:grid-cols-[repeat(var(--count),1fr)]"
                    : "flex justify-center",
                )}
                style={{ "--count": row.length } as CSSProperties}
              >
                <AnimatePresence initial={false}>
                  {row.map((id, index) => {
                    const { name, kind, color, ink, tint } = members[id];
                    const talking = voices.has(id);
                    const height =
                      talking || alone ? (drawings[kind].talk ?? 1) : drawings[kind].idle * (crowd ? 1.05 : 1);
                    return (
                      <m.li
                        key={id}
                        initial={crowd ? false : offStage}
                        animate={
                          crowd
                            ? { flexGrow: 0, maxWidth: "100%", "--name": 1 }
                            : { flexGrow: 1, maxWidth: `${room}rem`, "--name": 1 }
                        }
                        exit={
                          crowd
                            ? undefined
                            : { ...offStage, transition: { ...move, delay: still ? 0 : 0.25, "--name": sink } }
                        }
                        transition={move}
                        data-speaking={talking && speaking}
                        className={cn(
                          "group/spot group/voice relative flex min-w-0 basis-0 flex-col items-center justify-end",
                          crowd && "rounded-xl pt-2 lg:rounded-4xl lg:pt-3",
                        )}
                        style={crowd && talking ? { backgroundColor: tint } : undefined}
                      >
                        {/* Reserve the same space when the narrator takes over. */}
                        <span
                          className={cn(
                            "flex w-full shrink-0 flex-col items-center justify-end",
                            crowd || alone ? "h-[1em]" : "h-[1.23em]",
                          )}
                        >
                          {talking && !alone && !crowd && (
                            <span className="flex justify-center" style={nameOpacity}>
                              <SpeakingMark color={ink} />
                            </span>
                          )}
                          <span
                            className="block transition-[height] duration-500 ease-spring [clip-path:inset(-2rem_-2rem_0)]"
                            style={{ height: `${height}em` }}
                          >
                            <span className="block h-full" style={{ translate: "0 var(--sink, 0%)" }}>
                              <m.span
                                className="block h-full motion-safe:animate-shelve"
                                style={{ animationDelay: `${120 + index * 60}ms` }}
                                exit={{ y: "105%", transition: sink }}
                              >
                                <Character
                                  kind={kind}
                                  color={color}
                                  mood={talking ? "talking" : "idle"}
                                  className="h-full"
                                />
                              </m.span>
                            </span>
                          </span>
                        </span>
                        <span
                          className={cn(
                            "relative z-10 -mx-px h-1.75 w-[calc(100%+2px)] shrink-0 lg:h-2.75",
                            crowd && "bg-foreground group-first/spot:rounded-l-full group-last/spot:rounded-r-full",
                          )}
                        />
                        <span
                          className={cn("flex max-w-full shrink-0 items-center", !crowd && nameHeight)}
                          style={nameOpacity}
                        >
                          {alone ? (
                            <span className="sr-only">{name}</span>
                          ) : (
                            <span
                              className={cn(
                                "max-w-full truncate rounded-full px-2 py-1 transition-colors duration-300 lg:px-7 lg:py-1.5",
                                crowd
                                  ? "my-1 text-[0.8125rem] lg:my-1.5 lg:px-2 lg:text-lg"
                                  : "text-[0.8125rem] md:text-lg lg:text-xl",
                                talking ? "font-extrabold" : "font-semibold text-muted-foreground",
                              )}
                              style={talking ? { color: ink, backgroundColor: crowd ? undefined : tint } : undefined}
                            >
                              {name}
                            </span>
                          )}
                        </span>
                      </m.li>
                    );
                  })}
                </AnimatePresence>
              </ul>
            ))}
          </m.div>
        </AnimatePresence>
      </div>
    </LazyMotion>
  );
}
