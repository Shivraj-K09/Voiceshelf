"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { CheckIcon, LoaderCircleIcon, PlayIcon, PlusIcon, RotateCcwIcon, Trash2Icon } from "lucide-react";
import { cn } from "cn";
import { Logo } from "@/components/shared/logo";
import { storageMessage } from "@/lib/books/storage";
import { readCovers, removeBook } from "@/lib/books/library";
import { EmptyBook, freeBooks, RealBook, type CoverLook } from "./book-cover";
import { Panel } from "@/components/shared/panel";
import { Bookmark, Night, useCoverColour } from "@/components/shared/scene";
import { pageTitle } from "@/components/shared/screen";
import { Button, buttonVariants } from "@/components/ui/button";

type ShelfBook = CoverLook & {
  id: string;
  /** From 0 to 100. */
  progress: number;
  page?: number;
  /** Without it there is only a cover, and nothing to play. */
  href?: string;
  free?: boolean;
};

const freeShelf: ShelfBook[] = Object.entries(freeBooks).map(([slug, look]) => ({
  ...look,
  id: slug,
  progress: 0,
  href: "/listen/" + slug,
  free: true,
}));

// To look at a full shelf while designing. These books have no recordings.
const manyBooks: ShelfBook[] =
  "Sherlock Holmes,The Secret Garden,Dracula,Emma,Kim,Treasure Island,Little Women,Oliver Twist,Peter Pan,Gitanjali,Black Beauty,Heidi,Walden,Faust,Hamlet,Ulysses,Candide,Jane Eyre"
    .split(",")
    .map((title, i) => ({ id: "many-" + i, title, progress: [62, 100, 0, 23, 41][i % 5], page: i * 7 + 3 }));

const filters = [
  { name: "All", fits: () => true },
  { name: "In progress", fits: ({ progress }: ShelfBook) => progress > 0 && progress < 100 },
  { name: "Finished", fits: ({ progress }: ShelfBook) => progress === 100 },
];

/** Books kept on this device. */
export function Library() {
  return <Shelf key={useRouter().bfcacheId} />;
}

