"use client";

import { convexQuery } from "@convex-dev/react-query";
import { useQuery } from "@tanstack/react-query";
import { PackageOpen } from "lucide-react";
import { api } from "@convex/_generated/api";
import { CATEGORY_LABELS } from "@convex/lib/constants";
import { StaggerItem, StaggerList } from "@/components/motion";
import { EmptyState, ErrorState } from "@/components/states";
import { Skeleton } from "@/components/ui/skeleton";
import { useToday } from "@/hooks/use-today";
import { CATEGORY_ICONS, categoryHue } from "@/lib/categories";
import { cn } from "@/lib/utils";

const GRID = "grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4";

// Written out in full so Tailwind can see every class.
const SPANS = {
  base: ["", "col-span-1", "col-span-2"],
  md: ["", "md:col-span-1", "md:col-span-2", "md:col-span-3"],
  lg: ["", "lg:col-span-1", "lg:col-span-2", "lg:col-span-3", "lg:col-span-4"],
};

// How many columns each of `count` tiles takes so that every row of a
// `columns`-wide grid ends up full. Each row gets its share of widened tiles,
// and the wide slot moves one place along per row so they do not stack up.
function bentoSpans(count: number, columns: number): number[] {
  let extra = (columns - (count % columns)) % columns;
  // A list that already fits still gets one wide tile per row for rhythm.
  if (extra === 0 && columns > 2 && count >= columns * 2) extra = columns;

  const rows = (count + extra) / columns;
  const spans: number[] = [];
  for (let row = 0; row < rows; row++) {
    const wide = Math.ceil(extra / (rows - row));
    extra -= wide;
    const rowSpans = Array.from({ length: columns - wide }, () => 1);
    for (let k = 0; k < wide; k++) rowSpans[(row + k) % rowSpans.length]++;
    spans.push(...rowSpans);
  }
  return spans;
}

export function PublicToolListSkeleton() {
  return (
    <div className={GRID} role="status" aria-label="Loading available tools">
      {Array.from({ length: 8 }, (_, i) => (
        <Skeleton key={i} className="h-[4.25rem] rounded-2xl" />
      ))}
    </div>
  );
}

export function PublicToolList() {
  const today = useToday();
  const {
    data: tools,
    error,
    refetch,
  } = useQuery(convexQuery(api.tools.listPublic, { today }));

  if (error) return <ErrorState error={error} onRetry={() => refetch()} />;

  if (tools === undefined) return <PublicToolListSkeleton />;

  if (tools.length === 0) {
    return (
      <EmptyState
        icon={PackageOpen}
        title="Nothing on the shelf yet"
        description="Be the first to list a tool your neighbors can borrow."
      />
    );
  }

  const spans = {
    base: bentoSpans(tools.length, 2),
    md: bentoSpans(tools.length, 3),
    lg: bentoSpans(tools.length, 4),
  };

  return (
    <StaggerList className={GRID} role="list">
      {tools.map((tool, index) => {
        const Icon = CATEGORY_ICONS[tool.category];
        return (
          <StaggerItem
            key={`${tool.name}-${index}`}
            role="listitem"
            style={categoryHue(tool.category)}
            className={cn(
              "hue group flex items-center gap-3 rounded-2xl border border-(--hue-line) bg-(--hue-tint) p-3 text-(--hue-ink)",
              SPANS.base[spans.base[index]],
              SPANS.md[spans.md[index]],
              SPANS.lg[spans.lg[index]],
            )}
          >
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-card/70">
              <Icon
                strokeWidth={1.5}
                aria-hidden="true"
                className="size-6 transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6"
              />
            </span>
            <span className="min-w-0">
              <span className="block truncate font-heading text-base leading-tight font-semibold">
                {tool.name}
              </span>
              <span className="block font-mono text-[0.65rem] tracking-wider uppercase opacity-80">
                {CATEGORY_LABELS[tool.category]}
              </span>
            </span>
          </StaggerItem>
        );
      })}
    </StaggerList>
  );
}
