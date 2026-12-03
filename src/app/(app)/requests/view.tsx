"use client";

import Link from "next/link";
import { convexQuery } from "@convex-dev/react-query";
import { useQuery } from "@tanstack/react-query";
import { Send } from "lucide-react";
import { api } from "@convex/_generated/api";
import { PageHeader } from "@/components/app-shell";
import { LoanList } from "@/components/loan-list";
import { Button } from "@/components/ui/button";
import { useToday } from "@/hooks/use-today";

export function RequestsView() {
  const today = useToday();
  const { data, error, refetch } = useQuery(
    convexQuery(api.loans.listMyRequests, { today }),
  );

  return (
    <>
      <PageHeader
        title="My requests"
        description="Tools you asked to borrow and where each request stands."
      />
      <LoanList
        loans={data}
        error={error}
        onRetry={() => refetch()}
        perspective="borrower"
        sections={{
          pending: "Waiting for the owner",
          approved: "Approved",
          past: "History",
        }}
        empty={{
          icon: Send,
          title: "You have not requested anything",
          description: "Find a tool you need and ask its owner for a few days.",
          action: (
            <Button asChild variant="outline">
              <Link href="/tools">Browse tools</Link>
            </Button>
          ),
        }}
      />
    </>
  );
}