function Shelf() {
  const router = useRouter();
  const many = useSearchParams().get("preview") === "20";
  const [own, setOwn] = useState<ShelfBook[]>(many ? manyBooks : []);
  const [problem, setProblem] = useState("");
  const [filter, setFilter] = useState("All");
  const [picked, setPicked] = useState("");
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState("");
  const [opening, startOpening] = useTransition();

  useEffect(() => {
    if (many) return;
    let current = true;
    readCovers()
      .then((covers) => {
        if (!current) return;
        setOwn(
          covers.map(({ id, title, image, progress, page }) => ({
            id,
            title,
            image,
            page,
            progress: progress ?? 0,
            href: progress === undefined ? undefined : "/listen/upload?id=" + encodeURIComponent(id),
          })),
        );
      })
      .catch((error) => {
        if (current) setProblem(storageMessage(error, "open My books"));
      });
    return () => {
      current = false;
    };
  }, [many]);

  const books = [...own, ...freeShelf];
  const matching = books.filter(filters.find(({ name }) => name === filter)!.fits);
  const visible = matching.length ? matching : books;
  const book = visible.find(({ id }) => id === picked) ?? visible[0];
  const colour = useCoverColour(book);
  const crowded = books.length > 5;
  // The shelf goes on to the end of the row, also where no book stands.
  const places = visible.length + (filter === "All" ? 1 : 0);
  const free = (columns: number) => (columns - (places % columns)) % columns;
  const [freeOnPhones, freeOnLarge] = [free(3), free(crowded ? 7 : 6)];
  const finished = book.progress === 100;
  const Action = opening ? LoaderCircleIcon : finished ? RotateCcwIcon : PlayIcon;

  return (
    <Night cover={colour} quiet className="max-lg:[--ground:13.125rem]">
      <div className="flex min-h-dvh flex-col">
        <header className="flex h-16 items-center justify-between px-5.5 lg:h-19 lg:px-12">
          <Logo />
          <Link href="/add" className={buttonVariants({ variant: "dark", size: "small" })}>
            <PlusIcon /> Add<span className="-ml-0.5 max-sm:hidden">a book</span>
          </Link>
        </header>
        <main className="flex grow flex-col px-5.5 pt-3 lg:px-12 lg:pt-6">
          <div className="flex justify-between gap-x-6 gap-y-1 max-lg:flex-col lg:items-end">
            <h1 className={cn("text-[2rem] lg:text-[2.625rem]", pageTitle)}>My books</h1>
            <div role="group" aria-label="Show" className="-mx-2 flex lg:gap-2">
              {filters.map(({ name, fits }) => {
                const count = books.filter(fits).length;
                const on = name === (matching.length ? filter : "All");
                return (
                  <button
                    key={name}
                    aria-pressed={on}
                    disabled={!count}
                    className={cn(
                      "flex h-11 items-center gap-1.5 px-2 text-[0.9688rem] font-medium",
                      on ? "font-semibold" : "text-muted-foreground enabled:hover:text-foreground disabled:opacity-60",
                    )}
                    onClick={() => setFilter(name)}
                  >
                    {name} <span className="text-[0.875rem] font-normal opacity-60">{count}</span>
                  </button>
                );
              })}
            </div>
          </div>
          {problem && (
            <p role="alert" className="mt-4">
              {problem}{" "}
              <button className="font-semibold underline underline-offset-4" onClick={() => location.reload()}>
                Try again
              </button>
            </p>
          )}
          <ul
            className={cn(
              "-mx-2 grid grid-cols-3 pb-4 lg:-mx-4",
              crowded ? "lg:grid-cols-7 lg:pt-4" : "lg:my-auto lg:grid-cols-[repeat(6,1fr)] lg:pt-10",
            )}
          >
            {visible.map((item) => {
              const on = item === book;
              return (
                <li key={item.id} className="flex flex-col justify-end pt-6">
                  <button
                    type="button"
                    aria-label={`${item.title}, ${item.progress}%`}
                    aria-pressed={on}
                    onClick={() => setPicked(item.id)}
                    className="group flex justify-center rounded-md px-2.5 pb-0.5 outline-offset-4"
                  >
                    <RealBook
                      {...item}
                      className={cn(
                        "origin-bottom transition-transform duration-300 ease-glide",
                        crowded ? "w-23.5 lg:w-35.5" : "w-23.5 lg:w-46.5",
                        on ? "scale-[1.12]" : "group-hover:-translate-y-1.5",
                      )}
                    />
                  </button>
                  <Board />
                  <p
                    className={cn(
                      "relative flex h-10 items-center justify-center gap-1.5 text-[0.9063rem] lg:h-11",
                      on ? "font-semibold" : "text-muted-foreground",
                    )}
                  >
                    {on && <Bookmark className="-mt-2 h-7 animate-arrive" />}
                    {item.progress === 100 && <CheckIcon className="size-4" />}
                    {item.progress === 100
                      ? "Finished"
                      : item.progress
                        ? `${item.progress}%`
                        : item.free
                          ? "Free"
                          : "New"}
                  </p>
                </li>
              );
            })}
            {filter === "All" && (
              <li className="flex flex-col justify-end pt-6">
                <Link href="/add" className="group flex justify-center rounded-md px-2.5 pb-0.5 outline-offset-4">
                  <EmptyBook
                    title="Add a book"
                    className={cn(
                      "transition-transform duration-300 ease-glide group-hover:-translate-y-1.5",
                      crowded ? "w-23.5 lg:w-35.5" : "w-23.5 lg:w-46.5",
                    )}
                  />
                </Link>
                <Board />
                <span className="h-10 lg:h-11" />
              </li>
            )}
            {Array.from({ length: Math.max(freeOnPhones, freeOnLarge) }, (_, i) => (
              <li
                key={i}
                className={cn(
                  "flex-col justify-end",
                  i < freeOnPhones ? "flex" : "hidden",
                  i < freeOnLarge ? "lg:flex" : "lg:hidden",
                )}
                aria-hidden
              >
                <Board />
                <span className="h-10 lg:h-11" />
              </li>
            ))}
          </ul>
        </main>
        <footer className="sticky bottom-0 z-10 bg-(--deep) px-5.5 pt-2 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-[0_-0.5rem_1.25rem_var(--deep)] transition-colors duration-700 lg:px-12 lg:pt-3 lg:pb-9">
          <div className="flex items-center gap-4.5 text-[0.9063rem]">
            <span className="shrink-0 font-semibold max-lg:hidden">{book.page ? `Page ${book.page}` : "Start"}</span>
            <div
              className="relative flex h-8.5 grow items-center"
              role="progressbar"
              aria-label={`${book.title}, heard`}
              aria-valuenow={book.progress}
            >
              <span className="h-1.25 w-full overflow-hidden rounded-full bg-white/20">
                <span
                  className="block h-full rounded-full bg-glow transition-transform duration-900 ease-in-out will-change-transform"
                  style={{ transform: `translateX(${book.progress - 100}%)` }}
                />
              </span>
              {/* The graphics card moves both, so they stay smooth while the page changes its colour. */}
              <span
                className="absolute inset-0 transition-transform duration-900 ease-in-out will-change-transform"
                style={{ transform: `translateX(${book.progress}%)` }}
              >
                <Bookmark className="absolute top-1 -translate-x-1/2" />
              </span>
            </div>
            <span className="shrink-0 text-muted-foreground max-lg:hidden">{book.progress}%</span>
          </div>
          <div className="mt-2 grid items-center gap-3.5 lg:mt-7 lg:grid-cols-[1fr_auto_1fr]" aria-live="polite">
            <div className="flex min-w-0 items-center justify-between gap-4">
              <div className="min-w-0">
                <h2 className="truncate text-[1.125rem] font-semibold tracking-tight lg:text-[1.1875rem]">
                  {book.title}
                </h2>
                <p className="mt-0.5 text-[0.9375rem] text-muted-foreground">
                  {book.free ? "Free story" : !book.href ? "Only the cover is saved" : `Page ${book.page ?? 1}`}
                </p>
              </div>
              <span className="font-semibold text-glow lg:hidden">{book.progress}%</span>
            </div>
            <div className="flex gap-2 lg:contents">
              <Button
                variant="light"
                size="bar"
                className="grow"
                aria-busy={opening}
                disabled={opening || !book.href}
                onClick={() => startOpening(() => router.push(book.href!))}
              >
                <Action className={cn(opening && "motion-safe:animate-spin")} />
                {finished ? "Listen again" : book.progress ? "Continue listening" : "Start listening"}
              </Button>
              {!book.free && (
                <Button
                  variant="dark"
                  size="bar"
                  className="max-lg:w-13 max-lg:px-0 lg:justify-self-end"
                  aria-label={`Remove ${book.title}`}
                  onClick={() => {
                    setRemoveError("");
                    setRemoving(true);
                  }}
                >
                  <Trash2Icon />
                  <span className="max-lg:hidden">Remove</span>
                </Button>
              )}
            </div>
          </div>
        </footer>
      </div>

      <Panel open={removing} title="Remove this book?" onClose={() => setRemoving(false)}>
        <div className="space-y-6 px-2.5 pt-1 pb-1">
          <p className="leading-normal text-muted-foreground">
            {book.title}, its saved audio and your place will be removed from this device. Your own file stays where it
            is.
          </p>
          {removeError && <p role="alert">{removeError}</p>}
          <div className="flex flex-wrap gap-2">
            <Button
              variant="light"
              size="bar"
              onClick={async () => {
                try {
                  if (!many) await removeBook(book.id);
                } catch (error) {
                  setRemoveError(storageMessage(error, "remove this book"));
                  return;
                }
                setOwn(own.filter(({ id }) => id !== book.id));
                setRemoving(false);
              }}
            >
              <Trash2Icon /> Remove
            </Button>
            <Button variant="dark" size="bar" onClick={() => setRemoving(false)}>
              Keep it
            </Button>
          </div>
        </div>
      </Panel>
    </Night>
  );
}

/** Each book brings its own piece of the shelf, so a row of any length has one. */
function Board() {
  return (
    <span
      className="-mr-px h-2.25 bg-linear-to-b from-glow to-[color-mix(in_srgb,var(--glow)_68%,black)] shadow-[0_0.6rem_1.1rem_#00000059] [clip-path:inset(0_0_-2rem)] lg:h-3"
      aria-hidden
    />
  );
}
