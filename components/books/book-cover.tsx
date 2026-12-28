import { cn } from "cn";

type SpineProps = {
  /** Leave the title out for a plain cloth book with three stars. */
  title?: string;
  color: string;
  /** Width and height in pixels on the 1920-pixel design. */
  size: [width: number, height: number];
  /** Milliseconds before its animation starts. */
  delay?: number;
  className?: string;
};

const DARK_COVERS = new Set(["#234bcc", "#1e4d3b", "#1b1b22", "#f4502a"]);

/** One closed book standing on the shelf. */
export function Spine({ title, color, size: [width, height], delay = 0, className }: SpineProps) {
  const ink = DARK_COVERS.has(color) ? "#fff" : "#1b1b22";
  const fontSize = title ? Math.min(width * 0.47, (height - 60) / (title.length * 0.52)) : 23;
  return (
    <span
      className={cn("group/spine block shrink-0", className)}
      style={{ width: `${width / 16}em`, height: `${height / 16}em`, animationDelay: `${delay}ms` }}
      aria-hidden
    >
      <span
        className="relative block size-full overflow-hidden rounded-[0.4375em] transition-transform duration-300 ease-spring group-hover/spine:-translate-y-[0.7em]"
        style={{ backgroundColor: color, color: ink }}
      >
        <span className="absolute inset-y-0 left-[0.25em] w-[0.25em] bg-white/22" />
        <span className="absolute inset-y-0 right-0 w-[0.5em] bg-black/8" />
        <span className="absolute inset-x-0 top-[0.8125em] h-[0.5em] border-y-[0.125em] border-current" />
        <span className="absolute inset-x-0 bottom-[1em] h-[0.125em] bg-current" />
        <span className="absolute inset-0 grid place-items-center">
          {title ? (
            <span
              className="font-story leading-none font-bold tracking-[-0.045em] whitespace-nowrap [writing-mode:vertical-rl]"
              style={{ fontSize: `${fontSize / 16}em` }}
            >
              {title}
            </span>
          ) : (
            <svg viewBox="0 0 16 82" className="h-[5.125em]" fill="currentColor">
              {[8, 41, 74].map((y) => (
                <path key={y} d={`M8 ${y - 8}q1 7 8 8-7 1-8 8-1-7-8-8 7-1 8-8z`} />
              ))}
            </svg>
          )}
        </span>
      </span>
    </span>
  );
}

export type Book = Omit<SpineProps, "delay">;

type SpinesProps = {
  books: Book[];
  className?: string;
  bookClassName?: string;
  /** Milliseconds between neighbours. Books nearest the middle of the page go first. */
  step?: number;
  /** Which end of the row is nearest the middle. */
  middle?: "left" | "right";
};

export function Spines({ books, className, bookClassName, step = 0, middle = "left" }: SpinesProps) {
  return (
    <div className={cn("flex min-w-0 items-end", className)}>
      {books.map((book, index) => (
        <Spine
          key={index}
          {...book}
          delay={step * (middle === "left" ? index : books.length - 1 - index)}
          className={cn(bookClassName, book.className)}
        />
      ))}
    </div>
  );
}

const STARS = [
  [36, 25, 5],
  [142, 25, 5],
  [31, 77, 5],
  [143, 87, 7],
  [40, 157, 5],
  [138, 160, 3.5],
  [90, 180, 7],
];

type JacketProps = {
  expression?: "smile" | "curious" | "wink";
  /** Small line above the title. */
  label: string;
  title: string;
  color?: string;
  className?: string;
};

