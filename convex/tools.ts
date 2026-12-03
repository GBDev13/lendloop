import { v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import type { QueryCtx } from "./_generated/server";
import { assertOwnsTool, isAdmin, ownsTool } from "./lib/auth";
import {
  approvedLoansOf,
  currentLoan,
  occupiedRange,
} from "./lib/availability";
import { LIMITS } from "./lib/constants";
import { appError } from "./lib/errors";
import { publicQuery, userMutation, userQuery } from "./lib/functions";
import { assertIsoDate, cleanText } from "./lib/validation";
import { enqueueNotification } from "./notifications";
import { categoryValidator, conditionValidator } from "./schema";

const MAX_TOOLS_PER_PAGE = 200;

const dateRangeValidator = v.object({
  startDate: v.string(),
  endDate: v.string(),
});

async function listedTools(
  ctx: QueryCtx,
  category: Doc<"tools">["category"] | undefined,
): Promise<Doc<"tools">[]> {
  return await ctx.db
    .query("tools")
    .withIndex("by_status_and_category", (q) =>
      category === undefined
        ? q.eq("status", "listed")
        : q.eq("status", "listed").eq("category", category),
    )
    .order("desc")
    .take(MAX_TOOLS_PER_PAGE);
}

// The only function that needs no sign-in. The `returns` validator makes Convex
// reject the response if it ever carries more than a name and a category.
// An overdue loan has no honest return date, so none is shown.
function expectedBack(
  loan: Doc<"loans"> | undefined,
  today: string,
): string | undefined {
  if (loan === undefined || loan.endDate < today) return undefined;
  return loan.endDate;
}

export const listPublic = publicQuery({
  args: { today: v.string() },
  returns: v.array(v.object({ name: v.string(), category: categoryValidator })),
  handler: async (ctx, { today }) => {
    assertIsoDate(today, "today");
    const tools = await listedTools(ctx, undefined);
    const available = [];
    for (const tool of tools) {
      const approved = await approvedLoansOf(ctx, tool._id);
      if (currentLoan(approved, today) === undefined) {
        available.push({ name: tool.name, category: tool.category });
      }
    }
    return available;
  },
});

export const list = userQuery({
  args: { today: v.string(), category: v.optional(categoryValidator) },
  returns: v.array(
    v.object({
      _id: v.id("tools"),
      name: v.string(),
      category: categoryValidator,
      condition: conditionValidator,
      description: v.string(),
      ownerName: v.string(),
      ownerTrusted: v.boolean(),
      isMine: v.boolean(),
      availability: v.union(v.literal("available"), v.literal("on_loan")),
      onLoanUntil: v.optional(v.string()),
      bookedRanges: v.array(dateRangeValidator),
      hasMyPendingRequest: v.boolean(),
    }),
  ),
  handler: async (ctx, { today, category }) => {
    assertIsoDate(today, "today");
    const tools = await listedTools(ctx, category);

    const myPending = await ctx.db
      .query("loans")
      .withIndex("by_borrower_and_status", (q) =>
        q.eq("borrowerId", ctx.user._id).eq("status", "pending"),
      )
      .collect();
    const toolsIRequested = new Set(myPending.map((loan) => loan.toolId));

    return await Promise.all(
      tools.map(async (tool) => {
        const [owner, approved] = await Promise.all([
          ctx.db.get(tool.ownerId),
          approvedLoansOf(ctx, tool._id),
        ]);
        const out = currentLoan(approved, today);
        return {
          _id: tool._id,
          name: tool.name,
          category: tool.category,
          condition: tool.condition,
          description: tool.description,
          ownerName: owner?.name ?? "Unknown",
          ownerTrusted: owner?.trustedLender ?? false,
          isMine: ownsTool(ctx.user, tool),
          availability:
            out === undefined ? ("available" as const) : ("on_loan" as const),
          onLoanUntil: expectedBack(out, today),
          bookedRanges: approved.map((loan) => occupiedRange(loan, today)),
          hasMyPendingRequest: toolsIRequested.has(tool._id),
        };
      }),
    );
  },
});

export const listMine = userQuery({
  args: { today: v.string() },
  returns: v.array(
    v.object({
      _id: v.id("tools"),
      name: v.string(),
      category: categoryValidator,
      condition: conditionValidator,
      description: v.string(),
      availability: v.union(v.literal("available"), v.literal("on_loan")),
      onLoanUntil: v.optional(v.string()),
      pendingRequests: v.number(),
    }),
  ),
  handler: async (ctx, { today }) => {
    assertIsoDate(today, "today");
    const tools = await ctx.db
      .query("tools")
      .withIndex("by_owner_and_status", (q) =>
        q.eq("ownerId", ctx.user._id).eq("status", "listed"),
      )
      .order("desc")
      .collect();

    return await Promise.all(
      tools.map(async (tool) => {
        const [approved, pending] = await Promise.all([
          approvedLoansOf(ctx, tool._id),
          ctx.db
            .query("loans")
            .withIndex("by_tool_and_status", (q) =>
              q.eq("toolId", tool._id).eq("status", "pending"),
            )
            .collect(),
        ]);
        const out = currentLoan(approved, today);
        return {
          _id: tool._id,
          name: tool.name,
          category: tool.category,
          condition: tool.condition,
          description: tool.description,
          availability:
            out === undefined ? ("available" as const) : ("on_loan" as const),
          onLoanUntil: expectedBack(out, today),
          pendingRequests: pending.length,
        };
      }),
    );
  },
});

const toolFields = {
  name: v.string(),
  category: categoryValidator,
  condition: conditionValidator,
  description: v.string(),
};

export const create = userMutation({
  args: toolFields,
  returns: v.id("tools"),
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("tools")
      .withIndex("by_owner_and_status", (q) =>
        q.eq("ownerId", ctx.user._id).eq("status", "listed"),
      )
      .take(LIMITS.maxListingsPerUser);
    if (existing.length >= LIMITS.maxListingsPerUser) {
      throw appError(
        "LIMIT_REACHED",
        `You can have at most ${LIMITS.maxListingsPerUser} listings.`,
      );
    }

    return await ctx.db.insert("tools", {
      ownerId: ctx.user._id,
      name: cleanText(args.name, LIMITS.toolName, "Name"),
      category: args.category,
      condition: args.condition,
      description: cleanText(
        args.description,
        LIMITS.toolDescription,
        "Description",
      ),
      status: "listed",
    });
  },
});

