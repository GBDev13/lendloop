import { createHmac } from "node:crypto";
import { describe, expect, test } from "vitest";
import { hmacSha256Hex, timingSafeEqual } from "./crypto";
import {
  addDays,
  daysBetween,
  isIsoDate,
  rangesOverlap,
  toIsoDate,
} from "./dates";

describe("dates", () => {
  test("isIsoDate accepts real calendar dates only", () => {
    expect(isIsoDate("2026-03-10")).toBe(true);
    expect(isIsoDate("2026-02-30")).toBe(false);
    expect(isIsoDate("2026-3-1")).toBe(false);
    expect(isIsoDate("10/03/2026")).toBe(false);
    expect(isIsoDate("2026-03-10T00:00:00Z")).toBe(false);
    expect(isIsoDate("")).toBe(false);
  });

  test("addDays and daysBetween cross month and year boundaries", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(daysBetween("2026-02-27", "2026-03-02")).toBe(3);
    expect(daysBetween("2026-03-02", "2026-02-27")).toBe(-3);
  });

  test("toIsoDate uses the UTC calendar day", () => {
    expect(toIsoDate(Date.parse("2026-03-10T23:59:59Z"))).toBe("2026-03-10");
  });

  test("rangesOverlap treats both ends as inclusive", () => {
    const march5to8 = { startDate: "2026-03-05", endDate: "2026-03-08" };
    expect(
      rangesOverlap(march5to8, {
        startDate: "2026-03-08",
        endDate: "2026-03-09",
      }),
    ).toBe(true);
    expect(
      rangesOverlap(march5to8, {
        startDate: "2026-03-01",
        endDate: "2026-03-05",
      }),
    ).toBe(true);
    expect(
      rangesOverlap(march5to8, {
        startDate: "2026-03-09",
        endDate: "2026-03-10",
      }),
    ).toBe(false);
    expect(
      rangesOverlap(march5to8, {
        startDate: "2026-03-01",
        endDate: "2026-03-04",
      }),
    ).toBe(false);
  });
});

describe("crypto", () => {
  test("hmacSha256Hex matches Node's implementation", async () => {
    const expected = createHmac("sha256", "secret")
      .update('{"a":1}')
      .digest("hex");
    expect(await hmacSha256Hex("secret", '{"a":1}')).toBe(expected);
  });

  test("timingSafeEqual compares values of any length", async () => {
    expect(await timingSafeEqual("same-secret", "same-secret")).toBe(true);
    expect(await timingSafeEqual("same-secret", "same-secreT")).toBe(false);
    expect(await timingSafeEqual("", "same-secret")).toBe(false);
    expect(await timingSafeEqual("short", "a-much-longer-value")).toBe(false);
  });
});
