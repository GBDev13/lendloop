import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

crons.interval(
  "reschedule stuck notifications",
  { minutes: 10 },
  internal.notifications.rescheduleStuck,
  {},
);

export default crons;
