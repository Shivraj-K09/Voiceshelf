"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AudioLinesIcon,
  BookOpenIcon,
  BookmarkIcon,
  CheckIcon,
  GaugeIcon,
  LanguagesIcon,
  LibraryIcon,
  ListIcon,
  PlayIcon,
  SearchIcon,
  UsersIcon,
} from "lucide-react";
import { cn } from "cn";
import { Portrait } from "@/components/character";
import { Panel, PanelList, PanelMessage, PanelRow } from "@/components/panel";
import { Input } from "@/components/ui/input";
import { cast, chapters, languages, speeds, type Book, type CastId, type Language, type Scene } from "@/lib/story";
import type { PlayerView } from "@/components/player";

type PlayerPanelsProps = {
  view: PlayerView;
  book: Book;
  scene: Scene;
  free: boolean;
  language: Language;
  speed: string;
  /** Language or place waiting for a yes. */
  nextLanguage: Language;
  skipTo: string;
  open: (view: PlayerView) => void;
  close: () => void;
  onSpeed: (speed: string) => void;
  onLanguage: (language: Language) => void;
  onSwitch: () => void;
  onChapter: (number: number) => void;
  onReplay: () => void;
};

const plural = (count: number) => `${count} characters met`;

/** Every window that opens over the player. */
export function PlayerPanels(props: PlayerPanelsProps) {
  const { view, book, scene, free, language, speed, nextLanguage, skipTo, open, close } = props;
  const router = useRouter();
  const current = languages.find(({ code }) => code === language)!;
  const next = languages.find(({ code }) => code === nextLanguage)!;

  switch (view) {
    case "menu":
      return (
        <Panel title={free ? "Sample menu" : "Book menu"} onClose={close}>
          <PanelList>
            {!free && <PanelRow icon={ListIcon} label="Chapters" detail={scene.place} onClick={() => open("chapters")} />}
            <PanelRow
              icon={UsersIcon}
              label="Cast library"
              detail={free ? "Nora and Mr Hale" : plural(book.met.length)}
              onClick={() => open("cast")}
            />
            <PanelRow icon={GaugeIcon} label="Playback speed" detail={speed} onClick={() => open("speed")} />
            <PanelRow icon={LanguagesIcon} label="Listen in" detail={current.name} onClick={() => open("language")} />
            {free ? (
              <PanelRow icon={BookOpenIcon} label="Add your book" onClick={() => router.push("/add")} />
            ) : (
              <>
                <PanelRow icon={LibraryIcon} label="My books" onClick={() => router.push("/books")} />
                <PanelRow icon={BookmarkIcon} label="Save and leave" onClick={() => open("save")} />
              </>
            )}
          </PanelList>
        </Panel>
      );

    case "speed":
      return (
        <Panel title="Playback speed" onClose={close}>
          <PanelList>
            {speeds.map((option) => (
              <PanelRow
                key={option}
                icon={GaugeIcon}
                label={option === "1×" ? "1×   Normal" : option}
                selected={option === speed}
                end={option === speed ? AudioLinesIcon : undefined}
                onClick={() => props.onSpeed(option)}
              />
            ))}
          </PanelList>
        </Panel>
      );

    case "chapters":
      return (
        <Panel title="Chapters" onClose={close}>
          <PanelList>
            {chapters.map(({ number, title, detail, state }) => (
              <PanelRow
                key={number}
                icon={state === "done" ? CheckIcon : BookOpenIcon}
                label={title ? `${number}   ${title}` : `Chapter ${number}`}
                detail={detail}
                selected={state === "current"}
                end={state === "current" ? AudioLinesIcon : undefined}
                onClick={() => props.onChapter(number)}
              />
            ))}
          </PanelList>
          <p className="pt-3 pb-7 text-center text-muted-foreground lg:text-[1.1875rem]">New audio uses your Sarvam credits.</p>
        </Panel>
      );

    case "language":
      return (
        <Panel title="Listen in" onClose={close} className="md:w-180">
          <p className="mt-4 pl-1.75 text-muted-foreground lg:mt-5 lg:text-[1.3125rem]">
            {free ? "All three languages are free for this sample." : `Replay this line from its start at ${scene.from}.`}
          </p>
          <ul className="mt-8 grid gap-3.25 pb-10 lg:gap-4.75">
            {languages.map(({ code, name }) => (
              <PanelRow
                key={code}
                label={name}
                lang={code}
                selected={code === language}
                end={code === language ? CheckIcon : undefined}
                className={cn("px-6 lg:min-h-20.25", code !== language && "bg-secondary hover:bg-[#e6e0d2]")}
                onClick={() => props.onLanguage(code)}
              />
            ))}
          </ul>
        </Panel>
      );

    case "cast":
      return <CastLibrary met={book.met} speaking={scene.lines.map((line) => line.speaker)} onClose={close} />;

    case "go-to-page":
      return <GoToPage book={book} scene={scene} onClose={close} />;

    case "switch-language":
      return (
        <Panel title={`Switch to ${next.english}?`} onClose={close}>
          <PanelMessage action={`Switch to ${next.english}`} onAction={props.onSwitch} other={`Keep ${current.english}`} onOther={close}>
            We’ll use your Sarvam credits to prepare the same passage in {next.english}. Your place stays marked.
          </PanelMessage>
        </Panel>
      );

    case "translation-failed":
      return (
        <Panel title={`${next.english} isn’t ready`} onClose={close}>
          <PanelMessage action={`Continue in ${current.english}`} onAction={close} other={`Retry ${next.english}`} onOther={props.onSwitch}>
            The translation failed. The {current.english} audio is still ready at the same line.
          </PanelMessage>
        </Panel>
      );

    case "skip":
      return (
        <Panel title={`Skip to ${skipTo}?`} onClose={close}>
          <PanelMessage action="Prepare from here" onAction={() => open("buffering")} other={`Stay at ${scene.at}`} onOther={close}>
            This part isn’t ready yet. We’ll use your Sarvam credits to prepare about three minutes from here.
          </PanelMessage>
        </Panel>
      );

    case "two-voices":
      return (
        <Panel title="Two voices paused" onClose={close}>
          <PanelMessage action="Replay both voices" onAction={props.onReplay} other="Ask the narrator" onOther={() => open("ask")}>
            {scene.lines.map((line) => cast[line.speaker].name).join(" and ")} spoke together. Replay both voices from{" "}
            {scene.from} so you hear the full exchange.
          </PanelMessage>
        </Panel>
      );

    case "chapter-end":
      return (
        <Panel title="Chapter 12 complete" onClose={close}>
          <PanelMessage action="Play chapter 13 now" onAction={() => open("finished")} other="Stop here" onOther={() => open("save")}>
            Chapter 13 starts in 5 seconds. We’ll keep preparing the next few minutes as you listen.
          </PanelMessage>
        </Panel>
      );

    default:
      return null;
  }
}

