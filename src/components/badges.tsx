import { ShieldCheck } from "lucide-react";
import {
  CATEGORY_LABELS,
  CONDITION_LABELS,
  type Category,
  type Condition,
  type LoanStatus,
} from "@convex/lib/constants";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { CATEGORY_ICONS, nameHue } from "@/lib/categories";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

export function CategoryTag({
  category,
  className,
}: {
  category: Category;
  className?: string;
}) {
  const Icon = CATEGORY_ICONS[category];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 font-mono text-[0.68rem] font-medium tracking-wider uppercase",
        className,
      )}
    >
      <Icon className="size-3.5" aria-hidden="true" />
      {CATEGORY_LABELS[category]}
    </span>
  );
}

const CONDITION_LEVELS: Record<Condition, number> = {
  like_new: 4,
  good: 3,
  fair: 2,
  well_used: 1,
};

const CONDITION_HINTS: Record<Condition, string> = {
  like_new: "Barely used, works like the day it was bought",
  good: "Normal signs of use, works well",
  fair: "Visibly used, does the job",
  well_used: "Has seen a lot of work, still usable",
};

const BAR_HEIGHTS = ["h-1.5", "h-2", "h-2.5", "h-3"];

// Four rising bars, like a signal meter: the more that are filled, the better
// the shape the tool is in.
export function ConditionMeter({ condition }: { condition: Condition }) {
  const level = CONDITION_LEVELS[condition];
  const fill =
    level >= 3 ? "bg-success" : level === 2 ? "bg-warning" : "bg-destructive";
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          tabIndex={0}
          className="inline-flex items-center gap-2 rounded-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          <span className="flex items-end gap-[3px]" aria-hidden="true">
            {BAR_HEIGHTS.map((height, index) => (
              <span
                key={height}
                className={cn(
                  "w-1 rounded-full",
                  height,
                  index < level ? fill : "bg-foreground/15",
                )}
              />
            ))}
          </span>
          <span className="text-xs font-medium">
            <span className="sr-only">Condition: </span>
            {CONDITION_LABELS[condition]}
          </span>
        </span>
      </TooltipTrigger>
      <TooltipContent>{CONDITION_HINTS[condition]}</TooltipContent>
    </Tooltip>
  );
}

export function AvailabilityBadge({
  availability,
  onLoanUntil,
}: {
  availability: "available" | "on_loan";
  onLoanUntil?: string;
}) {
  if (availability === "available") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-card px-2 py-0.5 text-xs font-medium text-success shadow-xs">
        <span className="relative flex size-1.5" aria-hidden="true">
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-success opacity-60 motion-reduce:hidden" />
          <span className="relative inline-flex size-1.5 rounded-full bg-success" />
        </span>
        Available
      </span>
    );
  }
  return (
    <span className="stamp bg-card text-warning">
      Out{onLoanUntil ? ` · back ${formatDate(onLoanUntil)}` : ""}
    </span>
  );
}

const STATUS_LABELS: Record<LoanStatus, string> = {
  pending: "Pending",
  approved: "Approved",
  declined: "Declined",
  cancelled: "Cancelled",
  returned: "Returned",
};

const STATUS_STYLES: Record<LoanStatus, string> = {
  pending: "text-warning",
  approved: "text-success",
  declined: "text-muted-foreground",
  cancelled: "text-muted-foreground",
  returned: "text-primary",
};

export function LoanStatusBadge({
  status,
  isOverdue,
}: {
  status: LoanStatus;
  isOverdue: boolean;
}) {
  if (isOverdue) return <span className="stamp text-destructive">Overdue</span>;
  return (
    <span className={cn("stamp", STATUS_STYLES[status])}>
      {STATUS_LABELS[status]}
    </span>
  );
}

export function TrustedBadge({
  className,
  compact = false,
}: {
  className?: string;
  compact?: boolean;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          tabIndex={0}
          className={cn(
            "inline-flex items-center gap-1 rounded-sm text-xs font-medium text-primary outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
            className,
          )}
        >
          <ShieldCheck className="size-3.5" aria-hidden="true" />
          <span className={compact ? "sr-only" : undefined}>
            Trusted lender
          </span>
        </span>
      </TooltipTrigger>
      <TooltipContent>Marked as trusted by a LendLoop admin</TooltipContent>
    </Tooltip>
  );
}

export function PersonAvatar({
  name,
  className,
}: {
  name: string;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      style={nameHue(name)}
      className={cn(
        "hue grid size-6 shrink-0 place-items-center rounded-full bg-(--hue-tint) text-[0.7rem] font-semibold text-(--hue-ink) ring-1 ring-(--hue-line)",
        className,
      )}
    >
      {name.trim().charAt(0).toUpperCase() || "?"}
    </span>
  );
}
