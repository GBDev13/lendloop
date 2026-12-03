import Link from "next/link";
import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 24"
      fill="none"
      aria-hidden="true"
      className={cn("h-6 w-8", className)}
    >
      <circle
        cx="11"
        cy="12"
        r="8"
        strokeWidth="3.5"
        className="stroke-primary"
      />
      <circle
        cx="21"
        cy="12"
        r="8"
        strokeWidth="3.5"
        className="stroke-marigold"
      />
      {/* Redraws the left ring over the right one so the two look linked. */}
      <path
        d="M 16.2 5.9 A 8 8 0 0 1 19 12"
        strokeWidth="3.5"
        strokeLinecap="round"
        className="stroke-primary"
      />
    </svg>
  );
}

export function Logo({
  href = "/",
  className,
}: {
  href?: string;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "inline-flex items-center gap-2 rounded-md font-heading text-lg font-semibold tracking-tight outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
        className,
      )}
    >
      <LogoMark />
      <span>
        Lend<span className="text-primary">Loop</span>
      </span>
    </Link>
  );
}