function CastLibrary({ met, speaking, onClose }: { met: CastId[]; speaking: CastId[]; onClose: () => void }) {
  const [search, setSearch] = useState("");
  const [preview, setPreview] = useState<CastId>();
  const found = met.filter((id) => cast[id].name.toLowerCase().includes(search.trim().toLowerCase()));

  return (
    <Panel title="Cast library" shape="drawer" onClose={onClose}>
      <p className="mt-2 pl-1.75 text-muted-foreground lg:mt-4 lg:text-[1.1875rem]">{plural(met.length)} so far</p>
      <div className="relative mt-5 lg:mt-7">
        <SearchIcon className="pointer-events-none absolute inset-y-0 left-4 my-auto size-4.75 text-muted-foreground" />
        <Input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search by name"
          aria-label="Search by name"
          className="h-13.5 rounded-[1.0625rem] border-transparent bg-secondary pl-12 md:text-base lg:text-[1.1875rem]"
        />
      </div>
      <ul className="-mx-3 mt-6 grid gap-x-3 gap-y-2.5 pb-4 md:grid-cols-2">
        {found.map((id) => {
          const { name, role, kind, color } = cast[id];
          const active = preview ? preview === id : speaking.includes(id);
          const Icon = active ? AudioLinesIcon : PlayIcon;
          return (
            <li key={id} className={cn("flex items-center gap-4 rounded-[1.0625rem] p-2.5 pl-3", active && "bg-[#ffe9df]")}>
              <Portrait kind={kind} color={color} className="size-12.5" />
              <div className="min-w-0 grow">
                <p className="text-lg font-bold lg:text-[1.1875rem]">{id === "stranger" ? "The stranger" : name}</p>
                <p className="truncate text-sm text-muted-foreground lg:text-base">{role}</p>
              </div>
              <button
                type="button"
                aria-label={`Hear ${name}`}
                aria-pressed={active}
                onClick={() => setPreview(id)}
                className={cn("grid size-11 shrink-0 place-items-center rounded-full", active ? "bg-poppy text-white" : "bg-secondary hover:bg-[#e2dccd]")}
              >
                <Icon className="size-4.5" />
              </button>
            </li>
          );
        })}
      </ul>
      {found.length === 0 && <p className="py-8 text-center text-muted-foreground">No one by that name yet.</p>}
    </Panel>
  );
}

function GoToPage({ book, scene, onClose }: { book: Book; scene: Scene; onClose: () => void }) {
  const [, now = "1", total = "1"] = scene.place.match(/(\d+) of (\d+)/) ?? [];
  const [page, setPage] = useState(now);
  return (
    <Panel title="Go to page" onClose={onClose}>
      <PanelMessage action="Go to page" onAction={onClose} other={`Stay on page ${now}`} onOther={onClose}>
        <p className="font-story text-xl leading-[1.29] font-medium lg:text-[1.875rem]">{book.title}</p>
        <div className="relative mt-7 w-[min(38rem,80vw)] lg:mt-16">
          <Input
            type="number"
            min={1}
            max={Number(total)}
            value={page}
            onChange={(event) => setPage(event.target.value)}
            aria-label={`Page, 1 to ${total}`}
            className="h-16.75 rounded-[1.125rem] bg-card px-5 text-[1.375rem] font-bold md:text-[1.375rem]"
          />
          <span className="pointer-events-none absolute inset-y-0 right-12 grid place-items-center text-lg text-muted-foreground">of {total}</span>
        </div>
      </PanelMessage>
    </Panel>
  );
}
