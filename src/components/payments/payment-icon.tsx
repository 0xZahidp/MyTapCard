import { Landmark, Wallet } from "lucide-react";
import { findBdBank, isBankType, PAYMENT_ICON_FILES, type Bank } from "@/lib/payment-methods";
import { cn } from "@/lib/utils";

/** The bank's logo, or its short name until there is a logo file for it. */
export function BankLogo({ bank, className }: { bank: Bank; className?: string }) {
  return (
    <span
      className={cn(
        "grid h-9 w-16 shrink-0 grid-rows-[minmax(0,1fr)] place-items-center overflow-hidden rounded-lg border border-black/5 bg-white p-1",
        className,
      )}
    >
      {bank.logo ? (
        <img
          src={`/bank-logos/${bank.logo}`}
          alt=""
          loading="lazy"
          className="h-full w-full min-w-0 object-contain"
        />
      ) : (
        <span className="text-xs font-bold tracking-tight text-[#190D30]">{bank.short}</span>
      )}
    </span>
  );
}

export function PaymentIcon({
  type,
  bankName,
  style,
}: {
  type: string;
  bankName?: string | null;
  style?: React.CSSProperties;
}) {
  const bank = type === "bank_bd" ? findBdBank(bankName) : undefined;
  if (bank) return <BankLogo bank={bank} />;
  const file = PAYMENT_ICON_FILES[type];
  const Fallback = isBankType(type) ? Landmark : Wallet;
  return (
    <span
      className={cn(
        "grid h-9 w-9 shrink-0 place-items-center rounded-xl",
        !style && "bg-secondary text-primary",
      )}
      style={style}
    >
      {file ? (
        <img
          src={`/brand-icons/${file}`}
          alt=""
          loading="lazy"
          className="h-full w-full rounded-lg bg-white object-contain p-1.5"
        />
      ) : (
        <Fallback className="h-4 w-4" />
      )}
    </span>
  );
}
