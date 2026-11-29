import { createHmac } from "node:crypto";
import { createFileRoute } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { authenticateBearerUser, fulfillProOrder, jsonResponse } from "@/lib/payments.server";

interface BinancePayTx {
  orderType?: string;
  transactionId?: string;
  orderId?: string;
  transactionTime?: number;
  amount?: string | number;
  currency?: string;
}

interface BinancePayResponse {
  code?: string;
  message?: string;
  data?: BinancePayTx[];
  success?: boolean;
}

async function fetchBinancePayHistory(
  apiKey: string,
  apiSecret: string,
  startTimeMs: number,
): Promise<BinancePayTx[]> {
  const timestamp = Date.now();
  const query = `startTime=${startTimeMs}&timestamp=${timestamp}`;
  const signature = createHmac("sha256", apiSecret).update(query).digest("hex");

  const response = await fetch(
    `https://api.binance.com/sapi/v1/pay/transactions?${query}&signature=${signature}`,
    {
      method: "GET",
      headers: {
        "X-MBX-APIKEY": apiKey,
      },
    },
  );

  const rawText = await response.text();
  let parsed: BinancePayResponse = {};
  try {
    parsed = JSON.parse(rawText) as BinancePayResponse;
  } catch {
    throw new Error(`Unexpected response from Binance Pay API (${response.status})`);
  }

  if (!response.ok || (parsed.code && parsed.code !== "000000")) {
    throw new Error(parsed.message || `Binance Pay API error (${response.status})`);
  }

  return Array.isArray(parsed.data) ? parsed.data : [];
}

async function handleVerifyBinance(request: Request): Promise<Response> {
  const auth = await authenticateBearerUser(request);
  if (!auth.ok) return auth.response;

  const apiKey = process.env.BINANCE_API_KEY?.trim();
  const apiSecret = process.env.BINANCE_API_SECRET?.trim();
  if (!apiKey || !apiSecret) {
    return jsonResponse(
      {
        ok: false,
        error: "Binance Pay API credentials are not configured on the server.",
      },
      503,
    );
  }

  let body: { paymentId?: string; submittedTxId?: string } = {};
  try {
    body = (await request.json()) as { paymentId?: string; submittedTxId?: string };
  } catch {
    return jsonResponse({ ok: false, error: "Invalid JSON body" }, 400);
  }

  const paymentId = body.paymentId?.trim();
  const submittedTxId = body.submittedTxId?.trim() || "";
  if (!paymentId) {
    return jsonResponse({ ok: false, error: "paymentId is required" }, 400);
  }

  const { data: payment, error: loadErr } = await supabaseAdmin
    .from("payments" as any)
    .select("*")
    .eq("id", paymentId)
    .eq("user_id", auth.userId)
    .maybeSingle();

  if (loadErr || !payment) {
    return jsonResponse({ ok: false, error: "Payment order not found" }, 404);
  }

  const payRow = payment as any;
  if (payRow.method !== "binance_pay") {
    return jsonResponse({ ok: false, error: "Order is not a Binance Pay payment" }, 400);
  }
  if (payRow.status === "completed") {
    return jsonResponse({ ok: true, matched: true, payment: payRow });
  }
  if (payRow.status === "rejected" || payRow.status === "expired") {
    return jsonResponse({ ok: false, error: `Order is ${payRow.status}` }, 400);
  }

  // Prevent replay attack if user submitted an already-used transaction ID
  if (submittedTxId) {
    const { data: replay } = await supabaseAdmin
      .from("payments" as any)
      .select("id")
      .eq("submitted_tx_id", submittedTxId)
      .eq("status", "completed")
      .neq("id", payRow.id)
      .maybeSingle();

    if (replay) {
      return jsonResponse(
        { ok: false, error: "This Binance transaction ID has already been used." },
        409,
      );
    }
  }

  await supabaseAdmin
    .from("payments" as any)
    .update({
      status: "verifying",
      ...(submittedTxId ? { submitted_tx_id: submittedTxId } : {}),
    } as any)
    .eq("id", payRow.id);

  try {
    const startTimeMs = Date.now() - 24 * 60 * 60 * 1000;
    const txs = await fetchBinancePayHistory(apiKey, apiSecret, startTimeMs);
    const createdMs = new Date(payRow.created_at).getTime();
    const expectedAmount = Number(payRow.expected_amount);

    // Collect already-completed transaction IDs to prevent replay on amount-only matches
    const { data: usedRows } = await supabaseAdmin
      .from("payments" as any)
      .select("submitted_tx_id")
      .eq("status", "completed")
      .not("submitted_tx_id", "is", null);
    const usedTxIds = new Set(
      ((usedRows as any[]) ?? []).map((r) => String(r.submitted_tx_id)).filter(Boolean),
    );

    const matchedTx = txs.find((tx) => {
      const amount = Number(tx.amount ?? 0);
      if (!(amount > 0)) return false;

      const txId = String(tx.transactionId ?? tx.orderId ?? "").trim();
      if (!txId || usedTxIds.has(txId)) return false;

      const currencyMatches =
        String(tx.currency ?? "").toUpperCase() === String(payRow.currency).toUpperCase();
      if (!currencyMatches) return false;

      const idMatches =
        Boolean(submittedTxId) &&
        (String(tx.transactionId ?? "").trim() === submittedTxId ||
          String(tx.orderId ?? "").trim() === submittedTxId);

      const amountAndWindowMatches =
        Math.abs(amount - expectedAmount) < 0.001 &&
        Number(tx.transactionTime ?? 0) >= createdMs - 5 * 60_000;

      return idMatches || amountAndWindowMatches;
    });

    if (!matchedTx) {
      await supabaseAdmin
        .from("payments" as any)
        .update({ status: "pending" } as any)
        .eq("id", payRow.id);

      return jsonResponse({
        ok: false,
        matched: false,
        message:
          "Payment not found yet in Binance Pay history. If you just paid, wait a few seconds and click Verify again.",
      });
    }

    const finalTxId = String(
      matchedTx.transactionId ?? matchedTx.orderId ?? submittedTxId,
    ).trim();
    const verifiedAt = new Date().toISOString();

    const { data: updated, error: updateErr } = await supabaseAdmin
      .from("payments" as any)
      .update({
        status: "completed",
        submitted_tx_id: finalTxId,
        verified_at: verifiedAt,
      } as any)
      .eq("id", payRow.id)
      .select("*")
      .single();

    if (updateErr) {
      throw new Error(updateErr.message);
    }

    const proUntil = await fulfillProOrder(auth.userId, 365);

    return jsonResponse({
      ok: true,
      matched: true,
      payment: updated,
      proUntil,
    });
  } catch (err) {
    await supabaseAdmin
      .from("payments" as any)
      .update({ status: "pending" } as any)
      .eq("id", payRow.id);

    const message = err instanceof Error ? err.message : "Failed to verify Binance Pay transaction";
    console.error("[payments/verify-binance]", err);
    return jsonResponse({ ok: false, matched: false, error: message }, 502);
  }
}

export const Route = createFileRoute("/api/payments/verify-binance")({
  server: {
    handlers: {
      POST: ({ request }) => handleVerifyBinance(request),
    },
  },
});
