"use client";

import type { ComponentProps, ReactNode } from "react";
import { ChevronRightIcon, XIcon, type LucideIcon } from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useNight } from "./scene";

type PanelProps = {
  /** Keep the panel mounted and set this to false, so it can slide away. */
  open: boolean;
  title: string;
  note?: string;
  onClose: () => void;
  /** "side" opens beside the story on large screens, in the same place as questions. */
  shape?: "card" | "side";
  className?: string;
  children: ReactNode;
};

/** A window over the page: a sheet from the bottom on phones, a card or a side panel on larger screens. */
export function Panel({ open, title, note, onClose, shape = "card", className, children }: PanelProps) {
  const night = useNight();
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent
        showCloseButton={false}
        style={night}
        className={cn(
          "night top-auto bottom-0 left-0 flex max-h-[88dvh] w-full max-w-none translate-none flex-col gap-0 overflow-hidden rounded-none rounded-t-[1.25rem] bg-sheet p-0 text-base ring-0 sm:max-w-none",
          "ease-glide data-closed:duration-200 data-open:duration-350",
          shape === "side"
            ? "lg:top-6 lg:right-6 lg:bottom-50 lg:left-auto lg:max-h-none lg:w-108 lg:rounded-[1.25rem]"
            : "md:top-1/2 md:bottom-auto md:left-1/2 md:w-120 md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-[1.25rem]",
          "max-md:data-closed:slide-out-to-bottom max-md:data-closed:zoom-out-100 max-md:data-open:slide-in-from-bottom max-md:data-open:zoom-in-100",
          className,
        )}
      >
        <div className="flex shrink-0 items-start justify-between gap-4 pt-5.5 pr-5 pb-3 pl-6.5">
          <div className="pt-1">
            <DialogTitle className="text-[1.375rem] leading-tight font-medium tracking-tight">{title}</DialogTitle>
            {note && <p className="mt-1.5 text-[0.9375rem] text-muted-foreground">{note}</p>}
          </div>
          <DialogClose
            render={<Button variant="dark" size="square" className="size-11 rounded-[0.75rem]" aria-label="Close" />}
          >
            <XIcon />
          </DialogClose>
        </div>
        <div key={title} className="flex min-h-0 grow animate-arrive flex-col overflow-y-auto px-4 pb-5">
          {children}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function PanelList({ className, ...props }: ComponentProps<"ul">) {
  return <ul className={cn("flex flex-col gap-1", className)} {...props} />;
}

type PanelRowProps = {
  icon?: LucideIcon;
  /** Shown in place of the icon. */
  art?: ReactNode;
  label: string;
  detail?: string;
  lang?: string;
  selected?: boolean;
  /** At the end of the row. */
  end?: ReactNode;
  onClick?: () => void;
};

export function PanelRow({ icon: Icon, art, label, detail, lang, selected, end, onClick }: PanelRowProps) {
  const words = (
    <>
      {art ?? (Icon && <Icon className="size-5 shrink-0 text-glow" />)}
      <span className="min-w-0 grow">
        <span lang={lang} className="block truncate text-[1.0625rem] font-semibold">
          {label}
        </span>
        {detail && <span className="mt-0.5 block text-[0.9375rem] text-muted-foreground">{detail}</span>}
      </span>
    </>
  );
  const row = "flex min-h-14 min-w-0 grow items-center gap-4 rounded-[0.875rem] px-2.5 py-2.5 text-left";
  return (
    <li className={cn("flex items-center rounded-[0.875rem]", selected && "bg-white/8", onClick && "hover:bg-white/8")}>
      {onClick ? (
        <button type="button" onClick={onClick} aria-current={selected || undefined} className={row}>
          {words}
          {end === undefined && <ChevronRightIcon className="size-4.5 shrink-0 text-muted-foreground" />}
        </button>
      ) : (
        <div className={row}>{words}</div>
      )}
      {end && <span className="mr-2.5 shrink-0">{end}</span>}
    </li>
  );
}
