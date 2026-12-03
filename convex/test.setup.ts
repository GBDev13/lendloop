/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { expect, vi } from "vitest";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import type { ErrorCode } from "./lib/errors";
import schema from "./schema";

export const modules = import.meta.glob([
  "./**/*.{ts,js}",
  "!./**/*.test.ts",
  "!./**/*.setup.ts",
  "!./**/*.d.ts",
]);

export const TODAY = "2026-03-10";

export function setup() {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(`${TODAY}T12:00:00Z`));
  return convexTest(schema, modules);
}

export type TestConvex = ReturnType<typeof setup>;

export async function signUp(t: TestConvex, name: string) {
  const subject = name.toLowerCase();
  const session = t.withIdentity({
    subject,
    issuer: "https://clerk.test",
    tokenIdentifier: `https://clerk.test|${subject}`,
    givenName: name,
    email: `${subject}@example.com`,
  });
  await session.mutation(api.users.ensureCurrent, {});
  return session;
}

export async function signUpAdmin(t: TestConvex, name: string) {
  const session = await signUp(t, name);
  await t.mutation(internal.users.setRole, {
    email: `${name.toLowerCase()}@example.com`,
    role: "admin",
  });
  return session;
}

type Session = Awaited<ReturnType<typeof signUp>>;

export async function listTool(
  session: Session,
  name = "Cordless drill",
): Promise<Id<"tools">> {
  return await session.mutation(api.tools.create, {
    name,
    category: "power_tools",
    condition: "good",
    description: "18V drill with two batteries and a case.",
  });
}

export async function expectError(call: Promise<unknown>, code: ErrorCode) {
  let caught: unknown;
  try {
    await call;
  } catch (error) {
    caught = error;
  }
  expect(caught, `expected the call to fail with ${code}`).toBeDefined();
  const raw = (caught as { data?: unknown }).data;
  const data = typeof raw === "string" ? JSON.parse(raw) : raw;
  expect(data, String(caught)).toMatchObject({ code });
}
