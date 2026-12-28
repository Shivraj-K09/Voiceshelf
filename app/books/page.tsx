import { Suspense } from "react";
import type { Metadata } from "next";
import { Library } from "@/components/books/library";

export const metadata: Metadata = { title: "My books" };

export default function BooksPage() {
  return (
    <Suspense>
      <Library />
    </Suspense>
  );
}
