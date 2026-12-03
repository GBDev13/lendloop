import { v, type Infer } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import {
  internalAction,
  internalMutation,
  internalQuery,
  type MutationCtx,
  type QueryCtx,
} from "./_generated/server";
import { hmacSha256Hex } from "./lib/crypto";
import { notificationTypeValidator } from "./schema";

const RETRY_DELAYS_MS = [30_000, 2 * 60_000, 10 * 60_000, 30 * 60_000];
const MAX_ATTEMPTS = RETRY_DELAYS_MS.length + 1;
const REQUEST_TIMEOUT_MS = 10_000;
const MAX_ERROR_LENGTH = 300;
const STUCK_AFTER_MS = 5 * 60_000;

type NotificationType = Infer<typeof notificationTypeValidator>;

// The event row and the scheduled delivery commit with the calling mutation:
// if it fails nothing is sent, if it commits a delivery is always attempted.
export async function enqueueNotification(
  ctx: MutationCtx,
  event: {
    loanId: Id<"loans">;
    type: NotificationType;
    recipientId: Id<"users">;
  },
): Promise<void> {
  const eventId = await ctx.db.insert("notificationEvents", {
    ...event,
    status: "pending",
    attempts: 0,
    nextAttemptAt: Date.now(),
  });
  await ctx.scheduler.runAfter(0, internal.notifications.deliver, { eventId });
}

// The exact body sent to n8n. Deliberately excludes the other person in the loan.
const webhookPayloadValidator = v.object({
  eventId: v.id("notificationEvents"),
  type: notificationTypeValidator,
  occurredAt: v.string(),
  loan: v.object({
    id: v.id("loans"),
    toolName: v.string(),
    startDate: v.string(),
    endDate: v.string(),
  }),
  recipient: v.object({
    name: v.string(),
    email: v.union(v.string(), v.null()),
  }),
});
type WebhookPayload = Infer<typeof webhookPayloadValidator>;

export const payloadFor = internalQuery({
  args: { eventId: v.id("notificationEvents") },
  returns: v.union(v.null(), webhookPayloadValidator),
  handler: async (ctx, { eventId }): Promise<WebhookPayload | null> => {
    const event = await ctx.db.get(eventId);
    if (event === null || event.status !== "pending") return null;

    const loan = await ctx.db.get(event.loanId);
    const recipient = await ctx.db.get(event.recipientId);
    if (loan === null || recipient === null) return null;
    const tool = await ctx.db.get(loan.toolId);

    return {
      eventId,
      type: event.type,
      occurredAt: new Date(event._creationTime).toISOString(),
      loan: {
        id: loan._id,
        toolName: tool?.name ?? "a tool",
        startDate: loan.startDate,
        endDate: loan.endDate,
      },
      recipient: { name: recipient.name, email: recipient.email ?? null },
    };
  },
});

export const deliver = internalAction({
  args: { eventId: v.id("notificationEvents") },
  returns: v.null(),
  handler: async (ctx, { eventId }): Promise<null> => {
    const payload: WebhookPayload | null = await ctx.runQuery(
      internal.notifications.payloadFor,
      { eventId },
    );
    if (payload === null) return null;

    const url = process.env.N8N_WEBHOOK_URL;
    const secret = process.env.N8N_WEBHOOK_SECRET;
    if (!url || !secret) {
      await ctx.runMutation(internal.notifications.recordFailedAttempt, {
        eventId,
        error:
          "N8N_WEBHOOK_URL or N8N_WEBHOOK_SECRET is not set on the Convex deployment.",
        retry: false,
      });
      return null;
    }

    // `sentAt` is inside the signed body, so the receiver can reject a replayed
    // request by its age without trusting an unsigned header.
    const body = JSON.stringify({
      ...payload,
      sentAt: new Date().toISOString(),
    });
    const signature = await hmacSha256Hex(secret, body);

    let error: string | null = null;
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), REQUEST_TIMEOUT_MS);
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-LendLoop-Signature": `sha256=${signature}`,
        },
        body,
        signal: abort.signal,
      });
      if (!response.ok) error = `n8n answered HTTP ${response.status}`;
    } catch (cause) {
      error = abort.signal.aborted
        ? `No answer from n8n within ${REQUEST_TIMEOUT_MS / 1000}s`
        : cause instanceof Error
          ? cause.message
          : "Request to n8n failed";
    } finally {
      clearTimeout(timer);
    }

    if (error === null) {
      await ctx.runMutation(internal.notifications.markDelivered, { eventId });
    } else {
      await ctx.runMutation(internal.notifications.recordFailedAttempt, {
        eventId,
        error,
        retry: true,
      });
    }
    return null;
  },
});

