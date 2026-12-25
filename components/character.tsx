import type { CSSProperties, ReactNode } from "react";
import { cn } from "cn";

export type CharacterKind = "spectacles" | "ribbon" | "cap" | "moustache" | "hat" | "plain";
/** "peeking" keeps one eye closed. "startled" is the moment of waking up. */
export type Mood = "idle" | "talking" | "asleep" | "peeking" | "startled";

type Drawing = {
  width: number;
  height: number;
  /** Height on the shelf compared with whoever is speaking. */
  idle: number;
  /** The part a round portrait shows: x, y and size. */
  portrait: [number, number, number];
};

export const drawings: Record<CharacterKind, Drawing> = {
  spectacles: { width: 100, height: 215, idle: 0.8, portrait: [-23, -27, 146] },
  ribbon: { width: 85, height: 165, idle: 0.68, portrait: [-22, -9, 128] },
  cap: { width: 85, height: 165, idle: 0.72, portrait: [-22, -16, 128] },
  moustache: { width: 120, height: 195, idle: 0.74, portrait: [-26, -26, 172] },
  hat: { width: 55, height: 168, idle: 0.87, portrait: [-20, -12, 95] },
  plain: { width: 85, height: 150, idle: 0.65, portrait: [-22, -20, 128] },
};

const INK = "#1b1b22";
const GOLD = "#ffc84a";
const CREAM = "#f3ebd3";

/** The book itself: cover, light edge, shaded edge. */
function Cover({ width, color, top = 0 }: { width: number; color: string; top?: number }) {
  return (
    <>
      <rect y={top} width={width} height={220} rx={7} fill={color} />
      <path d={`M7 ${top}h${width - 14}`} stroke="#fff" strokeWidth={2} opacity={0.35} />
      <rect x={3.5} y={top + 4} width={4.5} height={215} rx={2} fill="#fff" opacity={0.22} />
      <rect x={width - 10} y={top + 1} width={10} height={215} rx={4} opacity={0.13} />
    </>
  );
}

/** `look` is where the eye rests, -1 to 1. --look-x and --look-y on the character move it. */
function Eye({ x, y, r, pupil, look = 0 }: { x: number; y: number; r: number; pupil: number; look?: number }) {
  const reach = r - pupil - 0.4;
  return (
    <g className="origin-center animate-blink [animation-delay:var(--blink)] [transform-box:fill-box]">
      <circle cx={x} cy={y} r={r} fill="#fff" />
      <g
        className="transition-transform duration-150 ease-out"
        style={{ transform: `translate(calc(var(--look-x, ${look}) * ${reach}px), calc(var(--look-y, 0) * ${reach * 0.7}px))` }}
      >
        <circle cx={x} cy={y + 0.4} r={pupil} fill={INK} />
        <circle cx={x + pupil * 0.35} cy={y - pupil * 0.36} r={pupil * 0.31} fill="#fff" />
      </g>
    </g>
  );
}

/** Two short strokes, used for eyebrows. */
function Brows({ y, left, right, length, color, weight = 3.5 }: {
  y: number;
  left: number;
  right: number;
  length: number;
  color: string;
  weight?: number;
}) {
  return (
    <path
      d={`M${left} ${y}h${length}M${right} ${y}h${length}`}
      stroke={color}
      strokeWidth={weight}
      strokeLinecap="round"
    />
  );
}

function ClosedEye({ x, y }: { x: number; y: number }) {
  return (
    <path
      d={`M${x - 7} ${y}q7 8 14 0`}
      stroke="#fff"
      strokeWidth={3.5}
      strokeLinecap="round"
      fill="none"
    />
  );
}

