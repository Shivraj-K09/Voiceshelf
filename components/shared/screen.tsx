import type { ComponentProps, ReactNode } from "react";
import Link from "next/link";
import { ChevronLeftIcon, EyeIcon, EyeOffIcon, XIcon, type LucideIcon } from "lucide-react";
import { cn } from "cn";
import { Character, drawings, type CharacterKind, type Mood } from "./character";
import { Logo, topBar } from "./logo";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cast, type CastId } from "@/lib/demo/demo-books";
import { languages, type Language } from "@/lib/languages";

type ScreenProps = {
  /** Centred book title. Without one, phones keep the logo. */
  title?: string;
  /** Top right corner. Defaults to a close button that goes to `closeHref`. */
  corner?: ReactNode;
  closeHref?: string;
  onBack?: () => void;
  className?: string;
  children: ReactNode;
};

/** A full page with the slim top bar used outside the home page. */
export function Screen({ title, corner, closeHref = "/", onBack, className, children }: ScreenProps) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className={cn(topBar, "grid-cols-[1fr_auto_1fr]")}>
        <div className="flex items-center">
          {title && (
            <button
              type="button"
              onClick={onBack}
              aria-label="Back to the story"
              className="-ml-3 grid size-11 place-items-center lg:hidden"
            >
              <ChevronLeftIcon className="size-6" />
            </button>
          )}
          <Logo className={cn(title && "max-lg:hidden")} />
        </div>
        <div>{title && <h1 className="text-[1.3125rem] font-bold lg:text-[1.625rem]">{title}</h1>}</div>
        <div className="-mr-2.25 justify-self-end lg:-mr-2">
          {corner ?? (
            <Link
              href={closeHref}
              aria-label="Close"
              className="grid size-11 place-items-center rounded-full hover:bg-secondary"
            >
              <XIcon className="size-5.5 lg:size-6.5" />
            </Link>
          )}
        </div>
      </header>
      <main
        className={cn(
          "stagger -mt-5 lg:-mt-11 mx-auto flex w-full max-w-440 grow flex-col items-center px-6.5 pb-16 text-center lg:pb-22",
          className,
        )}
      >
        {children}
      </main>
    </div>
  );
}

export function ScreenTitle({ className, ...props }: ComponentProps<"h2">) {
  return (
    <h2
      className={cn(
        "font-heading text-[2.125rem] font-extrabold tracking-[-0.01em] lg:text-6xl",
        className,
        "leading-[1.03]",
      )}
      {...props}
    />
  );
}

export function Lead({ className, ...props }: ComponentProps<"p">) {
  return (
    <p
      className={cn(
        "max-w-84 text-[1.0625rem] leading-[1.35] text-muted-foreground lg:max-w-150 lg:text-[1.4375rem]",
        className,
      )}
      {...props}
    />
  );
}

/** Small grey line such as "Chapter 12 · Paused at 9:18". */
export function Meta({ className, ...props }: ComponentProps<"p">) {
  return (
    <p
      className={cn("text-[0.9375rem] whitespace-pre-wrap text-muted-foreground lg:text-[1.1875rem]", className)}
      {...props}
    />
  );
}

type ActionProps = { children: ReactNode; className?: string } & (
  { href: string; onClick?: never } | { href?: never; onClick: () => void }
);

const outside = (href: string) => (href.startsWith("http") ? { target: "_blank", rel: "noreferrer" } : {});

/** The one main button on a screen. */
export function MainAction({ children, className, href, onClick }: ActionProps) {
  const style = buttonVariants({ size: "pill", className: cn("w-full max-w-71 lg:max-w-80", className) });
  return href ? (
    <Link href={href} className={style} {...outside(href)}>
      {children}
    </Link>
  ) : (
    <button type="button" onClick={onClick} className={style}>
      {children}
    </button>
  );
}

/** The quieter choice below it. */
export function TextAction({ children, className, href, onClick }: ActionProps) {
  const style = buttonVariants({ variant: "quiet", size: "text", className });
  return href ? (
    <Link href={href} className={style} {...outside(href)}>
      {children}
    </Link>
  ) : (
    <button type="button" onClick={onClick} className={style}>
      {children}
    </button>
  );
}

type NoticeProps = {
  icon?: LucideIcon;
  /** Red for something to fix, green for something to know. */
  tone?: "alert" | "calm";
  /** Shown in place of the icon. */
  art?: ReactNode;
  title: string;
  children?: ReactNode;
  actions: ReactNode;
  /** A form between the text and the buttons. */
  form?: ReactNode;
  className?: string;
};

/** Centred message: picture, title, one sentence, what to do next. */
export function Notice({ icon: Icon, tone = "alert", art, title, children, actions, form, className }: NoticeProps) {
  return (
    <div className={cn("stagger my-auto flex w-full flex-col items-center py-10", className)}>
      {Icon ? (
        <span
          className={cn(
            "grid size-24 place-items-center rounded-full",
            tone === "alert" ? "bg-blush text-primary" : "bg-leaf-soft text-leaf",
          )}
        >
          <Icon className="size-10" />
        </span>
      ) : (
        art
      )}
      <ScreenTitle className="mt-9 lg:mt-10">{title}</ScreenTitle>
      {children && <div className="mt-7 flex flex-col items-center lg:mt-9">{children}</div>}
      {form}
      <div
        className={cn("flex w-full flex-col items-center gap-2 lg:gap-3", form ? "mt-9 lg:mt-11" : "mt-15 lg:mt-20")}
      >
        {actions}
      </div>
    </div>
  );
}

