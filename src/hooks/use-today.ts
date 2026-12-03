import { useState } from "react";
import { toIsoDate } from "@/lib/format";

// The visitor's calendar date, used by queries to label things like
// "on loan" and "overdue". The server uses its own clock for every rule.
export function useToday(): string {
  const [today] = useState(() => toIsoDate(new Date()));
  return today;
}
