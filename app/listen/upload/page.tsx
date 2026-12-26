import { Suspense } from "react";
import { UploadedPlayer } from "@/components/uploaded-player";

export default function Page() {
  return <Suspense><UploadedPlayer /></Suspense>;
}
