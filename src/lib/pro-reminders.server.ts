import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { appUrl, sendToEach, type EmailRunResult } from "@/lib/cron.server";
import { buildProEndingEmail, type EmailLanguage } from "@/lib/email.server";

const DAY = 86_400_000;
/** How long before the end the email goes out */
const REMIND_DAYS = 3;

/**
 * Emails everyone whose Pro or trial ends within a few days, once for each end date.
 * Someone who extends gets a new end date, and so a new reminder when that one comes close.
 */
export async function sendProReminders(): Promise<EmailRunResult> {
  const started = Date.now();
  const now = new Date(started).toISOString();

  const [ending, reminded, pending] = await Promise.all([
    supabaseAdmin
      .from("profiles")
      .select("*")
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
  const isExtra = (card: { id: string; owner_id?: string }) =>
    !!card.owner_id && card.owner_id !== card.id;
  const withExtraCards = new Set((ending.data ?? []).filter(isExtra).map((card) => card.owner_id));
  const due = (ending.data ?? [])
    // Extra cards end together with the first one
    .filter((profile) => !isExtra(profile))
    .filter((profile) => !waiting.has(profile.id) && !done.has(key(profile.id, profile.pro_until!)))
    .map((profile) => ({ userId: profile.id, proUntil: profile.pro_until!, profile }));

  // Without this table everyone simply gets the English email
  const { data: settings } = await supabaseAdmin
    .from("account_settings")
    .select("user_id, language")
    .in(
      "user_id",
      due.map((item) => item.userId),
    );
  const languages = new Map((settings ?? []).map((row) => [row.user_id, row.language]));

  return sendToEach("pro-reminders", due, {
    claim: async ({ userId, proUntil }) => {
      const { error } = await supabaseAdmin
        .from("pro_reminders")
        .insert({ user_id: userId, pro_until: proUntil });
      if (error && error.code !== "23505") throw new Error(error.message);
      return !error;
    },
    release: async ({ userId, proUntil }) =>
      supabaseAdmin.from("pro_reminders").delete().eq("user_id", userId).eq("pro_until", proUntil),
    build: ({ userId, proUntil, profile }) =>
      buildProEndingEmail({
        language: (languages.get(userId) ?? "en") as EmailLanguage,
        displayName: profile.display_name,
        username: profile.username,
        trial: !profile.is_pro,
        daysRemaining: Math.max(1, Math.ceil((new Date(proUntil).getTime() - started) / DAY)),
        proUntilIso: proUntil,
        brandingHidden: !!profile.branding_hidden,
        hasExtraCards: withExtraCards.has(userId),
        appUrl: appUrl(),
      }),
  });
}
