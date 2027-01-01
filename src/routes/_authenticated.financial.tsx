import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Check, ChevronDown, Crown, Plus, Trash2, Wallet } from "lucide-react";
import { PageLoader } from "@/components/brand/logo-loader";
import { MethodForm, type Method } from "@/components/payments/method-form";
import { PaymentIcon } from "@/components/payments/payment-icon";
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
import { ReorderButtons } from "@/components/ui/reorder-buttons";
import { Switch } from "@/components/ui/switch";
import { useCard } from "@/hooks/use-card";
import { useProStatus } from "@/hooks/use-pro";
import { supabase } from "@/integrations/supabase/client";
import { useAutosave } from "@/lib/autosave";
import { isBankType, missingDetails, PAYMENT_GROUPS, PAYMENT_LABELS } from "@/lib/payment-methods";
import { moveItem } from "@/lib/reorder";
import { restoreMethod } from "@/lib/restore-item";
import { showUndo } from "@/lib/undo-toast";
import { useTr } from "@/hooks/use-tr";

export const Route = createFileRoute("/_authenticated/financial")({
  head: () => ({ meta: [{ title: "Financial — MyTapCard" }] }),
  component: FinancialPage,
});

/** Sent after an undo, because the page may have been left and opened again since the delete */
const METHODS_CHANGED = "mytapcard:methods-changed";