/** The round-cheeked face Nora and Ada share. */
function BrightFace({ mood }: { mood: Mood }) {
  return (
    <>
      <path d="M0 134h85M0 140h85" stroke="#fff" strokeWidth={2} opacity={0.9} />
      <Eye x={26} y={70} r={12} pupil={6.25} />
      <Eye x={59} y={70} r={12} pupil={6.25} />
      <Brows y={47.5} left={19.5} right={52.5} length={13} color="#7a1d08" />
      <circle cx={14} cy={89} r={5.5} fill="#ff9a7e" />
      <circle cx={71} cy={89} r={5.5} fill="#ff9a7e" />
      {mood === "talking" || mood === "startled" ? (
        <path
          className="origin-top [transform-box:fill-box] group-data-[speaking=true]/voice:animate-talk"
          d="M33 100q9.5-4.15 19 0-9.5 15.2-19 0z"
          fill="#3a0d12"
          stroke="#5e1405"
          strokeWidth={3.5}
        />
      ) : (
        <path d="M34 100.5q8.5 2 17 0" stroke="#5e1405" strokeWidth={3.5} strokeLinecap="round" fill="none" />
      )}
    </>
  );
}

const faces: Record<CharacterKind, (color: string, mood: Mood) => ReactNode> = {
  spectacles: (color, mood) => (
    <>
      <Cover width={100} color={color} />
      <path d="M0 17h100M0 23h100M0 165h100M0 171h100M0 199h100" stroke={GOLD} strokeWidth={2} />
      <path d="M50 178l7 7-7 7-7-7z" fill={GOLD} />
      {mood === "asleep" || mood === "peeking" ? <ClosedEye x={30} y={67} /> : <Eye x={30} y={67} r={12.5} pupil={6.5} look={0.7} />}
      {mood === "asleep" ? <ClosedEye x={70} y={67} /> : <Eye x={70} y={67} r={12.5} pupil={6.5} look={0.7} />}
      <g fill="none" stroke={GOLD} strokeWidth={3.5} strokeLinecap="round">
        <circle cx={30} cy={67} r={17} />
        <circle cx={70} cy={67} r={17} />
        <path d="M47 65q3-3.5 6 0M13 64L2 60M87 64l11-4" />
      </g>
      <Brows y={mood === "startled" ? 36 : 42} left={22} right={62} length={16} color={CREAM} weight={4} />
      {mood === "startled" ? (
        <circle cx={50} cy={109} r={5.5} fill="#0f2b20" stroke={CREAM} strokeWidth={3} />
      ) : (
        <path d="M43 107q7 3.5 14 0" stroke={CREAM} strokeWidth={3.5} strokeLinecap="round" fill="none" />
      )}
    </>
  ),
  ribbon: (color, mood) => (
    <>
      <Cover width={85} color={color} top={15} />
      <path d="M54 15q-17-17-20-3-3 14 20 3 17-17 21-3 4 14-21 3z" fill={GOLD} />
      <path d="M50 15l-4 22 7-4.5 6 6 2-23.5z" fill="#efb02b" />
      <circle cx={54} cy={15} r={4.5} fill="#efb02b" />
      <BrightFace mood={mood} />
    </>
  ),
  cap: (color, mood) => (
    <>
      <Cover width={85} color={color} top={15} />
      <BrightFace mood={mood} />
      <rect x={7.5} y={0.5} width={70} height={23} rx={6.5} fill="#28243b" />
      <rect x={7.5} y={16} width={70} height={3.5} fill="#ffda55" />
      <rect x={2.5} y={21} width={80} height={6} rx={3} fill={INK} />
    </>
  ),
  moustache: (color, mood) => (
    <>
      <Cover width={120} color={color} />
      <path d="M0 131v64h120v-64l-60 39z" fill="#1f3c9f" />
      <path d="M0 131l60 39 60-39" stroke="#fff" strokeWidth={2} opacity={0.25} fill="none" />
      <circle cx={60} cy={183} r={3.5} fill="#c9d6ff" />
      <path d="M0 14h120" stroke="#c9d6ff" strokeWidth={2} />
      {mood === "asleep" ? <ClosedEye x={37} y={60} /> : <Eye x={37} y={60} r={13} pupil={6.75} look={-0.65} />}
      {mood === "asleep" || mood === "peeking" ? <ClosedEye x={83} y={60} /> : <Eye x={83} y={60} r={13} pupil={6.75} look={-0.65} />}
      {(mood === "idle" || mood === "talking") && <path d="M23.5 46h27v11h-27zM69.5 46h27v11h-27z" fill={color} />}
      <path
        d="M33 78q3.6 3.7 8.6 3M87 78q-3.6 3.7-8.6 3"
        stroke="#1f3c9f"
        strokeWidth={2.5}
        strokeLinecap="round"
        fill="none"
      />
      <Brows y={mood === "startled" ? 34 : 41} left={26} right={72} length={22} color="#e9e6df" />
      <path d="M53 111.5q7 3.5 14 0" stroke="#0f2262" strokeWidth={3.5} strokeLinecap="round" fill="none" />
      <path d="M60 94c-7-8-22-7-31 4 7 6 23 7 31 1 8 6 24 5 31-1-9-11-24-12-31-4z" fill="#e9e6df" />
    </>
  ),
  hat: (color) => (
    <>
      <g transform="translate(4.9 18.1)">
        <Cover width={45.3} color={color} />
        <path d="M0 108.7h45.3M0 112.6h45.3" stroke={INK} strokeWidth={1.3} />
      </g>
      <path d="M11 20V8.5q0-7.1 7.1-7.1h18.8q7.1 0 7.1 7.1V20z" fill={INK} />
      <path d="M11 14.2h33v4.5H11z" fill="#7d5fd0" />
      <rect x={0.6} y={18.8} width={53.7} height={5.5} rx={2.7} fill={INK} />
      <Eye x={18.8} y={50.5} r={6.5} pupil={3.4} look={-0.9} />
      <Eye x={36.3} y={50.5} r={6.5} pupil={3.4} look={-0.9} />
      <path d="M12 43.4h13.6v6.1H12zM29.4 43.4H43v6.1H29.4z" fill={color} />
      <Brows y={41.5} left={14.2} right={31.7} length={9.1} color={INK} weight={2.2} />
      <path d="M23 72.8q4.5 2.2 9 0" stroke={INK} strokeWidth={2.2} strokeLinecap="round" fill="none" />
    </>
  ),
  plain: (color) => (
    <>
      <Cover width={85} color={color} />
      <path d="M0 131h85" stroke={INK} strokeWidth={2} />
      <Eye x={26} y={52} r={12} pupil={6.25} look={-0.75} />
      <Eye x={59} y={52} r={12} pupil={6.25} look={-0.75} />
      <Brows y={28.5} left={19.5} right={52.5} length={13} color={INK} />
      <path d="M33 83q9.5 8.5 19 0" stroke={INK} strokeWidth={3.5} strokeLinecap="round" fill="none" />
    </>
  ),
};

type CharacterProps = {
  kind: CharacterKind;
  color: string;
  mood?: Mood;
  className?: string;
};

/** A book with a face. Decorative: put the name in text next to it. */
export function Character({ kind, color, mood = "idle", className }: CharacterProps) {
  const { width, height } = drawings[kind];
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className={cn("block w-auto shrink-0", className)}
      style={{ aspectRatio: `${width} / ${height}`, "--blink": `-${(width * 7 + height) % 5}.${width % 10}s` } as CSSProperties}
      data-eyes
      aria-hidden
    >
      {faces[kind](color, mood)}
    </svg>
  );
}

/** The same book cropped to a circle. */
export function Portrait({ kind, color, className }: Omit<CharacterProps, "mood">) {
  const { width, height, portrait } = drawings[kind];
  const [x, y, size] = portrait;
  return (
    <span className={cn("block shrink-0 overflow-hidden rounded-full bg-leaf-soft", className)}>
      <svg viewBox={`${x} ${y} ${size} ${size}`} className="block size-full" aria-hidden>
        <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
          {faces[kind](color, "idle")}
        </svg>
      </svg>
    </span>
  );
}
