import { afterEach, describe, expect, test, vi } from "vitest";
import { api } from "./_generated/api";
import {
  TODAY,
  expectError,
  listTool,
  setup,
  signUp,
  signUpAdmin,
} from "./test.setup";

afterEach(() => vi.useRealTimers());

const toolInput = {
  name: "Hedge trimmer",
  category: "garden" as const,
  condition: "good" as const,
  description: "Electric hedge trimmer, 60cm blade.",
};

describe("public tool list", () => {
  test("returns name and category and nothing else", async () => {
    const t = setup();
    const alice = await signUp(t, "Alice");
    await listTool(alice, "Cordless drill");

    const tools = await t.query(api.tools.listPublic, { today: TODAY });

    expect(tools).toEqual([
      { name: "Cordless drill", category: "power_tools" },
    ]);
    expect(Object.keys(tools[0]).sort()).toEqual(["category", "name"]);
  });

  test("leaves out tools that are on loan or removed", async () => {
    const t = setup();
    const alice = await signUp(t, "Alice");
    const bob = await signUp(t, "Bob");
    const drill = await listTool(alice, "Cordless drill");
    const saw = await listTool(alice, "Circular saw");
    await listTool(alice, "Ladder");

    const loanId = await bob.mutation(api.loans.request, {
      toolId: drill,
      startDate: TODAY,
      endDate: "2026-03-12",
    });
    await alice.mutation(api.loans.approve, { loanId });
    await alice.mutation(api.tools.remove, { toolId: saw });

    const tools = await t.query(api.tools.listPublic, { today: TODAY });
    expect(tools).toEqual([{ name: "Ladder", category: "power_tools" }]);
  });
});

describe("every protected function checks the caller on the server", () => {
  test("signed-out callers are rejected", async () => {
    const t = setup();
    const alice = await signUp(t, "Alice");
    const bob = await signUp(t, "Bob");
    const toolId = await listTool(alice);
    const loanId = await bob.mutation(api.loans.request, {
      toolId,
      startDate: TODAY,
      endDate: TODAY,
    });
    const userId = await t.run(
      async (ctx) => (await ctx.db.query("users").first())!._id,
    );
    const eventId = await t.run(
      async (ctx) => (await ctx.db.query("notificationEvents").first())!._id,
    );

    const today = TODAY;
    const calls = [
      () => t.query(api.tools.list, { today }),
      () => t.query(api.tools.listMine, { today }),
      () => t.mutation(api.tools.create, toolInput),
      () => t.mutation(api.tools.update, { toolId, ...toolInput }),
      () => t.mutation(api.tools.remove, { toolId }),
      () =>
        t.mutation(api.loans.request, {
          toolId,
          startDate: TODAY,
          endDate: TODAY,
        }),
      () => t.mutation(api.loans.approve, { loanId }),
      () => t.mutation(api.loans.decline, { loanId }),
      () => t.mutation(api.loans.cancel, { loanId }),
      () => t.mutation(api.loans.markReturned, { loanId }),
      () => t.query(api.loans.listMyRequests, { today }),
      () => t.query(api.loans.listIncoming, { today }),
      () => t.query(api.admin.listLoans, { today }),
      () => t.query(api.admin.listMembers, {}),
      () => t.query(api.admin.automationIssues, {}),
      () => t.mutation(api.admin.setTrustedLender, { userId, trusted: true }),
      () => t.mutation(api.admin.retryDelivery, { eventId }),
      () => t.mutation(api.users.ensureCurrent, {}),
    ];
    for (const call of calls) {
      await expectError(call(), "UNAUTHENTICATED");
    }
    expect(await t.query(api.users.me, {})).toBeNull();
  });

  test("regular users are rejected by every admin function", async () => {
    const t = setup();
    const alice = await signUp(t, "Alice");
    const bob = await signUp(t, "Bob");
    const toolId = await listTool(alice);
    await bob.mutation(api.loans.request, {
      toolId,
      startDate: TODAY,
      endDate: TODAY,
    });
    const userId = await t.run(
      async (ctx) => (await ctx.db.query("users").first())!._id,
    );
    const eventId = await t.run(
      async (ctx) => (await ctx.db.query("notificationEvents").first())!._id,
    );

    await expectError(
      bob.query(api.admin.listLoans, { today: TODAY }),
      "FORBIDDEN",
    );
    await expectError(bob.query(api.admin.listMembers, {}), "FORBIDDEN");
    await expectError(bob.query(api.admin.automationIssues, {}), "FORBIDDEN");
    await expectError(
      bob.mutation(api.admin.setTrustedLender, { userId, trusted: true }),
      "FORBIDDEN",
    );
    await expectError(
      bob.mutation(api.admin.retryDelivery, { eventId }),
      "FORBIDDEN",
    );
  });
});

