import { toast } from "sonner";
import type { Translator } from "@/hooks/use-tr";

/** Says what was deleted and offers to bring it back for a few seconds. */
export function showUndo(
  tr: Translator["tr"],
  /** In English, such as "Link" */
  name: string,
  /** Returns an error message if it failed, or a note to add to the success message */
  restore: () => Promise<{ error: string | null; note?: string }>,
  retry = false,
) {
  const item = { item: tr(name) };
  toast(retry ? tr("{item} not restored yet", item) : tr("{item} deleted", item), {
    duration: 8000,
    action: {
      label: retry ? tr("Try again") : tr("Undo"),
      onClick: async () => {
        const { error, note } = await restore();
        if (error) {
          toast.error(tr("Couldn't bring it back: {error}", { error }));
          showUndo(tr, name, restore, true);
          return;
        }
        const restored = tr("{item} restored", item);
        toast.success(note ? `${restored}, ${tr(note)}` : restored);
      },
    },
    actionButtonStyle: { height: 36, padding: "0 16px", fontSize: 14 },
  });
}
