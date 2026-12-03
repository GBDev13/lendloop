import { v } from "convex/values";
import { internalMutation, internalQuery } from "./_generated/server";
import { addDays, daysBetween, isIsoDate, toIsoDate } from "./lib/dates";
import { appError } from "./lib/errors";

const MAX_OVERDUE_PER_RUN = 200;
const MAX_TEXT = 300;

export function reminderKey(loanId: string, reminderDate: string): string {
  return `${loanId}:${reminderDate}`;
}

export const overdueLoans = internalQuery({
  args: { today: v.string() },
  returns: v.array(
    v.object({
      loanId: v.id("loans"),
      idempotencyKey: v.string(),
      toolName: v.string(),
      dueDate: v.string(),
      daysOverdue: v.number(),
      borrower: v.object({
        name: v.string(),
        email: v.union(v.string(), v.null()),
      }),
    }),
  ),
  handler: async (ctx, { today }) => {
    const overdue = await ctx.db
      .query("loans")
      .withIndex("by_status_and_end_date", (q) =>
        q.eq("status", "approved").lt("endDate", today),
      )
      .take(MAX_OVERDUE_PER_RUN);

    const result = [];
    for (const loan of overdue) {
      const idempotencyKey = reminderKey(loan._id, today);
      const existing = await ctx.db
        .query("reminders")
        .withIndex("by_key", (q) => q.eq("idempotencyKey", idempotencyKey))
        .unique();
      // A second run on the same day skips loans already reminded.
      if (existing?.status === "sent") continue;

      const [tool, borrower] = await Promise.all([
        ctx.db.get(loan.toolId),
        ctx.db.get(loan.borrowerId),
      ]);
      if (borrower === null) continue;

      result.push({
        loanId: loan._id,
        idempotencyKey,
        toolName: tool?.name ?? "a tool",
        dueDate: loan.endDate,
        daysOverdue: daysBetween(loan.endDate, today),
        borrower: { name: borrower.name, email: borrower.email ?? null },
      });
    }
    return result;
  },
});

/**
 * Idempotent on `idempotencyKey`:
 *
 *   first call for a key      -> row inserted          "recorded"
 *   same call again           -> nothing changes       "duplicate"
 *   "sent" after a "failed"   -> row corrected         "updated"
 *   "failed" after a "sent"   -> nothing changes       "duplicate"
 */
export const recordReminder = internalMutation({
  args: {
    idempotencyKey: v.string(),
    loanId: v.string(),
    reminderDate: v.string(),
    status: v.union(v.literal("sent"), v.literal("failed")),
    channel: v.string(),
    detail: v.optional(v.string()),
  },
  returns: v.union(
    v.literal("recorded"),
    v.literal("updated"),
    v.literal("duplicate"),
  ),
  handler: async (ctx, args) => {
    const today = toIsoDate(Date.now());
    if (
      !isIsoDate(args.reminderDate) ||
      args.reminderDate < addDays(today, -1) ||
      args.reminderDate > addDays(today, 1)
    ) {
      throw appError("INVALID_INPUT", "reminderDate must be today's date.");
    }
    const loanId = ctx.db.normalizeId("loans", args.loanId);
    if (loanId === null || (await ctx.db.get(loanId)) === null) {
      throw appError("NOT_FOUND", "Loan not found.");
    }
    if (args.idempotencyKey !== reminderKey(loanId, args.reminderDate)) {
      throw appError(
        "INVALID_INPUT",
        "idempotencyKey does not match the loan and date.",
      );
    }

    const existing = await ctx.db
      .query("reminders")
      .withIndex("by_key", (q) => q.eq("idempotencyKey", args.idempotencyKey))
      .unique();

    const fields = {
      status: args.status,
      channel: args.channel.slice(0, 40),
      detail: args.detail?.slice(0, MAX_TEXT),
    };

    if (existing === null) {
      await ctx.db.insert("reminders", {
        loanId,
        reminderDate: args.reminderDate,
        idempotencyKey: args.idempotencyKey,
        ...fields,
      });
      return "recorded" as const;
    }
    if (existing.status === "failed" && args.status === "sent") {
      await ctx.db.patch(existing._id, fields);
      return "updated" as const;
    }
    return "duplicate" as const;
  },
});

export const recordFailure = internalMutation({
  args: {
    executionId: v.string(),
    workflowName: v.string(),
    nodeName: v.optional(v.string()),
    message: v.string(),
  },
  returns: v.union(v.literal("recorded"), v.literal("duplicate")),
  handler: async (ctx, args) => {
    const executionId = args.executionId.slice(0, 80);
    const existing = await ctx.db
      .query("automationFailures")
      .withIndex("by_execution", (q) => q.eq("executionId", executionId))
      .first();
    if (existing !== null) return "duplicate" as const;

    await ctx.db.insert("automationFailures", {
      executionId,
      workflowName: args.workflowName.slice(0, 120),
      nodeName: args.nodeName?.slice(0, 120),
      message: args.message.slice(0, MAX_TEXT),
    });
    return "recorded" as const;
  },
});
