import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

// Runs daily at 8:00 AM Asia/Manila (00:00 UTC)
crons.daily(
  "daily due-date reminder digest",
  { hourUTC: 0, minuteUTC: 0 },
  internal.reminders.sendDailyDueReminders,
  {}
);

export default crons;