describe("roles", () => {
  test("a new account is always a regular user, and the client cannot pass a role", async () => {
    const t = setup();
    const mallory = await signUp(t, "Mallory");
    expect(await mallory.query(api.users.me, {})).toMatchObject({
      role: "user",
    });

    await expect(
      // @ts-expect-error role is not an accepted argument
      mallory.mutation(api.users.ensureCurrent, { role: "admin" }),
    ).rejects.toThrow();
    expect(await mallory.query(api.users.me, {})).toMatchObject({
      role: "user",
    });
  });

  test("signing in again does not reset a role granted by an operator", async () => {
    const t = setup();
    const root = await signUpAdmin(t, "Root");
    await root.mutation(api.users.ensureCurrent, {});
    expect(await root.query(api.users.me, {})).toMatchObject({ role: "admin" });
  });

  test("an admin can mark a lender as trusted", async () => {
    const t = setup();
    const root = await signUpAdmin(t, "Root");
    const alice = await signUp(t, "Alice");
    const members = await root.query(api.admin.listMembers, {});
    const aliceRow = members.find((member) => member.name === "Alice")!;

    await root.mutation(api.admin.setTrustedLender, {
      userId: aliceRow._id,
      trusted: true,
    });

    expect(await alice.query(api.users.me, {})).toMatchObject({
      trustedLender: true,
    });
  });
});

describe("profile from the sign-in token", () => {
  test("a token without name or email still creates a usable account", async () => {
    const t = setup();
    const root = await signUpAdmin(t, "Root");
    const bare = t.withIdentity({
      subject: "bare",
      issuer: "https://clerk.test",
      tokenIdentifier: "https://clerk.test|bare",
    });
    await bare.mutation(api.users.ensureCurrent, {});

    expect(await bare.query(api.users.me, {})).toMatchObject({
      name: "Neighbor",
    });
    const members = await root.query(api.admin.listMembers, {});
    expect(members.find((member) => member.name === "Neighbor")).toMatchObject({
      email: null,
    });
  });

  test("an email Clerk has not verified is not stored", async () => {
    const t = setup();
    const root = await signUpAdmin(t, "Root");
    const eve = t.withIdentity({
      subject: "eve",
      issuer: "https://clerk.test",
      tokenIdentifier: "https://clerk.test|eve",
      givenName: "Eve",
      email: "someone-else@example.com",
      emailVerified: false,
    });
    await eve.mutation(api.users.ensureCurrent, {});

    const members = await root.query(api.admin.listMembers, {});
    expect(members.find((member) => member.name === "Eve")).toMatchObject({
      email: null,
    });
  });
});

