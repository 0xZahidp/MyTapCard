import { useState } from "react";
import { Plus, TriangleAlert } from "lucide-react";
import type { ProPaymentMethod } from "@/components/admin/types";
import { PaymentIcon } from "@/components/payments/payment-icon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";

/** The ways to pay for Pro in BDT. Dollar payments use the Binance checkout instead. */
const ADDABLE = [
  { method: "bkash", label: "bKash Personal" },
  { method: "nagad", label: "Nagad Personal" },
  { method: "rocket", label: "Rocket Personal" },
  { method: "upay", label: "Upay Personal" },
  { method: "bank", label: "Bank transfer" },
];

const iconType = (method: string) => (method === "bank" ? "iban" : method);
/** The database starts every method with this placeholder */
const isPlaceholder = (account: string) => !account.trim() || /^x+$/i.test(account.trim());

interface MethodsPanelProps {
  methods: ProPaymentMethod[];
  onSave: (id: string, patch: Partial<ProPaymentMethod>) => Promise<boolean>;
  onAdd: (method: string, label: string) => Promise<void>;
}

export function MethodsPanel({ methods, onSave, onAdd }: MethodsPanelProps) {
  const [adding, setAdding] = useState(false);
  const missing = ADDABLE.filter((item) => !methods.some((m) => m.method === item.method));

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Customers see these when they pay for Pro in BDT.
      </p>
      {methods.map((method) => (
        <MethodForm key={method.id} method={method} onSave={onSave} />
      ))}
      {missing.length > 0 && (
        <section className="rounded-2xl border border-dashed border-border p-4">
          <h3 className="mb-3 text-sm font-semibold">Add a payment method</h3>
          <div className="flex flex-wrap gap-2">
            {missing.map((item) => (
              <Button
                key={item.method}
                variant="outline"
                disabled={adding}
                onClick={async () => {
                  setAdding(true);
                  await onAdd(item.method, item.label);
                  setAdding(false);
                }}
              >
                <Plus /> {item.label}
              </Button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function MethodForm({
  method,
  onSave,
}: {
  method: ProPaymentMethod;
  onSave: MethodsPanelProps["onSave"];
}) {
  const saved = {
    label: method.label,
    account: method.account,
    instructions: method.instructions ?? "",
  };
  const [draft, setDraft] = useState(saved);
  const [busy, setBusy] = useState(false);
  const changed = (Object.keys(saved) as (keyof typeof saved)[]).some(
    (key) => draft[key] !== saved[key],
  );
  const bank = method.method === "bank";

  async function save(patch: Partial<ProPaymentMethod>) {
    setBusy(true);
    await onSave(method.id, patch);
    setBusy(false);
  }

  return (
    <section className="rounded-2xl border border-border bg-card p-4 shadow-soft">
      <div className="flex items-center gap-3">
        <PaymentIcon type={iconType(method.method)} />
        <h3 className="min-w-0 flex-1 truncate font-semibold">{method.label}</h3>
        <span className="text-sm text-muted-foreground">{method.enabled ? "On" : "Off"}</span>
        <Switch
          aria-label={`Offer ${method.label}`}
          checked={method.enabled}
          disabled={busy}
          onCheckedChange={(enabled) => save({ enabled })}
        />
      </div>
      {method.enabled && isPlaceholder(method.account) && (
        <p className="mt-3 flex items-start gap-2 rounded-xl bg-destructive/10 px-3 py-2 text-sm text-destructive">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
          Customers can choose this, but there is no real number yet. Add it or turn this off.
        </p>
      )}
      <form
        className="mt-4 grid gap-3 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          void save({
            label: draft.label.trim() || method.label,
            account: draft.account.trim(),
            instructions: draft.instructions.trim() || null,
          });
        }}
      >
        <div className="space-y-1.5">
          <Label htmlFor={`${method.id}-label`}>Name shown</Label>
          <Input
            id={`${method.id}-label`}
            value={draft.label}
            onChange={(e) => setDraft({ ...draft, label: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`${method.id}-account`}>{bank ? "Account number" : "Number or ID"}</Label>
          <Input
            id={`${method.id}-account`}
            className="font-mono"
            value={draft.account}
            onChange={(e) => setDraft({ ...draft, account: e.target.value })}
          />
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor={`${method.id}-instructions`}>Instructions</Label>
          <Textarea
            id={`${method.id}-instructions`}
            rows={2}
            value={draft.instructions}
            placeholder={
              bank ? "Bank name, account holder, branch and routing number" : "Optional help text"
            }
            onChange={(e) => setDraft({ ...draft, instructions: e.target.value })}
          />
        </div>
        {changed && (
          <div className="flex gap-2 sm:col-span-2">
            <Button type="submit" variant="hero" disabled={busy}>
              {busy ? "Saving…" : "Save"}
            </Button>
            <Button type="button" variant="ghost" disabled={busy} onClick={() => setDraft(saved)}>
              Undo changes
            </Button>
          </div>
        )}
      </form>
    </section>
  );
}
