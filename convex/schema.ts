import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { literals } from "convex-helpers/validators";
import { CATEGORIES, CONDITIONS, LOAN_STATUSES } from "./lib/constants";

export const categoryValidator = literals(...CATEGORIES);
export const conditionValidator = literals(...CONDITIONS);
export const loanStatusValidator = literals(...LOAN_STATUSES);
export const roleValidator = literals("user", "admin");

export const notificationTypeValidator = literals(
  "request.created",
  "request.approved",
  "request.declined",
  "request.cancelled",
  "loan.returned",
);

export default defineSchema({
  users: defineTable({
    tokenIdentifier: v.string(),
    name: v.string(),
    email: v.optional(v.string()),
    role: roleValidator,
    trustedLender: v.boolean(),
  })
    .index("by_token", ["tokenIdentifier"])
    .index("by_email", ["email"]),

  tools: defineTable({
    ownerId: v.id("users"),
    name: v.string(),
    category: categoryValidator,
    condition: conditionValidator,
    description: v.string(),
    // Soft delete: past loans still need the row.
    status: literals("listed", "removed"),
    removedAt: v.optional(v.number()),
    removedBy: v.optional(literals("owner", "admin")),
  })
    .index("by_owner_and_status", ["ownerId", "status"])
    .index("by_status_and_category", ["status", "category"]),

  // A borrow request and the loan it becomes are the same row.
  loans: defineTable({
    toolId: v.id("tools"),
    // Denormalized from the tool: indexed "requests on my tools", no join for the ownership check.
    ownerId: v.id("users"),
    borrowerId: v.id("users"),
    startDate: v.string(), // YYYY-MM-DD, inclusive
    endDate: v.string(), // YYYY-MM-DD, inclusive
    status: loanStatusValidator,
    decidedAt: v.optional(v.number()),
    returnedAt: v.optional(v.number()),
  })
    .index("by_borrower", ["borrowerId"])
    .index("by_owner", ["ownerId"])
    .index("by_tool_and_status", ["toolId", "status"])
    .index("by_borrower_and_status", ["borrowerId", "status"])
    .index("by_status_and_end_date", ["status", "endDate"]),

  // Outbox for webhook notifications. The row id is the event id n8n deduplicates on.
  notificationEvents: defineTable({
    loanId: v.id("loans"),
    type: notificationTypeValidator,
    recipientId: v.id("users"),
    status: literals("pending", "delivered", "failed"),
    attempts: v.number(),
    nextAttemptAt: v.number(),
    lastError: v.optional(v.string()),
    deliveredAt: v.optional(v.number()),
  })
    .index("by_loan", ["loanId"])
    .index("by_status_and_next_attempt", ["status", "nextAttemptAt"]),

  // idempotencyKey is "<loanId>:<date>": at most one row per loan per day.
  reminders: defineTable({
    loanId: v.id("loans"),
    reminderDate: v.string(),
    idempotencyKey: v.string(),
    status: literals("sent", "failed"),
    channel: v.string(),
    detail: v.optional(v.string()),
  })
    .index("by_key", ["idempotencyKey"])
    .index("by_loan", ["loanId"]),

  automationFailures: defineTable({
    executionId: v.string(),
    workflowName: v.string(),
    nodeName: v.optional(v.string()),
    message: v.string(),
  }).index("by_execution", ["executionId"]),
});