function FinancialPage() {
  const { tr } = useTr();
  const { cardId } = useCard();
  const { isPro, loading: proLoading } = useProStatus();
  const [profile, setProfile] = useState<any>(null);
  const [methods, setMethods] = useState<Method[]>([]);
  const [loading, setLoading] = useState(true);
  const [openId, setOpenId] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [adding, setAdding] = useState(false);
  const autosave = useAutosave<Method>(
    async (id, patch) =>
      (await supabase.from("financial_methods").update(patch).eq("id", id)).error?.message ?? null,
  );

  async function reload() {
    // Otherwise the rows from the database would replace what was just typed
    if (!(await autosave.flush())) return;
    const [{ data: p }, { data: m, error }] = await Promise.all([
      supabase
        .from("profiles")
        .select("financial_enabled, financial_title")
        .eq("id", cardId)
        .maybeSingle(),
      supabase.from("financial_methods").select("*").eq("user_id", cardId).order("position"),
    ]);
    if (error)
      toast.error(tr("Couldn't load your payment methods: {error}", { error: error.message }));
    else setMethods((m ?? []) as Method[]);
    setProfile(p);
    setLoading(false);
  }
  useEffect(() => {
    reload();
    window.addEventListener(METHODS_CHANGED, reload);
    return () => window.removeEventListener(METHODS_CHANGED, reload);
  }, [cardId]);

  async function updateProfile(patch: any) {
    setProfile({ ...profile, ...patch });
    const { error } = await supabase.from("profiles").update(patch).eq("id", cardId);
    if (error) toast.error(error.message);
  }

  async function addMethod(type: string) {
    setAdding(true);
    const { data, error } = await supabase
      .from("financial_methods")
      .insert({
        user_id: cardId,
        type,
        label: "",
        value: "",
        position: Math.max(-1, ...methods.map((m) => m.position)) + 1,
      })
      .select("*")
      .single();
    setAdding(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    setMethods((ms) => [...ms, data as Method]);
    setOpenId(data.id);
    setPicking(false);
  }

  function updateMethod(id: string, patch: Partial<Method>) {
    setMethods((ms) => ms.map((m) => (m.id === id ? { ...m, ...patch } : m)));
    autosave.queueSave(id, patch);
  }

  /** Hides it right away, deletes it, then offers to bring it back. */
  async function deleteMethod(method: Method, index: number) {
    autosave.forget(method.id);
    setMethods((ms) => ms.filter((m) => m.id !== method.id));
    const { error } = await supabase.from("financial_methods").delete().eq("id", method.id);
    if (error) {
      toast.error(tr("Couldn't delete it: {error}", { error: error.message }));
      await reload();
      return;
    }
    showUndo(tr, "Payment method", async () => {
      const result = await restoreMethod(method, index);
      if (!result.error) window.dispatchEvent(new Event(METHODS_CHANGED));
      return result;
    });
  }

  if (loading || proLoading) return <PageLoader />;

  if (!isPro) {
    return (
      <div className="rounded-3xl border border-border bg-card p-10 text-center shadow-soft">
        <Crown className="mx-auto h-10 w-10 text-primary" />
        <h1 className="mt-3 text-2xl font-bold">{tr("Financial is a Pro feature")}</h1>
        <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
          {tr(
            "Upgrade to Pro to get paid by bank transfer, bKash, Nagad, Wise, PayPal, crypto and more.",
          )}
        </p>
        <Button asChild variant="hero" className="mt-5">
          <Link to="/subscription">{tr("See Pro")}</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold sm:text-3xl">{tr("Financial")}</h1>
          <p className="mt-1 text-muted-foreground">{tr("Let visitors pay you from your card.")}</p>
        </div>
        <div className="pt-2 text-sm" aria-live="polite">
          {autosave.state === "saving" && (
            <span className="text-muted-foreground">{tr("Saving…")}</span>
          )}
          {autosave.state === "saved" && (
            <span className="inline-flex items-center gap-1 text-muted-foreground">
              <Check className="h-4 w-4" /> {tr("Saved")}
            </span>
          )}
          {autosave.state === "failed" && (
            <button
              type="button"
              className="font-medium text-destructive underline"
              onClick={() => autosave.flush()}
            >
              {tr("Not saved. Try again")}
            </button>
          )}
        </div>
      </header>

      <section className="rounded-3xl border border-border bg-card p-5 shadow-soft">
        <label className="flex items-center justify-between gap-4">
          <span>
            <span className="block font-medium">{tr("Show on my card")}</span>
            <span className="block text-sm text-muted-foreground">
              {tr("Anyone who opens your card can see these details.")}
            </span>
          </span>
          <Switch
            checked={!!profile?.financial_enabled}
            onCheckedChange={(v) => updateProfile({ financial_enabled: v })}
          />
        </label>
        {profile?.financial_enabled && (
          <div className="mt-4 space-y-1.5">
            <Label htmlFor="title">{tr("Section title")}</Label>
            <Input
              id="title"
              value={profile?.financial_title ?? ""}
              onChange={(e) => setProfile({ ...profile, financial_title: e.target.value })}
              onBlur={(e) => updateProfile({ financial_title: e.target.value })}
              placeholder={tr("Send a payment")}
            />
          </div>
        )}
      </section>

      {methods.length === 0 ? (
        <div className="rounded-3xl border-2 border-dashed border-border bg-card/50 p-10 text-center">
          <Wallet className="mx-auto h-8 w-8 text-muted-foreground" />
          <h2 className="mt-2 text-lg font-semibold">{tr("No payment methods yet")}</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {tr("Add a bank account, bKash, Wise, PayPal and more.")}
          </p>
          <Button variant="hero" className="mt-4" onClick={() => setPicking(true)}>
            <Plus /> {tr("Add payment method")}
          </Button>
        </div>
      ) : (
        <div className="space-y-3">
          {methods.map((method, index) => (
            <MethodCard
              key={method.id}
              method={method}
              open={openId === method.id}
              onToggle={() => setOpenId(openId === method.id ? null : method.id)}
              onChange={(patch) => updateMethod(method.id, patch)}
              onDelete={() => deleteMethod(method, index)}
              reorder={
                <ReorderButtons
                  index={index}
                  total={methods.length}
                  vertical
                  onMove={async (delta) => {
                    const next = await moveItem(methods, index, delta, "financial_methods");
                    if (!next) return;
                    // Only the order: something may have been typed while it was saving
                    const place = new Map(next.map((m) => [m.id, m.position]));
                    setMethods((ms) =>
                      ms
                        .map((m) => ({ ...m, position: place.get(m.id) ?? m.position }))
                        .sort((a, b) => a.position - b.position),
                    );
                  }}
                />
              }
            />
          ))}
          <Button variant="hero" className="w-full" onClick={() => setPicking(true)}>
            <Plus /> {tr("Add payment method")}
          </Button>
        </div>
      )}

      <Dialog open={picking} onOpenChange={setPicking}>
        <DialogContent className="max-h-[85dvh] max-w-lg overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-left">{tr("Add payment method")}</DialogTitle>
            <DialogDescription className="text-left">
              {tr("How do you want to be paid?")}
            </DialogDescription>
          </DialogHeader>
          {PAYMENT_GROUPS.map((group) => (
            <section key={group.title}>
              <h3 className="mb-2 text-sm font-semibold">{tr(group.title)}</h3>
              <div className="grid grid-cols-2 gap-2">
                {group.types.map((type) => (
                  <button
                    key={type.value}
                    type="button"
                    disabled={adding}
                    onClick={() => addMethod(type.value)}
                    className="flex min-h-14 items-center gap-2.5 rounded-xl border border-border p-2 text-left text-sm font-medium transition-smooth hover:border-primary/40 hover:bg-secondary/50 disabled:opacity-60"
                  >
                    <PaymentIcon type={type.value} /> {tr(type.label)}
                  </button>
                ))}
              </div>
            </section>
          ))}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function MethodCard({
  method,
  open,
  onToggle,
  onChange,
  onDelete,
  reorder,
}: {
  method: Method;
  open: boolean;
  onToggle: () => void;
  onChange: (patch: Partial<Method>) => void;
  onDelete: () => void;
  reorder: React.ReactNode;
}) {
  const { tr } = useTr();
  const typeLabel = tr(PAYMENT_LABELS[method.type] ?? method.type);
  const title = method.label || (isBankType(method.type) && method.bank_name?.trim()) || typeLabel;
  const missing = missingDetails(method);

  return (
    <article className="rounded-2xl border border-border bg-card shadow-soft">
      <div className="flex items-center gap-2 p-3">
        {reorder}
        <button
          type="button"
          aria-expanded={open}
          onClick={onToggle}
          className="flex min-w-0 flex-1 items-center gap-3 py-1 text-left"
        >
          <PaymentIcon type={method.type} bankName={method.bank_name} />
          <span className="min-w-0 flex-1">
            <span className="line-clamp-2 break-words font-semibold leading-snug">{title}</span>
            <span
              className={`block truncate text-sm ${missing.length ? "text-destructive" : "text-muted-foreground"}`}
            >
              {missing.length ? tr("Add {item}", { item: tr(missing[0]) }) : method.value}
            </span>
          </span>
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`}
          />
        </button>
        <Switch
          aria-label={tr("Show {name} on my card", { name: title })}
          checked={!method.hidden}
          onCheckedChange={(v) => onChange({ hidden: !v })}
        />
      </div>
      {open && (
        <div className="border-t border-border p-4">
          {missing.length > 0 && (
            <p className="mb-4 rounded-xl bg-secondary/60 px-3 py-2 text-sm">
              {tr("Still needed: {items}.", { items: missing.map((item) => tr(item)).join(", ") })}{" "}
              {!method.value.trim() && tr("It stays off your card until then.")}
            </p>
          )}
          <MethodForm method={method} onChange={onChange} />
          <Button
            variant="ghost"
            className="mt-3 text-destructive hover:text-destructive"
            onClick={onDelete}
          >
            <Trash2 /> {tr("Delete")}
          </Button>
        </div>
      )}
    </article>
  );
}
