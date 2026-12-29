"use client";

import { createContext, useContext, useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { cn } from "cn";

const cloth = ["#2c7a69", "#8e3b46", "#4b5ba6", "#b07a26", "#7a4b8c", "#2f6f8f", "#a9553a", "#5c6b3a"];

/** A book without a cover always gets the same cloth. */
export function clothFor(title: string) {
  let sum = 0;
  for (const letter of title) sum = (sum * 31 + letter.codePointAt(0)!) % 9973;
  return cloth[sum % cloth.length];
}

/** The colour people would name if you asked them about this cover. Strong colours count for more than grey ones. */
function colourOf(picture: HTMLImageElement) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 24;
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  context.drawImage(picture, 0, 0, 24, 24);
  const { data } = context.getImageData(0, 0, 24, 24);
  const sum = [0, 0, 0];
  let weight = 0;
  for (let i = 0; i < data.length; i += 4) {
    const strength = Math.max(data[i], data[i + 1], data[i + 2]) - Math.min(data[i], data[i + 1], data[i + 2]) + 4;
    for (let c = 0; c < 3; c++) sum[c] += data[i + c] * strength;
    weight += strength;
  }
  return `rgb(${sum.map((value) => Math.round(value / weight)).join(" ")})`;
}

/** The colour of a book. It starts with the cloth, and follows the picture once that has loaded. */
export function useCoverColour({ title, image, colour }: { title: string; image?: string; colour?: string }) {
  const [found, setFound] = useState<{ image: string; colour: string }>();
  useEffect(() => {
    if (!image || colour) return;
    const picture = new Image();
    picture.onload = () => {
      // A damaged picture keeps the cloth colour.
      try {
        setFound({ image, colour: colourOf(picture) });
      } catch {}
    };
    picture.src = image;
    return () => {
      picture.onload = null;
    };
  }, [image, colour]);
  return colour ?? (found && found.image === image ? found.colour : clothFor(title));
}

const Cover = createContext("#36457f");

/** Windows open outside the page, so they ask for the colour here. */
export const useNight = () => ({ "--cover": useContext(Cover) }) as CSSProperties;

type NightProps = {
  /** The colour of the open book. */
  cover?: string;
  /** Leave the reader under the tree out, where words or books need the room. Phones never have room for it. */
  quiet?: boolean;
  /** The story is over, and the sun comes up. */
  dawn?: boolean;
  /** Inside another page, it fills its box and nothing in it leaves that box. */
  embedded?: boolean;
  /** Set `--ground` here: how high the dark ground reaches. */
  className?: string;
  children: ReactNode;
};

/** Hills at night behind every page of the app. */
export function Night({ cover = "#36457f", quiet, dawn = false, embedded, className, children }: NightProps) {
  return (
    <Cover value={cover}>
      <div
        className={cn(
          "night relative isolate bg-(--tint) transition-colors duration-700 [--ground:9.125rem]",
          embedded ? "embedded h-full contain-[layout_paint]" : "min-h-dvh",
          className,
        )}
        style={{ "--cover": cover } as CSSProperties}
      >
        <div className="pointer-events-none fixed inset-0 -z-10 flex flex-col justify-end overflow-hidden" aria-hidden>
          <div
            className={cn(
              "absolute inset-0 bg-[linear-gradient(var(--tint),#5d61a3_20%,#b583ac_38%,#f2a58f_49%,#ffd09a_58%,#8a6c8e_68%,var(--tint)_78%)] transition-opacity duration-2500",
              !dawn && "opacity-0",
            )}
          />
          <div
            className={cn(
              "relative -ml-82 h-110 w-360 shrink-0 bg-[url(/art/land.svg)] bg-size-[100%_100%] bg-no-repeat sm:h-auto",
              quiet ? "sm:-ml-[4%] sm:aspect-[2100/528] sm:w-[146%]" : "sm:ml-0 sm:aspect-[1440/440] sm:w-[113%]",
            )}
          />
          <div className="relative -mt-px h-(--ground) shrink-0 bg-(--deep) transition-colors duration-700" />
        </div>
        {children}
      </div>
    </Cover>
  );
}

/** Three bars that move while somebody speaks. */
export function Levels({ moving = true, className }: { moving?: boolean; className?: string }) {
  return (
    <span className={cn("flex h-3.5 items-end gap-[0.1563rem]", className)} aria-hidden>
      {[50, 100, 70].map((height, i) => (
        <span
          key={i}
          className={cn("w-0.75 origin-bottom rounded-[1px] bg-current", moving && "animate-level")}
          style={{ height: `${height}%`, animationDelay: `${i * -230}ms` }}
        />
      ))}
    </span>
  );
}

export function Bookmark({ className, style }: { className?: string; style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 15 26" className={cn("h-6.5 w-3.75 text-white", className)} style={style} aria-hidden>
      <path d="M3 0H12Q15 0 15 3V26L7.5 19.7L0 26V3Q0 0 3 0Z" fill="currentColor" />
    </svg>
  );
}
