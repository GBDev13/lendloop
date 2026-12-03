"use client";

import { useConvexMutation } from "@convex-dev/react-query";
import { useMutation } from "@tanstack/react-query";
import type { FunctionReturnType } from "convex/server";
import { CircleCheck, RotateCw } from "lucide-react";
import { toast } from "sonner";
import { api } from "@convex/_generated/api";
import { EmptyState } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { toastError } from "@/lib/errors";
import { pluralize, timeAgo } from "@/lib/format";

type Issues = FunctionReturnType<typeof api.admin.automationIssues>;

const EVENT_LABELS: Record<Issues["failedDeliveries"][number]["type"], string> =
  {
    "request.created": "New request",
    "request.approved": "Approval",
    "request.declined": "Decline",
    "request.cancelled": "Cancellation",
    "loan.returned": "Return",
  };

function FailedDelivery({
  delivery,
}: {
  delivery: Issues["failedDeliveries"][number];
}) {
  const retry = useMutation({
    mutationFn: useConvexMutation(api.admin.retryDelivery),
    onSuccess: () => toast.success("Notification queued again"),
    onError: toastError,
  });

  return (
    <li className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 px-4 py-3.5">
      <div className="min-w-0">
        <p className="font-medium">
          {EVENT_LABELS[delivery.type]} notice for {delivery.toolName}
        </p>
        <p className="mt-0.5 text-sm text-muted-foreground">
          Gave up after {pluralize(delivery.attempts, "attempt")} ·{" "}
          {timeAgo(delivery._creationTime)}
        </p>
        <p className="mt-1.5 font-mono text-xs break-words text-destructive">
          {delivery.lastError}
        </p>
      </div>
      <Button
        variant="outline"
        size="sm"
        disabled={retry.isPending}
        onClick={() => retry.mutate({ eventId: delivery._id })}
      >
        {retry.isPending ? (
          <Spinner data-icon="inline-start" />
        ) : (
          <RotateCw data-icon="inline-start" />
        )}
        Retry
      </Button>
    </li>
  );
}

function SectionTitle({ children }: { children: string }) {
  return (
    <h2 className="mb-3 font-mono text-xs font-medium tracking-wider text-muted-foreground uppercase">
      {children}
    </h2>
  );
}

export function AutomationIssues({ issues }: { issues: Issues }) {
  const { failedDeliveries, workflowFailures } = issues;

  if (failedDeliveries.length === 0 && workflowFailures.length === 0) {
    return (
      <EmptyState
        icon={CircleCheck}
        title="Automations are healthy"
        description="No notification is stuck and no workflow run has failed."
      />
    );
  }

  return (
    <div className="space-y-10">
      {failedDeliveries.length > 0 ? (
        <section>
          <SectionTitle>Notifications that never reached n8n</SectionTitle>
          <ul className="divide-y rounded-xl border bg-card">
            {failedDeliveries.map((delivery) => (
              <FailedDelivery key={delivery._id} delivery={delivery} />
            ))}
          </ul>
        </section>
      ) : null}

      {workflowFailures.length > 0 ? (
        <section>
          <SectionTitle>Failed workflow runs</SectionTitle>
          <ul className="divide-y rounded-xl border bg-card">
            {workflowFailures.map((failure) => (
              <li key={failure._id} className="px-4 py-3.5">
                <p className="font-medium">
                  {failure.workflowName}
                  {failure.nodeName ? (
                    <span className="font-normal text-muted-foreground">
                      {" "}
                      at {failure.nodeName}
                    </span>
                  ) : null}
                </p>
                <p className="mt-0.5 text-sm text-muted-foreground">
                  {timeAgo(failure._creationTime)}
                </p>
                <p className="mt-1.5 font-mono text-xs break-words text-destructive">
                  {failure.message}
                </p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
