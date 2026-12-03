import type { Doc } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { appError } from "./errors";

type Ctx = QueryCtx | MutationCtx;

export async function getCurrentUser(ctx: Ctx): Promise<Doc<"users"> | null> {
  const identity = await ctx.auth.getUserIdentity();
  if (identity === null) return null;
  return await ctx.db
    .query("users")
    .withIndex("by_token", (q) =>
      q.eq("tokenIdentifier", identity.tokenIdentifier),
    )
    .unique();
}

export async function requireUser(ctx: Ctx): Promise<Doc<"users">> {
  const user = await getCurrentUser(ctx);
  if (user === null) {
    throw appError("UNAUTHENTICATED", "Sign in to continue.");
  }
  return user;
}

export async function requireAdmin(ctx: Ctx): Promise<Doc<"users">> {
  const user = await requireUser(ctx);
  if (!isAdmin(user)) {
    throw appError("FORBIDDEN", "This action is limited to administrators.");
  }
  return user;
}

export function isAdmin(user: Doc<"users">): boolean {
  return user.role === "admin";
}

export function ownsTool(user: Doc<"users">, tool: Doc<"tools">): boolean {
  return tool.ownerId === user._id;
}

export function assertOwnsTool(user: Doc<"users">, tool: Doc<"tools">): void {
  if (!ownsTool(user, tool)) {
    throw appError("FORBIDDEN", "You can only change your own listings.");
  }
}

export type LoanParty = "lender" | "borrower";

export function loanPartyOf(
  user: Doc<"users">,
  loan: Doc<"loans">,
): LoanParty | null {
  if (loan.ownerId === user._id) return "lender";
  if (loan.borrowerId === user._id) return "borrower";
  return null;
}

// A loan the caller has no part in is reported as "not found", same as a
// missing id, so loan ids cannot be probed.
export async function loadLoanAs(
  ctx: Ctx,
  user: Doc<"users">,
  loanId: Doc<"loans">["_id"],
  required: LoanParty,
): Promise<Doc<"loans">> {
  const loan = await ctx.db.get(loanId);
  const party = loan === null ? null : loanPartyOf(user, loan);
  if (loan === null || party === null) {
    throw appError("NOT_FOUND", "Loan not found.");
  }
  if (party !== required) {
    throw appError(
      "FORBIDDEN",
      required === "lender"
        ? "Only the owner of the tool can do this."
        : "Only the borrower can do this.",
    );
  }
  return loan;
}
