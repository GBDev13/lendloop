import { v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import type { QueryCtx } from "./_generated/server";
import { loadLoanAs } from "./lib/auth";
import { approvedLoansOf, conflictsWithApproved } from "./lib/availability";
import { LIMITS } from "./lib/constants";
import { rangesOverlap, toIsoDate } from "./lib/dates";
import { appError } from "./lib/errors";
import { userMutation, userQuery } from "./lib/functions";
import { assertIsoDate, assertValidLoanDates } from "./lib/validation";
import {
  activityValidator,
  enqueueNotification,
  loanActivity,
} from "./notifications";
import { loanStatusValidator } from "./schema";

/**
 * State machine, with who may trigger each step:
 *
 *   (none)   -> pending     borrower   request
 *   pending  -> approved    lender     approve
 *   pending  -> declined    lender     decline
 *   pending  -> cancelled   borrower   cancel
 *   approved -> returned    lender     markReturned
 */

const MAX_LOANS_PER_VIEW = 200;

function assertStatus(
  loan: Doc<"loans">,
  expected: Doc<"loans">["status"],
  action: string,
) {
  if (loan.status !== expected) {
    throw appError(
      "INVALID_STATE",
      `Only a request that is ${expected} can be ${action}. This one is ${loan.status}.`,
    );
  }
}

export const request = userMutation({
  args: { toolId: v.id("tools"), startDate: v.string(), endDate: v.string() },
  returns: v.id("loans"),
  handler: async (ctx, { toolId, startDate, endDate }) => {
    const today = toIsoDate(Date.now());
    assertValidLoanDates(startDate, endDate, today);

    const tool = await ctx.db.get(toolId);
    if (tool === null || tool.status !== "listed") {
      throw appError("NOT_FOUND", "This tool is no longer listed.");
    }
    if (tool.ownerId === ctx.user._id) {
      throw appError("INVALID_STATE", "You cannot borrow your own tool.");
    }

    const myPending = await ctx.db
      .query("loans")
      .withIndex("by_borrower_and_status", (q) =>
        q.eq("borrowerId", ctx.user._id).eq("status", "pending"),
      )
      .take(LIMITS.maxPendingRequestsPerUser);
    if (myPending.length >= LIMITS.maxPendingRequestsPerUser) {
      throw appError(
        "LIMIT_REACHED",
        "You have too many open requests. Wait for a reply or cancel one.",
      );
    }
    if (myPending.some((loan) => loan.toolId === toolId)) {
      throw appError(
        "INVALID_STATE",
        "You already have an open request for this tool.",
      );
    }

    const approved = await approvedLoansOf(ctx, toolId);
    if (conflictsWithApproved(approved, { startDate, endDate }, today)) {
      throw appError(
        "INVALID_STATE",
        "The tool is already booked on some of those days.",
      );
    }

    const loanId = await ctx.db.insert("loans", {
      toolId,
      ownerId: tool.ownerId,
      borrowerId: ctx.user._id,
      startDate,
      endDate,
      status: "pending",
    });
    await enqueueNotification(ctx, {
      loanId,
      type: "request.created",
      recipientId: tool.ownerId,
    });
    return loanId;
  },
});

export const approve = userMutation({
  args: { loanId: v.id("loans") },
  returns: v.null(),
  handler: async (ctx, { loanId }) => {
    const loan = await loadLoanAs(ctx, ctx.user, loanId, "lender");
    assertStatus(loan, "pending", "approved");

    const today = toIsoDate(Date.now());
    if (loan.endDate < today) {
      throw appError(
        "INVALID_STATE",
        "The requested dates have already passed.",
      );
    }
    const tool = await ctx.db.get(loan.toolId);
    if (tool === null || tool.status !== "listed") {
      throw appError("INVALID_STATE", "This listing was removed.");
    }

    // Mutations are serializable transactions: of two approvals racing for the
    // same days, the second is retried and sees the first.
    const approved = await approvedLoansOf(ctx, loan.toolId);
    if (conflictsWithApproved(approved, loan, today)) {
      throw appError(
        "INVALID_STATE",
        "Another approved loan already covers some of those days.",
      );
    }

    const now = Date.now();
    await ctx.db.patch(loanId, { status: "approved", decidedAt: now });
    await enqueueNotification(ctx, {
      loanId,
      type: "request.approved",
      recipientId: loan.borrowerId,
    });

    // Overlapping pending requests can no longer be approved, so decline them now.
    const pending = await ctx.db
      .query("loans")
      .withIndex("by_tool_and_status", (q) =>
        q.eq("toolId", loan.toolId).eq("status", "pending"),
      )
      .collect();
    for (const other of pending) {
      if (other._id !== loanId && rangesOverlap(other, loan)) {
        await ctx.db.patch(other._id, { status: "declined", decidedAt: now });
        await enqueueNotification(ctx, {
          loanId: other._id,
          type: "request.declined",
          recipientId: other.borrowerId,
        });
      }
    }
    return null;
  },
});

export const decline = userMutation({
  args: { loanId: v.id("loans") },
  returns: v.null(),
  handler: async (ctx, { loanId }) => {
    const loan = await loadLoanAs(ctx, ctx.user, loanId, "lender");
    assertStatus(loan, "pending", "declined");

    await ctx.db.patch(loanId, { status: "declined", decidedAt: Date.now() });
    await enqueueNotification(ctx, {
      loanId,
      type: "request.declined",
      recipientId: loan.borrowerId,
    });
    return null;
  },
});

export const cancel = userMutation({
  args: { loanId: v.id("loans") },
  returns: v.null(),
  handler: async (ctx, { loanId }) => {
    const loan = await loadLoanAs(ctx, ctx.user, loanId, "borrower");
    assertStatus(loan, "pending", "cancelled");

    await ctx.db.patch(loanId, { status: "cancelled", decidedAt: Date.now() });
    await enqueueNotification(ctx, {
      loanId,
      type: "request.cancelled",
      recipientId: loan.ownerId,
    });
    return null;
  },
});

// Only the lender confirms a return: they are the one who loses if a borrower could close the loan.
export const markReturned = userMutation({
  args: { loanId: v.id("loans") },
  returns: v.null(),
  handler: async (ctx, { loanId }) => {
    const loan = await loadLoanAs(ctx, ctx.user, loanId, "lender");
    assertStatus(loan, "approved", "marked as returned");

    await ctx.db.patch(loanId, { status: "returned", returnedAt: Date.now() });
    await enqueueNotification(ctx, {
      loanId,
      type: "loan.returned",
      recipientId: loan.borrowerId,
    });
    return null;
  },
});

const loanViewValidator = v.object({
  _id: v.id("loans"),
  _creationTime: v.number(),
  toolName: v.string(),
  counterpartName: v.string(),
  counterpartTrusted: v.boolean(),
  startDate: v.string(),
  endDate: v.string(),
  status: loanStatusValidator,
  isOverdue: v.boolean(),
  activity: activityValidator,
});

async function toLoanView(
  ctx: QueryCtx,
  loan: Doc<"loans">,
  counterpartId: Doc<"users">["_id"],
  today: string,
) {
  const [tool, counterpart, activity] = await Promise.all([
    ctx.db.get(loan.toolId),
    ctx.db.get(counterpartId),
    loanActivity(ctx, loan._id),
  ]);
  return {
    _id: loan._id,
    _creationTime: loan._creationTime,
    toolName: tool?.name ?? "Removed tool",
    counterpartName: counterpart?.name ?? "Unknown",
    counterpartTrusted: counterpart?.trustedLender ?? false,
    startDate: loan.startDate,
    endDate: loan.endDate,
    status: loan.status,
    isOverdue: loan.status === "approved" && loan.endDate < today,
    activity,
  };
}

export const listMyRequests = userQuery({
  args: { today: v.string() },
  returns: v.array(loanViewValidator),
  handler: async (ctx, { today }) => {
    assertIsoDate(today, "today");
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_borrower", (q) => q.eq("borrowerId", ctx.user._id))
      .order("desc")
      .take(MAX_LOANS_PER_VIEW);
    return await Promise.all(
      loans.map((loan) => toLoanView(ctx, loan, loan.ownerId, today)),
    );
  },
});

export const listIncoming = userQuery({
  args: { today: v.string() },
  returns: v.array(loanViewValidator),
  handler: async (ctx, { today }) => {
    assertIsoDate(today, "today");
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_owner", (q) => q.eq("ownerId", ctx.user._id))
      .order("desc")
      .take(MAX_LOANS_PER_VIEW);
    return await Promise.all(
      loans.map((loan) => toLoanView(ctx, loan, loan.borrowerId, today)),
    );
  },
});
