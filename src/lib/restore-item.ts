import { supabase } from "@/integrations/supabase/client";
import { savePositions, type MixedItem } from "@/lib/reorder-mixed";

interface DeletedItem {
  table: MixedItem["table"];
  /** The whole row, so it comes back with the same id, settings and tap history */
  row: { id: string; group_id: string | null; position: number };
  /** Its place in the list when it was deleted */
  index: number;
}

/** Puts a deleted link or card back where it was. */
export async function restoreItem({ table, row, index }: DeletedItem) {
  let groupId = row.group_id;
  if (groupId) {
    // Asked first, because the database accepts a card whose group is gone, and it would never show
    const group = await supabase.from("link_groups").select("id").eq("id", groupId).maybeSingle();
    if (group.error) return { error: group.error.message, groupGone: false };
    if (!group.data) groupId = null;
  }
  const groupGone = groupId !== row.group_id;
  const { error } = await supabase
    .from(table as "links")
    .insert({ ...row, group_id: groupId } as never);
  if (error) return { error: error.message, groupGone: false };

  // Its old position may have been given to another row since
  const rowsOf = (from: MixedItem["table"]) => {
    const query = supabase.from(from as "links").select("id, position");
    return groupId ? query.eq("group_id", groupId) : query.is("group_id", null);
  };
  const userId = (row as unknown as { user_id: string }).user_id;
  const [links, cards] = await Promise.all([
    rowsOf("links").eq("user_id", userId),
    rowsOf("link_cards").eq("user_id", userId),
  ]);
  const others: MixedItem[] = [
    ...(links.data ?? []).map((item) => ({ ...item, table: "links" as const })),
    ...(cards.data ?? []).map((item) => ({ ...item, table: "link_cards" as const })),
  ]
    .filter((item) => item.id !== row.id)
    .sort((a, b) => a.position - b.position);
  if (others.some((item) => item.position === row.position)) {
    const place = groupGone ? others.length : Math.min(index, others.length);
    others.splice(place, 0, { id: row.id, position: row.position, table });
    await savePositions(
      others
        .map((item, position) => ({ ...item, position, moved: item.position !== position }))
        .filter((item) => item.moved),
    );
  }
  return { error: null, groupGone };
}
