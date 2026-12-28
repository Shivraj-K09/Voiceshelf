import { Suspense } from "react";
import { UploadedPlayer } from "@/components/player/book-player";

export default function Page() {
  return (
    <Suspense>
      <UploadedPlayer />
    </Suspense>
  );
}
