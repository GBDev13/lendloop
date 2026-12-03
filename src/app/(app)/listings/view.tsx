"use client";

import { useState } from "react";
import Link from "next/link";
import { convexQuery } from "@convex-dev/react-query";
import { useQuery } from "@tanstack/react-query";
import { Package, Plus } from "lucide-react";
import { AnimatePresence } from "motion/react";
import { api } from "@convex/_generated/api";
import { PageHeader } from "@/components/app-shell";
import { StaggerItem, StaggerList } from "@/components/motion";
import { EmptyState, ErrorState } from "@/components/states";
import { ToolCard, ToolGridSkeleton } from "@/components/tool-card";
import {
  ToolFormDialog,
  type EditableTool,
} from "@/components/tool-form-dialog";
import { Button } from "@/components/ui/button";
import { useToday } from "@/hooks/use-today";
import { pluralize } from "@/lib/format";

export function ListingsView() {
  const today = useToday();
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<EditableTool | null>(null);

  const {
    data: tools,
    error,
    refetch,
  } = useQuery(convexQuery(api.tools.listMine, { today }));

  return (
    <>
      <PageHeader
        title="My listings"
        description="Tools you are lending. Edit them or take them down."
        action={
          <Button onClick={() => setCreating(true)}>
            <Plus data-icon="inline-start" />
            List a tool
          </Button>
        }
      />

      {error ? (
        <ErrorState error={error} onRetry={() => refetch()} />
      ) : tools === undefined ? (
        <ToolGridSkeleton label="Loading your listings" />
      ) : tools.length === 0 ? (
        <EmptyState
          icon={Package}
          title="You have not listed anything"
          description="That ladder you use twice a year is a good start."
          action={
            <Button variant="outline" onClick={() => setCreating(true)}>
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
                  onEdit={() => setEditing(tool)}
                  canRemove
                  footer={
                    tool.pendingRequests > 0 ? (
                      <Button asChild variant="secondary" className="w-full">
                        <Link href="/incoming">
                          {pluralize(tool.pendingRequests, "request")} waiting
                        </Link>
                      </Button>
                    ) : null
                  }
                />
              </StaggerItem>
            ))}
          </AnimatePresence>
        </StaggerList>
      )}

      <ToolFormDialog open={creating} onOpenChange={setCreating} />
      {editing ? (
        <ToolFormDialog
          tool={editing}
          open
          onOpenChange={(open) => {
            if (!open) setEditing(null);
          }}
        />
      ) : null}
    </>
  );
}
