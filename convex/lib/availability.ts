import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { rangesOverlap, type DateRange } from "./dates";

// A loan past its end date but not returned still has the tool, so its range
// is stretched to today. Otherwise a late tool would look free.
export function occupiedRange(loan: Doc<"loans">, today: string): DateRange {
  return {
    startDate: loan.startDate,
    endDate: loan.endDate < today ? today : loan.endDate,
  };
}

export async function approvedLoansOf(
  ctx: QueryCtx,
  toolId: Id<"tools">,
): Promise<Doc<"loans">[]> {
  return await ctx.db
    .query("loans")
    .withIndex("by_tool_and_status", (q) =>
      q.eq("toolId", toolId).eq("status", "approved"),
    )
    .collect();
}

export function currentLoan(
  approved: Doc<"loans">[],
  today: string,
): Doc<"loans"> | undefined {
  return approved.find((loan) => loan.startDate <= today);
}

export function conflictsWithApproved(
  approved: Doc<"loans">[],
  range: DateRange,
  today: string,
  ignoreLoanId?: Id<"loans">,
): boolean {
  return approved.some(
    (loan) =>
      loan._id !== ignoreLoanId &&
      rangesOverlap(occupiedRange(loan, today), range),
  );
}
