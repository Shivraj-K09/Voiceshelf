import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Player } from "@/components/player/demo-player";
import { books } from "@/lib/demo/demo-books";

type Props = PageProps<"/listen/[book]">;

export function generateStaticParams() {
  return Object.keys(books).map((book) => ({ book }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const book = books[(await params).book];
  return { title: book?.shortTitle ?? book?.title };
}

async function Listen({ params }: Pick<Props, "params">) {
  const { book } = await params;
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
