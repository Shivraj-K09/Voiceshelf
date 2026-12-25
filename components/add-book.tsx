"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRightIcon, BookOpenIcon, CheckIcon, FileTextIcon, KeyRoundIcon, LoaderCircleIcon, PencilIcon } from "lucide-react";
import Link from "next/link";
import { cn } from "cn";
import { Jacket } from "@/components/book-cover";
import { GroupPhoto, KeyField, LanguageChoice, Lead, MainAction, Meta, Notice, Screen, ScreenTitle, TextAction } from "@/components/screen";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { languages, type Language } from "@/lib/story";

type Step = "file" | "cover" | "details" | "preparing" | "ready" | "unreadable" | "wrong-key";

const ACCEPTED = [".pdf", ".epub", ".docx", ".txt"];
const KEY_PAGE = "https://indus.sarvam.ai";
const stages = ["Read the opening pages", "Identify the speakers", "Create the first lines of audio"];

/** From choosing a file to pressing play. Starts over on every visit. */
export function AddBook() {
  return <AddBookSteps key={useRouter().bfcacheId} />;
}

function AddBookSteps() {
  const router = useRouter();
  const [step, setStep] = useState<Step>((useSearchParams().get("step") as Step) ?? "file");
  const [file, setFile] = useState("Night Signal.pdf");
  const [title, setTitle] = useState("Field Notes");
  const [language, setLanguage] = useState<Language>("en");
  const [key, setKey] = useState("");
  const [keyVisible, setKeyVisible] = useState(false);
  const [keyError, setKeyError] = useState("");
  const [dragging, setDragging] = useState(false);
  const [done, setDone] = useState(0);

  const preparing = step === "preparing";
  useEffect(() => {
    if (!preparing) return;
    const timer = setTimeout(() => (done < stages.length - 1 ? setDone(done + 1) : setStep("ready")), 1500);
    return () => clearTimeout(timer);
  }, [preparing, done]);

  const choose = (chosen?: File) => {
    if (!chosen) return;
    setFile(chosen.name);
    setStep(ACCEPTED.some((type) => chosen.name.toLowerCase().endsWith(type)) ? "details" : "unreadable");
  };

  const prepare = () => {
    if (!key.trim()) return setKeyError("Paste your Sarvam key first.");
    setDone(0);
    setStep("preparing");
  };

  const filePicker = (label: string, className?: string) => (
    <label className={cn(buttonVariants({ size: "pill" }), "cursor-pointer focus-within:ring-3 focus-within:ring-ring", className)}>
      {label}
      <input type="file" accept={ACCEPTED.join()} onChange={(event) => choose(event.target.files?.[0])} className="sr-only" />
    </label>
  );

  const keyField = (error = keyError) => (
    <KeyField
      value={key}
      onChange={(value) => {
        setKey(value);
        setKeyError("");
      }}
      visible={keyVisible}
      onToggle={() => setKeyVisible(!keyVisible)}
      error={error}
    />
  );

  switch (step) {
    case "file":
      return (
        <Screen key={step}>
          <ScreenTitle className="mt-18 text-[2.625rem] lg:mt-29 lg:text-[4.25rem]">Add your book</ScreenTitle>
          <Lead className="mt-6 lg:mt-10">Choose a file to turn into a full-cast audiobook.</Lead>
          <div
            onDragOver={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDragging(false);
              choose(event.dataTransfer.files[0]);
            }}
            className={cn(
              "mt-14 flex w-full max-w-193 flex-col items-center rounded-[1.875rem] border-2 border-dashed border-[#dcac8b] bg-[#fff4e8] px-5 py-8.5 transition-colors lg:mt-18.5 lg:pt-12 lg:pb-6",
              dragging && "border-primary bg-blush",
            )}
          >
            <BookOpenIcon className="size-12 text-primary" />
            <p className="mt-5 hidden text-xl font-medium md:block">Drop your book here or</p>
            {filePicker("Choose a file", "mt-6 md:mt-4")}
            <p className="mt-7 text-sm text-muted-foreground lg:mt-5.5 lg:text-[1.0625rem]">PDF, EPUB, DOCX, TXT or scanned pages</p>
          </div>
          <p className="mt-14 text-muted-foreground lg:mt-17 lg:text-lg">Listening to your own book requires a Sarvam API key.</p>
          <Link href="/listen/the-last-train" className={buttonVariants({ variant: "link", size: "text", className: "mt-3 lg:mt-3.5 lg:text-lg" })}>
            Try the free sample instead <ArrowRightIcon />
          </Link>
        </Screen>
      );

    case "cover":
      return (
        <Screen key={step}>
          <Notice
            art={<Jacket label="Scan" title={title.slice(0, 14)} color="#1e4d3b" className="h-48 lg:h-68.25" />}
            title="A cover for your scan"
            form={
              <div className="mt-12 w-full max-w-141.25 text-left">
                <label htmlFor="book-title" className="font-bold lg:text-[1.3125rem]">
                  Book title
                </label>
                <div className="relative mt-2.5">
                  <Input
                    id="book-title"
                    value={title}
                    onChange={(event) => setTitle(event.target.value)}
                    className="h-15 rounded-[0.875rem] border-[#d9d5ca] bg-card px-4.5 text-[1.1875rem] md:text-[1.1875rem]"
                  />
                  <PencilIcon className="pointer-events-none absolute inset-y-0 right-6 my-auto size-4.75" />
                </div>
              </div>
            }
            actions={
              <>
                <MainAction onClick={() => setStep("details")} className="max-w-none lg:max-w-141.25">
                  Use this cover
                </MainAction>
                <TextAction onClick={() => setStep("file")}>Choose another file</TextAction>
              </>
            }
          >
            <Lead className="lg:max-w-158">We found scanned pages without a cover. This jacket is just for your shelf.</Lead>
          </Notice>
        </Screen>
      );

    case "details":
      return (
        <Screen key={step}>
          <form
            className="mt-14 w-full max-w-149 text-left lg:mt-22"
            onSubmit={(event) => {
              event.preventDefault();
              prepare();
            }}
          >
            <div className="flex items-center gap-5 border-b pb-7 lg:gap-7.5 lg:pb-7.5">
              <Jacket label="Night" title="Signal" className="h-28 lg:h-34.75" />
              <div className="min-w-0">
                <h2 className="truncate text-[1.4375rem] font-bold lg:text-[2.0625rem]">{file}</h2>
                <Button type="button" variant="link" size="text" className="px-0" onClick={() => setStep("file")}>
                  Change book
                </Button>
              </div>
            </div>
            <p className="mt-10 mb-4 text-lg font-bold lg:mt-14 lg:mb-3.5 lg:text-[1.375rem]">Listen in</p>
            <LanguageChoice value={language} onChange={setLanguage} />
            <div className="mt-11 mb-3 flex items-center justify-between lg:mt-12.5">
              <label htmlFor="sarvam-key" className="text-lg font-bold lg:text-[1.375rem]">
                Sarvam API key
              </label>
              <a href={KEY_PAGE} target="_blank" rel="noreferrer" className="font-bold text-primary underline-offset-4 hover:underline lg:text-[1.1875rem]">
                Get a key ↗
              </a>
            </div>
            {keyField()}
            <p className="mt-4 text-[0.9375rem] leading-[1.35] text-muted-foreground lg:text-lg lg:leading-[1.3]">
              Your key stays in this tab. Sarvam charges for processing and audio. We prepare about 3 minutes ahead.
            </p>
            <Button type="submit" size="pill" className="mt-14 w-full lg:mt-19">
              Prepare my book
            </Button>
          </form>
        </Screen>
      );

    case "preparing":
      return (
        <Screen key={step}>
          <Jacket label="Night" title="Signal" className="mt-12 h-36.5 lg:mt-14 lg:h-51.75" />
          <ScreenTitle className="mt-8 lg:mt-10">Preparing voices</ScreenTitle>
          <p className="mt-5 text-[1.0625rem] text-muted-foreground lg:text-[1.3125rem]">{file}</p>
          <ol className="mt-12 flex w-76 flex-col gap-6 text-left lg:mt-14 lg:w-118.5 lg:gap-9">
            {stages.map((label, index) => {
              const finished = index < done;
              const current = index === done;
              return (
                <li key={label} className={cn("flex items-center gap-4 text-[1.0625rem] lg:text-[1.3125rem]", current ? "font-bold" : !finished && "text-muted-foreground")} aria-current={current ? "step" : undefined}>
                  <span className={cn("grid size-7.5 shrink-0 place-items-center rounded-full", finished ? "bg-leaf text-white" : current ? "bg-blush text-primary" : "bg-secondary")}>
                    {finished ? <CheckIcon className="size-4.5" /> : current && <LoaderCircleIcon className="size-5 motion-safe:animate-spin" />}
                  </span>
                  {label}
                </li>
              );
            })}
          </ol>
          <p className="mt-20 text-muted-foreground lg:mt-30 lg:text-xl">The next pages load as you listen.</p>
          <TextAction onClick={() => setStep("details")} className="mt-8 lg:mt-15">
            Cancel
          </TextAction>
        </Screen>
      );

    case "ready":
      return (
        <Screen key={step} title={file.replace(/\.\w+$/, "")} onBack={() => setStep("details")}>
          <ScreenTitle className="mt-14 lg:mt-17 lg:text-[4.25rem]">Here’s your narrator</ScreenTitle>
          <Lead className="mt-7 lg:mt-10 lg:max-w-none lg:text-[1.5625rem]">New characters join the shelf as you meet them in the story.</Lead>
          <GroupPhoto members={["narrator"]} mood="idle" className="mt-16 w-66.5 text-[13rem] lg:mt-17 lg:w-180 lg:text-[20.7rem]" />
          <p className="mt-8 text-[0.9375rem] text-muted-foreground lg:mt-12 lg:text-lg">Opening lines ready</p>
          <MainAction onClick={() => router.push(`/listen/night-signal?language=${language}`)} className="mt-3 lg:max-w-70">
            Start listening
          </MainAction>
          <Meta className="mt-11">
            {file.replace(/\.\w+$/, "")}  ·  {languages.find(({ code }) => code === language)!.name}  ·  AI voices
          </Meta>
        </Screen>
      );

    case "unreadable":
      return (
        <Screen key={step}>
          <Notice
            icon={FileTextIcon}
            title={file.toLowerCase().endsWith(".pdf") ? "Can’t read this PDF" : "Can’t read this file"}
            actions={
              <>
                {filePicker("Choose another file", "w-full max-w-71 lg:max-w-80")}
                <TextAction href="/listen/the-last-train">Try the free sample</TextAction>
              </>
            }
          >
            <Lead>Try an unlocked copy of the PDF or a clearer scan. You can also use EPUB, DOCX or TXT.</Lead>
          </Notice>
        </Screen>
      );

    case "wrong-key":
      return (
        <Screen key={step}>
          <Notice
            icon={KeyRoundIcon}
            title="Check your API key"
            form={
              <div className="mt-11 w-full max-w-149.5">
                <label htmlFor="sarvam-key" className="mb-3 block text-left text-[1.0625rem] font-bold lg:text-[1.3125rem]">
                  Sarvam API key
                </label>
                {keyField(keyError || "Invalid key")}
              </div>
            }
            actions={
              <>
                <MainAction onClick={prepare}>Check key</MainAction>
                <TextAction href={KEY_PAGE}>Get a key ↗</TextAction>
              </>
            }
          >
            <Lead>Sarvam couldn’t verify this key. Paste a valid key to keep going.</Lead>
          </Notice>
        </Screen>
      );
  }
}
