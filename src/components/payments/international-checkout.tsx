import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { CheckCircle2, Copy, Loader2, QrCode, Zap } from "lucide-react";
import { useTr } from "@/hooks/use-tr";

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
  const { tr } = useTr();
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

  async function getAccessToken(forceRefresh = false): Promise<string | null> {
    const { data } = await supabase.auth.getSession();
    const session = data.session;
    const nowSec = Math.floor(Date.now() / 1000);
    const isExpiring = !session?.expires_at || session.expires_at - nowSec < 60;

    if (forceRefresh || !session?.access_token || isExpiring) {
      const { data: refreshed } = await supabase.auth.refreshSession();
      return refreshed.session?.access_token ?? session?.access_token ?? null;
    }

    return session.access_token;
  }

  async function authedFetch(url: string, body: unknown): Promise<Response> {
    let token = await getAccessToken(false);
    if (!token) {
      throw new Error(tr("Please sign in again to continue"));
    }

    let res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
    });

    if (res.status === 401) {
      token = await getAccessToken(true);
      if (token) {
        res = await fetch(url, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(body),
        });
      }
    }

    return res;
  }

  async function ensureOrder(): Promise<PaymentOrder | null> {
    if (binanceOrder) return binanceOrder;
    setCreatingOrder(true);
    try {
      const res = await authedFetch("/api/payments/create", { method: "binance_pay" });
      const json = (await res.json()) as { ok?: boolean; payment?: PaymentOrder; error?: string };
      if (!res.ok || !json.payment) {
        toast.error(json.error || tr("Could not initialize payment order"));
        return null;
      }
      setBinanceOrder(json.payment);
      return json.payment;
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : tr("Network error while creating payment order"),
      );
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
    toast.success(tr("{name} copied", { name: label }));
  }

  async function verifyBinanceOnce(paymentId: string) {
    const res = await authedFetch("/api/payments/verify-binance", {
      paymentId,
      submittedTxId: binanceTxId.trim() || undefined,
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

    setVerifyingBinance(true);
    setPollStatus(tr("Checking Binance Pay transactions…"));

    try {
      const maxAttempts = 4;
      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        if (cancelledRef.current) return;
        const result = await verifyBinanceOnce(order.id);

        if (result.ok && result.matched) {
          setPollStatus(null);
          toast.success(tr("Payment verified! Your Pro plan is now active."));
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
            tr("Waiting for Binance Pay to confirm (try {attempt} of {total})…", {
              attempt,
              total: maxAttempts,
            }),
          );
          await new Promise((r) => setTimeout(r, 4000));
        } else {
          setPollStatus(
            result.message ||
              tr(
                "Payment not found yet. Please double-check the exact USDT amount or Order ID and try again.",
              ),
          );
        }
      }
    } catch {
      setPollStatus(null);
      toast.error(tr("Failed to reach verification endpoint"));
    } finally {
      setVerifyingBinance(false);
    }
  }

  return (
    <div className="rounded-2xl border border-border bg-secondary/30 p-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-semibold">
          <Zap className="h-4 w-4 text-primary" /> {tr("Pay with Personal Binance Pay (Instant)")}
        </span>
        {binanceOrder && (
          <Badge variant="outline" className="font-mono">
            {binanceOrder.order_id}
          </Badge>
        )}
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-[192px_1fr]">
        <div className="flex flex-col items-center justify-center rounded-2xl border border-amber-500/25 bg-[#0B0E11] p-2.5 shadow-soft">
          {!qrMissing ? (
            <a
              href="/qr-image-1795962834775.png"
              target="_blank"
              rel="noreferrer"
              title={tr("Click to open full-size QR")}
              className="block overflow-hidden rounded-xl bg-white p-2"
            >
              <img
                src="/qr-image-1795962834775.png"
                alt={tr("Binance Pay QR Code")}
                onError={() => setQrMissing(true)}
                className="h-36 w-36 object-contain"
              />
            </a>
          ) : (
            <div className="flex h-40 w-40 flex-col items-center justify-center rounded-xl border border-dashed border-zinc-700 text-center text-xs text-zinc-400">
              <QrCode className="mb-1 h-7 w-7 opacity-60" />
              <span>{tr("Use Binance Pay ID")}</span>
            </div>
          )}
          <span className="mt-2 text-xs font-medium text-amber-400/90">
            {tr("Scan in Binance App (tap to enlarge)")}
          </span>
        </div>

        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {tr("Binance Pay ID")}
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
                <Copy className="h-4 w-4" /> {tr("Copy")}
              </Button>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {tr("Exact Amount to Send (USDT)")}
            </label>
            <div className="flex overflow-hidden rounded-md border border-border bg-background">
              <input
                readOnly
                value={
                  creatingOrder && !binanceOrder
                    ? tr("Generating amount…")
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
                    tr("Exact USDT amount"),
                  )
                }
              >
                <Copy className="h-4 w-4" /> {tr("Copy")}
              </Button>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {tr(
                "Send the exact decimal amount above so our system can match your payment automatically.",
              )}
            </p>
          </div>
        </div>
      </div>

      <div className="mt-4 space-y-2">
        <label className="block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {tr("Binance Pay Order ID / Transaction ID")}
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            value={binanceTxId}
            onChange={(e) => setBinanceTxId(e.target.value)}
            placeholder={tr("Paste Binance Pay Order / Transaction ID")}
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
                <Loader2 className="h-4 w-4 animate-spin" /> {tr("Verifying…")}
              </>
            ) : (
              <>
                <CheckCircle2 className="h-4 w-4" /> {tr("Verify Payment")}
              </>
            )}
          </Button>
        </div>
        {pollStatus && <p className="text-xs font-medium text-primary">{pollStatus}</p>}
      </div>
    </div>
  );
}
