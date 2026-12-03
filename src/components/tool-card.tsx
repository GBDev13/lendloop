"use client";

import { useState, type ReactNode } from "react";
import { useConvexMutation } from "@convex-dev/react-query";
import { useMutation } from "@tanstack/react-query";
import { Ellipsis, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import type { Category, Condition } from "@convex/lib/constants";
import {
  AvailabilityBadge,
  CategoryTag,
  ConditionMeter,
} from "@/components/badges";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { CATEGORY_ICONS, categoryHue } from "@/lib/categories";
import { toastError } from "@/lib/errors";
import { cn } from "@/lib/utils";

export type ToolCardData = {
  _id: Id<"tools">;
  name: string;
  category: Category;
  condition: Condition;
  description: string;
  availability: "available" | "on_loan";
  onLoanUntil?: string;
};

export function ToolCard({
  tool,
  meta,
  footer,
  onEdit,
  canRemove = false,
}: {
  tool: ToolCardData;
  meta?: ReactNode;
  footer?: ReactNode;
  onEdit?: () => void;
  canRemove?: boolean;
}) {
  const [confirmingRemoval, setConfirmingRemoval] = useState(false);
  const remove = useMutation({
    mutationFn: useConvexMutation(api.tools.remove),
    onSuccess: () => toast.success(`${tool.name} was removed`),
    onError: toastError,
  });

  const Icon = CATEGORY_ICONS[tool.category];
  const onLoan = tool.availability === "on_loan";

  return (
    <article
      style={categoryHue(tool.category)}
      className="hue group flex h-full flex-col overflow-hidden rounded-2xl border bg-card transition-[box-shadow,translate] duration-200 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-foreground/5"
    >
      <div className="relative grid h-28 place-items-center bg-(--hue-tint) text-(--hue-ink)">
        <Icon
          strokeWidth={1.25}
          aria-hidden="true"
          className={cn(
            "size-14 transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6",
            onLoan && "opacity-40",
          )}
        />
        <CategoryTag
          category={tool.category}
          className="absolute top-3 left-3"
        />
        <div className="absolute top-2.5 right-2.5">
          <AvailabilityBadge
            availability={tool.availability}
            onLoanUntil={tool.onLoanUntil}
          />
        </div>
      </div>

      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-start justify-between gap-2">
          <h2 className="text-lg leading-snug font-semibold">{tool.name}</h2>
          {onEdit || canRemove ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon-xs"
                  className="-mr-1.5"
                  aria-label={`Actions for ${tool.name}`}
                >
                  <Ellipsis />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                className="w-auto whitespace-nowrap"
              >
                {onEdit ? (
                  <DropdownMenuItem onSelect={onEdit}>
                    <Pencil />
                    Edit
                  </DropdownMenuItem>
                ) : null}
                {canRemove ? (
                  <DropdownMenuItem
                    variant="destructive"
                    onSelect={() => setConfirmingRemoval(true)}
                  >
                    <Trash2 />
                    Remove listing
                  </DropdownMenuItem>
                ) : null}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
        </div>
        <p className="mt-1 mb-4 line-clamp-2 text-sm text-muted-foreground">
          {tool.description}
        </p>

        <div className="mt-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-dashed pt-3">
          <ConditionMeter condition={tool.condition} />
          {meta}
        </div>
        {footer ? <div className="pt-3">{footer}</div> : null}
      </div>

      <ConfirmDialog
        open={confirmingRemoval}
        onOpenChange={setConfirmingRemoval}
        title={`Remove ${tool.name}?`}
        description="It disappears from the list and open requests are declined. A loan that is already approved stays active until the tool is returned."
        confirmLabel="Remove listing"
        destructive
        onConfirm={() => remove.mutate({ toolId: tool._id })}
      />
    </article>
  );
}

export function ToolCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-2xl border bg-card">
      <Skeleton className="h-28 rounded-none" />
      <div className="p-4">
        <Skeleton className="h-6 w-2/3" />
        <Skeleton className="mt-3 h-4 w-full" />
        <Skeleton className="mt-1.5 h-4 w-4/5" />
        <div className="mt-5 flex justify-between">
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-6 w-24 rounded-full" />
        </div>
        <Skeleton className="mt-4 h-8 w-full" />
      </div>
    </div>
  );
}

export function ToolGridSkeleton({ label }: { label: string }) {
  return (
    <div
      className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
      role="status"
      aria-label={label}
    >
      {Array.from({ length: 6 }, (_, i) => (
        <ToolCardSkeleton key={i} />
      ))}
    </div>
  );
}
