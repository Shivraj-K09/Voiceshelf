import type { ReactNode } from "react";
import { PlusIcon } from "lucide-react";
import { cn } from "cn";
import { clothFor, Levels } from "@/components/shared/scene";

export type CoverLook = {
  title: string;
  author?: string;
  /** A finished cover, with its own title on it. */
  image?: string;
  /** A drawing without words. We print the title over it. */
  art?: string;
  /** How the title is broken into lines, so it stays clear of the drawing. */
  print?: string;
  colour?: string;
};

/** Stories that play without a key. */
export const freeBooks = {
  "the-jungle-book": {
    title: "The Jungle Book",
    print: "The Jungle\nBook",
    art: "/art/cover-jungle.svg",
    colour: "#9c3a3c",
  },
} satisfies Record<string, CoverLook>;

/** Long titles and long words get smaller letters, so every title fits. */
const titleSize = (title: string) =>
  Math.min(
    title.length > 48 ? 8 : title.length > 26 ? 10.5 : 14,
    118 / Math.max(...title.split(/\s+/).map((w) => w.length)),
  );

type RealBookProps = Omit<CoverLook, "title"> & {
  title: string;
  /** Set the width here. Everything else follows it. */
  className?: string;
  children?: ReactNode;
};

/** Fine grain, like the paper or cloth on a real cover. */
const grain = `url("data:image/svg+xml,${encodeURIComponent(
  "<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='3'/><feColorMatrix values='0 0 0 0 .5 0 0 0 0 .5 0 0 0 0 .5 0 0 0 1.1 -.25'/></filter><rect width='160' height='160' filter='url(#n)'/></svg>",
)}")`;

/**
 * A hardcover standing in the room, turned a little so its pages show. It is a real box: two boards, a spine and a
 * block of paper. The light comes from the left. It works for any cover.
 */
export function RealBook({ title, print, author, image, art, colour, className, children }: RealBookProps) {
  const cover = colour ?? clothFor(title);
  const board = `color-mix(in srgb, ${cover} 62%, black)`;
  // How thick it is. The boards stand out a little past the paper, as on a real hardcover.
  const thick = 16;
  return (
    <div
      className={cn("group/book @container relative aspect-[1/1.42] shrink-0 text-left", className)}
      role="img"
      aria-label={`Cover of ${title}`}
    >
      <div className="absolute inset-x-[2%] -bottom-[2.5%] h-[7%] rounded-[50%] bg-black/70 blur-[3.5cqw]" />
      <div className="absolute top-[14%] -right-[7%] bottom-[1%] w-1/2 bg-black/30 blur-[8cqw]" />
      <div className="absolute inset-0 transition-transform duration-500 ease-glide origin-bottom [transform-style:preserve-3d] [transform:perspective(950cqw)_rotateY(-29deg)] group-hover/book:[transform:perspective(950cqw)_rotateY(-20deg)]">
        {/* The board at the back, and the paper between the boards. */}
        <div
          className="absolute inset-0 rounded-r-[1cqw]"
          style={{ backgroundColor: board, transform: `translateZ(${-thick / 2}cqw)` }}
        />
        <div
          className="absolute top-[1.4%] bottom-[1.4%] bg-[linear-gradient(90deg,#0000006b,transparent_14%,transparent_82%,#00000038),repeating-linear-gradient(90deg,#fbf6ea_0_0.42cqw,#e2d8c3_0.42cqw_0.7cqw,#f4ecdb_0.7cqw_1.15cqw,#d5c9b1_1.15cqw_1.35cqw)]"
          style={{
            width: `${thick}cqw`,
            left: `${100 - thick / 2 - 2.2}cqw`,
            transform: "rotateY(90deg)",
          }}
        />
        {[1, -1].map((side) => (
          <div
            key={side}
            className="absolute inset-y-0"
            style={{
              width: "1.5cqw",
              left: "99.25cqw",
              backgroundColor: `color-mix(in srgb, ${cover} ${side > 0 ? 78 : 50}%, black)`,
              transform: `translateZ(${side * (thick / 2 - 0.75)}cqw) rotateY(90deg)`,
            }}
          />
        ))}
        <div
          className="absolute inset-0 overflow-hidden rounded-r-[1cqw] bg-cover bg-center text-white"
          style={{
            backgroundColor: cover,
            backgroundImage: image || art ? `url("${image ?? art}")` : undefined,
            transform: `translateZ(${thick / 2}cqw)`,
          }}
        >
          {!image && (
            <p
              className="absolute top-[7%] left-[15%] line-clamp-6 w-[78%] pb-[0.2em] font-heading leading-[1.04] font-bold tracking-[-0.03em] whitespace-pre-line [text-shadow:0_0.4cqw_0.8cqw_#00000040]"
              style={{ fontSize: `${print ? 12.4 : titleSize(title)}cqw` }}
            >
              {print ?? title}
            </p>
          )}
          {author && (
            <p className="absolute bottom-[6%] left-[15%] text-[4.7cqw] font-medium text-white/75">{author}</p>
          )}
          {children}
          <div className="absolute inset-0 opacity-45 mix-blend-overlay" style={{ backgroundImage: grain }} />
          {/* The fold beside the spine, where the board bends when the book opens. */}
          <div className="absolute inset-y-0 left-0 w-[11%] bg-[linear-gradient(90deg,#00000066,#ffffff26_16%,#ffffff12_44%,#0000004d_58%,#00000059_64%,#ffffff33_76%,transparent)]" />
          <div className="absolute inset-0 bg-[linear-gradient(105deg,#ffffff1f,#ffffff38_24%,transparent_46%,#0000002b)]" />
          <div className="absolute inset-0 rounded-r-[1cqw] shadow-[inset_-0.5cqw_0_0.4cqw_#ffffff38,inset_0_0.5cqw_0.4cqw_#ffffff2e,inset_0_-0.7cqw_0.7cqw_#00000047]" />
        </div>
      </div>
    </div>
  );
}

