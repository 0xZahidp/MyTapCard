import { supabase } from "@/integrations/supabase/client";

const PAGE = 1000;

/** Reads all rows, because the database returns at most a thousand at a time. */
async function readAll(table: string, columns: string, column: string, values: string[]) {
  const rows: unknown[] = [];
  for (;;) {
    const { data, error } = await supabase
      .from(table as any)
      .select(columns)
      .in(column, values)
      .order(table === "account_settings" ? "user_id" : "id")
      .range(rows.length, rows.length + PAGE - 1);
    if (error) throw error;
    rows.push(...data);
    if (data.length < PAGE) return rows;
  }
}

/** Everything that MyTapCard keeps about this account, as far as the person may read it. */
export async function collectMyData(userId: string, email: string | undefined) {
  const cards = (await readAll("profiles", "*", "owner_id", [userId])) as { id: string }[];
  const ids = cards.map((card) => card.id);
  const [groups, links, textCards, paymentMethods, visits, settings, requests, payments, invited] =
    await Promise.all([
      readAll("link_groups", "*", "user_id", ids),
      readAll("links", "*", "user_id", ids),
      readAll("link_cards", "*", "user_id", ids),
      readAll("financial_methods", "*", "user_id", ids),
      readAll("link_clicks", "*", "user_id", ids),
      readAll("account_settings", "*", "user_id", [userId]),
      readAll("pro_requests", "*", "user_id", [userId]),
      readAll("payments", "*", "user_id", [userId]),
      // Without the ids of the other people
      readAll("referrals", "created_at, rewarded", "referrer_id", [userId]),
    ]);
  return {
    exported_at: new Date().toISOString(),
    account: { id: userId, email },
    cards,
    groups,
    links,
    text_cards: textCards,
    payment_methods: paymentMethods,
    visits,
    settings,
    pro_requests: requests,
    payments,
    invited_friends: invited,
  };
}
