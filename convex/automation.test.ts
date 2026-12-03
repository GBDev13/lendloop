import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "./_generated/api";
import {
  TODAY,
  listTool,
  setup,
  signUp,
  signUpAdmin,
  type TestConvex,
} from "./test.setup";

const API_SECRET = "test-api-secret";
const WEBHOOK_SECRET = "test-webhook-secret";
const WEBHOOK_URL = "https://n8n.test/webhook/lendloop/loan-events";

beforeEach(() => {
  vi.stubEnv("N8N_API_SECRET", API_SECRET);
  vi.stubEnv("N8N_WEBHOOK_SECRET", WEBHOOK_SECRET);
  vi.stubEnv("N8N_WEBHOOK_URL", WEBHOOK_URL);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const authorized = { Authorization: `Bearer ${API_SECRET}` };

// Alice lends Bob a drill until March 11, then the clock moves to March 14.
async function overdueScenario() {
  const t = setup();
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(null, { status: 200 })),
  );
  const alice = await signUp(t, "Alice");
  const bob = await signUp(t, "Bob");
  const toolId = await listTool(alice);
  const loanId = await bob.mutation(api.loans.request, {
    toolId,
    startDate: TODAY,
    endDate: "2026-03-11",
  });
  await alice.mutation(api.loans.approve, { loanId });
  await t.finishAllScheduledFunctions(vi.runAllTimers);
  vi.setSystemTime(new Date("2026-03-14T09:00:00Z"));
  return { t, alice, bob, toolId, loanId };
}

