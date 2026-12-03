"use client";

import { useState, type ReactNode } from "react";
import { useConvexMutation } from "@convex-dev/react-query";
import { useMutation } from "@tanstack/react-query";
import type { FunctionReference } from "convex/server";
import type { LucideIcon } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { toast } from "sonner";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import type { LoanStatus } from "@convex/lib/constants";
import {
  LoanStatusBadge,
  PersonAvatar,
  TrustedBadge,
} from "@/components/badges";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { LoanActivity, type ActivityItem } from "@/components/loan-activity";
import { StaggerItem, StaggerList } from "@/components/motion";
import { EmptyState, ErrorState } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { useToday } from "@/hooks/use-today";
import { toastError } from "@/lib/errors";
import { countDays, formatDateRange, pluralize } from "@/lib/format";
import { cn } from "@/lib/utils";

export type LoanView = {
  _id: Id<"loans">;
  toolName: string;
  counterpartName: string;
  counterpartTrusted: boolean;
  startDate: string;
  endDate: string;
  status: LoanStatus;
  isOverdue: boolean;
  activity: ActivityItem[];
};

type Perspective = "borrower" | "lender";
type LoanMutation = FunctionReference<
  "mutation",
  "public",
  { loanId: Id<"loans"> },
  null
>;

function ActionButton({
  mutation,
  loanId,
  successMessage,
  variant = "default",
  children,
}: {
  mutation: LoanMutation;
  loanId: Id<"loans">;
  successMessage: string;
  variant?: "default" | "outline";
  children: ReactNode;
}) {
  const action = useMutation({
    mutationFn: useConvexMutation(mutation),
    onSuccess: () => toast.success(successMessage),
    onError: toastError,
  });
  return (
    <Button
      variant={variant}
      size="sm"
      disabled={action.isPending}
      onClick={() => action.mutate({ loanId })}
    >
      {action.isPending ? <Spinner data-icon="inline-start" /> : null}
      {children}
    </Button>
  );
}

function CancelButton({ loan }: { loan: LoanView }) {
  const [confirming, setConfirming] = useState(false);
  const cancel = useMutation({
    mutationFn: useConvexMutation(api.loans.cancel),
    onSuccess: () => toast.success("Request cancelled"),
    onError: toastError,
  });
  return (
    <>
      <Button
        variant="outline"
        size="sm"
        disabled={cancel.isPending}
        onClick={() => setConfirming(true)}
      >
        Cancel request
      </Button>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Cancel this request?"
        description={`The owner will be told you no longer need the ${loan.toolName}.`}
        confirmLabel="Cancel request"
        destructive
        onConfirm={() => cancel.mutate({ loanId: loan._id })}
      />
    </>
  );
}

function LoanActions({
  loan,
  perspective,
}: {
  loan: LoanView;
  perspective: Perspective;
}) {
  if (perspective === "borrower") {
    return loan.status === "pending" ? <CancelButton loan={loan} /> : null;
  }
  if (loan.status === "pending") {
    return (
      <>
        <ActionButton
          mutation={api.loans.decline}
          loanId={loan._id}
          successMessage="Request declined"
          variant="outline"
        >
          Decline
        </ActionButton>
        <ActionButton
          mutation={api.loans.approve}
          loanId={loan._id}
          successMessage={`Approved. ${loan.counterpartName} has been notified.`}
        >
          Approve
        </ActionButton>
      </>
    );
  }
  if (loan.status === "approved") {
    return (
      <ActionButton
        mutation={api.loans.markReturned}
        loanId={loan._id}
        successMessage="Marked as returned"
      >
        Mark as returned
      </ActionButton>
    );
  }
  return null;
}

