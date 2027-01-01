import { useState, type FormEvent } from "react";
import type { User } from "@supabase/supabase-js";
import { Database, Download, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordField } from "@/components/ui/password-field";
import { useTr } from "@/hooks/use-tr";
import { supabase } from "@/integrations/supabase/client";
import { collectMyData } from "@/lib/export-data";

const ERRORS: Record<string, string> = {
  email: "This isn't the email address of your account.",
  password: "Your password isn't right.",
  admin: "An admin account can't be deleted here.",
};

/** Downloading everything we keep, and deleting the account. */
export function YourData({ user }: { user: User }) {
  const { tr } = useTr();
  const [downloading, setDownloading] = useState(false);
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [needsPassword, setNeedsPassword] = useState(
    () => user.identities?.some((identity) => identity.provider === "email") ?? false,
  );
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const emailMatches = email.trim().toLowerCase() === user.email?.toLowerCase();

  async function download() {
    setDownloading(true);
    try {
      const data = await collectMyData(user.id, user.email);
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
      );
      const a = document.createElement("a");
      a.href = url;
      a.download = `mytapcard-data-${data.exported_at.slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success(tr("Your data is downloaded"));
    } catch (err) {
      console.error("Error collecting data:", err);
      toast.error(tr("Your data couldn't be collected. Please try again."));
    } finally {
      setDownloading(false);
    }
  }

  function changeOpen(next: boolean) {
    if (deleting) return;
    setOpen(next);
    setEmail("");
    setPassword("");
    setError(null);
  }

  async function deleteAccount(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setDeleting(true);
    let code = "failed";
    try {
      const { data } = await supabase.auth.getSession();
      const response = await fetch("/api/account/delete", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${data.session?.access_token ?? ""}`,
        },
        body: JSON.stringify({ email, password }),
      });
      const result = (await response.json()) as { ok?: boolean; code?: string };
      if (result.ok) {
        // The account is gone, so only this browser still has to forget it. Then the sign-in page opens by itself
        await supabase.auth.signOut({ scope: "local" });
        toast.success(tr("Your account is deleted"));
        return;
      }
      code = result.code ?? code;
    } catch (err) {
      console.error("Error deleting account:", err);
    }
    if (code === "password") setNeedsPassword(true);
    setError(ERRORS[code] ?? "Your account couldn't be deleted. Please try again.");
    setDeleting(false);
  }

  return (
    <section className="rounded-3xl border border-border bg-card p-6 shadow-soft">
      <h2 className="flex items-center gap-2 text-lg font-semibold">
        <Database className="h-4 w-4" /> {tr("Your data")}
      </h2>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1 basis-48">
          <div className="font-medium">{tr("Download my data")}</div>
          <div className="text-sm text-muted-foreground">
            {tr("One file with your cards, links, visits and payments.")}
          </div>
        </div>
        <Button variant="outline" onClick={download} disabled={downloading}>
          <Download className="h-4 w-4" /> {downloading ? tr("Collecting…") : tr("Download")}
        </Button>
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
        <div className="min-w-0 flex-1 basis-48">
          <div className="font-medium">{tr("Delete my account")}</div>
          <div className="text-sm text-muted-foreground">
            {tr("Removes your cards and everything in them, forever.")}
          </div>
        </div>
        <Button
          variant="outline"
          className="border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive"
          onClick={() => changeOpen(true)}
        >
          <Trash2 className="h-4 w-4" /> {tr("Delete account")}
        </Button>
      </div>

      <Dialog open={open} onOpenChange={changeOpen}>
        <DialogContent className="max-h-[92dvh] max-w-[92vw] grid-cols-[minmax(0,1fr)] overflow-y-auto rounded-3xl sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-left">{tr("Delete your account?")}</DialogTitle>
            <DialogDescription className="text-left">
              {tr("This can't be undone, and we can't bring anything back.")}
            </DialogDescription>
          </DialogHeader>
          <ul className="list-disc space-y-1.5 rounded-2xl bg-destructive/10 py-3 pl-8 pr-4 text-sm">
            <li>{tr("All your cards, links, photos and visits are deleted.")}</li>
            <li>{tr("Your QR codes and NFC tags stop working.")}</li>
            <li>{tr("Someone else can take your username.")}</li>
            <li>{tr("Pro time that is left is not paid back.")}</li>
          </ul>
          <form onSubmit={deleteAccount} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="delete-email" className="break-all leading-normal">
                {tr("Type {email} to confirm", { email: user.email ?? "" })}
              </Label>
              <Input
                id="delete-email"
                type="email"
                autoComplete="off"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </div>
            {needsPassword && (
              <div className="space-y-2">
                <Label htmlFor="delete-password">{tr("Current password")}</Label>
                <PasswordField
                  id="delete-password"
                  showLabel={tr("Show password")}
                  hideLabel={tr("Hide password")}
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
              </div>
            )}
            {error && (
              <p role="alert" className="text-sm font-medium text-destructive">
                {tr(error)}
              </p>
            )}
            <div className="grid gap-2">
              <Button
                type="submit"
                variant="destructive"
                disabled={deleting || !emailMatches || (needsPassword && !password)}
              >
                {deleting ? tr("Deleting…") : tr("Delete forever")}
              </Button>
              <Button
                type="button"
                variant="ghost"
                disabled={deleting}
                onClick={() => changeOpen(false)}
              >
                {tr("Keep my account")}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}
