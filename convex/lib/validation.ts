import { LIMITS } from "./constants";
import { addDays, daysBetween, isIsoDate } from "./dates";
import { appError } from "./errors";

export function cleanText(
  value: string,
  limits: { min: number; max: number },
  label: string,
): string {
  const cleaned = value.replace(/\s+/g, " ").trim();
  if (cleaned.length < limits.min || cleaned.length > limits.max) {
    throw appError(
      "INVALID_INPUT",
      `${label} must be between ${limits.min} and ${limits.max} characters.`,
    );
  }
  return cleaned;
}

export function assertValidLoanDates(
  startDate: string,
  endDate: string,
  today: string,
): void {
  if (!isIsoDate(startDate) || !isIsoDate(endDate)) {
    throw appError("INVALID_INPUT", "Dates must be valid calendar dates.");
  }
  if (endDate < startDate) {
    throw appError(
      "INVALID_INPUT",
      "The end date cannot be before the start date.",
    );
  }
  // `today` is the server's UTC date. One day of slack: west of UTC it can
  // still be the previous calendar day.
  if (startDate < addDays(today, -1)) {
    throw appError("INVALID_INPUT", "The start date cannot be in the past.");
  }
  if (startDate > addDays(today, LIMITS.maxAdvanceDays)) {
    throw appError(
      "INVALID_INPUT",
      `Loans can start at most ${LIMITS.maxAdvanceDays} days from now.`,
    );
  }
  if (daysBetween(startDate, endDate) + 1 > LIMITS.maxLoanDays) {
    throw appError(
      "INVALID_INPUT",
      `A loan can last at most ${LIMITS.maxLoanDays} days.`,
    );
  }
}

export function assertIsoDate(value: string, label: string): void {
  if (!isIsoDate(value)) {
    throw appError("INVALID_INPUT", `${label} must be a valid calendar date.`);
  }
}