type ShelfProps = {
  members: CastId[];
  mood?: Mood;
  /** Everyone bows once they are on the shelf, for the end of a story. */
  bow?: boolean;
  /** Text size sets the height of the tallest book. */
  className?: string;
};

/** A few characters standing close together, for title and ending screens. */
export function GroupPhoto({ members, mood = "talking", bow, className }: ShelfProps) {
  const heights: Partial<Record<CharacterKind, number>> = { ribbon: 1, moustache: 0.85, hat: 0.96 };
  return (
    <div className={cn("flex w-81.5 flex-col text-[8.1875rem] lg:w-142.5 lg:text-[15.625rem]", className)}>
      <div
        className={cn(
          "flex items-end justify-center [clip-path:inset(-4rem_-4rem_0)]",
          members.length > 3 ? "-space-x-[0.02em]" : "gap-[0.07em]",
        )}
      >
        {members.map((id, index) => {
          const { kind, color } = cast[id];
          const height = members.length === 1 ? 1.14 : (heights[kind] ?? drawings[kind].idle);
          return (
            <span
              key={id}
              className="block origin-bottom animate-shelve"
              style={{ height: `${height}em`, animationDelay: `${200 + index * 110}ms` }}
            >
              <Character
                kind={kind}
                color={color}
                mood={mood}
                className={cn("h-full origin-bottom", bow && "animate-bow [animation-delay:1.3s]")}
              />
            </span>
          );
        })}
      </div>
      <div className="h-2 rounded-full bg-foreground" />
    </div>
  );
}

/** The dark pill that slides to the chosen option. Put it first inside a `relative isolate` grid with three columns and rows of the same height. */
export function SlidingPill({ index, count, gap }: { index: number; count: number; gap: string }) {
  const rows = Math.ceil(count / 3);
  return (
    <span
      aria-hidden
      className="absolute top-0 left-0 -z-1 rounded-full bg-foreground transition-[translate] duration-400 ease-glide"
      style={{
        width: `calc((100% - 2 * ${gap}) / 3)`,
        height: `calc((100% - ${rows - 1} * ${gap}) / ${rows})`,
        translate: `calc(${index % 3} * (100% + ${gap})) calc(${Math.floor(index / 3)} * (100% + ${gap}))`,
      }}
    />
  );
}

/** The light shape under each option. It sits below the sliding pill. */
export const pillOption =
  "relative rounded-full transition-colors duration-300 before:absolute before:inset-0 before:-z-2 before:rounded-full before:bg-secondary before:transition-colors";

type LanguageChoiceProps = { value: Language; onChange: (language: Language) => void; label?: string };

export function LanguageChoice({ value, onChange, label = "Listen in" }: LanguageChoiceProps) {
  return (
    <div role="group" aria-label={label} className="relative isolate grid grid-cols-3 gap-2.25">
      <SlidingPill index={languages.findIndex(({ code }) => code === value)} count={languages.length} gap="0.5625rem" />
      {languages.map(({ code, name }) => (
        <button
          key={code}
          type="button"
          lang={code}
          aria-pressed={code === value}
          onClick={() => onChange(code)}
          className={cn(
            pillOption,
            "h-12 font-semibold lg:h-14 lg:text-[1.1875rem]",
            code === value ? "text-background" : "hover:before:bg-[#e6e0d2]",
          )}
        >
          {name}
        </button>
      ))}
    </div>
  );
}

type KeyFieldProps = {
  value: string;
  onChange: (value: string) => void;
  visible: boolean;
  onToggle: () => void;
  error?: string;
  id?: string;
};

export function KeyField({ value, onChange, visible, onToggle, error, id = "sarvam-key" }: KeyFieldProps) {
  const Icon = visible ? EyeOffIcon : EyeIcon;
  return (
    <div className="w-full text-left">
      <div className="relative">
        <Input
          id={id}
          type={visible ? "text" : "password"}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder="Sarvam API key"
          aria-label="Sarvam API key"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          autoComplete="off"
          spellCheck={false}
          className="h-14.75 rounded-[0.9375rem] bg-card pr-14 pl-4.75 text-lg md:text-lg lg:h-17"
        />
        <button
          type="button"
          onClick={onToggle}
          aria-label={visible ? "Hide key" : "Show key"}
          className="absolute inset-y-0 right-2 my-auto grid size-11 place-items-center"
        >
          <Icon className="size-5.25" />
        </button>
      </div>
      {error && (
        <p id={`${id}-error`} role="alert" className="mt-2.5 font-bold text-primary">
          {error}
        </p>
      )}
    </div>
  );
}