/** The front cover we draw for a book. */
export function Jacket({ label, title, color = "#192450", expression, className }: JacketProps) {
  return (
    <svg
      viewBox="0 0 175 237"
      className={cn("block w-auto shrink-0", className)}
      role="img"
      aria-label={`Cover of ${label} ${title}`}
    >
      <rect x={4} y={6} width={167} height={214} rx={9} fill="#101836" />
      <rect x={2} y={4} width={167} height={213} rx={8} fill="#fff1cb" />
      <path d="M8 210h157M8 212.5h157M8 215h157" stroke="#c2a576" strokeWidth={0.7} />
      {!expression && <path d="M127 208h18v28l-9-6.5-9 6.5z" fill="#f4502a" />}
      <rect width={168} height={208} rx={8} fill={color} />
      <path d="M8 0h5v208H8q-8 0-8-8V8q0-8 8-8z" fill={expression ? "#ffffff22" : "#303f7d"} />
      <path d="M12.5 0v208" stroke="#101836" strokeWidth={2.6} />
      <path d="M0 17h13M0 20.5h13M0 187.5h13M0 191h13" stroke="#ffd774" strokeWidth={1.2} />
      <rect x={20} y={7} width={141} height={193} rx={5} fill="none" stroke="#ffd774" strokeWidth={0.92} />
      <text
        x={90.5}
        y={27}
        textAnchor="middle"
        fill="#ffd774"
        className="font-sans text-[9px] font-bold tracking-[0.22em]"
      >
        {label.toUpperCase()}
      </text>
      <text
        x={90.5}
        y={54}
        textAnchor="middle"
        fill="#fff4d7"
        className="font-story text-[25px] font-bold tracking-[-0.04em]"
      >
        {title}
      </text>
      <g fill="#ffd774">
        {STARS.map(([x, y, r]) => (
          <path
            key={`${x}-${y}`}
            d={`M${x} ${y - r}q${r * 0.15} ${r * 0.85} ${r} ${r}-${r * 0.85} ${r * 0.15}-${r} ${r}-${r * 0.15}-${r * 0.85}-${r}-${r} ${r * 0.85}-${r * 0.15} ${r}-${r}z`}
          />
        ))}
        <path d="M35 177.5h40v1.2H35zM105 177.5h40v1.2h-40z" />
        <rect x={56} y={82} width={18} height={3} rx={1.5} />
        <rect x={106} y={82} width={18} height={3} rx={1.5} />
      </g>
      {[65, 116].map((x) =>
        expression === "wink" && x === 116 ? (
          <path key={x} d="M101 115q15-19 30 0" fill="none" stroke="white" strokeWidth={6} strokeLinecap="round" />
        ) : (
          <g key={x}>
            <circle cx={x} cy={110} r={19} fill="#fff" />
            <circle cx={x + (expression === "curious" ? -6 : 6)} cy={111} r={10.5} fill="#101836" />
            <circle cx={x + (expression === "curious" ? -2.5 : 9.5)} cy={105} r={3} fill="#fff" />
          </g>
        ),
      )}
      <rect x={44} y={129} width={16} height={7} rx={3.5} fill="#ff927e" />
      <rect x={121} y={129} width={16} height={7} rx={3.5} fill="#ff927e" />
      {expression === "curious" ? (
        <ellipse cx={90} cy={142} rx={6} ry={8} fill="#ff8662" stroke="#fff4d7" strokeWidth={2.76} />
      ) : (
        <path d="M77 135q13.5 5 27 0-13 28-27 0z" fill="#ff8662" stroke="#fff4d7" strokeWidth={2.76} />
      )}
    </svg>
  );
}

/** Keep the artwork intact. The face is a separate layer. */
export function ShelfJacket({ image, title, className }: { image?: string; title: string; className?: string }) {
  if (!image) {
    const words = title.split(" ");
    return (
      <Jacket
        label={words.length > 1 ? words.shift()!.slice(0, 10) : "Voiceshelf"}
        title={words.join(" ").slice(0, 10)}
        className={className}
      />
    );
  }
  return (
    <svg
      viewBox="0 0 175 237"
      role="img"
      aria-label={"Cover of " + title}
      className={cn("block w-auto shrink-0", className)}
    >
      <rect x="3" y="4" width="171" height="216" rx="6" fill="#452c22" />
      <rect x="3" y="3" width="169" height="215" rx="6" fill="#fff1d9" />
      <path d="M9 215H169M9 212H169" stroke="#c7a884" />
      <svg width="173" height="210" className="overflow-hidden rounded-md">
        <rect width="173" height="210" fill="#eee8dd" />
        <image href={image} width="173" height="210" preserveAspectRatio="xMidYMid meet" />
        <path d="M5 0V210" stroke="#0002" strokeWidth="10" />
        <path d="M9 0V210" stroke="#fff4" strokeWidth="2" />
      </svg>
      <g className="drop-shadow-sm">
        {[68, 111].map((x) => (
          <g key={x}>
            <circle cx={x} cy="128" r="16" fill="white" stroke="#1b1b22" strokeWidth="1.6" />
            <circle cx={x + 4} cy="129" r="9" fill="#1b1b22" />
            <circle cx={x + 7} cy="125" r="3" fill="white" />
          </g>
        ))}
        <path d="M79 149Q90 152 101 149Q90 172 79 149Z" fill="#fa785e" stroke="white" strokeWidth="2.5" />
        <path d="M52 147h9m57 0h9" stroke="#ff9b89" strokeWidth="6" strokeLinecap="round" />
      </g>
    </svg>
  );
}