// Where the loan stands in time: a track from the first day to the last,
// filled up to today.
function LoanPeriod({ loan }: { loan: LoanView }) {
  const today = useToday();
  const total = countDays(loan.startDate, loan.endDate);
  const elapsed = countDays(loan.startDate, today);
  const active = loan.status === "approved";

  let progress = 0;
  let note = pluralize(total, "day");
  if (loan.status === "returned") {
    progress = 1;
  } else if (active && loan.isOverdue) {
    progress = 1;
    note = `${pluralize(elapsed - total, "day")} late`;
  } else if (active && elapsed >= 1) {
    progress = elapsed / total;
    note = `Day ${elapsed} of ${total}`;
  } else if (active) {
    note = `Starts in ${pluralize(1 - elapsed, "day")}`;
  }

  const fill = loan.isOverdue
    ? "bg-destructive"
    : loan.status === "returned"
      ? "bg-muted-foreground/40"
      : "bg-primary";

  return (
    <div className="mt-4">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="font-medium">
          {formatDateRange(loan.startDate, loan.endDate)}
        </span>
        <span
          className={cn(
            "text-xs text-muted-foreground",
            loan.isOverdue && "font-medium text-destructive",
          )}
        >
          {note}
        </span>
      </div>
      <div
        aria-hidden="true"
        className={cn(
          "mt-2 h-1.5 overflow-hidden rounded-full bg-foreground/10",
          loan.status === "pending" &&
            "bg-[repeating-linear-gradient(90deg,var(--border)_0_6px,transparent_6px_10px)]",
        )}
      >
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${Math.round(progress * 100)}%` }}
          transition={{ type: "spring", stiffness: 120, damping: 24 }}
          className={cn("h-full rounded-full", fill)}
        />
      </div>
    </div>
  );
}

function LoanCard({
  loan,
  perspective,
}: {
  loan: LoanView;
  perspective: Perspective;
}) {
  return (
    <article
      className={cn(
        "rounded-2xl border bg-card p-4",
        loan.isOverdue && "border-destructive/40",
      )}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <PersonAvatar
            name={loan.counterpartName}
            className="size-9 text-sm"
          />
          <div className="min-w-0">
            <h3 className="truncate text-base leading-tight font-semibold">
              {loan.toolName}
            </h3>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-sm text-muted-foreground">
              {perspective === "borrower"
                ? `From ${loan.counterpartName}`
                : `Requested by ${loan.counterpartName}`}
              {perspective === "borrower" && loan.counterpartTrusted ? (
                <TrustedBadge compact />
              ) : null}
            </p>
          </div>
        </div>
        <LoanStatusBadge status={loan.status} isOverdue={loan.isOverdue} />
      </div>

      <LoanPeriod loan={loan} />

      {loan.activity.length > 0 ? (
        <div className="mt-4 rounded-lg bg-muted/60 px-3 py-2.5">
          <LoanActivity items={loan.activity} viewer={perspective} />
        </div>
      ) : null}

      <div className="mt-4 flex flex-wrap justify-end gap-2 empty:hidden">
        <LoanActions loan={loan} perspective={perspective} />
      </div>
    </article>
  );
}

function LoanListSkeleton() {
  return (
    <div
      className="grid gap-4 md:grid-cols-2"
      role="status"
      aria-label="Loading requests"
    >
      {Array.from({ length: 4 }, (_, i) => (
        <div key={i} className="rounded-2xl border bg-card p-4">
          <div className="flex justify-between">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-5 w-16 rounded-full" />
          </div>
          <Skeleton className="mt-2 h-4 w-28" />
          <Skeleton className="mt-4 h-4 w-44" />
          <Skeleton className="mt-4 ml-auto h-7 w-28" />
        </div>
      ))}
    </div>
  );
}

// Groups loans by what the viewer can do with them: open requests first,
// then loans in progress, then everything that is finished.
export function LoanList({
  loans,
  error,
  onRetry,
  perspective,
  sections,
  empty,
}: {
  loans: LoanView[] | undefined;
  error: unknown;
  onRetry: () => void;
  perspective: Perspective;
  sections: { pending: string; approved: string; past: string };
  empty: {
    icon: LucideIcon;
    title: string;
    description: string;
    action?: ReactNode;
  };
}) {
  if (error) return <ErrorState error={error} onRetry={onRetry} />;
  if (loans === undefined) return <LoanListSkeleton />;
  if (loans.length === 0) return <EmptyState {...empty} />;

  const groups = [
    {
      title: sections.pending,
      items: loans.filter((loan) => loan.status === "pending"),
    },
    {
      title: sections.approved,
      items: loans.filter((loan) => loan.status === "approved"),
    },
    {
      title: sections.past,
      items: loans.filter(
        (loan) => loan.status !== "pending" && loan.status !== "approved",
      ),
    },
  ].filter((group) => group.items.length > 0);

  return (
    <div className="space-y-10">
      {groups.map((group) => (
        <section key={group.title} aria-label={group.title}>
          <h2 className="mb-3 flex items-center gap-2 font-mono text-xs font-medium tracking-wider text-muted-foreground uppercase">
            {group.title}
            <span className="rounded-full bg-secondary px-1.5 py-0.5 text-[0.65rem] text-secondary-foreground">
              {group.items.length}
            </span>
          </h2>
          <StaggerList className="grid gap-4 md:grid-cols-2">
            <AnimatePresence mode="popLayout" initial={false}>
              {group.items.map((loan) => (
                <StaggerItem key={loan._id}>
                  <LoanCard loan={loan} perspective={perspective} />
                </StaggerItem>
              ))}
            </AnimatePresence>
          </StaggerList>
        </section>
      ))}
    </div>
  );
}
