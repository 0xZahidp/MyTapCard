import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { buildProEndingEmail, sendEmail } from "@/lib/email.server";

const DAY = 86_400_000;
/** How long before the end the email goes out */
const REMIND_DAYS = 3;
/** Stay below the time limit of the server; anyone left gets theirs the next day */
const MAX_RUN_MS = 40_000;
/** Resend accepts two emails a second */
const PAUSE_MS = 600;

export interface ReminderResult {
  sent: number;
  /** No confirmed email address */
  skipped: number;
  failed: number;
  /** Not reached this time */
  left: number;
}

/**
 * Emails everyone whose Pro or trial ends within a few days, once for each end date.
 * Someone who extends gets a new end date, and so a new reminder when that one comes close.
 */
export async function sendProReminders(appUrl: string): Promise<ReminderResult> {
  const started = Date.now();
  const now = new Date(started).toISOString();

  const [ending, reminded, pending] = await Promise.all([
    supabaseAdmin
      .from("profiles")
      .select("id, display_name, username, is_pro, pro_until, branding_hidden")
      .gt("pro_until", now)
      .lte("pro_until", new Date(started + REMIND_DAYS * DAY).toISOString())
      .order("pro_until"),
    supabaseAdmin.from("pro_reminders").select("user_id, pro_until").gt("pro_until", now),
    // They already paid or asked to cancel, and are waiting for an admin
    supabaseAdmin.from("pro_requests").select("user_id").eq("status", "pending"),
  ]);
  const problem = ending.error ?? reminded.error ?? pending.error;
  if (problem) throw new Error(`Could not read who to remind: ${problem.message}`);

  const key = (userId: string, until: string) => `${userId} ${new Date(until).getTime()}`;
  const done = new Set((reminded.data ?? []).map((row) => key(row.user_id, row.pro_until)));
  const waiting = new Set((pending.data ?? []).map((row) => row.user_id));
  const due = (ending.data ?? []).filter(
    (profile) => !waiting.has(profile.id) && !done.has(key(profile.id, profile.pro_until!)),
  );

  const result: ReminderResult = { sent: 0, skipped: 0, failed: 0, left: due.length };
  let failedInARow = 0;
  for (const profile of due) {
    // When nothing gets through, the email service is down or not set up
    if (Date.now() - started > MAX_RUN_MS || failedInARow === 3) break;
    result.left--;

    const proUntil = profile.pro_until!;
    const { data: account, error } = await supabaseAdmin.auth.admin.getUserById(profile.id);
    if (error) {
      console.error(`[pro-reminders] Could not read account ${profile.id}:`, error.message);
      result.failed++;
      continue;
    }
    if (!account.user.email || !account.user.email_confirmed_at) {
      result.skipped++;
      continue;
    }

    // Written down before sending, so two runs at the same time can't both send it
    const claim = await supabaseAdmin
      .from("pro_reminders")
      .insert({ user_id: profile.id, pro_until: proUntil });
    if (claim.error) {
      if (claim.error.code !== "23505") throw new Error(claim.error.message);
      continue;
    }

    try {
      const email = buildProEndingEmail({
        displayName: profile.display_name,
        username: profile.username,
        trial: !profile.is_pro,
        daysRemaining: Math.max(1, Math.ceil((new Date(proUntil).getTime() - started) / DAY)),
        proUntilIso: proUntil,
        brandingHidden: !!profile.branding_hidden,
        appUrl,
      });
      await sendEmail({ to: account.user.email, ...email });
      result.sent++;
      failedInARow = 0;
    } catch (sendError) {
      console.error(`[pro-reminders] Could not email ${profile.id}:`, sendError);
      result.failed++;
      failedInARow++;
      // Try again the next day
      await supabaseAdmin
        .from("pro_reminders")
        .delete()
        .eq("user_id", profile.id)
        .eq("pro_until", proUntil);
    }
    await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
  }
  return result;
}