export const update = userMutation({
  args: { toolId: v.id("tools"), ...toolFields },
  returns: v.null(),
  handler: async (ctx, { toolId, ...fields }) => {
    const tool = await ctx.db.get(toolId);
    if (tool === null || tool.status !== "listed") {
      throw appError("NOT_FOUND", "Listing not found.");
    }
    assertOwnsTool(ctx.user, tool);

    await ctx.db.patch(toolId, {
      name: cleanText(fields.name, LIMITS.toolName, "Name"),
      category: fields.category,
      condition: fields.condition,
      description: cleanText(
        fields.description,
        LIMITS.toolDescription,
        "Description",
      ),
    });
    return null;
  },
});

// Owner or admin. Pending requests are declined; an approved loan is left
// alone because the borrower may be holding the tool.
export const remove = userMutation({
  args: { toolId: v.id("tools") },
  returns: v.null(),
  handler: async (ctx, { toolId }) => {
    const tool = await ctx.db.get(toolId);
    if (tool === null || tool.status !== "listed") {
      throw appError("NOT_FOUND", "Listing not found.");
    }
    const byOwner = ownsTool(ctx.user, tool);
    if (!byOwner && !isAdmin(ctx.user)) {
      throw appError("FORBIDDEN", "You can only remove your own listings.");
    }

    const now = Date.now();
    await ctx.db.patch(toolId, {
      status: "removed",
      removedAt: now,
      removedBy: byOwner ? "owner" : "admin",
    });

    const pending = await ctx.db
      .query("loans")
      .withIndex("by_tool_and_status", (q) =>
        q.eq("toolId", toolId).eq("status", "pending"),
      )
      .collect();
    for (const loan of pending) {
      await ctx.db.patch(loan._id, { status: "declined", decidedAt: now });
      await enqueueNotification(ctx, {
        loanId: loan._id,
        type: "request.declined",
        recipientId: loan.borrowerId,
      });
    }
    return null;
  },
});
