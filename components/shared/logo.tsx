import Link from "next/link";
import { cn } from "cn";

/** Every page's top bar uses this, so the logo never moves between pages. Add the grid columns yourself. */
export const topBar = "mx-auto grid h-20.5 w-full max-w-448 items-center px-5.5 lg:h-31.5 lg:px-8";

/** Five books on a shelf. Their heights make a V and a sound wave. */
export function Logo({ className }: { className?: string }) {
  return (
    <Link
      href="/"
      aria-label="Voiceshelf home"
      className={cn(
        "flex w-fit items-center gap-[0.3em] text-[1.35rem] leading-none font-extrabold tracking-[-0.03em] lg:text-[1.84rem]",
        className,
      )}
    >
      <svg viewBox="0 0 36 30" className="h-[1.12em] w-auto" aria-hidden>
        <rect x={1} width={5.8} height={25} rx={1.4} fill="#1e4d3b" />
        <rect x={8} y={7} width={5.8} height={18} rx={1.4} fill="#2f56d9" />
        <rect x={15} y={13} width={5.8} height={12} rx={1.4} fill="#f4502a" />
        <rect x={22} y={7} width={5.8} height={18} rx={1.4} fill="#ffc84a" />
        <rect x={29} width={5.8} height={25} rx={1.4} fill="#c9b6f7" />
        <rect y={26} width={36} height={3.6} rx={1} fill="#1b1b22" />
      </svg>
      Voiceshelf
    </Link>
  );
}
