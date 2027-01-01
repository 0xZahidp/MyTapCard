import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { appUrl, sendToEach, weeklyOffUrl, type EmailRunResult } from "@/lib/cron.server";
import { buildWeeklyEmail, type EmailLanguage, type WeeklyCard } from "@/lib/email.server";

const DAY = 86_400_000;
const DHAKA = 6 * 3_600_000;

/** The last time a Sunday started in Bangladesh. That is where the summarized week ends. */
export function lastWeekEnd(now = Date.now()): Date {
  const local = new Date(now + DHAKA);
  const midnight = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate());
  return new Date(midnight - local.getUTCDay() * DAY - DHAKA);
}

/** Emails everyone who had visitors last week. People without any get nothing. */
export async function sendWeeklySummaries(): Promise<EmailRunResult> {
  const weekEnd = lastWeekEnd().toISOString();
  const { data, error } = await supabaseAdmin.rpc("weekly_card_totals", { _week_end: weekEnd });
  if (error) throw new Error(`Could not read last week's visits: ${error.message}`);

  const accounts = new Map<string, { userId: string; language: string; cards: WeeklyCard[] }>();
  for (const row of data ?? []) {
    if (row.views + row.taps + row.saves === 0) continue;
    const account = accounts.get(row.owner_id) ?? {
      userId: row.owner_id,
      language: row.language,
      cards: [],
    };
    account.cards.push({
      // The first card greets the reader, so it goes first
      main: row.card_id === row.owner_id,
      name: row.display_name?.trim() || row.username || "",
      username: row.username,
      views: row.views,
      taps: row.taps,
      saves: row.saves,
      viewsBefore: row.views_before,
    });
    accounts.set(row.owner_id, account);
  }
  // Busiest first, in case not everyone fits into this run
  const views = (cards: WeeklyCard[]) => cards.reduce((sum, card) => sum + card.views, 0);
  const due = [...accounts.values()].sort((a, b) => views(b.cards) - views(a.cards));

  return sendToEach("weekly-summary", due, {
    claim: async ({ userId }) => {
      const claimed = await supabaseAdmin
        .from("weekly_emails")
        .insert({ user_id: userId, week_end: weekEnd });
      if (claimed.error && claimed.error.code !== "23505") throw new Error(claimed.error.message);
      return !claimed.error;
    },
    release: async ({ userId }) =>
      supabaseAdmin.from("weekly_emails").delete().eq("user_id", userId).eq("week_end", weekEnd),
    build: ({ userId, language, cards }) =>
      buildWeeklyEmail({
        language: language as EmailLanguage,
        cards: cards.sort((a, b) => Number(b.main) - Number(a.main)),
        weekEndIso: weekEnd,
        appUrl: appUrl(),
        offUrl: weeklyOffUrl(userId),
      }),
  });
}