describe("listings belong to their owner", () => {
  test("another user cannot edit or remove a listing", async () => {
    const t = setup();
    const alice = await signUp(t, "Alice");
    const bob = await signUp(t, "Bob");
    const toolId = await listTool(alice);

    await expectError(
      bob.mutation(api.tools.update, { toolId, ...toolInput }),
      "FORBIDDEN",
    );
    await expectError(bob.mutation(api.tools.remove, { toolId }), "FORBIDDEN");

    const mine = await alice.query(api.tools.listMine, { today: TODAY });
    expect(mine.map((tool) => tool.name)).toEqual(["Cordless drill"]);
  });

  test("the owner is always the caller", async () => {
    const t = setup();
    const alice = await signUp(t, "Alice");
    const bob = await signUp(t, "Bob");
    const bobId = await t.run(
      async (ctx) =>
        (await ctx.db
          .query("users")
          .withIndex("by_email", (q) => q.eq("email", "bob@example.com"))
          .unique())!._id,
    );

    await expect(
      // @ts-expect-error ownerId is not an accepted argument
      alice.mutation(api.tools.create, { ...toolInput, ownerId: bobId }),
    ).rejects.toThrow();
    expect(await bob.query(api.tools.listMine, { today: TODAY })).toEqual([]);
  });

  test("an admin can remove any listing but cannot edit it", async () => {
    const t = setup();
    const root = await signUpAdmin(t, "Root");
    const alice = await signUp(t, "Alice");
    const toolId = await listTool(alice);

    await expectError(
      root.mutation(api.tools.update, { toolId, ...toolInput }),
      "FORBIDDEN",
    );
    await root.mutation(api.tools.remove, { toolId });

    expect(await alice.query(api.tools.listMine, { today: TODAY })).toEqual([]);
  });

  test("text fields are trimmed and length-checked on the server", async () => {
    const t = setup();
    const alice = await signUp(t, "Alice");

    await expectError(
      alice.mutation(api.tools.create, { ...toolInput, name: "  x  " }),
      "INVALID_INPUT",
    );
    await expectError(
      alice.mutation(api.tools.create, {
        ...toolInput,
        description: "y".repeat(281),
      }),
      "INVALID_INPUT",
    );
    await alice.mutation(api.tools.create, {
      ...toolInput,
      name: "  Hedge   trimmer ",
    });
    const mine = await alice.query(api.tools.listMine, { today: TODAY });
    expect(mine[0].name).toBe("Hedge trimmer");
  });
});

describe("loans are visible only to the people in them", () => {
  test("a third user sees nothing and cannot act on the loan", async () => {
    const t = setup();
    const alice = await signUp(t, "Alice");
    const bob = await signUp(t, "Bob");
    const carol = await signUp(t, "Carol");
    const toolId = await listTool(alice);
    const loanId = await bob.mutation(api.loans.request, {
      toolId,
      startDate: TODAY,
      endDate: TODAY,
    });

    expect(
      await carol.query(api.loans.listMyRequests, { today: TODAY }),
    ).toEqual([]);
    expect(await carol.query(api.loans.listIncoming, { today: TODAY })).toEqual(
      [],
    );
    expect(await bob.query(api.loans.listIncoming, { today: TODAY })).toEqual(
      [],
    );
    expect(
      await alice.query(api.loans.listMyRequests, { today: TODAY }),
    ).toEqual([]);

    for (const action of [
      api.loans.approve,
      api.loans.decline,
      api.loans.cancel,
      api.loans.markReturned,
    ]) {
      await expectError(carol.mutation(action, { loanId }), "NOT_FOUND");
    }
  });

  test("each side sees the other by first name only", async () => {
    const t = setup();
    const alice = await signUp(t, "Alice");
    const bob = await signUp(t, "Bob");
    const toolId = await listTool(alice);
    await bob.mutation(api.loans.request, {
      toolId,
      startDate: TODAY,
      endDate: TODAY,
    });

    const [incoming] = await alice.query(api.loans.listIncoming, {
      today: TODAY,
    });
    const [outgoing] = await bob.query(api.loans.listMyRequests, {
      today: TODAY,
    });

    expect(incoming.counterpartName).toBe("Bob");
    expect(outgoing.counterpartName).toBe("Alice");
    expect(JSON.stringify([incoming, outgoing])).not.toContain("@example.com");
  });

  test("an admin sees every loan", async () => {
    const t = setup();
    const root = await signUpAdmin(t, "Root");
    const alice = await signUp(t, "Alice");
    const bob = await signUp(t, "Bob");
    const toolId = await listTool(alice);
    await bob.mutation(api.loans.request, {
      toolId,
      startDate: TODAY,
      endDate: TODAY,
    });

    const loans = await root.query(api.admin.listLoans, { today: TODAY });
    expect(loans).toHaveLength(1);
    expect(loans[0]).toMatchObject({
      lenderName: "Alice",
      borrowerName: "Bob",
    });
  });
});
