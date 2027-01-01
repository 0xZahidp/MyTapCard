import { useRef, useState, type FormEvent } from "react";
import { ClipboardPaste, Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LinkIcon } from "@/components/links/link-icon";
import { detectLink, type DetectedLink } from "@/lib/detect-link";
import { describeLink } from "@/lib/link-platforms";
import { useTr } from "@/hooks/use-tr";

/** Paste anything; the app works out what it is and shows it before adding. */
export function QuickAdd({ onAdd }: { onAdd: (link: DetectedLink) => Promise<boolean> }) {
  const { tr } = useTr();
  const inputRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [saving, setSaving] = useState(false);
  const found = detectLink(text);
  const preview = found && describeLink(found, tr);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!found || saving) return;
    setSaving(true);
    if (await onAdd(found)) setText("");
    setSaving(false);
  }

  async function paste() {
    try {
      setText((await navigator.clipboard.readText()).trim());
    } catch {
      inputRef.current?.focus();
      toast.info(tr("Press and hold in the box, then choose Paste."));
    }
  }

  return (
    <form onSubmit={submit}>
      <label htmlFor="quick-add" className="text-sm font-semibold">
        {tr("Add a link, phone or email")}
      </label>
      <div className="mt-2 flex gap-2">
        <Input
          ref={inputRef}
          id="quick-add"
          inputMode="url"
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          placeholder={tr("Paste it here")}
          value={text}
          onChange={(event) => setText(event.target.value)}
          aria-describedby="quick-add-result"
          className="min-w-0 flex-1"
        />
        {text ? (
          <Button type="submit" variant="hero" className="px-4" disabled={!found || saving}>
            {saving ? <Loader2 className="animate-spin" /> : <Plus />} {tr("Add")}
          </Button>
        ) : (
          <Button type="button" variant="outline" className="px-4" onClick={paste}>
            <ClipboardPaste /> {tr("Paste")}
          </Button>
        )}
      </div>
      <div id="quick-add-result" aria-live="polite">
        {found && preview ? (
          <div className="mt-2 flex items-center gap-3 rounded-xl bg-secondary/60 p-2">
            <span className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-lg bg-card text-primary">
              <LinkIcon link={found} />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold">{preview.title}</span>
              <span className="block truncate text-xs text-muted-foreground">
                {preview.subtitle}
              </span>
            </span>
          </div>
        ) : (
          text.trim().length > 3 && (
            <p className="mt-2 text-xs text-muted-foreground">
              {tr("Use a full link like instagram.com/yourname, a phone number or an email.")}
            </p>
          )
        )}
      </div>
    </form>
  );
}
