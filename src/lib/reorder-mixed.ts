import { supabase } from "@/integrations/supabase/client";

export type MixedItem = {
  id: string;
  position: number;
  table: "links" | "link_cards";
};

/** Saves new positions. Links and cards share one order. Returns an error message, if any. */
export async function savePositions(
  items: Array<{
    id: string;
    position: number;
    table: MixedItem["table"] | "financial_methods" | "link_groups";
  }>,
): Promise<string | null> {
  const results = await Promise.all(
    items.map((item) =>
      supabase.from(item.table).update({ position: item.position }).eq("id", item.id),
    ),
  );
  return results.find((result) => result.error)?.error?.message ?? null;
}
