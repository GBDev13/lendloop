import { v } from "convex/values";
import { internal } from "./_generated/api";
import { appError } from "./lib/errors";
import { adminMutation, adminQuery } from "./lib/functions";
import { assertIsoDate } from "./lib/validation";
import { activityValidator, loanActivity } from "./notifications";
import {
  loanStatusValidator,
  notificationTypeValidator,
  roleValidator,
} from "./schema";

// Removing a listing is not here: `tools.remove` covers both owner and admin.

const MAX_ROWS = 200;

export const listLoans = adminQuery({
  args: { today: v.string() },
  returns: v.array(
    v.object({
      _id: v.id("loans"),
      _creationTime: v.number(),
      toolName: v.string(),
      lenderName: v.string(),
      borrowerName: v.string(),
      startDate: v.string(),
      endDate: v.string(),
      status: loanStatusValidator,
      isOverdue: v.boolean(),
      activity: activityValidator,
    }),
  ),
  handler: async (ctx, { today }) => {
    assertIsoDate(today, "today");
    const loans = await ctx.db.query("loans").order("desc").take(MAX_ROWS);
    return await Promise.all(
      loans.map(async (loan) => {
        const [tool, lender, borrower, activity] = await Promise.all([
          ctx.db.get(loan.toolId),
          ctx.db.get(loan.ownerId),
          ctx.db.get(loan.borrowerId),
          loanActivity(ctx, loan._id),
        ]);
        return {
          _id: loan._id,
          _creationTime: loan._creationTime,
          toolName: tool?.name ?? "Removed tool",
          lenderName: lender?.name ?? "Unknown",
          borrowerName: borrower?.name ?? "Unknown",
          startDate: loan.startDate,
          endDate: loan.endDate,
          status: loan.status,
          isOverdue: loan.status === "approved" && loan.endDate < today,
          activity,
        };
      }),
    );
  },
});

export const listMembers = adminQuery({
  args: {},
  returns: v.array(
    v.object({
      _id: v.id("users"),
      name: v.string(),
      email: v.union(v.string(), v.null()),
      role: roleValidator,
      trustedLender: v.boolean(),
      listings: v.number(),
    }),
  ),
  handler: async (ctx) => {
    const users = await ctx.db.query("users").order("desc").take(MAX_ROWS);
    return await Promise.all(
      users.map(async (user) => {
        const listings = await ctx.db
          .query("tools")
          .withIndex("by_owner_and_status", (q) =>
            q.eq("ownerId", user._id).eq("status", "listed"),
          )
          .collect();
        return {
          _id: user._id,
          name: user.name,
          email: user.email ?? null,
          role: user.role,
          trustedLender: user.trustedLender,
          listings: listings.length,
        };
      }),
    );
  },
});

export const setTrustedLender = adminMutation({
  args: { userId: v.id("users"), trusted: v.boolean() },
  returns: v.null(),
  handler: async (ctx, { userId, trusted }) => {
    const target = await ctx.db.get(userId);
    if (target === null) throw appError("NOT_FOUND", "Member not found.");
    await ctx.db.patch(userId, { trustedLender: trusted });
    return null;
  },
});

export const automationIssues = adminQuery({
  args: {},
  returns: v.object({
    failedDeliveries: v.array(
      v.object({
        _id: v.id("notificationEvents"),
        _creationTime: v.number(),
        type: notificationTypeValidator,
        toolName: v.string(),
        attempts: v.number(),
        lastError: v.string(),
      }),
    ),
    workflowFailures: v.array(
      v.object({
        _id: v.id("automationFailures"),
        _creationTime: v.number(),
        workflowName: v.string(),
        nodeName: v.union(v.string(), v.null()),
        message: v.string(),
      }),
    ),
  }),
  handler: async (ctx) => {
    const failed = await ctx.db
      .query("notificationEvents")
      .withIndex("by_status_and_next_attempt", (q) => q.eq("status", "failed"))
      .order("desc")
      .take(50);
    const failedDeliveries = await Promise.all(
      failed.map(async (event) => {
        const loan = await ctx.db.get(event.loanId);
        const tool = loan === null ? null : await ctx.db.get(loan.toolId);
        return {
          _id: event._id,
          _creationTime: event._creationTime,
          type: event.type,
          toolName: tool?.name ?? "Removed tool",
          attempts: event.attempts,
          lastError: event.lastError ?? "Unknown error",
        };
      }),
    );

    const failures = await ctx.db
      .query("automationFailures")
      .order("desc")
      .take(50);
    const workflowFailures = failures.map((failure) => ({
      _id: failure._id,
      _creationTime: failure._creationTime,
      workflowName: failure.workflowName,
      nodeName: failure.nodeName ?? null,
      message: failure.message,
    }));

    return { failedDeliveries, workflowFailures };
  },
});

export const retryDelivery = adminMutation({
  args: { eventId: v.id("notificationEvents") },
  returns: v.null(),
  handler: async (ctx, { eventId }) => {
    const event = await ctx.db.get(eventId);
    if (event === null) throw appError("NOT_FOUND", "Notification not found.");
    if (event.status !== "failed") {
      throw appError(
        "INVALID_STATE",
        "Only a failed notification can be retried.",
      );
    }
    await ctx.db.patch(eventId, {
      status: "pending",
      attempts: 0,
      nextAttemptAt: Date.now(),
    });
    await ctx.scheduler.runAfter(0, internal.notifications.deliver, {
      eventId,
    });
    return null;
  },
});
