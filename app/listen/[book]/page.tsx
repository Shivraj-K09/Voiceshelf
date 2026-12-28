import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Player } from "@/components/player/demo-player";
import { SamplePlayer } from "@/components/player/book-player";
import { books } from "@/lib/demo/demo-books";

/** This one was made by the app itself, so it opens in the player for people's own books. */
const jungle = "the-jungle-book";

type Props = PageProps<"/listen/[book]">;

export function generateStaticParams() {
  return [...Object.keys(books), jungle].map((book) => ({ book }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const slug = (await params).book;
  if (slug === jungle) return { title: "The Jungle Book" };
  const book = books[slug];
  return { title: book?.shortTitle ?? book?.title };
}

async function Listen({ params }: Pick<Props, "params">) {
  const { book } = await params;
  if (book === jungle) return <SamplePlayer />;
  if (!books[book]) notFound();
  return <Player slug={book} />;
}

export default function ListenPage({ params }: Props) {
  return (
    <Suspense>
      <Listen params={params} />
    </Suspense>
  );
}
