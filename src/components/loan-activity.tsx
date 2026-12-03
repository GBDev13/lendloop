import { CircleAlert, CircleCheck, Clock } from "lucide-react";
import { timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";

export type ActivityItem = {
  event: string;
  status: "pending" | "delivered" | "failed" | "sent";
  at: number;
};

type Party = "lender" | "borrower";

const NOTICES: Record<string, { to: Party; about: string }> = {
  "request.created": { to: "lender", about: "the request" },
  "request.approved": { to: "borrower", about: "the approval" },
  "request.declined": { to: "borrower", about: "the decline" },
  "request.cancelled": { to: "lender", about: "the cancellation" },
  "loan.returned": { to: "borrower", about: "the return" },
};

const PARTY_LABELS: Record<Party, string> = {
  lender: "Owner",
  borrower: "Borrower",
};

function describe(item: ActivityItem, viewer?: Party): string {
  const when = timeAgo(item.at);
  if (item.event === "reminder.overdue") {
    if (item.status === "failed") return `Reminder could not be sent ${when}`;
    return viewer === "borrower"
      ? `You were sent a reminder ${when}`
      : `Borrower reminded ${when}`;
  }
  const notice = NOTICES[item.event];
  const subject = !notice
    ? "Notification"
    : notice.to === viewer
      ? `You were notified of ${notice.about}`
      : `${PARTY_LABELS[notice.to]} notified of ${notice.about}`;
  if (item.status === "pending") return `${subject}: sending`;
  if (item.status === "failed") return `${subject}: failed ${when}`;
  return `${subject} ${when}`;
}

// What the automations did for this loan, newest first.
// `viewer` is the side of the loan reading it; admins pass none.
export function LoanActivity({
  items,
  viewer,
}: {
  items: ActivityItem[];
  viewer?: "lender" | "borrower";
}) {
  if (items.length === 0) return null;
  return (
    <ul aria-label="Automation activity" className="space-y-1.5">
      {items.map((item) => {
        const Icon =
          item.status === "failed"
            ? CircleAlert
            : item.status === "pending"
              ? Clock
              : CircleCheck;
        return (
          <li
            key={`${item.event}-${item.at}`}
            className={cn(
              "flex items-start gap-1.5 text-xs text-muted-foreground",
              item.status === "failed" && "text-destructive",
            )}
          >
            <Icon className="mt-px size-3.5 shrink-0" aria-hidden="true" />
            {describe(item, viewer)}
          </li>
        );
      })}
    </ul>
  );
}
