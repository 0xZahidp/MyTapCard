import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Loader2,
  QrCode,
  Upload,
  Zap,
  Landmark,
} from "lucide-react";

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
const WISE_ACCOUNT_HOLDER = import.meta.env.VITE_WISE_ACCOUNT_HOLDER || "[YOUR_FULL_NAME]";
const WISE_METHOD = import.meta.env.VITE_WISE_METHOD || "[BD Bank Account / bKash / Nagad]";
const WISE_BANK_DETAILS =
  import.meta.env.VITE_WISE_BANK_DETAILS || "[BANK_NAME, BRANCH, ACCOUNT_NUMBER or 8801XXXXXXXXX]";

interface InternationalCheckoutProps {
  userId: string;
  onCompleted: () => void;
  onSubmitted?: () => void;
}

export function InternationalCheckout({
  userId,
  onCompleted,
  onSubmitted,
}: InternationalCheckoutProps) {
  const [activeTab, setActiveTab] = useState<"binance_pay" | "wise">("binance_pay");
  const [orders, setOrders] = useState<Record<"binance_pay" | "wise", PaymentOrder | null>>({
    binance_pay: null,
    wise: null,
  });
  const [creatingOrder, setCreatingOrder] = useState(false);

  // Binance Pay state
  const [binanceTxId, setBinanceTxId] = useState("");
  const [verifyingBinance, setVerifyingBinance] = useState(false);
  const [pollStatus, setPollStatus] = useState<string | null>(null);
  const [qrMissing, setQrMissing] = useState(false);
  const cancelledRef = useRef(false);

  // Wise state
  const [wiseRef, setWiseRef] = useState("");
  const [wiseFile, setWiseFile] = useState<File | null>(null);
  const [submittingWise, setSubmittingWise] = useState(false);
  const [wiseSubmittedOrder, setWiseSubmittedOrder] = useState<PaymentOrder | null>(null);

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

  async function ensureOrder(method: "binance_pay" | "wise"): Promise<PaymentOrder | null> {
    if (orders[method]) return orders[method];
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
        body: JSON.stringify({ method }),
      });
      const json = (await res.json()) as { ok?: boolean; payment?: PaymentOrder; error?: string };
      if (!res.ok || !json.payment) {
        toast.error(json.error || "Could not initialize payment order");
        return null;
      }
      setOrders((prev) => ({ ...prev, [method]: json.payment! }));
      return json.payment;
    } catch {
      toast.error("Network error while creating payment order");
      return null;
    } finally {
      setCreatingOrder(false);
    }
  }

  useEffect(() => {
    void ensureOrder(activeTab);
  }, [activeTab]);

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
    const order = orders.binance_pay ?? (await ensureOrder("binance_pay"));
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
              "Payment not detected yet. Please double-check the exact USDT amount or Order ID and try again.",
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

  async function handleSubmitWise() {
    const order = orders.wise ?? (await ensureOrder("wise"));
    if (!order) return;

    if (!wiseFile && !wiseRef.trim()) {
      toast.error("Please upload your receipt screenshot or enter a Wise transfer reference");
      return;
    }

    setSubmittingWise(true);
    try {
      let proofUrl: string | null = order.proof_url ?? null;

      if (wiseFile) {
        const ext = wiseFile.name.split(".").pop()?.toLowerCase() || "png";
        const path = `${userId}/${order.order_id}-${Date.now()}.${ext}`;
        const { error: uploadErr } = await supabase.storage
          .from("payment-proofs")
          .upload(path, wiseFile, { upsert: true });

        if (uploadErr) {
          toast.error(`Receipt upload failed: ${uploadErr.message}`);
          setSubmittingWise(false);
          return;
        }

        const { data: urlData } = supabase.storage.from("payment-proofs").getPublicUrl(path);
        proofUrl = urlData.publicUrl;
      }

      const { data: updated, error: updateErr } = await supabase
        .from("payments" as any)
        .update({
          submitted_tx_id: wiseRef.trim() || null,
          proof_url: proofUrl,
          status: "pending",
        } as any)
        .eq("id", order.id)
        .select("*")
        .single();

      if (updateErr) {
        toast.error(updateErr.message);
        return;
      }

      setWiseSubmittedOrder(updated as unknown as PaymentOrder);
      setOrders((prev) => ({ ...prev, wise: updated as unknown as PaymentOrder }));
      setWiseRef("");
      setWiseFile(null);
      toast.success("Wise transfer submitted — pending admin verification");
      onSubmitted?.();
    } finally {
      setSubmittingWise(false);
    }
  }

  const binanceOrder = orders.binance_pay;
  const wiseOrder = orders.wise;

  return (
    <div className="space-y-4">
      <Tabs
        value={activeTab}
        onValueChange={(v) => setActiveTab(v as "binance_pay" | "wise")}
        className="w-full"
      >
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="binance_pay" className="gap-1.5">
            <Zap className="h-3.5 w-3.5" /> Binance Pay (Instant)
          </TabsTrigger>
          <TabsTrigger value="wise" className="gap-1.5">
            <Landmark className="h-3.5 w-3.5" /> Wise Transfer (Manual)
          </TabsTrigger>
        </TabsList>

        {/* Tab A: Binance Pay */}
        <TabsContent value="binance_pay" className="mt-4 space-y-4">
          <div className="rounded-2xl border border-border bg-secondary/30 p-4 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold">Pay with Personal Binance Pay</span>
              {binanceOrder && (
                <Badge variant="outline" className="font-mono">
                  {binanceOrder.order_id}
                </Badge>
              )}
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-[160px_1fr]">
              <div className="flex flex-col items-center justify-center rounded-xl border border-border bg-background p-3">
                {!qrMissing ? (
                  <img
                    src="/binance-qr.png"
                    alt="Binance Pay QR Code"
                    onError={() => setQrMissing(true)}
                    className="h-32 w-32 rounded-lg object-contain"
                  />
                ) : (
                  <div className="flex h-32 w-32 flex-col items-center justify-center rounded-lg border border-dashed border-border text-center text-xs text-muted-foreground">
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
              {pollStatus && (
                <p className="text-xs font-medium text-primary">{pollStatus}</p>
              )}
            </div>
          </div>
        </TabsContent>

        {/* Tab B: Wise Direct Transfer */}
        <TabsContent value="wise" className="mt-4 space-y-4">
          <div className="rounded-2xl border border-border bg-secondary/30 p-4 text-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold">Wise Direct Transfer ($5.00 USD)</span>
              {wiseOrder && (
                <Badge variant="outline" className="font-mono">
                  {wiseOrder.order_id}
                </Badge>
              )}
            </div>

            <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-100">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>
                Please send from a <strong>personal Wise account</strong> (Wise does not support
                business-to-BDT transfers).
              </span>
            </div>

            <div className="grid gap-3 rounded-xl border border-border bg-background p-3 text-xs sm:grid-cols-2">
              <div>
                <div className="font-semibold uppercase tracking-wide text-muted-foreground">
                  Account Holder
                </div>
                <div className="mt-0.5 font-medium">{WISE_ACCOUNT_HOLDER}</div>
              </div>
              <div>
                <div className="font-semibold uppercase tracking-wide text-muted-foreground">
                  Method
                </div>
                <div className="mt-0.5 font-medium">{WISE_METHOD}</div>
              </div>
              <div className="sm:col-span-2">
                <div className="font-semibold uppercase tracking-wide text-muted-foreground">
                  Bank / Wallet Details
                </div>
                <div className="mt-0.5 font-mono font-medium">{WISE_BANK_DETAILS}</div>
              </div>
              <div className="sm:col-span-2">
                <div className="font-semibold uppercase tracking-wide text-muted-foreground">
                  Required Reference Note
                </div>
                <div className="mt-1 flex overflow-hidden rounded-md border border-border">
                  <input
                    readOnly
                    value={wiseOrder?.order_id ?? "Generating…"}
                    className="min-w-0 flex-1 bg-transparent px-3 py-1.5 font-mono text-sm font-semibold outline-none"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={!wiseOrder}
                    onClick={() =>
                      wiseOrder && copyValue(wiseOrder.order_id, "Wise reference code")
                    }
                    className="rounded-none border-l border-border"
                  >
                    <Copy className="h-3.5 w-3.5" /> Copy
                  </Button>
                </div>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  Paste this exact reference code into Wise&apos;s reference field when sending.
                </p>
              </div>
            </div>

            {wiseSubmittedOrder ? (
              <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-xs text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-100">
                <strong>Receipt submitted!</strong> Order{" "}
                <span className="font-mono">{wiseSubmittedOrder.order_id}</span> is now{" "}
                <span className="font-semibold">pending</span> admin review. You will be notified
                once approved.
              </div>
            ) : (
              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Wise Transfer Reference (optional)
                  </label>
                  <Input
                    value={wiseRef}
                    onChange={(e) => setWiseRef(e.target.value)}
                    placeholder="e.g. Wise transfer # or confirmation ID"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Payment Receipt Screenshot
                  </label>
                  <Input
                    type="file"
                    accept="image/*"
                    onChange={(e) => setWiseFile(e.target.files?.[0] ?? null)}
                    className="cursor-pointer"
                  />
                </div>
                <div className="flex justify-end">
                  <Button
                    type="button"
                    variant="hero"
                    disabled={submittingWise || creatingOrder}
                    onClick={handleSubmitWise}
                  >
                    {submittingWise ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" /> Submitting…
                      </>
                    ) : (
                      <>
                        <Upload className="h-4 w-4" /> Submit Wise Receipt
                      </>
                    )}
                  </Button>
                </div>
              </div>
            )}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