function postJson(
  t: TestConvex,
  path: string,
  body: unknown,
  headers: Record<string, string> = authorized,
) {
  return t.fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

describe("n8n -> Convex endpoints: authentication", () => {
  test("requests without the right secret are rejected before anything runs", async () => {
    const { t, loanId } = await overdueScenario();
    const reminder = {
      idempotencyKey: `${loanId}:2026-03-14`,
      loanId,
      reminderDate: "2026-03-14",
      status: "sent",
      channel: "mock",
    };

    const attempts: Record<string, string>[] = [
      {},
      { Authorization: "Bearer wrong-secret" },
      { Authorization: API_SECRET }, // missing the Bearer scheme
      { Authorization: "Bearer " },
    ];
    for (const headers of attempts) {
      expect((await t.fetch("/n8n/overdue-loans", { headers })).status).toBe(
        401,
      );
      expect(
        (await postJson(t, "/n8n/reminders", reminder, headers)).status,
      ).toBe(401);
      expect((await postJson(t, "/n8n/failures", {}, headers)).status).toBe(
        401,
      );
    }
    const reminders = await t.run((ctx) => ctx.db.query("reminders").collect());
    expect(reminders).toEqual([]);
  });

  test("with no secret configured the endpoints stay closed", async () => {
    const { t } = await overdueScenario();
    vi.stubEnv("N8N_API_SECRET", "");
    const response = await t.fetch("/n8n/overdue-loans", {
      headers: { Authorization: "Bearer " },
    });
    expect(response.status).toBe(503);
  });
});

describe("overdue loans endpoint", () => {
  test("returns overdue loans with only the fields a reminder needs", async () => {
    const { t, loanId } = await overdueScenario();

    const response = await t.fetch("/n8n/overdue-loans", {
      headers: authorized,
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      date: "2026-03-14",
      loans: [
        {
          loanId,
          idempotencyKey: `${loanId}:2026-03-14`,
          toolName: "Cordless drill",
          dueDate: "2026-03-11",
          daysOverdue: 3,
          borrower: { name: "Bob", email: "bob@example.com" },
        },
      ],
    });
  });

  test("leaves out loans that are not overdue, returned, or already reminded today", async () => {
    const { t, alice, toolId, loanId } = await overdueScenario();
    const overdueIds = async () => {
      const response = await t.fetch("/n8n/overdue-loans", {
        headers: authorized,
      });
      const body = (await response.json()) as { loans: { loanId: string }[] };
      return body.loans.map((loan) => loan.loanId);
    };

    await t.run(async (ctx) => {
      const users = await ctx.db.query("users").collect();
      await ctx.db.insert("loans", {
        toolId,
        ownerId: users[0]._id,
        borrowerId: users[1]._id,
        startDate: "2026-03-01",
        endDate: "2026-03-02",
        status: "pending",
      });
    });
    expect(await overdueIds()).toEqual([loanId]);

    await postJson(t, "/n8n/reminders", {
      idempotencyKey: `${loanId}:2026-03-14`,
      loanId,
      reminderDate: "2026-03-14",
      status: "sent",
      channel: "mock",
    });
    expect(await overdueIds()).toEqual([]);

    vi.setSystemTime(new Date("2026-03-15T09:00:00Z"));
    expect(await overdueIds()).toEqual([loanId]);
    await alice.mutation(api.loans.markReturned, { loanId });
    expect(await overdueIds()).toEqual([]);
  });
});

describe("reminder write-back", () => {
  test("is idempotent: the same key twice leaves one row", async () => {
    const { t, bob, loanId } = await overdueScenario();
    const reminder = {
      idempotencyKey: `${loanId}:2026-03-14`,
      loanId,
      reminderDate: "2026-03-14",
      status: "sent",
      channel: "mock",
    };

    const first = await postJson(t, "/n8n/reminders", reminder);
    const second = await postJson(t, "/n8n/reminders", reminder);
    const third = await postJson(t, "/n8n/reminders", {
      ...reminder,
      status: "failed",
    });

    expect([first.status, second.status, third.status]).toEqual([
      200, 200, 200,
    ]);
    expect(await first.json()).toEqual({ result: "recorded" });
    expect(await second.json()).toEqual({ result: "duplicate" });
    expect(await third.json()).toEqual({ result: "duplicate" });

    const rows = await t.run((ctx) => ctx.db.query("reminders").collect());
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      status: "sent",
      reminderDate: "2026-03-14",
    });

    const [loan] = await bob.query(api.loans.listMyRequests, {
      today: "2026-03-14",
    });
    expect(loan.isOverdue).toBe(true);
    expect(loan.activity[0]).toMatchObject({
      event: "reminder.overdue",
      status: "sent",
    });
  });

  test("a failed reminder can be corrected to sent, but not the other way round", async () => {
    const { t, loanId } = await overdueScenario();
    const reminder = {
      idempotencyKey: `${loanId}:2026-03-14`,
      loanId,
      reminderDate: "2026-03-14",
      channel: "mock",
    };

    const failed = await postJson(t, "/n8n/reminders", {
      ...reminder,
      status: "failed",
      detail: "SMTP timeout",
    });
    const sent = await postJson(t, "/n8n/reminders", {
      ...reminder,
      status: "sent",
    });

    expect(await failed.json()).toEqual({ result: "recorded" });
    expect(await sent.json()).toEqual({ result: "updated" });
    const rows = await t.run((ctx) => ctx.db.query("reminders").collect());
    expect(rows).toHaveLength(1);
    expect(rows[0].status).toBe("sent");
  });

  test("rejects malformed input", async () => {
    const { t, loanId } = await overdueScenario();
    const valid = {
      idempotencyKey: `${loanId}:2026-03-14`,
      loanId,
      reminderDate: "2026-03-14",
      status: "sent",
      channel: "mock",
    };
    const status = async (body: unknown) =>
      (await postJson(t, "/n8n/reminders", body)).status;

    expect(await status({ ...valid, status: "delivered" })).toBe(400);
    expect(await status({ ...valid, loanId: undefined })).toBe(400);
    expect(await status({ ...valid, idempotencyKey: "something-else" })).toBe(
      400,
    );
    expect(await status({ ...valid, reminderDate: "2026-01-01" })).toBe(400);
    expect(await status({ ...valid, loanId: "not-an-id" })).toBe(404);
    expect(await status([valid])).toBe(400);
    const raw = await t.fetch("/n8n/reminders", {
      method: "POST",
      headers: authorized,
      body: "{not json",
    });
    expect(raw.status).toBe(400);

    expect(await t.run((ctx) => ctx.db.query("reminders").collect())).toEqual(
      [],
    );
  });
});

describe("failure reports from the n8n error workflow", () => {
  test("are stored once per execution and shown to admins", async () => {
    const { t } = await overdueScenario();
    const root = await signUpAdmin(t, "Root");
    const failure = {
      executionId: "231",
      workflowName: "LendLoop - Overdue reminders",
      nodeName: "Send reminder",
      message: "Connection refused",
    };

    const first = await postJson(t, "/n8n/failures", failure);
    const second = await postJson(t, "/n8n/failures", failure);

    expect(await first.json()).toEqual({ result: "recorded" });
    expect(await second.json()).toEqual({ result: "duplicate" });
    const issues = await root.query(api.admin.automationIssues, {});
    expect(issues.workflowFailures).toHaveLength(1);
    expect(issues.workflowFailures[0]).toMatchObject({
      workflowName: "LendLoop - Overdue reminders",
      message: "Connection refused",
    });
  });
});

