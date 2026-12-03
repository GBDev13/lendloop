"use client";

import type { ReactNode } from "react";
import { convexQuery } from "@convex-dev/react-query";
import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { ClipboardList, ShieldOff, Users } from "lucide-react";
import { api } from "@convex/_generated/api";
import { AutomationIssues } from "@/components/admin/automation-issues";
import { LoansTable } from "@/components/admin/loans-table";
import { MembersList } from "@/components/admin/members-list";
import { PageHeader } from "@/components/app-shell";
import { EmptyState, ErrorState } from "@/components/states";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToday } from "@/hooks/use-today";

function RowsSkeleton({ label }: { label: string }) {
  return (
    <div
      className="divide-y rounded-xl border bg-card"
      role="status"
      aria-label={label}
    >
      {Array.from({ length: 5 }, (_, i) => (
        <div key={i} className="flex items-center justify-between px-4 py-4">
          <div>
            <Skeleton className="h-4 w-44" />
            <Skeleton className="mt-2 h-3.5 w-64 max-w-full" />
          </div>
          <Skeleton className="h-5 w-16 rounded-full" />
        </div>
      ))}
    </div>
  );
}

function Panel<T>({
  query,
  loadingLabel,
  children,
}: {
  query: UseQueryResult<T>;
  loadingLabel: string;
  children: (data: T) => ReactNode;
}) {
  if (query.error) {
    return <ErrorState error={query.error} onRetry={() => query.refetch()} />;
  }
  if (query.data === undefined) return <RowsSkeleton label={loadingLabel} />;
  return children(query.data);
}

function AdminPanels() {
  const today = useToday();
  const loans = useQuery(convexQuery(api.admin.listLoans, { today }));
  const members = useQuery(convexQuery(api.admin.listMembers, {}));
  const issues = useQuery(convexQuery(api.admin.automationIssues, {}));

  const issueCount = issues.data
    ? issues.data.failedDeliveries.length + issues.data.workflowFailures.length
    : 0;

  return (
    <Tabs defaultValue="loans" className="gap-6">
      <TabsList>
        <TabsTrigger value="loans">Loans</TabsTrigger>
        <TabsTrigger value="members">Members</TabsTrigger>
        <TabsTrigger value="automation">
          Automation
          {issueCount > 0 ? (
            <span className="rounded-full bg-destructive px-1.5 text-[0.65rem] font-semibold text-white">
              {issueCount}
              <span className="sr-only"> open issues</span>
            </span>
          ) : null}
        </TabsTrigger>
      </TabsList>

      <TabsContent value="loans">
        <Panel query={loans} loadingLabel="Loading loans">
          {(data) =>
            data.length === 0 ? (
              <EmptyState
                icon={ClipboardList}
                title="No loans yet"
                description="Every request made on LendLoop will be listed here."
              />
            ) : (
              <LoansTable loans={data} />
            )
          }
        </Panel>
      </TabsContent>

      <TabsContent value="members">
        <Panel query={members} loadingLabel="Loading members">
          {(data) =>
            data.length === 0 ? (
              <EmptyState
                icon={Users}
                title="No members yet"
                description="People appear here after their first sign-in."
              />
            ) : (
              <MembersList members={data} />
            )
          }
        </Panel>
      </TabsContent>

      <TabsContent value="automation">
        <Panel query={issues} loadingLabel="Loading automation status">
          {(data) => <AutomationIssues issues={data} />}
        </Panel>
      </TabsContent>
    </Tabs>
  );
}

export function AdminView() {
  const me = useQuery(convexQuery(api.users.me, {}));

  return (
    <>
      <PageHeader
        title="Admin"
        description="Every loan, every member, and the health of the automations."
      />
      {me.data === undefined ? (
        <RowsSkeleton label="Loading" />
      ) : me.data?.role === "admin" ? (
        <AdminPanels />
      ) : (
        // The admin queries would be rejected by the server anyway; not
        // mounting them just avoids showing three error states.
        <EmptyState
          icon={ShieldOff}
          title="Admins only"
          description="This page is for LendLoop admins."
        />
      )}
    </>
  );
}
