import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { sendEmail, type SendEmailInput } from "@/lib/email.server";
import { jsonResponse } from "@/lib/payments.server";

/** Stay below the time limit of the server; anyone left is reached on the next run */
const MAX_RUN_MS = 40_000;
/** Resend accepts two emails a second */
const PAUSE_MS = 600;

export interface EmailRunResult {
  sent: number;
  /** No confirmed email address */
  skipped: number;
  failed: number;
  /** Not reached this time */
  left: number;
}

const hash = (value: string) => createHash("sha256").update(value).digest();
const sameText = (a: string, b: string) => timingSafeEqual(hash(a), hash(b));

export const appUrl = () =>
  (process.env.VITE_PUBLIC_BASE_URL?.trim() || "https://mytapcard.space").replace(/\/+$/, "");

/** Runs a job that Vercel starts (see vercel.json). Vercel sends CRON_SECRET along. */
export async function runCronJob(
  request: Request,
  name: string,
  job: () => Promise<EmailRunResult>,
): Promise<Response> {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return jsonResponse({ ok: false, error: "CRON_SECRET is not set" }, 503);
  if (!sameText(request.headers.get("authorization") ?? "", `Bearer ${secret}`))
    return jsonResponse({ ok: false, error: "Not allowed" }, 401);

  try {
    const result = await job();
    console.log(`[${name}]`, JSON.stringify(result));
    // An error status makes a failed run stand out in Vercel
    return jsonResponse({ ok: result.failed === 0, ...result }, result.failed ? 500 : 200);
  } catch (error) {
    console.error(`[${name}]`, error);
    return jsonResponse({ ok: false, error: "Could not send the emails. See the log." }, 500);
  }
}

/** One email for each person, at most once even if two runs overlap. */
export async function sendToEach<Item extends { userId: string }>(
  name: string,
  items: Item[],
  steps: {
    /** Writes down that it is sent. False if that was already done. */
    claim: (item: Item) => Promise<boolean>;
    /** Takes that back, so the next run tries again */
    release: (item: Item) => Promise<unknown>;
    build: (item: Item) => Omit<SendEmailInput, "to">;
  },
): Promise<EmailRunResult> {
  const started = Date.now();
  const result: EmailRunResult = { sent: 0, skipped: 0, failed: 0, left: items.length };
  let failedInARow = 0;
  for (const item of items) {
    // When nothing gets through, the email service is down or not set up
    if (Date.now() - started > MAX_RUN_MS || failedInARow === 3) break;
    result.left--;

    const { data: account, error } = await supabaseAdmin.auth.admin.getUserById(item.userId);
    if (error) {
      console.error(`[${name}] Could not read account ${item.userId}:`, error.message);
      result.failed++;
      continue;
    }
    if (!account.user.email || !account.user.email_confirmed_at) {
      result.skipped++;
      continue;
    }

    if (!(await steps.claim(item))) continue;
    try {
      await sendEmail({ to: account.user.email, ...steps.build(item) });
      result.sent++;
      failedInARow = 0;
    } catch (sendError) {
      console.error(`[${name}] Could not email ${item.userId}:`, sendError);
      result.failed++;
      failedInARow++;
      await steps.release(item);
    }
    await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
  }
  return result;
}

const offToken = (userId: string) => {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) throw new Error("CRON_SECRET is not set");
  return createHmac("sha256", secret).update(`weekly-email-off:${userId}`).digest("hex");
};

/** Turns the weekly email off without signing in. Only the email itself contains it. */
export const weeklyOffUrl = (userId: string) =>
  `${appUrl()}/api/weekly-email-off?user=${userId}&token=${offToken(userId)}`;

export const isOffToken = (userId: string, token: string) => sameText(token, offToken(userId));
