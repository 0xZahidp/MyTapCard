import { createHash, timingSafeEqual } from "node:crypto";
import { createFileRoute } from "@tanstack/react-router";
import { jsonResponse } from "@/lib/payments.server";
import { sendProReminders } from "@/lib/pro-reminders.server";

const hash = (value: string) => createHash("sha256").update(value).digest();

/** Called once a day by Vercel (see vercel.json), which sends CRON_SECRET along. */
export const Route = createFileRoute("/api/cron/pro-reminders")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const secret = process.env.CRON_SECRET?.trim();
        if (!secret) return jsonResponse({ ok: false, error: "CRON_SECRET is not set" }, 503);
        const sent = request.headers.get("authorization") ?? "";
        if (!timingSafeEqual(hash(sent), hash(`Bearer ${secret}`)))
          return jsonResponse({ ok: false, error: "Not allowed" }, 401);

        try {
          const appUrl = process.env.VITE_PUBLIC_BASE_URL?.trim() || "https://mytapcard.space";
          const result = await sendProReminders(appUrl);
          console.log("[pro-reminders]", JSON.stringify(result));
          // An error status makes a failed run stand out in Vercel
          return jsonResponse({ ok: result.failed === 0, ...result }, result.failed ? 500 : 200);
        } catch (error) {
          console.error("[pro-reminders]", error);
          return jsonResponse({ ok: false, error: "Could not send reminders. See the log." }, 500);
        }
      },
    },
  },
});