/** A book that is still waiting to be chosen. */
export function EmptyBook({ title, className }: { title: string; className?: string }) {
  return (
    <RealBook title="" colour="#4b5ba6" className={className}>
      <span className="absolute inset-[4.5cqw_4.5cqw_4.5cqw_11.5cqw] rounded-[3cqw] border-[max(1px,0.6cqw)] border-dashed border-white/45" />
      <span className="absolute top-[9%] left-[18.5%] w-[60%] font-heading text-[14cqw] leading-[1.04] font-bold tracking-[-0.035em]">
        {title}
      </span>
      <span className="absolute bottom-[9%] left-[18.5%] grid size-[20cqw] place-items-center rounded-[5.5cqw] bg-white text-ink">
        <PlusIcon className="size-[9cqw]" />
      </span>
    </RealBook>
  );
}

const spines = [
  ["#f3ede0", "#1b2350"],
  ["#e9684f", "#ffffff"],
  ["#c6ceff", "#1b2660"],
  ["#ffc94d", "#3b2508"],
  ["#2f8672", "#ffffff"],
  ["#a9e9d5", "#0b3d33"],
  ["#7a4b8c", "#ffffff"],
  ["#e9b872", "#3b2508"],
];
/** The narrator is always first. Everybody else keeps the colour of their place in the cast. */
export const spineFor = (place: number) => spines[place ? 1 + ((place - 1) % (spines.length - 1)) : 0];

/** One person as a small closed book. */
export function Spine({ place, className, children }: { place: number; className?: string; children?: ReactNode }) {
  const [colour, ink] = spineFor(place);
  return (
    <span
      className={cn("relative block overflow-hidden rounded-t-[0.3em] rounded-b-[1px]", className)}
      style={{ backgroundColor: colour, color: ink }}
    >
      <span className="absolute inset-0 bg-[linear-gradient(90deg,#00000038,#ffffff2e_28%,transparent_60%,#0000002e)]" />
      <span className="absolute inset-x-0 top-[6%] h-0.5 bg-current opacity-30" />
      <span className="absolute inset-x-0 bottom-[6%] h-0.5 bg-current opacity-30" />
      {children}
    </span>
  );
}

/** Characters land on the shelf as they are found. */
export function CastShelf({ names, className }: { names: string[]; className?: string }) {
  const shown = names.slice(0, 5);
  return (
    <div className={cn("w-full max-w-117.5", className)} aria-label="Characters found so far" role="group">
      <ul className="flex h-41 items-end justify-center gap-1.75 lg:h-55 lg:gap-2.5">
        {shown.map((name, place) => (
          <li
            key={name}
            className="w-12 animate-shelve lg:w-16"
            style={{ height: `${[86, 100, 92, 76, 97][place]}%`, animationDelay: `${place * 120}ms` }}
          >
            <Spine place={place} className="size-full">
              <span className="absolute inset-x-0 top-[10%] bottom-[10%] flex rotate-180 items-center truncate px-2 font-heading text-[0.9375rem] leading-none font-semibold [writing-mode:vertical-rl] lg:text-[1.0625rem]">
                {name}
              </span>
            </Spine>
          </li>
        ))}
        <li className="grid h-[86%] w-12 place-items-center rounded-t-[0.3em] border-[1.5px] border-b-0 border-dashed border-white/40 bg-white/5 text-glow lg:w-16">
          <Levels />
        </li>
      </ul>
      <div className="h-1.5 rounded-full bg-glow" />
    </div>
  );
}

