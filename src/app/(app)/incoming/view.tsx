"use client";

import { convexQuery } from "@convex-dev/react-query";
import { useQuery } from "@tanstack/react-query";
import { Inbox } from "lucide-react";
import { api } from "@convex/_generated/api";
import { PageHeader } from "@/components/app-shell";
import { LoanList } from "@/components/loan-list";
import { useToday } from "@/hooks/use-today";

export function IncomingView() {
  const today = useToday();
  const { data, error, refetch } = useQuery(
    convexQuery(api.loans.listIncoming, { today }),
  );

  return (
    <>
      <PageHeader
        title="Incoming requests"
        description="Requests on your tools. Approve, decline, and confirm returns."
      />
      <LoanList
        loans={data}
        error={error}
        onRetry={() => refetch()}
        perspective="lender"
        sections={{
          pending: "Needs your answer",
          approved: "On loan or upcoming",
          past: "History",
        }}
        empty={{
          icon: Inbox,
          title: "No requests yet",
          description:
            "When someone asks to borrow one of your tools it shows up here.",
        }}
      />
    </>
  );
}
