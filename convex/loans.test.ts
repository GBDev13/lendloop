import { afterEach, describe, expect, test, vi } from "vitest";
import { api } from "./_generated/api";
import { TODAY, expectError, listTool, setup, signUp } from "./test.setup";

afterEach(() => vi.useRealTimers());

async function scenario() {
  const t = setup();
  const alice = await signUp(t, "Alice"); // lender
  const bob = await signUp(t, "Bob"); // borrower
  const carol = await signUp(t, "Carol"); // second borrower
  const toolId = await listTool(alice);
  return { t, alice, bob, carol, toolId };
}

async function statusOf(
  session: Awaited<ReturnType<typeof signUp>>,
  view: typeof api.loans.listMyRequests | typeof api.loans.listIncoming,
) {
  const loans = await session.query(view, { today: TODAY });
  return loans.map((loan) => loan.status);
}

describe("requesting", () => {
  test("a user cannot borrow their own tool", async () => {
    const { alice, toolId } = await scenario();
    await expectError(
      alice.mutation(api.loans.request, {
        toolId,
        startDate: TODAY,
        endDate: TODAY,
      }),
      "INVALID_STATE",
    );
  });

  test("dates are validated on the server", async () => {
    const { bob, toolId } = await scenario();
    const request = (startDate: string, endDate: string) =>
      bob.mutation(api.loans.request, { toolId, startDate, endDate });

    await expectError(request("2026-03-12", "2026-03-11"), "INVALID_INPUT"); // ends before it starts
    await expectError(request("2026-03-01", "2026-03-02"), "INVALID_INPUT"); // in the past
    await expectError(request("2026-03-10", "2026-04-20"), "INVALID_INPUT"); // longer than 30 days
    await expectError(request("2027-03-10", "2027-03-11"), "INVALID_INPUT"); // too far ahead
    await expectError(request("2026-02-30", "2026-03-11"), "INVALID_INPUT"); // not a real date
    await expectError(request("tomorrow", "2026-03-11"), "INVALID_INPUT");
  });

  test("a removed listing cannot be requested", async () => {
    const { alice, bob, toolId } = await scenario();
    await alice.mutation(api.tools.remove, { toolId });
    await expectError(
      bob.mutation(api.loans.request, {
        toolId,
        startDate: TODAY,
        endDate: TODAY,
      }),
      "NOT_FOUND",
    );
  });

  test("one open request per tool per borrower", async () => {
    const { bob, toolId } = await scenario();
    await bob.mutation(api.loans.request, {
      toolId,
      startDate: TODAY,
      endDate: TODAY,
    });
    await expectError(
      bob.mutation(api.loans.request, {
        toolId,
        startDate: "2026-03-20",
        endDate: "2026-03-21",
      }),
      "INVALID_STATE",
    );
  });

  test("days that are already approved for someone else are refused", async () => {
    const { alice, bob, carol, toolId } = await scenario();
    const loanId = await bob.mutation(api.loans.request, {
      toolId,
      startDate: "2026-03-12",
      endDate: "2026-03-14",
    });
    await alice.mutation(api.loans.approve, { loanId });

    await expectError(
      carol.mutation(api.loans.request, {
        toolId,
        startDate: "2026-03-14",
        endDate: "2026-03-16",
      }),
      "INVALID_STATE",
    );
    await carol.mutation(api.loans.request, {
      toolId,
      startDate: "2026-03-15",
      endDate: "2026-03-16",
    });
  });
});

