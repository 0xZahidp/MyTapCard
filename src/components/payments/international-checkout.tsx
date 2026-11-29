import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { CheckCircle2, Copy, Loader2, QrCode, Zap } from "lucide-react";

export interface PaymentOrder {
  id: string;
  order_id: string;
  user_id: string;
  method: "binance_pay" | "wise";
  currency: string;
  expected_amount: number;
  submitted_tx_id: string | null;
  proof_url: string | null;
  status: "pending" | "verifying" | "completed" | "rejected" | "expired";
  rejection_reason: string | null;
  verified_at: string | null;
  created_at: string;
}

const BINANCE_PAY_ID = import.meta.env.VITE_BINANCE_PAY_ID || "[YOUR_BINANCE_PAY_ID]";

interface InternationalCheckoutProps {
  userId: string;
  onCompleted: () => void;
  onSubmitted?: () => void;
}

export function InternationalCheckout({ onCompleted }: InternationalCheckoutProps) {
  const [binanceOrder, setBinanceOrder] = useState<PaymentOrder | null>(null);
  const [creatingOrder, setCreatingOrder] = useState(false);

  const [binanceTxId, setBinanceTxId] = useState("");
  const [verifyingBinance, setVerifyingBinance] = useState(false);
  const [pollStatus, setPollStatus] = useState<string | null>(null);
  const [qrMissing, setQrMissing] = useState(false);
  const cancelledRef = useRef(false);

  useEffect(() => {
    cancelledRef.current = false;
    return () => {
      cancelledRef.current = true;
    };
  }, []);

  async function getAccessToken(): Promise<string | null> {
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token ?? null;
  }

  async function ensureOrder(): Promise<PaymentOrder | null> {
    if (binanceOrder) return binanceOrder;
    setCreatingOrder(true);
    try {
      const token = await getAccessToken();
      if (!token) {
        toast.error("Please sign in again to continue");
        return null;
      }
      const res = await fetch("/api/payments/create", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ method: "binance_pay" }),
      });
      const json = (await res.json()) as { ok?: boolean; payment?: PaymentOrder; error?: string };
      if (!res.ok || !json.payment) {
        toast.error(json.error || "Could not initialize payment order");
        return null;
      }
      setBinanceOrder(json.payment);
      return json.payment;
    } catch {
      toast.error("Network error while creating payment order");
      return null;
    } finally {
      setCreatingOrder(false);
    }
  }

  useEffect(() => {
    void ensureOrder();
  }, []);

  function copyValue(value: string, label: string) {
    navigator.clipboard.writeText(value);
    toast.success(`${label} copied`);
  }

  async function verifyBinanceOnce(paymentId: string, token: string) {
    const res = await fetch("/api/payments/verify-binance", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        paymentId,
        submittedTxId: binanceTxId.trim() || undefined,
      }),
    });
    return (await res.json()) as {
      ok?: boolean;
      matched?: boolean;
      error?: string;
      message?: string;
      payment?: PaymentOrder;
    };
  }

  async function handleVerifyBinance() {
    const order = binanceOrder ?? (await ensureOrder());
    if (!order) return;

    const token = await getAccessToken();
    if (!token) {
      toast.error("Session expired. Please sign in again.");
      return;
    }

    setVerifyingBinance(true);
    setPollStatus("Checking Binance Pay transactions…");

    try {
      const maxAttempts = 4;
      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        if (cancelledRef.current) return;
        const result = await verifyBinanceOnce(order.id, token);

        if (result.ok && result.matched) {
          setPollStatus(null);
          toast.success("Payment verified! Your Pro plan is now active.");
          onCompleted();
          return;
        }

        if (result.error) {
          setPollStatus(null);
          toast.error(result.error);
          return;
        }

        if (attempt < maxAttempts) {
          setPollStatus(
            `Waiting for Binance Pay confirmation (attempt ${attempt}/${maxAttempts})…`,
          );
          await new Promise((r) => setTimeout(r, 4000));
        } else {
          setPollStatus(
            result.message ||
              "Payment not found yet. Please double-check the exact USDT amount or Order ID and try again.",
          );
        }
      }
    } catch {
      setPollStatus(null);
      toast.error("Failed to reach verification endpoint");
    } finally {
      setVerifyingBinance(false);
    }
  }

  return (
    <div className="rounded-2xl border border-border bg-secondary/30 p-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-semibold">
          <Zap className="h-4 w-4 text-primary" /> Pay with Personal Binance Pay (Instant)
        </span>
        {binanceOrder && (
          <Badge variant="outline" className="font-mono">
            {binanceOrder.order_id}
          </Badge>
        )}
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-[176px_1fr]">
        <div className="flex flex-col items-center justify-center rounded-xl border border-border bg-background p-3">
          {!qrMissing ? (
            <img
              src="/binance.jpg"
              alt="Binance Pay QR Code"
              onError={() => setQrMissing(true)}
              className="h-36 w-36 rounded-lg object-contain"
            />
          ) : (
            <div className="flex h-36 w-36 flex-col items-center justify-center rounded-lg border border-dashed border-border text-center text-xs text-muted-foreground">
              <QrCode className="mb-1 h-7 w-7 opacity-60" />
              <span>Use Binance Pay ID</span>
            </div>
          )}
          <span className="mt-2 text-[11px] text-muted-foreground">Scan in Binance App</span>
        </div>

        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Binance Pay ID
            </label>
            <div className="flex overflow-hidden rounded-md border border-border bg-background">
              <input
                readOnly
                value={BINANCE_PAY_ID}
                className="min-w-0 flex-1 bg-transparent px-3 py-2 font-mono text-sm outline-none"
              />
              <Button
                type="button"
                variant="ghost"
                className="rounded-none border-l border-border"
                onClick={() => copyValue(BINANCE_PAY_ID, "Binance Pay ID")}
              >
                <Copy className="h-4 w-4" /> Copy
              </Button>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Exact Amount to Send (USDT)
            </label>
            <div className="flex overflow-hidden rounded-md border border-border bg-background">
              <input
                readOnly
                value={
                  creatingOrder && !binanceOrder
                    ? "Generating amount…"
                    : binanceOrder
                      ? `${Number(binanceOrder.expected_amount).toFixed(2)} ${binanceOrder.currency}`
                      : "5.00 USDT"
                }
                className="min-w-0 flex-1 bg-transparent px-3 py-2 font-mono text-sm font-semibold outline-none"
              />
              <Button
                type="button"
                variant="ghost"
                className="rounded-none border-l border-border"
                disabled={!binanceOrder}
                onClick={() =>
                  binanceOrder &&
                  copyValue(
                    Number(binanceOrder.expected_amount).toFixed(2),
                    "Exact USDT amount",
                  )
                }
              >
                <Copy className="h-4 w-4" /> Copy
              </Button>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Send the exact decimal amount above so our system can match your payment
              automatically.
            </p>
          </div>
        </div>
      </div>

      <div className="mt-4 space-y-2">
        <label className="block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Binance Pay Order ID / Transaction ID
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            value={binanceTxId}
            onChange={(e) => setBinanceTxId(e.target.value)}
            placeholder="Paste Binance Pay Order / Transaction ID"
            className="font-mono"
          />
          <Button
            type="button"
            variant="hero"
            disabled={verifyingBinance || creatingOrder}
            onClick={handleVerifyBinance}
            className="shrink-0"
          >
            {verifyingBinance ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" /> Verifying…
              </>
            ) : (
              <>
                <CheckCircle2 className="h-4 w-4" /> Verify Payment
              </>
            )}
          </Button>
        </div>
        {pollStatus && <p className="text-xs font-medium text-primary">{pollStatus}</p>}
      </div>
    </div>
  );
}
