"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  CheckIcon,
  EllipsisIcon,
  ListIcon,
  LoaderCircleIcon,
  PlayIcon,
  PlusIcon,
  RotateCcwIcon,
  Trash2Icon,
} from "lucide-react";
import { Logo, topBar } from "@/components/shared/logo";
import { storageMessage } from "@/lib/books/storage";
import { readCovers, removeBook } from "@/lib/books/library";
import { Jacket, ShelfJacket } from "./book-cover";
import { Panel, PanelList, PanelMessage, PanelRow } from "@/components/shared/panel";
import { GroupPhoto, KeyField, Lead, MainAction, Meta, Notice, Screen, TextAction } from "@/components/shared/screen";
import { Button } from "@/components/ui/button";
import { books as stories, chapters } from "@/lib/demo/demo-books";

const savedBooks = [
  { slug: "night-signal", at: "9:18", color: "#192450", label: "Night", title: "Signal" },
  { slug: "field-notes", at: "9:18", color: "#1e4d3b", label: "Field", title: "Notes" },
  { slug: "the-last-train", at: null, color: "#763860", label: "The Last", title: "Train" },
].map(({ slug, at, color, label, title }) => {
  const story = stories[slug];
  const scene = story.scenes.find((item) => item.at === at);
  return {
    slug,
    title: story.shortTitle ?? story.title,
    detail: scene ? scene.place + "  ·  " + scene.at : "Finished",
    place: scene?.place,
    at,
    progress: scene?.heard ?? 100,
    finished: !at,
    action: at ? "Continue listening" : "Listen again",
    href: "/listen/" + slug + (at ? "?at=" + at : ""),
    cover: (
      <Jacket
        label={label}
        title={title}
        color={color}
        expression={slug === "field-notes" ? "curious" : at ? "smile" : "wink"}
        className="w-full drop-shadow-[0.18rem_0.3rem_0.12rem_#44261425]"
      />
    ),
  };
});

type SavedBook = (typeof savedBooks)[number];

// Layout preview only. These extra titles have no recordings.
const previewBooks = [
  "Paper Moon",
  "The Orchard",
  "River Road",
  "Quiet Hours",
  "Red Kite",
  "Sea Glass",
  "Blue Hills",
  "Small Worlds",
  "Winter Sun",
  "The Valley",
  "Wild Honey",
  "Hidden Lake",
  "Old Town",
  "Rain Songs",
  "The Atlas",
  "Amber Sky",
  "Long Way",
].map((title, i) => {
  const [label, name] = title.split(" ");
  const progress = [62, 100, 23, 81, 100, 46, 12][i % 7];
  const place = "Chapter " + Math.ceil(progress / 10);
  const color = ["#ad432c", "#396250", "#365b91", "#674883", "#a14451", "#157270", "#61443a"][i % 7];
  return {
    ...savedBooks[0],
    slug: "preview-" + i,
    title,
    progress,
    finished: progress === 100,
    detail: progress === 100 ? "Finished" : place,
    place,
    at: null,
    href: "",
    cover: (
      <Jacket
        label={label}
        title={name}
        color={color}
        expression={progress === 100 ? "wink" : i % 2 ? "curious" : "smile"}
        className="w-full drop-shadow-sm"
      />
    ),
  };
});

/** Books kept on this device. */
export function Library() {
  return <LibraryScreen key={useRouter().bfcacheId} />;
}

