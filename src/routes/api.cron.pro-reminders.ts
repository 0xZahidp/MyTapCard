import { createFileRoute } from "@tanstack/react-router";
import { runCronJob } from "@/lib/cron.server";
import { sendProReminders } from "@/lib/pro-reminders.server";

export const Route = createFileRoute("/api/cron/pro-reminders")({
  server: {
    handlers: {
      GET: ({ request }) => runCronJob(request, "pro-reminders", sendProReminders),
    },
  },
});
