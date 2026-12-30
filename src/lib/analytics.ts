import { supabase } from "@/integrations/supabase/client";

export const PROFILE_VIEW = "profile_view";
export const CONTACT_SAVE = "contact_save";

export interface CardEvent {
  id: string;
  link_id: string | null;
  link_type: string;
  platform: string | null;
  clicked_at: string;
  /** Missing until the SQL migration has been run. */
  source?: string | null;
}

export interface CardTotals {
  views: number;
  taps: number;
  saves: number;
}

export const isView = (event: CardEvent) => event.link_type === PROFILE_VIEW;
export const isSave = (event: CardEvent) => event.link_type === CONTACT_SAVE;
export const isTap = (event: CardEvent) => !isView(event) && !isSave(event);

// Supabase returns at most 1000 rows per request, so longer lists are read in pages.
const PAGE_SIZE = 1000;

/** All-time totals, counted by the database so they are never cut off. */
export async function fetchTotals(userId: string): Promise<CardTotals> {
  const count = () =>
    supabase.from("link_clicks").select("id", { count: "exact", head: true }).eq("user_id", userId);
  const [all, views, saves] = await Promise.all([
    count(),
    count().eq("link_type", PROFILE_VIEW),
    count().eq("link_type", CONTACT_SAVE),
  ]);
  const error = all.error ?? views.error ?? saves.error;
  if (error) throw error;
  const viewCount = views.count ?? 0;
  const saveCount = saves.count ?? 0;
  return {
    views: viewCount,
    saves: saveCount,
    taps: Math.max(0, (all.count ?? 0) - viewCount - saveCount),
  };
}

/** Newest first. Leave `since` out to read everything. */
export async function fetchEvents(userId: string, since?: Date): Promise<CardEvent[]> {
  // A fixed end time keeps the pages steady if new visits arrive while reading.
  const until = new Date().toISOString();
  const events: CardEvent[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    let query = supabase
      .from("link_clicks")
      .select("*")
      .eq("user_id", userId)
      .lte("clicked_at", until);
    if (since) query = query.gte("clicked_at", since.toISOString());
    const { data, error } = await query
      .order("clicked_at", { ascending: false })
      .order("id")
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    events.push(...((data ?? []) as CardEvent[]));
    if (!data || data.length < PAGE_SIZE) return events;
  }
}

export function daysAgo(days: number, now = new Date()): Date {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() - days);
}

/** Views and taps for each of the last `days` days, in the user's own time zone. */
export function groupByDay(events: CardEvent[], days: number, now = new Date()) {
  const buckets = Array.from({ length: days }, (_, i) => {
    const date = daysAgo(days - 1 - i, now);
    return { key: date.toDateString(), date, views: 0, taps: 0 };
  });
  const byKey = new Map(buckets.map((bucket) => [bucket.key, bucket]));
  for (const event of events) {
    const bucket = byKey.get(new Date(event.clicked_at).toDateString());
    if (!bucket) continue;
    if (isView(event)) bucket.views += 1;
    else if (isTap(event)) bucket.taps += 1;
  }
  return buckets;
}

export const SOURCE_LABELS: Record<string, string> = {
  link: "Normal link",
  qr: "QR code",
  nfc: "NFC tap",
  email: "Email signature",
};

/** Profile views by where the visitor came from, biggest first. */
export function groupBySource(events: CardEvent[]) {
  const counts: Record<string, number> = { link: 0, qr: 0, nfc: 0, email: 0 };
  for (const event of events) {
    if (!isView(event)) continue;
    const key = event.source && event.source in counts ? event.source : "link";
    counts[key] += 1;
  }
  return Object.entries(counts)
    .map(([key, count]) => ({ key, label: SOURCE_LABELS[key], count }))
    .sort((a, b) => b.count - a.count);
}

function csvCell(value: string): string {
  // Visitors can write to this table, so stop a cell from running as a spreadsheet formula.
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function eventsToCsv(events: CardEvent[], linkNames: Map<string, string>): string {
  const rows = events.map((event) => [
    event.clicked_at,
    isView(event) ? "Profile view" : isSave(event) ? "Contact saved" : "Link tap",
    isTap(event) ? ((event.link_id && linkNames.get(event.link_id)) ?? "Deleted link") : "",
    isTap(event) ? (event.platform ?? event.link_type) : "",
    SOURCE_LABELS[event.source ?? "link"] ?? "",
  ]);
  const lines = [["Time (UTC)", "Event", "Link", "Type", "Came from"], ...rows].map((row) =>
    row.map((cell) => csvCell(String(cell || ""))).join(","),
  );
  // The BOM makes Excel read Bangla and other non-English names correctly.
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}
