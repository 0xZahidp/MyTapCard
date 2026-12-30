import { toast } from "sonner";
import { savePositions } from "@/lib/reorder-mixed";

/**
 * Moves item at `index` by `delta` (-1 up, +1 down) within `items` and
 * persists new `position` values to `table` for the affected rows.
 * Returns the reordered array (with updated position numbers) for optimistic UI.
 */
export async function moveItem<T extends { id: string; position: number }>(
  items: T[],
  index: number,
  delta: -1 | 1,
  table: "link_groups" | "financial_methods",
): Promise<T[] | null> {
  const target = index + delta;
  if (target < 0 || target >= items.length) return null;
  const next = [...items];
  [next[index], next[target]] = [next[target], next[index]];
  // Reassign positions sequentially so ties never break ordering
  const withPos = next.map((it, i) => ({ ...it, position: i }));
  // Deleting rows leaves gaps, so more than the two swapped rows may have a new position
  const before = new Map(items.map((it) => [it.id, it.position]));
  const message = await savePositions(
    withPos
      .filter((it) => before.get(it.id) !== it.position)
      .map((it) => ({ id: it.id, position: it.position, table })),
  );
  if (message) {
    toast.error(message);
    return null;
  }
  return withPos;
}
