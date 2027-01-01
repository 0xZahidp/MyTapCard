import { createFileRoute } from "@tanstack/react-router";
import { runCronJob } from "@/lib/cron.server";
import { sendWeeklySummaries } from "@/lib/weekly-summary.server";

export const Route = createFileRoute("/api/cron/weekly-summary")({
  server: {
    handlers: {
      GET: ({ request }) => runCronJob(request, "weekly-summary", sendWeeklySummaries),
    },
  },
});
