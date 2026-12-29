import Link from "next/link";
import { cn } from "cn";

/** Five books on a shelf. Their heights make a V and a sound wave. On dark pages they are all white. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 20" className={cn("h-5 w-6 fill-current", className)} aria-hidden>
      <rect x={0.7} width={3.7} height={16.7} rx={1.2} />
      <rect x={5.3} y={4.7} width={3.7} height={12} rx={1.2} className="fill-(--logo-a,currentColor)" />
      <rect x={10} y={8.7} width={3.7} height={8} rx={1.2} className="fill-(--logo-b,currentColor)" />
      <rect x={14.7} y={4.7} width={3.7} height={12} rx={1.2} className="fill-(--logo-c,currentColor)" />
      <rect x={19.3} width={3.7} height={16.7} rx={1.2} />
      <rect y={17.6} width={24} height={2} rx={1} />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <Link
      href="/"
      aria-label="Voiceshelf home"
      className={cn(
        "flex w-fit items-center gap-2.5 font-heading text-[1.05rem] font-semibold tracking-tight",
        className,
      )}
    >
      <LogoMark />
      Voiceshelf
    </Link>
  );
}