export const markDelivered = internalMutation({
  args: { eventId: v.id("notificationEvents") },
  returns: v.null(),
  handler: async (ctx, { eventId }) => {
    const event = await ctx.db.get(eventId);
    if (event === null || event.status === "delivered") return null;
    await ctx.db.patch(eventId, {
      status: "delivered",
      attempts: event.attempts + 1,
      deliveredAt: Date.now(),
      lastError: undefined,
    });
    return null;
  },
});

// Recording the failure and scheduling the retry happen in one transaction.
export const recordFailedAttempt = internalMutation({
  args: {
    eventId: v.id("notificationEvents"),
    error: v.string(),
    retry: v.boolean(),
  },
  returns: v.null(),
  handler: async (ctx, { eventId, error, retry }) => {
    const event = await ctx.db.get(eventId);
    if (event === null || event.status !== "pending") return null;

    const attempts = event.attempts + 1;
    const lastError = error.slice(0, MAX_ERROR_LENGTH);

    if (!retry || attempts >= MAX_ATTEMPTS) {
      await ctx.db.patch(eventId, { status: "failed", attempts, lastError });
      return null;
    }

    const delay = RETRY_DELAYS_MS[attempts - 1];
    await ctx.db.patch(eventId, {
      attempts,
      lastError,
      nextAttemptAt: Date.now() + delay,
    });
    await ctx.scheduler.runAfter(delay, internal.notifications.deliver, {
      eventId,
    });
    return null;
  },
});

// Run by a cron. Scheduled actions run at most once, so an attempt that died
// before reporting back would leave its event pending forever. A duplicate
// delivery is harmless: n8n drops event ids it has already seen.
export const rescheduleStuck = internalMutation({
  args: {},
  returns: v.number(),
  handler: async (ctx) => {
    const now = Date.now();
    const stuck = await ctx.db
      .query("notificationEvents")
      .withIndex("by_status_and_next_attempt", (q) =>
        q.eq("status", "pending").lt("nextAttemptAt", now - STUCK_AFTER_MS),
      )
      .take(50);
    for (const event of stuck) {
      await ctx.db.patch(event._id, { nextAttemptAt: now });
      await ctx.scheduler.runAfter(0, internal.notifications.deliver, {
        eventId: event._id,
      });
    }
    return stuck.length;
  },
});

const MAX_ACTIVITY_ITEMS = 6;

export const activityValidator = v.array(
  v.object({
    event: v.string(),
    status: v.union(
      v.literal("pending"),
      v.literal("delivered"),
      v.literal("failed"),
      v.literal("sent"),
    ),
    at: v.number(),
  }),
);

// Callers must already have checked that the user may see the loan.
export async function loanActivity(
  ctx: QueryCtx,
  loanId: Id<"loans">,
): Promise<Infer<typeof activityValidator>> {
  const [events, reminders] = await Promise.all([
    ctx.db
      .query("notificationEvents")
      .withIndex("by_loan", (q) => q.eq("loanId", loanId))
      .order("desc")
      .take(MAX_ACTIVITY_ITEMS),
    ctx.db
      .query("reminders")
      .withIndex("by_loan", (q) => q.eq("loanId", loanId))
      .order("desc")
      .take(MAX_ACTIVITY_ITEMS),
  ]);

  return [
    ...events.map((event) => ({
      event: event.type as string,
      status: event.status,
      at: event.deliveredAt ?? event._creationTime,
    })),
    ...reminders.map((reminder) => ({
      event: "reminder.overdue",
      status: reminder.status,
      at: reminder._creationTime,
    })),
  ]
    .sort((a, b) => b.at - a.at)
    .slice(0, MAX_ACTIVITY_ITEMS);
}