describe("approving and declining", () => {
  test("only the lender can approve or decline", async () => {
    const { bob, toolId } = await scenario();
    const loanId = await bob.mutation(api.loans.request, {
      toolId,
      startDate: TODAY,
      endDate: TODAY,
    });

    await expectError(bob.mutation(api.loans.approve, { loanId }), "FORBIDDEN");
    await expectError(bob.mutation(api.loans.decline, { loanId }), "FORBIDDEN");
    expect(await statusOf(bob, api.loans.listMyRequests)).toEqual(["pending"]);
  });

  test("a request that is not pending cannot be approved or declined", async () => {
    const { alice, bob, toolId } = await scenario();
    const loanId = await bob.mutation(api.loans.request, {
      toolId,
      startDate: TODAY,
      endDate: TODAY,
    });
    await alice.mutation(api.loans.approve, { loanId });

    await expectError(
      alice.mutation(api.loans.approve, { loanId }),
      "INVALID_STATE",
    );
    await expectError(
      alice.mutation(api.loans.decline, { loanId }),
      "INVALID_STATE",
    );
  });

  test("two overlapping requests cannot both be approved", async () => {
    const { t, alice, bob, carol, toolId } = await scenario();
    const first = await bob.mutation(api.loans.request, {
      toolId,
      startDate: "2026-03-12",
      endDate: "2026-03-14",
    });
    const second = await carol.mutation(api.loans.request, {
      toolId,
      startDate: "2026-03-14",
      endDate: "2026-03-16",
    });

    await alice.mutation(api.loans.approve, { loanId: first });

    // The overlapping request was declined when the first one was approved...
    expect(await statusOf(carol, api.loans.listMyRequests)).toEqual([
      "declined",
    ]);
    await expectError(
      alice.mutation(api.loans.approve, { loanId: second }),
      "INVALID_STATE",
    );

    // ...and even if it were still pending, the overlap check refuses it.
    await t.run(async (ctx) => ctx.db.patch(second, { status: "pending" }));
    await expectError(
      alice.mutation(api.loans.approve, { loanId: second }),
      "INVALID_STATE",
    );
  });

  test("a request for other days stays pending when another is approved", async () => {
    const { alice, bob, carol, toolId } = await scenario();
    const first = await bob.mutation(api.loans.request, {
      toolId,
      startDate: "2026-03-12",
      endDate: "2026-03-14",
    });
    const second = await carol.mutation(api.loans.request, {
      toolId,
      startDate: "2026-03-15",
      endDate: "2026-03-16",
    });

    await alice.mutation(api.loans.approve, { loanId: first });
    expect(await statusOf(carol, api.loans.listMyRequests)).toEqual([
      "pending",
    ]);
    await alice.mutation(api.loans.approve, { loanId: second });
  });

  test("a request whose dates have passed cannot be approved", async () => {
    const { alice, bob, toolId } = await scenario();
    const loanId = await bob.mutation(api.loans.request, {
      toolId,
      startDate: TODAY,
      endDate: TODAY,
    });
    vi.setSystemTime(new Date("2026-03-12T12:00:00Z"));
    await expectError(
      alice.mutation(api.loans.approve, { loanId }),
      "INVALID_STATE",
    );
  });

  test("a tool that is late coming back cannot be promised to someone else", async () => {
    const { alice, bob, carol, toolId } = await scenario();
    const first = await bob.mutation(api.loans.request, {
      toolId,
      startDate: TODAY,
      endDate: "2026-03-11",
    });
    await alice.mutation(api.loans.approve, { loanId: first });

    // Three days after the due date, the drill is still out.
    vi.setSystemTime(new Date("2026-03-14T12:00:00Z"));
    await expectError(
      carol.mutation(api.loans.request, {
        toolId,
        startDate: "2026-03-14",
        endDate: "2026-03-15",
      }),
      "INVALID_STATE",
    );

    await alice.mutation(api.loans.markReturned, { loanId: first });
    await carol.mutation(api.loans.request, {
      toolId,
      startDate: "2026-03-14",
      endDate: "2026-03-15",
    });
  });
});

describe("cancelling", () => {
  test("only the borrower can cancel, and only while pending", async () => {
    const { alice, bob, toolId } = await scenario();
    const loanId = await bob.mutation(api.loans.request, {
      toolId,
      startDate: TODAY,
      endDate: TODAY,
    });

    await expectError(
      alice.mutation(api.loans.cancel, { loanId }),
      "FORBIDDEN",
    );
    await bob.mutation(api.loans.cancel, { loanId });
    expect(await statusOf(bob, api.loans.listMyRequests)).toEqual([
      "cancelled",
    ]);

    await expectError(
      bob.mutation(api.loans.cancel, { loanId }),
      "INVALID_STATE",
    );
    await expectError(
      alice.mutation(api.loans.approve, { loanId }),
      "INVALID_STATE",
    );
  });
});

describe("returning", () => {
  test("only an approved loan can be marked returned, and only by the lender", async () => {
    const { alice, bob, toolId } = await scenario();
    const loanId = await bob.mutation(api.loans.request, {
      toolId,
      startDate: TODAY,
      endDate: TODAY,
    });

    await expectError(
      alice.mutation(api.loans.markReturned, { loanId }),
      "INVALID_STATE",
    );
    await alice.mutation(api.loans.approve, { loanId });
    await expectError(
      bob.mutation(api.loans.markReturned, { loanId }),
      "FORBIDDEN",
    );

    await alice.mutation(api.loans.markReturned, { loanId });
    expect(await statusOf(alice, api.loans.listIncoming)).toEqual(["returned"]);
    await expectError(
      alice.mutation(api.loans.markReturned, { loanId }),
      "INVALID_STATE",
    );
  });

  test("availability follows the loan", async () => {
    const { alice, bob, carol, toolId } = await scenario();
    const loanId = await bob.mutation(api.loans.request, {
      toolId,
      startDate: TODAY,
      endDate: "2026-03-12",
    });
    const available = async () =>
      (await carol.query(api.tools.list, { today: TODAY }))[0].availability;

    expect(await available()).toBe("available");
    await alice.mutation(api.loans.approve, { loanId });
    expect(await available()).toBe("on_loan");
    await alice.mutation(api.loans.markReturned, { loanId });
    expect(await available()).toBe("available");
  });
});

describe("removing a listing", () => {
  test("declines pending requests and leaves an approved loan to be returned", async () => {
    const { alice, bob, carol, toolId } = await scenario();
    const approved = await bob.mutation(api.loans.request, {
      toolId,
      startDate: TODAY,
      endDate: "2026-03-11",
    });
    await alice.mutation(api.loans.approve, { loanId: approved });
    await carol.mutation(api.loans.request, {
      toolId,
      startDate: "2026-03-20",
      endDate: "2026-03-21",
    });

    await alice.mutation(api.tools.remove, { toolId });

    expect(await statusOf(carol, api.loans.listMyRequests)).toEqual([
      "declined",
    ]);
    expect(await statusOf(bob, api.loans.listMyRequests)).toEqual(["approved"]);
    await alice.mutation(api.loans.markReturned, { loanId: approved });
  });
});
