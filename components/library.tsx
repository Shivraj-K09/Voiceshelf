"use client";

import { useState, type ReactNode } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { EllipsisIcon, ListIcon, PlayIcon, Trash2Icon } from "lucide-react";
import { Jacket } from "@/components/book-cover";
import { Portrait } from "@/components/character";
import { Panel, PanelList, PanelMessage, PanelRow } from "@/components/panel";
import { GroupPhoto, KeyField, Lead, MainAction, Meta, Notice, Screen, ScreenTitle, TextAction } from "@/components/screen";
import { Button } from "@/components/ui/button";
import { cast, type CastId } from "@/lib/story";

type SavedBook = { title: string; detail: string; action: string; href: string; cover: ReactNode };

function SmallCover({ label, color, face }: { label: string; color: string; face: CastId }) {
  return (
    <span className="flex h-23.5 w-18 shrink-0 flex-col items-center justify-between rounded-md pt-3.75 pb-3 lg:h-28.5 lg:w-22.25" style={{ backgroundColor: color }}>
      <Portrait kind={cast[face].kind} color={cast[face].color} className="size-11.75 bg-white/85 lg:size-14.25" />
      <span className="text-[0.6875rem] font-bold text-white uppercase lg:text-xs">{label}</span>
    </span>
  );
}

const savedBooks: SavedBook[] = [
  {
    title: "Night Signal",
    detail: "Chapter 12  ·  9:18",
    action: "Continue listening",
    href: "/listen/night-signal?at=9:18",
    cover: <Jacket label="Night" title="Signal" className="-mb-2 h-25.5 lg:h-31" />,
  },
  {
    title: "Field Notes",
    detail: "37% complete",
    action: "Continue listening",
    href: "/listen/field-notes",
    cover: <SmallCover label="Field" color="#1e4d3b" face="hale" />,
  },
  {
    title: "Lilac Hill",
    detail: "Finished",
    action: "Listen again",
    href: "/listen/night-signal",
    cover: <SmallCover label="Lilac" color="#763860" face="stranger" />,
  },
];

/** Books kept on this device. */
export function Library() {
  return <LibraryScreen key={useRouter().bfcacheId} />;
}

function LibraryScreen() {
  const router = useRouter();
  const address = useSearchParams();
  const [books, setBooks] = useState(address.has("empty") ? [] : savedBooks);
  const [selected, setSelected] = useState<SavedBook>();
  const [panel, setPanel] = useState<"options" | "remove">();
  const [resuming, setResuming] = useState(address.has("resume"));
  const [key, setKey] = useState("");
  const [keyVisible, setKeyVisible] = useState(false);

  const close = () => setPanel(undefined);

  if (resuming) {
    const [book] = savedBooks;
    return (
      <Screen closeHref="/books">
        <Notice
          art={<Jacket label="Night" title="Signal" className="h-42.5 lg:h-59.25" />}
          title="Enter your key"
          form={
            <div className="mt-8 w-full max-w-142.5">
              <KeyField value={key} onChange={setKey} visible={keyVisible} onToggle={() => setKeyVisible(!keyVisible)} />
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
          <p className="text-[1.3125rem] font-bold lg:text-[1.75rem]">{book.title}</p>
          <Meta className="mt-1 lg:text-xl">{book.detail}</Meta>
        </Notice>
      </Screen>
    );
  }

  if (books.length === 0) {
    return (
      <Screen>
        <Notice
          art={<GroupPhoto members={["narrator"]} mood="idle" className="w-64 text-[10.8rem] lg:w-64 lg:text-[15.6rem]" />}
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

  return (
    <Screen>
      <div className="mt-11.5 w-full max-w-177.5 text-left lg:mt-21">
        <ScreenTitle className="text-[2.4375rem]">My books</ScreenTitle>
        <p className="mt-4.5 text-[1.0625rem] text-muted-foreground lg:mt-5 lg:text-[1.3125rem]">Saved on this device</p>
        <ul className="stagger mt-11 lg:mt-16">
          {books.map((book) => (
            <li key={book.title} className="mt-4.5 flex items-center gap-4 border-b pb-4 lg:mt-5 lg:gap-6.5">
              {book.cover}
              <div className="min-w-0 grow">
                <h3 className="truncate text-[1.3125rem] font-bold lg:text-[1.8125rem] lg:leading-tight">{book.title}</h3>
                <Meta>{book.detail}</Meta>
                <button
                  type="button"
                  onClick={() => (book === savedBooks[0] ? setResuming(true) : router.push(book.href))}
                  className="mt-1.5 font-bold text-leaf underline-offset-4 hover:underline lg:text-xl"
                >
                  {book.action}
                </button>
              </div>
              <Button variant="ghost" size="icon-lg" className="size-11 rounded-full" aria-label={`Options for ${book.title}`} onClick={() => {
                  setSelected(book);
                  setPanel("options");
                }}
              >
                <EllipsisIcon className="size-6" />
              </Button>
            </li>
          ))}
        </ul>
        <MainAction href="/add" className="mx-auto mt-20 flex max-w-none lg:mt-21 lg:max-w-110">
          Add your book
        </MainAction>
      </div>

      {selected && (
        <Panel open={panel === "options"} title={selected.title} onClose={close}>
          <PanelList>
            <PanelRow icon={PlayIcon} label={selected.action} onClick={() => router.push(selected.href)} />
            <PanelRow icon={ListIcon} label="Chapters" onClick={() => router.push("/listen/night-signal?at=9:18&view=chapters")} />
            <PanelRow icon={Trash2Icon} label="Remove from device" onClick={() => setPanel("remove")} />
          </PanelList>
        </Panel>
      )}
      {selected && (
        <Panel open={panel === "remove"} title="Remove book?" onClose={close}>
          <PanelMessage
            action={`Remove ${selected.title}`}
            onAction={() => {
              setBooks(books.filter((book) => book !== selected));
              close();
            }}
            other="Keep book"
            onOther={close}
          >
            {selected.title}, its saved audio and your place will be removed from this device. Your original file stays
            untouched.
          </PanelMessage>
        </Panel>
      )}
    </Screen>
  );
}
