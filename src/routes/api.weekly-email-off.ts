import { createFileRoute } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { isOffToken } from "@/lib/cron.server";

const TEXT = {
  title: ["Weekly email", "সাপ্তাহিক ইমেইল"],
  ask: ["Stop the weekly email about your card?", "আপনার কার্ডের সাপ্তাহিক ইমেইল বন্ধ করবেন?"],
  button: ["Stop it", "বন্ধ করুন"],
  done: [
    "Done. You won't get the weekly email anymore. You can turn it on again in Settings.",
    "হয়ে গেছে। আপনি আর সাপ্তাহিক ইমেইল পাবেন না। সেটিংস থেকে আবার চালু করতে পারবেন।",
  ],
  invalid: [
    "This link doesn't work anymore. You can turn the email off in Settings.",
    "এই লিংকটি আর কাজ করে না। সেটিংস থেকে ইমেইলটি বন্ধ করতে পারবেন।",
  ],
  failed: ["That didn't work. Please try again.", "কাজ হয়নি। আবার চেষ্টা করুন।"],
  settings: ["Open Settings", "সেটিংস খুলুন"],
};

function page(request: Request, message: keyof typeof TEXT, status = 200) {
  const language = /^bn\b/i.test(request.headers.get("accept-language") ?? "") ? 1 : 0;
  const t = (key: keyof typeof TEXT) => TEXT[key][language];
  const style =
    "display:inline-block;margin-top:16px;padding:14px 28px;border:0;border-radius:12px;background:#6d28d9;color:#fff;font:600 16px system-ui,sans-serif;text-decoration:none;cursor:pointer";
  // The form goes back to this same address, which has the token in it
  const action =
    message === "ask"
      ? `<form method="post"><button style="${style}">${t("button")}</button></form>`
      : `<a href="/settings" style="${style}">${t("settings")}</a>`;
  return new Response(
    `<!DOCTYPE html><html lang="${language ? "bn" : "en"}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><meta name="referrer" content="no-referrer"><title>${t("title")} — MyTapCard</title></head><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#f4f4f7;color:#190d30;font-family:system-ui,sans-serif"><main style="max-width:420px;margin:16px;padding:32px;border-radius:24px;background:#fff;text-align:center"><p style="margin:0;font-size:18px;line-height:1.5">${t(message)}</p>${action}</main></body></html>`,
    {
      status,
      headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
    },
  );
}

function readUser(request: Request): string | null {
  const params = new URL(request.url).searchParams;
  const userId = params.get("user") ?? "";
  try {
    return isOffToken(userId, params.get("token") ?? "") ? userId : null;
  } catch {
    return null;
  }
}

/** The link at the bottom of the weekly email. Opening it only asks, as mail apps open links too. */
export const Route = createFileRoute("/api/weekly-email-off")({
  server: {
    handlers: {
      GET: ({ request }) =>
        readUser(request) ? page(request, "ask") : page(request, "invalid", 400),
      POST: async ({ request }) => {
        const userId = readUser(request);
        if (!userId) return page(request, "invalid", 400);
        const { error } = await supabaseAdmin
          .from("account_settings")
          .upsert({ user_id: userId, weekly_email: false });
        if (error) {
          console.error("[weekly-email-off]", error.message);
          return page(request, "failed", 500);
        }
        return page(request, "done");
      },
    },
  },
});