/** The book opens and its pages turn while we get it ready. Text size sets how large it is. */
export function OpeningBook({ title, colour, className }: { title: string; colour: string; className?: string }) {
  const half = "absolute top-[2.2em] left-[10.5em] h-[23em] w-[16.25em] origin-left rounded-r-[0.2em]";
  const paper = "bg-[linear-gradient(90deg,#cdbfa6,#f0e9db_16%,#fbf7ef_50%,#f6f0e4)]";
  return (
    <div className={cn("relative h-[27.5em] w-[27.5em] shrink-0 [perspective:75em]", className)} aria-hidden>
      <div className="absolute inset-x-[2em] bottom-0 h-[3em] rounded-full bg-black/50 blur-[1.2em]" />
      <div
        className={cn(half, "-translate-y-[0.4em] h-[23.9em] w-[16.9em]")}
        style={{ backgroundColor: `color-mix(in srgb, ${colour} 48%, black)` }}
      />
      <div className={cn(half, "translate-[0.35em] bg-[#cfc5b2]")} />
      <div className={cn(half, paper, "flex flex-col items-center justify-center gap-[1.1em] px-[2em] text-center")}>
        <p className="line-clamp-5 font-story text-[1.9em] leading-[1.15] font-medium text-[#26352f]">{title}</p>
        <span className="h-px w-[2.2em] bg-[#26352f]/40" />
      </div>
      <div
        className={cn(half, "[transform:rotateY(-156deg)]")}
        style={{ backgroundColor: colour, boxShadow: `inset 0 0 0 0.45em ${colour}, inset 0 0 0 20em #ffffff8c` }}
      />
      {[0, 1.6, 3.2].map((delay) => (
        <div key={delay} className={cn(half, paper, "animate-leaf")} style={{ animationDelay: `${delay}s` }} />
      ))}
      <div className="absolute inset-y-[1em] left-[2.5em] w-[17em] bg-[radial-gradient(closest-side,#ffd98a5c,transparent)]" />
    </div>
  );
}

const sheet = "bg-[#fcf8f0] text-[#26304f]";

/** The last two pages: who spoke, and the end. */
export function LastPages({ title, names, colour }: { title: string; names: string[]; colour: string }) {
  return (
    <div className="@container relative w-full max-w-180">
      <div className="absolute inset-x-[4%] -bottom-[6%] h-[18%] rounded-full bg-black/45 blur-2xl" />
      <div
        className="relative grid min-h-[58cqw] grid-cols-2 rounded-[1cqw] p-[1.4cqw] text-center font-story"
        style={{ backgroundColor: `color-mix(in srgb, ${colour} 42%, black)` }}
      >
        <div
          className={cn(
            sheet,
            "flex flex-col items-center justify-center rounded-l-[0.6cqw] rounded-tr-[60%_2.2cqw] bg-[linear-gradient(90deg,#f3ebdc,#fcf8f0_55%,#f1e8d8_86%,#c9ba9f)] px-[5cqw] py-[4cqw] shadow-[-0.4cqw_0.4cqw_0_#ebe3d4,-0.8cqw_0.8cqw_0_#cfc5b2,0_0.8cqw_0_#cfc5b2]",
          )}
        >
          <p className="mb-[1.4cqw] text-[max(0.75rem,2.4cqw)] opacity-70">With the voices of</p>
          <ul className="text-[max(0.9375rem,3.3cqw)] leading-[1.4]">
            {names.slice(0, 6).map((name) => (
              <li key={name} className="line-clamp-1">
                {name}
              </li>
            ))}
          </ul>
          {names.length > 6 && <p className="text-[max(0.75rem,2.4cqw)] opacity-70">and {names.length - 6} more</p>}
        </div>
        <div
          className={cn(
            sheet,
            "flex flex-col items-center justify-center rounded-r-[0.6cqw] rounded-tl-[60%_2.2cqw] bg-[linear-gradient(90deg,#bfb094,#ede3d2_11%,#fcf8f0_40%,#f6efe2)] px-[4cqw] py-[4cqw] shadow-[0.4cqw_0.4cqw_0_#ebe3d4,0.8cqw_0.8cqw_0_#cfc5b2,0_0.8cqw_0_#cfc5b2]",
          )}
        >
          <h2 className="text-[max(1.875rem,7.8cqw)] leading-none font-medium tracking-tight">The end</h2>
          <span className="my-[2.6cqw] h-px w-[5.5cqw] bg-current opacity-40" />
          <p className="line-clamp-2 text-[max(0.8125rem,2.7cqw)] leading-snug opacity-70">{title}</p>
        </div>
      </div>
    </div>
  );
}