function LibraryScreen() {
  const router = useRouter();
  const address = useSearchParams();
  const [books, setBooks] = useState<SavedBook[]>(() =>
    address.has("empty") ? [] : address.get("preview") === "20" ? [...savedBooks, ...previewBooks] : savedBooks,
  );
  const [readError, setReadError] = useState("");
  const [deleteError, setDeleteError] = useState("");
  const [active, setActive] = useState(savedBooks[0]);
  const empty = address.has("empty");
  const preview = address.has("preview");
  useEffect(() => {
    if (empty || preview) return;
    let current = true;
    readCovers()
      .then((covers) => {
        if (!current) return;
        const local = covers.map(({ id, title, image, saved, progress, page }) => ({
          ...savedBooks[0],
          slug: "cover:" + id,
          title,
          progress: progress ?? 0,
          at: null,
          finished: progress === 100,
          action: progress === 100 ? "Listen again" : progress ? "Continue listening" : "Start listening",
          place: page ? "Page " + page : saved ? "Saved" : "Cover only",
          detail: progress === 100 ? "Finished" : page ? "Page " + page : saved ? "Saved" : "Cover only",
          href: progress === undefined ? "" : "/listen/upload?id=" + encodeURIComponent(id),
          cover: <ShelfJacket title={title} image={image} className="w-full drop-shadow-sm" />,
        }));
        if (local.length) {
          setBooks([...local, ...savedBooks]);
          setActive(local[0]);
        }
      })
      .catch((error) => {
        if (current) setReadError(storageMessage(error, "open My books"));
      });
    return () => {
      current = false;
    };
  }, [empty, preview]);
  const [filter, setFilter] = useState("All");
  const [selected, setSelected] = useState<SavedBook>();
  const [panel, setPanel] = useState<"options" | "remove">();
  const [resuming, setResuming] = useState(address.has("resume"));
  const [key, setKey] = useState("");
  const [keyVisible, setKeyVisible] = useState(false);

  const [loading, startTransition] = useTransition();
  const [opening, setOpening] = useState("");
  const close = () => setPanel(undefined);
  const listen = (book: SavedBook) => {
    close();
    if (book.slug === "night-signal") return setResuming(true);
    setOpening(book.slug);
    startTransition(() => router.push(book.href));
  };

  if (resuming) {
    const [book] = savedBooks;
    return (
      <Screen closeHref="/books">
        <Notice
          art={<Jacket label="Night" title="Signal" className="h-42.5 lg:h-59.25" />}
          title="Enter your key"
          form={
            <div className="mt-8 w-full max-w-142.5">
              <KeyField
                value={key}
                onChange={setKey}
                visible={keyVisible}
                onToggle={() => setKeyVisible(!keyVisible)}
              />
              <p className="mt-4.5 text-[0.9375rem] text-muted-foreground lg:text-lg">
                A key is needed for new audio and answers. It stays in this tab.
              </p>
            </div>
          }
          actions={
            <>
              <MainAction href={book.href}>Resume chapter 12</MainAction>
              <TextAction href={`${book.href}&offline`}>Play saved audio only</TextAction>
            </>
          }
        >
          <p className="text-lg font-bold lg:text-[1.75rem]">{book.title}</p>
          <Meta className="mt-1 lg:text-xl">{book.detail}</Meta>
        </Notice>
      </Screen>
    );
  }

  if (books.length === 0) {
    return (
      <Screen>
        <Notice
          art={
            <GroupPhoto members={["narrator"]} mood="idle" className="w-64 text-[10.8rem] lg:w-64 lg:text-[15.6rem]" />
          }
          title="My books"
          actions={
            <>
              <MainAction href="/add">Add your book</MainAction>
              <TextAction href="/listen/the-last-train">Hear a sample</TextAction>
            </>
          }
        >
          <Lead>Books you save on this device will appear here.</Lead>
        </Notice>
      </Screen>
    );
  }

  const filters = ["All", "In progress", "Finished"];
  const matching = books.filter(
    (item) => filter === "All" || (item.progress > 0 && item.finished === (filter === "Finished")),
  );
  const visible = matching.length ? matching : books;
  const book = visible.includes(active) ? active : visible[0];
  const busy = loading && opening === book.slug;
  const Action = busy ? LoaderCircleIcon : book.finished ? RotateCcwIcon : PlayIcon;
  const chapter = chapters.find((entry) => "Chapter " + entry.number === book.place);

  return (
    <div className="flex min-h-dvh flex-col">
      <header className={topBar + " grid-cols-[auto_1fr_auto] gap-3 max-sm:px-4 lg:gap-6"}>
        <Logo className="max-sm:text-[1rem]" />
        <h1 className="border-l border-foreground/20 pl-3 text-base font-bold sm:text-xl lg:pl-6 lg:text-2xl">
          My books
        </h1>
        <MainAction href="/add" className="h-11 w-auto gap-1 px-3 text-sm lg:h-12 lg:px-5 lg:text-base">
          <PlusIcon />
          <span className="hidden sm:inline">Add your book</span>
          <span className="sm:hidden">Add</span>
        </MainAction>
      </header>
      <main className="mx-auto w-full max-w-316 grow px-4 sm:px-8">
        {readError && (
          <p role="alert">
            {readError}{" "}
            <Button variant="link" size="text" onClick={() => location.reload()}>
              Retry
            </Button>
          </p>
        )}
        <nav aria-label="Filter books" className="mt-3 flex gap-1 border-b sm:gap-6">
          {filters.map((label) => {
            const count = books.filter(
              (item) => label === "All" || (item.progress > 0 && item.finished === (label === "Finished")),
            ).length;
            return (
              <button
                key={label}
                aria-pressed={label === (matching.length ? filter : "All")}
                disabled={!count}
                className="flex min-h-11 items-center gap-1 border-b-2 border-transparent px-2 text-sm font-semibold text-muted-foreground aria-pressed:border-poppy aria-pressed:text-foreground sm:text-base"
                onClick={() => setFilter(label)}
              >
                {label} <span className="text-xs text-muted-foreground">{count}</span>
              </button>
            );
          })}
        </nav>
        <div className="grid grid-cols-3 items-end overflow-x-clip pb-10 sm:grid-cols-4 lg:grid-cols-5">
          {visible.map((item, index) => (
            <div key={item.slug} className="group/slot relative flex justify-center pt-14 sm:pt-18">
              <div
                aria-hidden
                className="absolute bottom-0 left-0 hidden h-3 w-[100vw] max-sm:group-[:nth-child(3n+1)]/slot:block sm:max-lg:group-[:nth-child(4n+1)]/slot:block lg:group-[:nth-child(5n+1)]/slot:block border-t-[0.1875rem] border-[#f7ce95] bg-[#cb8851] shadow-[inset_0_-2px_#995c36,0_5px_7px_-3px_#61341244]  sm:h-4"
              />
              <button
                aria-label={item.title + ", " + item.detail}
                aria-pressed={item === book}
                onClick={() => setActive(item)}
                style={{ width: [79, 69, 75, 71, 78][index % 5] + "%" }}
                className="group relative mb-3 origin-bottom rounded-lg outline-offset-4 transition-transform duration-300 ease-glide hover:-translate-y-1 aria-pressed:scale-105 sm:mb-4"
              >
                <span className="absolute -top-7 left-1/2 flex -translate-x-1/2 items-center gap-1 text-xs font-semibold whitespace-nowrap text-leaf sm:text-sm">
                  {item.finished ? (
                    <>
                      <CheckIcon className="size-3.5" /> Finished
                    </>
                  ) : item.progress ? (
                    item.progress + "%"
                  ) : (
                    "New"
                  )}
                </span>
                <span className="block overflow-hidden">
                  <span className="block -mb-[9.5%]">{item.cover}</span>
                </span>
                {item === book && (
                  <span
                    aria-hidden
                    className="absolute -bottom-5 left-1/2 z-10 h-6 w-4 -translate-x-1/2 animate-pop bg-poppy [clip-path:polygon(0_0,100%_0,100%_100%,50%_72%,0_100%)] sm:-bottom-7 sm:h-8 sm:w-6"
                  />
                )}
              </button>
            </div>
          ))}
        </div>
      </main>
      <aside className="sticky bottom-0 z-20 border-t bg-background px-4 py-3 sm:px-5 sm:py-4 shadow-[0_-8px_30px_#39220d08]">
        <div
          key={book.slug}
          className="mx-auto flex max-w-300 animate-arrive items-center gap-3 sm:gap-12"
          aria-live="polite"
        >
          <div className="min-w-0 grow">
            <div className="flex items-center gap-3">
              <h3 className="truncate font-heading text-lg font-bold lg:text-[1.625rem]">{book.title}</h3>
              <Button
                variant="soft"
                size="icon-lg"
                className="size-9 rounded-full sm:size-10"
                aria-label={`Options for ${book.title}`}
                onClick={() => {
                  setSelected(book);
                  setPanel("options");
                }}
              >
                <EllipsisIcon className="size-5" />
              </Button>
            </div>
            {!book.href && book.progress === 0 ? (
              <p className="text-sm text-muted-foreground">
                {book.place === "Saved" ? "Book saved" : "Cover saved"} on this device. No audio yet.
              </p>
            ) : (
              <>
                <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1 text-[0.8125rem] text-muted-foreground sm:text-[clamp(14px,0.975rem,1rem)]">
                  <span>{book.finished ? "Finished" : chapter ? book.place + " · " + chapter.title : book.place}</span>
                  <span className="font-bold text-leaf">
                    {book.finished ? "100%" : (book.at ?? book.progress + "%")}
                  </span>
                </div>
                <div
                  className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-border"
                  role="progressbar"
                  aria-label={book.title + " progress"}
                  aria-valuenow={book.progress}
                >
                  <div
                    className={book.finished ? "h-full bg-leaf" : "h-full rounded-full bg-poppy"}
                    style={{ width: book.progress + "%" }}
                  />
                </div>
              </>
            )}
          </div>
          {(book.href || book.progress > 0) && (
            <Button
              variant="ink"
              size="pill-sm"
              className="h-12 text-sm max-sm:px-3 lg:h-12 lg:px-6 lg:text-[clamp(14px,0.975rem,1rem)]"
              onClick={() => listen(book)}
              aria-busy={busy}
              disabled={busy || !book.href}
            >
              <Action className={busy ? "motion-safe:animate-spin" : "max-sm:hidden"} />
              {!book.href ? (
                "Preview only"
              ) : busy ? (
                "Opening…"
              ) : (
                <>
                  <span className="sm:hidden">{book.finished ? "Replay" : "Continue"}</span>
                  <span className="hidden sm:inline">{book.action}</span>
                </>
              )}
            </Button>
          )}
        </div>
      </aside>

      {selected && (
        <Panel open={panel === "options"} title={selected.title} onClose={close}>
          <PanelList>
            {selected.href && <PanelRow icon={PlayIcon} label={selected.action} onClick={() => listen(selected)} />}
            {selected.slug === "night-signal" && (
              <PanelRow
                icon={ListIcon}
                label="Chapters"
                onClick={() => router.push(selected.href + "&view=chapters")}
              />
            )}
            {selected.slug === "field-notes" && (
              <PanelRow
                icon={ListIcon}
                label="Go to page"
                onClick={() => router.push(selected.href + "&view=go-to-page")}
              />
            )}
            <PanelRow
              icon={Trash2Icon}
              label="Remove from device"
              onClick={() => {
                setDeleteError("");
                setPanel("remove");
              }}
            />
          </PanelList>
        </Panel>
      )}
      {selected && (
        <Panel open={panel === "remove"} title="Remove book?" onClose={close}>
          <PanelMessage
            action={`Remove ${selected.title}`}
            onAction={async () => {
              try {
                if (selected.slug.startsWith("cover:")) await removeBook(selected.slug.slice(6));
              } catch (error) {
                setDeleteError(storageMessage(error, "remove this book"));
                return;
              }
              setBooks(books.filter((book) => book !== selected));
              if (active === selected) setActive(books.find((book) => book !== selected) ?? savedBooks[0]);
              close();
            }}
            other="Keep book"
            onOther={close}
          >
            {selected.title}, its saved audio and your place will be removed from this device. Your original file stays
            untouched.
            {deleteError && (
              <span className="block" role="alert">
                {deleteError}
              </span>
            )}
          </PanelMessage>
        </Panel>
      )}
    </div>
  );
}
