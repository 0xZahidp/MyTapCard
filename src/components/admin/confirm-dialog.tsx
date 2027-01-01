import { useEffect, useState } from "react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useTr } from "@/hooks/use-tr";

export interface Confirmation {
  title: string;
  text: string;
  action: string;
  destructive?: boolean;
  /** Asks for an optional reason, which is passed to `run` */
  askReason?: boolean;
  run: (reason: string) => Promise<void>;
}

export function ConfirmDialog({
  confirmation,
  onClose,
}: {
  confirmation: Confirmation | null;
  onClose: () => void;
}) {
  const { tr } = useTr();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  // Kept while the dialog fades out, so its text doesn't disappear first
  const [shown, setShown] = useState(confirmation);
  useEffect(() => {
    if (!confirmation) return;
    setShown(confirmation);
    setReason("");
  }, [confirmation]);

  async function run() {
    if (!confirmation) return;
    setBusy(true);
    try {
      await confirmation.run(reason.trim());
    } finally {
      setBusy(false);
      onClose();
    }
  }

  return (
    <AlertDialog open={!!confirmation} onOpenChange={(open) => !open && !busy && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{shown?.title}</AlertDialogTitle>
          <AlertDialogDescription>{shown?.text}</AlertDialogDescription>
        </AlertDialogHeader>
        {shown?.askReason && (
          <div className="space-y-2">
            <Label htmlFor="confirm-reason">{tr("Reason (optional, the customer sees it)")}</Label>
            <Input
              id="confirm-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={tr("e.g. The amount doesn't match")}
            />
          </div>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>{tr("Go back")}</AlertDialogCancel>
          <Button
            variant={shown?.destructive ? "destructive" : "hero"}
            disabled={busy}
            onClick={run}
          >
            {busy ? tr("Working…") : shown?.action}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