describe("Convex -> n8n webhook", () => {
  async function requestScenario(fetchMock: ReturnType<typeof vi.fn>) {
    const t = setup();
    vi.stubGlobal("fetch", fetchMock);
    const alice = await signUp(t, "Alice");
    const bob = await signUp(t, "Bob");
    const toolId = await listTool(alice);
    const loanId = await bob.mutation(api.loans.request, {
      toolId,
      startDate: "2026-03-12",
      endDate: "2026-03-14",
    });
    return { t, alice, bob, loanId };
  }

  test("nothing is sent until the mutation has committed", async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 200 }));
    await requestScenario(fetchMock);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test("the request is signed and carries only the fields the notification needs", async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 200 }));
    const { t, alice, loanId } = await requestScenario(fetchMock);

    await t.finishAllScheduledFunctions(vi.runAllTimers);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    const headers = init.headers as Record<string, string>;
    const body = init.body as string;
    expect(url).toBe(WEBHOOK_URL);

    const expected = createHmac("sha256", WEBHOOK_SECRET)
      .update(body)
      .digest("hex");
    expect(headers["X-LendLoop-Signature"]).toBe(`sha256=${expected}`);

    const payload = JSON.parse(body);
    expect(payload).toEqual({
      eventId: expect.any(String),
      type: "request.created",
      occurredAt: expect.any(String),
      sentAt: new Date().toISOString(),
      loan: {
        id: loanId,
        toolName: "Cordless drill",
        startDate: "2026-03-12",
        endDate: "2026-03-14",
      },
      recipient: { name: "Alice", email: "alice@example.com" },
    });
    expect(body).not.toContain("bob");

    const [loan] = await alice.query(api.loans.listIncoming, { today: TODAY });
    expect(loan.activity).toEqual([
      { event: "request.created", status: "delivered", at: expect.any(Number) },
    ]);
  });

  test("each status change notifies the other party", async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 200 }));
    const { t, alice, loanId } = await requestScenario(fetchMock);
    await alice.mutation(api.loans.approve, { loanId });
    await alice.mutation(api.loans.markReturned, { loanId });
    await t.finishAllScheduledFunctions(vi.runAllTimers);

    const sent = fetchMock.mock.calls.map((call) => {
      const payload = JSON.parse(
        (call as unknown as [string, RequestInit])[1].body as string,
      );
      return [payload.type, payload.recipient.name];
    });
    expect(sent).toEqual([
      ["request.created", "Alice"],
      ["request.approved", "Bob"],
      ["loan.returned", "Bob"],
    ]);
  });

  test("a failing webhook is retried, then recorded as failed for admins", async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 500 }));
    const { t, bob } = await requestScenario(fetchMock);
    const root = await signUpAdmin(t, "Root");

    await t.finishAllScheduledFunctions(vi.runAllTimers);

    expect(fetchMock).toHaveBeenCalledTimes(5); // first attempt + 4 retries
    const issues = await root.query(api.admin.automationIssues, {});
    expect(issues.failedDeliveries).toHaveLength(1);
    expect(issues.failedDeliveries[0]).toMatchObject({
      type: "request.created",
      attempts: 5,
      lastError: "n8n answered HTTP 500",
    });
    const [loan] = await bob.query(api.loans.listMyRequests, { today: TODAY });
    expect(loan.activity).toEqual([
      { event: "request.created", status: "failed", at: expect.any(Number) },
    ]);

    fetchMock.mockImplementation(
      async () => new Response(null, { status: 200 }),
    );
    await root.mutation(api.admin.retryDelivery, {
      eventId: issues.failedDeliveries[0]._id,
    });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(
      (await root.query(api.admin.automationIssues, {})).failedDeliveries,
    ).toEqual([]);
  });

  test("a network error or missing configuration is recorded, not swallowed", async () => {
    const fetchMock = vi.fn(async () => {
      throw new Error("connect ECONNREFUSED");
    });
    const { t } = await requestScenario(fetchMock);
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    const [event] = await t.run((ctx) =>
      ctx.db.query("notificationEvents").collect(),
    );
    expect(event).toMatchObject({
      status: "failed",
      lastError: "connect ECONNREFUSED",
    });

    vi.stubEnv("N8N_WEBHOOK_URL", "");
    const second = await requestScenario(vi.fn());
    await second.t.finishAllScheduledFunctions(vi.runAllTimers);
    const [unconfigured] = await second.t.run((ctx) =>
      ctx.db.query("notificationEvents").collect(),
    );
    expect(unconfigured.status).toBe("failed");
    expect(unconfigured.attempts).toBe(1); // no point retrying a missing setting
  });
});
