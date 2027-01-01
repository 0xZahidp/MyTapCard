import { useId } from "react";
import { BankPicker } from "@/components/payments/bank-picker";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  ibanProblem,
  isBankType,
  routingProblem,
  swiftProblem,
  wiseLink,
} from "@/lib/payment-methods";
import { useTr } from "@/hooks/use-tr";

export interface Method {
  id: string;
  user_id: string;
  type: string;
  label: string;
  value: string;
  note: string | null;
  position: number;
  hidden: boolean;
  bank_name: string | null;
  account_holder: string | null;
  branch_name: string | null;
  routing_number: string | null;
  swift_code: string | null;
  copyable: boolean;
}

const MOBILE_MONEY = new Set(["bkash", "nagad", "rocket", "upay"]);

const VALUE_FIELD: Record<string, { label: string; placeholder: string }> = {
  paypal: { label: "PayPal", placeholder: "PayPal.me name, email or link" },
  stripe: { label: "Payment link", placeholder: "https://buy.stripe.com/..." },
  revolut: { label: "Revolut", placeholder: "Revtag, link or phone number" },
  binance: { label: "Binance", placeholder: "Binance Pay ID or wallet address" },
  btc: { label: "Wallet address", placeholder: "Bitcoin address" },
  eth: { label: "Wallet address", placeholder: "Ethereum address (0x...)" },
  usdt: { label: "Wallet address", placeholder: "USDT address" },
  custom: { label: "Payment details", placeholder: "Link, address or instructions" },
};

type Change = (patch: Partial<Method>) => void;

export function MethodForm({ method, onChange }: { method: Method; onChange: Change }) {
  const { tr } = useTr();
  const bank = isBankType(method.type);
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {bank ? (
        <BankFields method={method} onChange={onChange} />
      ) : MOBILE_MONEY.has(method.type) ? (
        <MobileNumber value={method.value} onChange={(value) => onChange({ value })} />
      ) : method.type === "wise" ? (
        <WiseFields method={method} onChange={onChange} />
      ) : (
        <Field
          wide
          label={tr(VALUE_FIELD[method.type]?.label ?? "Payment details")}
          placeholder={tr(VALUE_FIELD[method.type]?.placeholder ?? "")}
          value={method.value}
          onChange={(value) => onChange({ value })}
        />
      )}

      <Field
        wide
        optional
        label={tr("Name on your card")}
        placeholder={tr("e.g. Personal, Shop, Tips")}
        value={method.label}
        onChange={(label) => onChange({ label })}
      />
      <NoteField value={method.note ?? ""} onChange={(note) => onChange({ note })} />
      <label className="flex items-center justify-between gap-4 rounded-xl bg-secondary/40 px-3 py-2.5 sm:col-span-2">
        <span>
          <span className="block text-sm font-medium">{tr("Copy buttons")}</span>
          <span className="block text-xs text-muted-foreground">
            {bank
              ? tr("Visitors can copy each detail with one tap.")
              : tr("Visitors can copy this with one tap.")}
          </span>
        </span>
        <Switch checked={method.copyable} onCheckedChange={(copyable) => onChange({ copyable })} />
      </label>
    </div>
  );
}

function BankFields({ method, onChange }: { method: Method; onChange: Change }) {
  const { tr } = useTr();
  const id = useId();
  const local = method.type === "bank_bd";
  return (
    <>
      <div
        role="group"
        aria-label={tr("Where is the account?")}
        className="grid grid-cols-2 gap-1 rounded-xl bg-secondary/60 p-1 sm:col-span-2"
      >
        {[
          ["bank_bd", "Bangladesh"],
          ["iban", "Another country"],
        ].map(([type, name]) => (
          <button
            key={type}
            type="button"
            aria-pressed={method.type === type}
            onClick={() => method.type !== type && onChange({ type })}
            className={`h-10 rounded-lg text-sm font-medium transition-smooth ${method.type === type ? "bg-card text-foreground shadow-soft" : "text-muted-foreground"}`}
          >
            {" "}
            {tr(name)}{" "}
          </button>
        ))}
      </div>

      {local ? (
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor={`${id}-bank`}>{tr("Bank")}</Label>
          <BankPicker
            id={`${id}-bank`}
            value={method.bank_name ?? ""}
            onChange={(bank_name) => onChange({ bank_name })}
          />
        </div>
      ) : (
        <Field
          wide
          label={tr("Bank name and country")}
          placeholder={tr("e.g. Barclays, United Kingdom")}
          value={method.bank_name}
          onChange={(bank_name) => onChange({ bank_name })}
        />
      )}
      <Field
        label={tr("Account holder")}
        placeholder={tr("Exactly as the bank has it")}
        value={method.account_holder}
        onChange={(account_holder) => onChange({ account_holder })}
      />
      <Field
        mono
        label={local ? tr("Account number") : tr("IBAN or account number")}
        placeholder={local ? tr("Full number, not the card number") : tr("e.g. GB29 NWBK 6016 ...")}
        value={method.value}
        problem={local ? null : ibanProblem(method.value)}
        onChange={(value) => onChange({ value })}
      />
      <Field
        optional={!local}
        label={tr("Branch")}
        placeholder={local ? tr("e.g. Dhanmondi") : tr("Branch name or address")}
        value={method.branch_name}
        onChange={(branch_name) => onChange({ branch_name })}
      />
      <Field
        mono
        optional={!local}
        label={local ? tr("Routing number") : tr("Routing or sort code")}
        placeholder={local ? tr("9 digits") : tr("Needed in the US, UK and Canada")}
        help={local ? tr("It's printed at the bottom of your cheques.") : undefined}
        value={method.routing_number}
        problem={local ? routingProblem(method.routing_number) : null}
        onChange={(routing_number) => onChange({ routing_number })}
      />
      <Field
        wide
        mono
        optional={local}
        label={tr("SWIFT / BIC code")}
        placeholder={tr("8 or 11 letters and numbers")}
        help={local ? tr("Only needed for money from abroad. Ask your bank for it.") : undefined}
        value={method.swift_code}
        problem={swiftProblem(method.swift_code, local ? "BD" : undefined)}
        onChange={(swift_code) => onChange({ swift_code: swift_code.toUpperCase() })}
      />
    </>
  );
}

