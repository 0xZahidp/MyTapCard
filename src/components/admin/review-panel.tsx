import { Check, Gift, Inbox, X } from "lucide-react";
import { PlanLabel } from "@/components/admin/plan-label";
import {
  shortDate,
  userName,
  type IntlPaymentRow,
  type ReqRow,
  type UserRow,
} from "@/components/admin/types";
import { ReceiptImage } from "@/components/payments/receipt-image";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

type Item =
  | { kind: "request"; date: string; row: ReqRow }
  | { kind: "payment"; date: string; row: IntlPaymentRow };

const REQUEST_LABELS: Record<string, string> = {
  buy: "Wants to buy Pro",
  extend: "Wants to extend Pro",
  cancel: "Wants to cancel Pro",
};

export const isWaiting = (status: string) => status === "pending" || status === "verifying";

interface ReviewPanelProps {
  requests: ReqRow[];
  payments: IntlPaymentRow[];
  users: Map<string, UserRow>;
  referrals: Record<string, number>;
  busyId: string | null;
  onRequest: (row: ReqRow, action: "approve" | "reject") => void;
  onPayment: (row: IntlPaymentRow, action: "approve" | "reject") => void;
}

/** Local requests and international payments in one list, oldest first. */
export function ReviewPanel(props: ReviewPanelProps) {
  const items: Item[] = [
    ...props.requests.map((row) => ({ kind: "request" as const, date: row.created_at, row })),
    ...props.payments.map((row) => ({ kind: "payment" as const, date: row.created_at, row })),
  ].sort((a, b) => a.date.localeCompare(b.date));
  const waiting = items.filter((item) => isWaiting(item.row.status));
  const done = items
    .filter((item) => !isWaiting(item.row.status))
    .reverse()
    .slice(0, 20);

  return (
    <div className="space-y-4">
      {waiting.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-border bg-card/50 p-10 text-center">
          <Inbox className="mx-auto h-8 w-8 text-muted-foreground" />
          <h2 className="mt-2 font-semibold">Nothing to review</h2>
          <p className="mt-1 text-sm text-muted-foreground">New payments and requests show here.</p>
        </div>
      ) : (
        waiting.map((item) => <ReviewCard key={item.row.id} item={item} {...props} />)
      )}
      {done.length > 0 && (
        <details>
          <summary className="cursor-pointer py-2 text-sm font-medium text-muted-foreground">
            Recently reviewed ({done.length})
          </summary>
          <div className="mt-2 space-y-3">
            {done.map((item) => (
              <ReviewCard key={item.row.id} item={item} {...props} />
            ))}
          </div>
        </details>
      )}
    </div>
  );
}

function ReviewCard({
  item,
  users,
  referrals,
  busyId,
  onRequest,
  onPayment,
}: { item: Item } & ReviewPanelProps) {
  const { row } = item;
  const user = users.get(row.user_id);
  const waiting = isWaiting(row.status);
  const cancels = item.kind === "request" && item.row.kind === "cancel";
  const amount =
    item.kind === "payment"
      ? `${Number(item.row.expected_amount).toFixed(2)} ${item.row.currency}`
      : item.row.amount
        ? `${item.row.amount} ${item.row.currency ?? ""}`
        : null;
  const title =
    item.kind === "payment"
      ? `Paid with ${item.row.method === "wise" ? "Wise" : "Binance Pay"}`
      : (REQUEST_LABELS[item.row.kind] ?? item.row.kind);
  const reference = item.kind === "payment" ? item.row.submitted_tx_id : item.row.payment_ref;
  const referralCount = referrals[row.user_id] ?? 0;

  const decide = (action: "approve" | "reject") =>
    item.kind === "payment" ? onPayment(item.row, action) : onRequest(item.row, action);

  return (
    <article className="rounded-2xl border border-border bg-card p-4 shadow-soft">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="flex flex-wrap items-center gap-2 font-semibold">
            <span className="break-words">{userName(user, row.user_id)}</span>
            <PlanLabel user={user} />
          </h3>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {title} · {new Date(row.created_at).toLocaleString()}
          </p>
        </div>
        {amount && <span className="shrink-0 text-lg font-bold">{amount}</span>}
      </div>

      <dl className="mt-3 grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
        {item.kind === "payment" && <Detail label="Order" value={item.row.order_id} mono />}
        {!cancels && <Detail label="Transaction ID" value={reference || "Not given"} mono />}
        {user?.pro_until && <Detail label="Pro until" value={shortDate(user.pro_until)} />}
        {referralCount > 0 && (
          <div className="flex items-center gap-1.5 text-muted-foreground">
            <Gift className="h-3.5 w-3.5" /> {referralCount} referrals
          </div>
        )}
      </dl>

      {item.kind === "request" && item.row.message && (
        <p className="mt-3 whitespace-pre-line rounded-xl bg-secondary/50 px-3 py-2 text-sm">
          {item.row.message}
        </p>
      )}
      {item.kind === "payment" && item.row.proof_url && (
        <div className="mt-3">
          <ReceiptImage proofUrl={item.row.proof_url} orderId={item.row.order_id} />
        </div>
      )}
      {item.kind === "payment" && item.row.rejection_reason && (
        <p className="mt-2 text-sm text-destructive">Reason: {item.row.rejection_reason}</p>
      )}

      {waiting ? (
        <div className="mt-4 grid grid-cols-2 gap-2 sm:flex">
          <Button
            variant={cancels ? "destructive" : "hero"}
            disabled={!!busyId}
            onClick={() => decide("approve")}
          >
            <Check /> {busyId === row.id ? "Working…" : cancels ? "End Pro" : "Approve 1 year"}
          </Button>
          <Button variant="outline" disabled={!!busyId} onClick={() => decide("reject")}>
            <X /> Reject
          </Button>
        </div>
      ) : (
        <Badge
          className="mt-3 capitalize"
          variant={["approved", "completed"].includes(row.status) ? "default" : "outline"}
        >
          {row.status}
        </Badge>
      )}
    </article>
  );
}

function Detail({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex min-w-0 gap-2">
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd className={`min-w-0 break-all font-medium ${mono ? "font-mono" : ""}`}>{value}</dd>
    </div>
  );
}
