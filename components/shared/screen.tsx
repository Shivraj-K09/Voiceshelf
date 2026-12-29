import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeftIcon, EyeIcon, EyeOffIcon, KeyRoundIcon } from "lucide-react";
import { cn } from "cn";
import { Input } from "@/components/ui/input";
import { Night } from "./scene";

/** Put it after the size, which would reset the line height. */
export const pageTitle = "font-heading font-semibold tracking-[-0.028em] text-balance leading-[1.12]";
export const field =
  "h-14 w-full rounded-[0.875rem] border border-input bg-[color-mix(in_srgb,var(--tint)_70%,black)] px-4 text-base";

/** The slim bar on every page of the app. */
export function TopBar({
  back = "/books",
  onBack,
  start,
  children,
}: {
  back?: string;
  onBack?: () => void;
  /** Stands where the way back would be. */
  start?: ReactNode;
  children?: ReactNode;
}) {
  const style = "-ml-2 flex h-11 items-center gap-2 rounded-md px-2 text-[0.9375rem] font-medium hover:opacity-80";
  const words = (
    <>
      <ArrowLeftIcon className="size-5.75 lg:size-5" />
      <span className="max-lg:sr-only">{onBack ? "Back" : back === "/" ? "Home" : "My books"}</span>
    </>
  );
  return (
    <header className="flex h-15 w-full shrink-0 items-center justify-between px-5 lg:h-19 lg:px-10">
      {start ? (
        start
      ) : onBack ? (
        <button type="button" onClick={onBack} className={style}>
          {words}
        </button>
      ) : (
        <Link href={back} className={style}>
          {words}
        </Link>
      )}
      <div className="flex items-center gap-1 lg:gap-3">{children}</div>
    </header>
  );
}

/** One message in the middle of the night: what happened and what to do next. */
export function Message({ title, children, actions }: { title: string; children?: ReactNode; actions?: ReactNode }) {
  return (
    <Night>
      <div className="flex min-h-dvh flex-col">
        <TopBar />
        <main className="mx-auto flex w-full max-w-130 grow animate-arrive flex-col justify-center gap-7 px-5.5 pb-60">
          <h1 className={cn("text-[2rem] lg:text-[2.625rem]", pageTitle)}>{title}</h1>
          {children && <div className="-mt-3 text-[1.0625rem] leading-normal text-muted-foreground">{children}</div>}
          {actions && <div className="flex flex-wrap gap-2.5">{actions}</div>}
        </main>
      </div>
    </Night>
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
        <KeyRoundIcon className="pointer-events-none absolute inset-y-0 left-4 my-auto size-4.75 text-muted-foreground" />
        <Input
          id={id}
          type={visible ? "text" : "password"}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder="Paste your key"
          aria-label="Sarvam API key"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          autoComplete="off"
          spellCheck={false}
          className={cn(field, "pr-14 pl-12 md:text-base")}
        />
        <button
          type="button"
          onClick={onToggle}
          aria-label={visible ? "Hide key" : "Show key"}
          className="absolute inset-y-0 right-1.5 my-auto grid size-11 place-items-center text-muted-foreground"
        >
          <Icon className="size-4.75" />
        </button>
      </div>
      {error && (
        <p id={`${id}-error`} role="alert" className="mt-2.5 text-[0.9375rem] text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