function WiseFields({ method, onChange }: { method: Method; onChange: Change }) {
  const { tr } = useTr();
  return (
    <>
      <Field
        wide
        label={tr("Wise link, Wisetag or email")}
        placeholder={tr("Paste your link from the Wise app")}
        help={
          method.value && wiseLink(method.value)
            ? tr("Visitors get a button that opens Wise.")
            : tr(
                "With a link, visitors get a button that opens Wise. In the Wise app, open Payments, then Your Wisetag.",
              )
        }
        value={method.value}
        onChange={(value) => onChange({ value })}
      />
      <Field
        wide
        optional
        label={tr("Name on your Wise account")}
        placeholder={tr("So people know it's you")}
        value={method.account_holder}
        onChange={(account_holder) => onChange({ account_holder })}
      />
    </>
  );
}

/** Saved as +880..., however it was typed. */
function MobileNumber({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const { tr } = useTr();
  const id = useId();
  const compact = value.replace(/[^\d+]/g, "");
  const local = compact.startsWith("+880") ? compact.slice(4) : compact;
  return (
    <div className="space-y-1.5 sm:col-span-2">
      <Label htmlFor={id}>{tr("Mobile number")}</Label>
      <div className="flex">
        <span className="grid place-items-center rounded-l-md border border-r-0 border-input bg-secondary/50 px-3 text-sm text-muted-foreground">
          +880
        </span>
        <Input
          id={id}
          inputMode="tel"
          className="rounded-l-none"
          placeholder="1712345678"
          value={local}
          onChange={(e) => {
            const typed = e.target.value.trim();
            const digits = typed.replace(/\D/g, "");
            // Keeps a number from another country as it is
            if (typed.startsWith("+") && !digits.startsWith("880")) return onChange(`+${digits}`);
            const rest = digits.replace(/^880/, "").replace(/^0+/, "");
            onChange(rest ? `+880${rest}` : "");
          }}
        />
      </div>
    </div>
  );
}

function NoteField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const { tr } = useTr();
  const id = useId();
  return (
    <div className="space-y-1.5 sm:col-span-2">
      <Label htmlFor={id}>
        {tr("Note")} <Optional />
      </Label>
      <Textarea
        id={id}
        rows={2}
        placeholder={tr("e.g. Write your name as the reference")}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

function Optional() {
  const { tr } = useTr();
  return <span className="font-normal text-muted-foreground">{tr("(optional)")}</span>;
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  help,
  problem,
  optional,
  wide,
  mono,
}: {
  label: string;
  value: string | null;
  onChange: (value: string) => void;
  placeholder?: string;
  help?: string;
  problem?: string | null;
  optional?: boolean;
  wide?: boolean;
  mono?: boolean;
}) {
  const { tr } = useTr();
  const id = useId();
  const hint = problem ? tr(problem) : help;
  return (
    <div className={`space-y-1.5 ${wide ? "sm:col-span-2" : ""}`}>
      <Label htmlFor={id}>
        {label} {optional && <Optional />}
      </Label>
      <Input
        id={id}
        autoComplete="off"
        className={mono ? "font-mono placeholder:font-sans" : undefined}
        placeholder={placeholder}
        value={value ?? ""}
        aria-invalid={!!problem}
        aria-describedby={hint ? `${id}-hint` : undefined}
        onChange={(e) => onChange(e.target.value)}
      />
      {hint && (
        <p
          id={`${id}-hint`}
          className={`text-xs ${problem ? "text-destructive" : "text-muted-foreground"}`}
        >
          {hint}
        </p>
      )}
    </div>
  );
}
