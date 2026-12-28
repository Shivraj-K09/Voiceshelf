"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowDownRightIcon, LibraryIcon, MenuIcon, PlayIcon, PlusIcon, XIcon } from "lucide-react";
import { cn } from "cn";
import { Logo, topBar } from "@/components/shared/logo";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTitle } from "@/components/ui/dialog";

const sections = [
  { href: "#how-it-works", label: "How it works" },
  { href: "#ask", label: "Ask questions" },
  { href: "#languages", label: "Languages" },
  { href: "#faq", label: "FAQ" },
];

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  return (
    <header className={cn(topBar, "relative z-10 grid-cols-[1fr_auto] lg:grid-cols-[1fr_auto_1fr]")}>
      <Logo />

      <nav aria-label="Main" className="hidden gap-14 text-[1.1875rem] font-bold lg:flex">
        {sections.map(({ href, label }) => (
          <Link key={href} href={href} className="underline-offset-6 hover:underline">
            {label}
          </Link>
        ))}
      </nav>

      <div className="hidden items-center gap-12 justify-self-end md:flex">
        <Link href="/books" className="text-[1.1875rem] font-bold text-leaf underline-offset-6 hover:underline">
          My books
        </Link>
        <Link href="/add" className={buttonVariants({ variant: "ink", size: "pill-sm", className: "lg:h-15.5" })}>
          <PlusIcon />
          Add your book
        </Link>
      </div>

      <Button
        variant="ghost"
        size="icon-lg"
        className="-mr-2.25 size-11 md:hidden"
        aria-label="Open menu"
        onClick={() => setOpen(true)}
      >
        <MenuIcon className="size-6.5" />
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          showCloseButton={false}
          className="top-0 left-0 flex h-dvh max-h-none max-w-none translate-none flex-col gap-0 overflow-y-auto rounded-none px-5.5 pt-0 pb-10 text-base ring-0 sm:max-w-none"
        >
          <DialogTitle className="sr-only">Menu</DialogTitle>
          <div className="flex h-20.5 shrink-0 items-center justify-between">
            <Logo />
            <DialogClose
              render={<Button variant="ghost" size="icon-lg" className="-mr-2.25 size-11" aria-label="Close menu" />}
            >
              <XIcon className="size-6" />
            </DialogClose>
          </div>
          <nav aria-label="Menu" className="mt-9 flex flex-col divide-y font-heading text-[1.8125rem] font-extrabold">
            {sections.map(({ href, label }) => (
              <Link key={href} href={href} onClick={close} className="flex items-center justify-between py-6">
                {label}
                <ArrowDownRightIcon className="size-6" />
              </Link>
            ))}
            <Link href="/books" onClick={close} className="flex items-center justify-between py-6">
              My books
              <LibraryIcon className="size-6" />
            </Link>
          </nav>
          <div className="mt-auto grid gap-4 pt-10">
            <Link href="/listen/the-last-train" className={buttonVariants({ size: "pill" })}>
              <PlayIcon className="size-5" />
              Hear a sample
            </Link>
            <Link href="/add" className={buttonVariants({ variant: "ink", size: "pill" })}>
              <PlusIcon className="size-5" />
              Add your book
            </Link>
          </div>
        </DialogContent>
      </Dialog>
    </header>
  );
}
