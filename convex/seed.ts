import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { internalMutation, type MutationCtx } from "./_generated/server";
import type { Category, Condition } from "./lib/constants";
import { addDays, toIsoDate } from "./lib/dates";

// Demo data for local development. Internal, so it only runs from the CLI:
//   npx convex run seed:demo
//   npx convex run seed:demo '{"overdueFor":"you@example.com"}'
// The second form also gives that (already signed-up) user an overdue loan,
// which is what the daily reminder workflow looks for.

const LENDERS = [
  { key: "maria", name: "Maria", trustedLender: true },
  { key: "jonas", name: "Jonas", trustedLender: false },
];

const TOOLS: [
  lender: string,
  name: string,
  category: Category,
  condition: Condition,
  description: string,
][] = [
  [
    "maria",
    "Cordless drill",
    "power_tools",
    "good",
    "18V drill with two batteries, charger and a set of bits.",
  ],
  [
    "maria",
    "Orbital sander",
    "power_tools",
    "like_new",
    "Random orbital sander. Bring your own sanding discs.",
  ],
  [
    "maria",
    "Hedge trimmer",
    "garden",
    "good",
    "Electric hedge trimmer with a 60 cm blade and a 10 m cord.",
  ],
  [
    "maria",
    "Stand mixer",
    "kitchen",
    "like_new",
    "5 litre stand mixer with whisk, dough hook and paddle.",
  ],
  [
    "jonas",
    "Four-person tent",
    "camping",
    "good",
    "Dome tent, waterproof fly, packs down to a small bag.",
  ],
  [
    "jonas",
    "Camping stove",
    "camping",
    "fair",
    "Two-burner gas stove. Gas canister not included.",
  ],
  [
    "jonas",
    "Socket wrench set",
    "hand_tools",
    "good",
    "40-piece metric socket set with ratchet and extension bar.",
  ],
  [
    "jonas",
    "Pressure washer",
    "cleaning",
    "well_used",
    "1800W pressure washer with a patio cleaning head.",
  ],
];

async function ensureLender(
  ctx: MutationCtx,
  lender: (typeof LENDERS)[number],
): Promise<{ id: Id<"users">; created: boolean }> {
  const tokenIdentifier = `demo|${lender.key}`;
  const existing = await ctx.db
    .query("users")
    .withIndex("by_token", (q) => q.eq("tokenIdentifier", tokenIdentifier))
    .unique();
  if (existing !== null) return { id: existing._id, created: false };

  const id = await ctx.db.insert("users", {
    tokenIdentifier,
    name: lender.name,
    email: `${lender.key}@lendloop.example`,
    role: "user",
    trustedLender: lender.trustedLender,
  });
  return { id, created: true };
}

export const demo = internalMutation({
  args: { overdueFor: v.optional(v.string()) },
  returns: v.string(),
  handler: async (ctx, { overdueFor }) => {
    const lenderIds = new Map<string, Id<"users">>();
    let createdTools = 0;
    for (const lender of LENDERS) {
      const { id, created } = await ensureLender(ctx, lender);
      lenderIds.set(lender.key, id);
      if (!created) continue;
      for (const [owner, name, category, condition, description] of TOOLS) {
        if (owner !== lender.key) continue;
        await ctx.db.insert("tools", {
          ownerId: id,
          name,
          category,
          condition,
          description,
          status: "listed",
        });
        createdTools++;
      }
    }

    let overdue = "";
    if (overdueFor !== undefined) {
      const borrower = await ctx.db
        .query("users")
        .withIndex("by_email", (q) => q.eq("email", overdueFor))
        .first();
      if (borrower === null) {
        throw new Error(
          `No user with email ${overdueFor}. Sign in once first.`,
        );
      }
      const ownerId = lenderIds.get("jonas")!;
      const alreadyOverdue = (
        await ctx.db
          .query("loans")
          .withIndex("by_borrower_and_status", (q) =>
            q.eq("borrowerId", borrower._id).eq("status", "approved"),
          )
          .collect()
      ).some((loan) => loan.ownerId === ownerId);
      if (alreadyOverdue) {
        return `Created ${createdTools} demo tools. ${overdueFor} already has the demo loan.`;
      }
      const toolId = await ctx.db.insert("tools", {
        ownerId,
        name: "Extension ladder",
        category: "hand_tools",
        condition: "good",
        description: "Aluminium extension ladder, reaches about 5 metres.",
        status: "listed",
      });
      const today = toIsoDate(Date.now());
      await ctx.db.insert("loans", {
        toolId,
        ownerId,
        borrowerId: borrower._id,
        startDate: addDays(today, -6),
        endDate: addDays(today, -3),
        status: "approved",
        decidedAt: Date.now(),
      });
      overdue = ` Added a loan for ${overdueFor} that is 3 days overdue.`;
    }

    return `Created ${createdTools} demo tools.${overdue}`;
  },
});
