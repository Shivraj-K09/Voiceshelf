"use client";

import { useState } from "react";
import Link from "next/link";
import { MenuIcon, PlayIcon, PlusIcon, XIcon } from "lucide-react";
import { Logo } from "@/components/shared/logo";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTitle } from "@/components/ui/dialog";

const sections = [
  { href: "#how-it-works", label: "How it works" },
  { href: "#languages", label: "Languages" },
  { href: "#stories", label: "Stories" },
  { href: "#questions", label: "Questions" },
];

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  return (
    <header className="absolute inset-x-0 top-0 z-10 grid h-14 grid-cols-[1fr_auto] items-center px-5 lg:h-18 lg:grid-cols-[1fr_auto_1fr] lg:px-30">
      <Logo />
      <nav aria-label="Main" className="hidden gap-7.5 text-[0.9063rem] lg:flex">
        {sections.map(({ href, label }) => (
          <Link key={href} href={href} className="rounded-sm underline-offset-6 hover:underline">
            {label}
          </Link>
        ))}
      </nav>
      <div className="hidden items-center gap-4.5 justify-self-end md:flex">
        <Link href="/books" className="rounded-sm text-[0.9375rem] font-medium underline-offset-6 hover:underline">
          My books
        </Link>
        <Link
          href="/add"
          className={buttonVariants({ variant: "dark", size: "small", className: "h-9 rounded-lg px-3.5" })}
        >
          Add a book
        </Link>
      </div>
      <Button
        variant="ghost"
        size="icon-lg"
        className="-mr-2.5 size-11 hover:bg-black/5 md:hidden"
        aria-label="Open menu"
        onClick={() => setOpen(true)}
      >
        <MenuIcon className="size-5.5" />
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          showCloseButton={false}
          className="top-0 left-0 flex h-dvh max-w-none translate-none flex-col gap-0 overflow-y-auto rounded-none bg-[linear-gradient(#8fa6ee,#bdbdf2_45%,#f0c9dc)] px-5 pt-0 pb-8 text-base ring-0 sm:max-w-none"
        >
          <DialogTitle className="sr-only">Menu</DialogTitle>
          <div className="flex h-14 shrink-0 items-center justify-between">
            <Logo />
            <DialogClose
              render={<Button variant="ghost" size="icon-lg" className="-mr-2.5 size-11" aria-label="Close menu" />}
            >
              <XIcon className="size-5.5" />
            </DialogClose>
          </div>
          <nav
            aria-label="Menu"
            className="mt-6 flex flex-col font-heading text-[1.75rem] font-semibold tracking-tight"
          >
            {[...sections, { href: "/books", label: "My books" }].map(({ href, label }) => (
              <Link key={href} href={href} onClick={close} className="py-3.5">
                {label}
              </Link>
            ))}
          </nav>
          <div className="mt-auto grid gap-2 pt-10">
            <Link href="/add" className={buttonVariants({ variant: "dark", size: "bar" })}>
              <PlusIcon /> Add your book
            </Link>
            <Link href="#listen" onClick={close} className={buttonVariants({ variant: "light", size: "bar" })}>
              <PlayIcon /> Play the free story
            </Link>
          </div>
        </DialogContent>
      </Dialog>
    </header>
  );
}
