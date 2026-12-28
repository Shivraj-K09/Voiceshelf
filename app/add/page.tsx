import { Suspense } from "react";
import type { Metadata } from "next";
import { AddBook } from "@/components/books/add-book";

export const metadata: Metadata = { title: "Add your book" };

export default function AddPage() {
  return (
    <Suspense>
      <AddBook />
    </Suspense>
  );
}
