import { isPiece } from "@/lib/play/music";

/**
 * Hands out one piece from Kevin MacLeod's site. It passes through here so the browser may change its volume, also on an
 * iPhone, and so our own cache keeps it. About a minute is enough, because music never stays longer.
 */
export async function GET(_: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  if (!isPiece(file)) return new Response(null, { status: 404 });
  const source = "https://incompetech.com/music/royalty-free/mp3-royaltyfree/" + encodeURIComponent(file);
  const piece = await fetch(source, {
    headers: { Range: "bytes=0-2399999" },
    signal: AbortSignal.timeout(20_000),
  })
    .then((response) => (response.ok ? response.arrayBuffer() : undefined))
    .catch(() => undefined);
  if (!piece) return new Response(null, { status: 502 });
  return new Response(piece, {
    headers: {
      "Content-Type": "audio/mpeg",
      "Cache-Control": "public, max-age=86400, s-maxage=31536000, immutable",
    },
  });
}
