"use client";

import {
  createColumnHelper,
  createSortedRowModel,
  rowSortingFeature,
  sortFn_basic,
  sortFn_text,
  tableFeatures,
  useTable,
} from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ChevronsUpDown } from "lucide-react";
import type { FunctionReturnType } from "convex/server";
import type { api } from "@convex/_generated/api";
import { LoanStatusBadge } from "@/components/badges";
import { LoanActivity } from "@/components/loan-activity";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDateRange, timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";

type AdminLoan = FunctionReturnType<typeof api.admin.listLoans>[number];

const features = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: { text: sortFn_text, basic: sortFn_basic },
});

const helper = createColumnHelper<typeof features, AdminLoan>();

// Overdue loans sort ahead of everything else so they are easy to find.
const STATUS_ORDER: Record<AdminLoan["status"], number> = {
  pending: 1,
  approved: 2,
  returned: 3,
  declined: 4,
  cancelled: 5,
};

const columns = helper.columns([
  helper.accessor("toolName", {
    header: "Tool",
    sortFn: "text",
    cell: (info) => <span className="font-medium">{info.getValue()}</span>,
  }),
  helper.accessor("lenderName", { header: "Lender", sortFn: "text" }),
  helper.accessor("borrowerName", { header: "Borrower", sortFn: "text" }),
  helper.accessor("startDate", {
    header: "Dates",
    sortFn: "basic",
    cell: (info) => (
      <span className="whitespace-nowrap">
        {formatDateRange(
          info.row.original.startDate,
          info.row.original.endDate,
        )}
      </span>
    ),
  }),
  helper.accessor((loan) => (loan.isOverdue ? 0 : STATUS_ORDER[loan.status]), {
    id: "status",
    header: "Status",
    sortFn: "basic",
    cell: (info) => (
      <LoanStatusBadge
        status={info.row.original.status}
        isOverdue={info.row.original.isOverdue}
      />
    ),
  }),
  helper.accessor("_creationTime", {
    id: "requested",
    header: "Requested",
    sortFn: "basic",
    cell: (info) => (
      <span className="whitespace-nowrap text-muted-foreground">
        {timeAgo(info.getValue())}
      </span>
    ),
  }),
  helper.display({
    id: "activity",
    header: "Automation",
    cell: (info) =>
      info.row.original.activity.length > 0 ? (
        <LoanActivity items={info.row.original.activity} />
      ) : (
        <span className="text-muted-foreground">None</span>
      ),
  }),
]);

export function LoansTable({ loans }: { loans: AdminLoan[] }) {
  const table = useTable({
    features,
    columns,
    data: loans,
    getRowId: (loan) => loan._id,
    initialState: { sorting: [{ id: "requested", desc: true }] },
  });

  return (
    <div className="rounded-xl border bg-card">
      <Table>
        <TableHeader>
          {table.getHeaderGroups().map((group) => (
            <TableRow key={group.id} className="hover:bg-transparent">
              {group.headers.map((header) => {
                const sorted = header.column.getIsSorted();
                const SortIcon =
                  sorted === "asc"
                    ? ArrowUp
                    : sorted === "desc"
                      ? ArrowDown
                      : ChevronsUpDown;
                return (
                  <TableHead
                    key={header.id}
                    className="px-4"
                    aria-sort={
                      sorted === "asc"
                        ? "ascending"
                        : sorted === "desc"
                          ? "descending"
                          : undefined
                    }
                  >
                    {header.column.getCanSort() ? (
                      <button
                        type="button"
                        onClick={header.column.getToggleSortingHandler()}
                        className="-mx-2 inline-flex items-center gap-1.5 rounded-md px-2 py-1 font-mono text-xs tracking-wider text-muted-foreground uppercase outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50"
                      >
                        <table.FlexRender header={header} />
                        <SortIcon
                          className={
                            sorted ? "size-3.5 text-foreground" : "size-3.5"
                          }
                          aria-hidden="true"
                        />
                      </button>
                    ) : (
                      <span className="font-mono text-xs tracking-wider text-muted-foreground uppercase">
                        <table.FlexRender header={header} />
                      </span>
                    )}
                  </TableHead>
                );
              })}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {table.getRowModel().rows.map((row) => (
            <TableRow key={row.id}>
              {row.getAllCells().map((cell) => (
                <TableCell
                  key={cell.id}
                  className={cn(
                    "px-4 py-3 align-top",
                    cell.column.id === "activity" &&
                      "min-w-64 whitespace-normal",
                  )}
                >
                  <table.FlexRender cell={cell} />
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
