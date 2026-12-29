import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { freeBooks } from "@/components/books/book-cover";
import { SamplePlayer } from "@/components/player/book-player";

type Props = PageProps<"/listen/[book]">;

export function generateStaticParams() {
  return Object.keys(freeBooks).map((book) => ({ book }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const slug = (await params).book;
  return { title: slug in freeBooks ? freeBooks[slug as keyof typeof freeBooks].title : undefined };
}

async function Listen({ params }: Pick<Props, "params">) {
  if (!((await params).book in freeBooks)) notFound();
  return <SamplePlayer />;
}

export default function ListenPage({ params }: Props) {
  return (
    <Suspense>
      <Listen params={params} />
    </Suspense>
  );
}
