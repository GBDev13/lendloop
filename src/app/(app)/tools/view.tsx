"use client";

import { useState } from "react";
import { convexQuery } from "@convex-dev/react-query";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  Check,
  LayoutGrid,
  Plus,
  SearchX,
  type LucideIcon,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { api } from "@convex/_generated/api";
import {
  CATEGORIES,
  CATEGORY_LABELS,
  type Category,
} from "@convex/lib/constants";
import { PageHeader } from "@/components/app-shell";
import { PersonAvatar, TrustedBadge } from "@/components/badges";
import { StaggerItem, StaggerList } from "@/components/motion";
import {
  RequestDialog,
  type RequestableTool,
} from "@/components/request-dialog";
import { EmptyState, ErrorState } from "@/components/states";
import { ToolCard, ToolGridSkeleton } from "@/components/tool-card";
import { ToolFormDialog } from "@/components/tool-form-dialog";
import { Button } from "@/components/ui/button";
import { useCurrentUser } from "@/hooks/use-current-user";
import { useToday } from "@/hooks/use-today";
import { CATEGORY_ICONS } from "@/lib/categories";
import { cn } from "@/lib/utils";

type Filter = Category | "all";

function CategoryFilter({
  value,
  onChange,
}: {
  value: Filter;
  onChange: (value: Filter) => void;
}) {
  const options: { value: Filter; label: string; icon: LucideIcon }[] = [
    { value: "all", label: "All", icon: LayoutGrid },
    ...CATEGORIES.map((category) => ({
      value: category,
      label: CATEGORY_LABELS[category],
      icon: CATEGORY_ICONS[category],
    })),
  ];

  return (
    <div
      role="group"
      aria-label="Filter by category"
      className="-mx-4 mb-6 flex [scrollbar-width:none] gap-1.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0"
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(option.value)}
            className={cn(
              "relative inline-flex shrink-0 items-center gap-1.5 rounded-full border bg-card px-3 py-1.5 text-sm font-medium transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
              selected
                ? "border-transparent text-primary-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {selected ? (
              <motion.span
                layoutId="category-active"
                className="absolute inset-0 rounded-full bg-primary"
                transition={{ type: "spring", stiffness: 500, damping: 40 }}
              />
            ) : null}
            <option.icon className="relative size-3.5" aria-hidden="true" />
            <span className="relative">{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function ToolsView() {
  const today = useToday();
  const user = useCurrentUser();
  const [filter, setFilter] = useState<Filter>("all");
  const [listing, setListing] = useState(false);
  const [requesting, setRequesting] = useState<RequestableTool | null>(null);

  const {
    data: tools,
    error,
    refetch,
  } = useQuery({
    ...convexQuery(api.tools.list, {
      today,
      category: filter === "all" ? undefined : filter,
    }),
    // Keeps the current cards on screen while another category loads.
    placeholderData: keepPreviousData,
  });

  return (
    <>
      <PageHeader
        title="Tools"
        description="Everything your neighbors are lending."
        action={
          <Button onClick={() => setListing(true)}>
            <Plus data-icon="inline-start" />
            List a tool
          </Button>
        }
      />
      <CategoryFilter value={filter} onChange={setFilter} />

      {error ? (
        <ErrorState error={error} onRetry={() => refetch()} />
      ) : tools === undefined ? (
        <ToolGridSkeleton label="Loading tools" />
      ) : tools.length === 0 ? (
        <EmptyState
          icon={SearchX}
          title={
            filter === "all"
              ? "No tools listed yet"
              : `Nothing in ${CATEGORY_LABELS[filter]} yet`
          }
          description="List one of yours to get the shelf started."
          action={
            <Button variant="outline" onClick={() => setListing(true)}>
              List a tool
            </Button>
          }
        />
      ) : (
        <StaggerList className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <AnimatePresence mode="popLayout" initial={false}>
            {tools.map((tool) => (
              <StaggerItem key={tool._id}>
                <ToolCard
                  tool={tool}
                  canRemove={user?.role === "admin" && !tool.isMine}
                  meta={
                    <span className="flex min-w-0 items-center gap-1.5 text-sm text-muted-foreground">
                      <PersonAvatar name={tool.ownerName} />
                      <span className="truncate">
                        {tool.isMine ? "You" : tool.ownerName}
                      </span>
                      {tool.ownerTrusted ? <TrustedBadge compact /> : null}
                    </span>
                  }
                  footer={
                    tool.isMine ? null : tool.hasMyPendingRequest ? (
                      <Button variant="secondary" className="w-full" disabled>
                        <Check data-icon="inline-start" />
                        Request sent
                      </Button>
                    ) : (
                      <Button
                        variant="outline"
                        className="w-full"
                        onClick={() => setRequesting(tool)}
                      >
                        Request to borrow
                      </Button>
                    )
                  }
                />
              </StaggerItem>
            ))}
          </AnimatePresence>
        </StaggerList>
      )}

      <ToolFormDialog open={listing} onOpenChange={setListing} />
      {requesting ? (
        <RequestDialog
          tool={requesting}
          open
          onOpenChange={(open) => {
            if (!open) setRequesting(null);
          }}
        />
      ) : null}
    </>
  );
}
