"use client";

import type { ComponentProps, ReactNode } from "react";
import { ChevronRightIcon, XIcon, type LucideIcon } from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { MainAction, TextAction } from "./screen";

type PanelProps = {
  /** Keep the panel mounted and set this to false, so it can slide away. */
  open: boolean;
  title: string;
  onClose: () => void;
  /** "drawer" slides in from the right on large screens. */
  shape?: "card" | "drawer";
  className?: string;
  children: ReactNode;
};

/** A window over the player: a sheet from the bottom on phones, a card or drawer on larger screens. */
export function Panel({ open, title, onClose, shape = "card", className, children }: PanelProps) {
  const drawer = shape === "drawer";
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent
        showCloseButton={false}
        className={cn(
          "top-auto bottom-0 left-0 flex w-full max-w-none translate-none flex-col gap-0 overflow-y-auto rounded-none rounded-t-[1.9375rem] p-5 pt-6 text-base ring-0 sm:max-w-none",
          "shadow-[0_1.5rem_5rem_-1rem_rgb(33_28_38/0.35)] ease-glide data-closed:duration-200 data-open:duration-400",
          "max-md:data-closed:slide-out-to-bottom max-md:data-closed:zoom-out-100 max-md:data-open:fade-in-100 max-md:data-open:slide-in-from-bottom max-md:data-open:zoom-in-100",
          drawer
            ? "max-md:max-h-[90dvh] md:top-0 md:right-0 md:left-auto md:h-dvh md:max-h-none md:w-200 md:max-w-[92vw] md:rounded-none md:px-10 md:pt-8 md:data-closed:slide-out-to-right md:data-closed:zoom-out-100 md:data-open:fade-in-100 md:data-open:slide-in-from-right md:data-open:zoom-in-100"
            : "max-h-[90dvh] md:top-1/2 md:bottom-auto md:left-1/2 md:w-166 md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-[1.9375rem] md:p-4.75 md:pt-5.5 md:data-closed:slide-out-to-bottom-4 md:data-open:slide-in-from-bottom-8",
          className,
        )}
      >
        <div className="flex items-center justify-between pl-1.75">
          <DialogTitle
            className={cn(
              "text-[1.75rem] leading-[1.03] font-extrabold tracking-[-0.01em]",
              drawer ? "lg:text-[2.875rem]" : "lg:text-[2.375rem]",
            )}
          >
            {title}
          </DialogTitle>
          <DialogClose
            render={<Button variant="ghost" size="icon-lg" className="size-11 rounded-full" aria-label="Close" />}
          >
            <XIcon className="size-6" />
          </DialogClose>
        </div>
        <div key={title} className="animate-arrive">
          {children}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function PanelList({ className, ...props }: ComponentProps<"ul">) {
  return <ul className={cn("stagger mt-7 flex flex-col gap-1.5 pb-3 md:mt-6", className)} {...props} />;
}

type PanelRowProps = {
  icon?: LucideIcon;
  label: string;
  detail?: string;
  lang?: string;
  selected?: boolean;
  /** Icon at the end of the row. */
  end?: LucideIcon;
  className?: string;
  onClick: () => void;
};

export function PanelRow({
  icon: Icon,
  label,
  detail,
  lang,
  selected,
  end: End = ChevronRightIcon,
  className,
  onClick,
}: PanelRowProps) {
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        aria-current={selected || undefined}
        className={cn(
          "group/row flex min-h-16 w-full items-center gap-4 rounded-2xl px-3.5 py-2 text-left transition-[background-color,scale] duration-200 active:scale-[0.985] lg:min-h-17",
          selected ? "bg-accent" : "hover:bg-secondary/70",
          className,
        )}
      >
        {Icon && <Icon className="size-5.75 shrink-0 text-leaf" />}
        <span className="min-w-0 grow">
          <span lang={lang} className="block text-lg font-bold whitespace-pre-wrap lg:text-[1.3125rem]">
            {label}
          </span>
          {detail && (
            <span className="block text-sm whitespace-pre-wrap text-muted-foreground lg:text-base">{detail}</span>
          )}
        </span>
        <End className="size-5 shrink-0 text-leaf transition-transform duration-300 ease-glide group-hover/row:translate-x-1" />
      </button>
    </li>
  );
}

type PanelMessageProps = {
  children: ReactNode;
  action: string;
  onAction: () => void;
  other: string;
  onOther: () => void;
};

/** One sentence and two choices. */
export function PanelMessage({ children, action, onAction, other, onOther }: PanelMessageProps) {
  return (
    <div className="flex flex-col items-center px-3 pt-6 pb-6 text-center md:pt-4 md:pb-9">
      <div className="max-w-150 text-[1.0625rem] leading-[1.35] lg:text-[1.375rem]">{children}</div>
      <MainAction onClick={onAction} className="mt-10 max-w-none md:mt-20 md:max-w-104.5 lg:max-w-104.5">
        {action}
      </MainAction>
      <TextAction onClick={onOther} className="mt-2">
        {other}
      </TextAction>
    </div>
  );
}
