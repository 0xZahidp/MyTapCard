import { toast } from "sonner";

/** Says what was deleted and offers to bring it back for a few seconds. */
export function showUndo(
  name: string,
  /** Returns an error message if it failed, or a note to add to the success message */
  restore: () => Promise<{ error: string | null; note?: string }>,
  retry = false,
) {
  toast(retry ? `${name} not restored yet` : `${name} deleted`, {
    duration: 8000,
    action: {
      label: retry ? "Try again" : "Undo",
      onClick: async () => {
        const { error, note } = await restore();
        if (error) {
          toast.error(`Couldn't bring it back: ${error}`);
          showUndo(name, restore, true);
          return;
        }
        toast.success(note ? `${name} restored, ${note}` : `${name} restored`);
      },
    },
    actionButtonStyle: { height: 36, padding: "0 16px", fontSize: 14 },
  });
}
