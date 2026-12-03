import { v } from "convex/values";
import { internalMutation, mutation, query } from "./_generated/server";
import { getCurrentUser } from "./lib/auth";
import { appError } from "./lib/errors";
import { roleValidator } from "./schema";

// Called once after sign-in. Takes no arguments on purpose: name and email come
// from the verified JWT, and a new account always starts as a regular user.
export const ensureCurrent = mutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (identity === null) {
      throw appError("UNAUTHENTICATED", "Sign in to continue.");
    }

    // Name and email reach the token through custom session claims in Clerk
    // (see README). Either can be missing or null, and an address Clerk has
    // not verified is never stored, so no email goes to an unproven address.
    const name = (
      identity.givenName ||
      identity.name ||
      identity.nickname ||
      "Neighbor"
    ).slice(0, 60);
    const email =
      typeof identity.email === "string" && identity.emailVerified !== false
        ? identity.email
        : undefined;

    const existing = await getCurrentUser(ctx);
    if (existing === null) {
      await ctx.db.insert("users", {
        tokenIdentifier: identity.tokenIdentifier,
        name,
        email,
        role: "user",
        trustedLender: false,
      });
    } else if (existing.name !== name || existing.email !== email) {
      await ctx.db.patch(existing._id, { name, email });
    }
    return null;
  },
});

export const me = query({
  args: {},
  returns: v.union(
    v.null(),
    v.object({
      name: v.string(),
      role: roleValidator,
      trustedLender: v.boolean(),
    }),
  ),
  handler: async (ctx) => {
    const user = await getCurrentUser(ctx);
    if (user === null) return null;
    return {
      name: user.name,
      role: user.role,
      trustedLender: user.trustedLender,
    };
  },
});

// Internal, so only reachable with deployment credentials (CLI or dashboard):
//   npx convex run users:setRole '{"email":"you@example.com","role":"admin"}'
export const setRole = internalMutation({
  args: { email: v.string(), role: roleValidator },
  returns: v.string(),
  handler: async (ctx, { email, role }) => {
    const matches = await ctx.db
      .query("users")
      .withIndex("by_email", (q) => q.eq("email", email))
      .take(2);
    if (matches.length === 0) {
      throw new Error(
        `No user with email ${email}. They must sign in once first.`,
      );
    }
    if (matches.length > 1) {
      throw new Error(
        `More than one user has email ${email}. Resolve that first.`,
      );
    }
    await ctx.db.patch(matches[0]._id, { role });
    return `${email} is now ${role}.`;
  },
});
