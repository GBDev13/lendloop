import {
  differenceInCalendarDays,
  format,
  formatDistanceToNow,
} from "date-fns";

// Loan dates are calendar dates ("2026-03-14"). Parsing them as local midnight
// keeps the day stable in every time zone.
export function parseIsoDate(date: string): Date {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(year, month - 1, day);
}

export function toIsoDate(date: Date): string {
  return format(date, "yyyy-MM-dd");
}

export function formatDate(date: string): string {
  return format(parseIsoDate(date), "MMM d");
}

export function formatDateRange(startDate: string, endDate: string): string {
  if (startDate === endDate) return formatDate(startDate);
  return `${formatDate(startDate)} – ${formatDate(endDate)}`;
}

export function countDays(startDate: string, endDate: string): number {
  return (
    differenceInCalendarDays(parseIsoDate(endDate), parseIsoDate(startDate)) + 1
  );
}

export function pluralize(count: number, singular: string): string {
  return `${count} ${singular}${count === 1 ? "" : "s"}`;
}

export function timeAgo(timestamp: number): string {
  return formatDistanceToNow(timestamp, { addSuffix: true });
}
