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
  await settlePosition(others, { ...row, table }, groupGone ? others.length : index);
  return { error: null, groupGone };
}

/** Puts a deleted payment method back where it was. */
export async function restoreMethod(
  row: { id: string; user_id: string; position: number },
  index: number,
) {
  const { error } = await supabase.from("financial_methods").insert(row);
  if (error) return { error: error.message };
  const { data } = await supabase
    .from("financial_methods")
    .select("id, position")
    .eq("user_id", row.user_id)
    .order("position");
  const table = "financial_methods" as const;
  const others = (data ?? []).filter((item) => item.id !== row.id);
  await settlePosition(
    others.map((item) => ({ ...item, table })),
    { ...row, table },
    index,
  );
  return { error: null };
}

export interface DeletedGroup {
  /** Missing when the group itself was not deleted */
  group?: { id: string; user_id: string; position: number };
  links: { id: string }[];
  cards: { id: string }[];
  /** The group's place in the list when it was deleted */
  index: number;
}

/** Deletes a group with everything in it, and returns exactly what was deleted. */
export async function deleteGroupRows(groupId: string, index: number) {
  const deleted: DeletedGroup = { links: [], cards: [], index };
  const cards = await supabase.from("link_cards").delete().eq("group_id", groupId).select("*");
  if (cards.error) return { deleted, error: cards.error.message };
  deleted.cards = cards.data;
  const links = await supabase.from("links").delete().eq("group_id", groupId).select("*");
  if (links.error) return { deleted, error: links.error.message };
  deleted.links = links.data;
  const group = await supabase.from("link_groups").delete().eq("id", groupId).select("*");
  if (group.error) return { deleted, error: group.error.message };
  deleted.group = group.data[0];
  return { deleted, error: null };
}

/** Puts a deleted group back with its links and cards. Safe to call again if it failed halfway. */
export async function restoreGroup({ group, links, cards, index }: DeletedGroup) {
  const keepExisting = { onConflict: "id", ignoreDuplicates: true };
  // The group goes first, because its links can't be saved without it
  if (group) {
    const { error } = await supabase.from("link_groups").upsert(group as never, keepExisting);
    if (error) return { error: error.message };
  }
  if (links.length) {
    const { error } = await supabase.from("links").upsert(links as never, keepExisting);
    if (error) return { error: error.message };
  }
  if (cards.length) {
    const { error } = await supabase.from("link_cards").upsert(cards as never, keepExisting);
    if (error) return { error: error.message };
  }
  if (group) {
    const { data } = await supabase
      .from("link_groups")
      .select("id, position")
      .eq("user_id", group.user_id)
      .order("position");
    const table = "link_groups" as const;
    const others = (data ?? []).filter((item) => item.id !== group.id);
    await settlePosition(
      others.map((item) => ({ ...item, table })),
      { ...group, table },
      index,
    );
  }
  return { error: null };
}

type Placed = Parameters<typeof savePositions>[0][number];

/** Renumbers the list only if the restored row's old position is now taken. */
async function settlePosition(others: Placed[], restored: Placed, index: number) {
  if (!others.some((item) => item.position === restored.position)) return;
  const all = [...others];
  all.splice(Math.min(index, all.length), 0, restored);
  await savePositions(
    all
      .map((item, position) => ({ id: item.id, table: item.table, position, was: item.position }))
      .filter((item) => item.was !== item.position),
  );
}
