import { httpRouter } from "convex/server";
import { ConvexError } from "convex/values";
import { internal } from "./_generated/api";
import { httpAction } from "./_generated/server";
import { timingSafeEqual } from "./lib/crypto";
import { toIsoDate } from "./lib/dates";
import type { AppErrorData } from "./lib/errors";

// Called by n8n only. These are public URLs, so every handler authenticates first.

const MAX_BODY_BYTES = 10_000;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
}

async function rejectUnlessAuthorized(
  request: Request,
): Promise<Response | null> {
  const secret = process.env.N8N_API_SECRET;
  if (!secret) {
    // Fail closed.
    return json({ error: "The automation API is not configured." }, 503);
  }
  const header = request.headers.get("Authorization") ?? "";
  const presented = header.startsWith("Bearer ")
    ? header.slice("Bearer ".length)
    : "";
  if (!(await timingSafeEqual(presented, secret))) {
    return json({ error: "Unauthorized" }, 401);
  }
  return null;
}

type ParsedBody =
  | { ok: true; value: Record<string, unknown> }
  | { ok: false; response: Response };

async function readJsonObject(request: Request): Promise<ParsedBody> {
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) {
    return { ok: false, response: json({ error: "Body too large." }, 413) };
  }
  try {
    const value: unknown = JSON.parse(text);
    if (typeof value === "object" && value !== null && !Array.isArray(value)) {
      return { ok: true, value: value as Record<string, unknown> };
    }
  } catch {
    // Handled below.
  }
  return {
    ok: false,
    response: json({ error: "Body must be a JSON object." }, 400),
  };
}

function isString(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

function errorResponse(error: unknown): Response {
  if (error instanceof ConvexError) {
    const data = error.data as AppErrorData;
    return json({ error: data.message }, data.code === "NOT_FOUND" ? 404 : 400);
  }
  throw error;
}

const http = httpRouter();

http.route({
  path: "/n8n/overdue-loans",
  method: "GET",
  handler: httpAction(async (ctx, request) => {
    const denied = await rejectUnlessAuthorized(request);
    if (denied) return denied;

    const today = toIsoDate(Date.now());
    const loans = await ctx.runQuery(internal.automation.overdueLoans, {
      today,
    });
    return json({ date: today, loans });
  }),
});

http.route({
  path: "/n8n/reminders",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const denied = await rejectUnlessAuthorized(request);
    if (denied) return denied;

    const body = await readJsonObject(request);
    if (!body.ok) return body.response;
    const { idempotencyKey, loanId, reminderDate, status, channel, detail } =
      body.value;

    if (
      !isString(idempotencyKey) ||
      !isString(loanId) ||
      !isString(reminderDate) ||
      !isString(channel) ||
      (status !== "sent" && status !== "failed") ||
      (detail !== undefined && typeof detail !== "string")
    ) {
      return json(
        {
          error:
            "Expected idempotencyKey, loanId, reminderDate, channel, status ('sent' or 'failed') and optional detail.",
        },
        400,
      );
    }

    try {
      const result = await ctx.runMutation(internal.automation.recordReminder, {
        idempotencyKey,
        loanId,
        reminderDate,
        status,
        channel,
        detail,
      });
      return json({ result });
    } catch (error) {
      return errorResponse(error);
    }
  }),
});

http.route({
  path: "/n8n/failures",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const denied = await rejectUnlessAuthorized(request);
    if (denied) return denied;

    const body = await readJsonObject(request);
    if (!body.ok) return body.response;
    const { executionId, workflowName, nodeName, message } = body.value;

    if (
      !isString(executionId) ||
      !isString(workflowName) ||
      !isString(message) ||
      (nodeName !== undefined && typeof nodeName !== "string")
    ) {
      return json(
        {
          error:
            "Expected executionId, workflowName, message and optional nodeName.",
        },
        400,
      );
    }

    const result = await ctx.runMutation(internal.automation.recordFailure, {
      executionId,
      workflowName,
      nodeName,
      message,
    });
    return json({ result });
  }),
});

export default http;
