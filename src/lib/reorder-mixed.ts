import { supabase } from "@/integrations/supabase/client";

export type MixedItem = {
  id: string;
  position: number;
  table: "links" | "link_cards";
};

/** Saves new positions for links and cards, which share one order. Returns an error message, if any. */
export async function savePositions(items: MixedItem[]): Promise<string | null> {
  const results = await Promise.all(
    items.map((item) =>
      supabase.from(item.table).update({ position: item.position }).eq("id", item.id),
    ),
  );
  return results.find((result) => result.error)?.error?.message ?? null;
}
