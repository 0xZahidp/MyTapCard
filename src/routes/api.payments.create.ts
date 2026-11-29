import { randomInt } from "node:crypto";
import { createFileRoute } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { authenticateBearerUser, jsonResponse } from "@/lib/payments.server";

type PaymentMethod = "binance_pay" | "wise";

function generateOrderId(): string {
  return `ORD-${randomInt(10000, 99999)}`;
}

async function handleCreatePayment(request: Request): Promise<Response> {
  const auth = await authenticateBearerUser(request);
  if (!auth.ok) return auth.response;

  let body: { method?: string } = {};
  try {
    body = (await request.json()) as { method?: string };
  } catch {
    return jsonResponse({ ok: false, error: "Invalid JSON request body" }, 400);
  }

  const method = body.method as PaymentMethod;
  if (method !== "binance_pay" && method !== "wise") {
    return jsonResponse({ ok: false, error: "Unsupported payment method" }, 400);
  }

  // Reuse an existing pending order created in the last 30 minutes for the same method
  const thirtyMinsAgo = new Date(Date.now() - 30 * 60_000).toISOString();
  const { data: existing } = await supabaseAdmin
    .from("payments" as any)
    .select("*")
    .eq("user_id", auth.userId)
    .eq("method", method)
    .eq("status", "pending")
    .gte("created_at", thirtyMinsAgo)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (existing) {
    return jsonResponse({ ok: true, payment: existing });
  }

  const baseAmount = 5;
  const suffixCents = method === "binance_pay" ? randomInt(1, 99) : 0;
  const expectedAmount = Number((baseAmount + suffixCents / 100).toFixed(2));
  const currency = method === "binance_pay" ? "USDT" : "USD";

  // Retry a few times in case of a rare order_id collision
  for (let attempt = 0; attempt < 5; attempt++) {
    const orderId = generateOrderId();
    const { data, error } = await supabaseAdmin
      .from("payments" as any)
      .insert({
        order_id: orderId,
        user_id: auth.userId,
        method,
        currency,
        expected_amount: expectedAmount,
        status: "pending",
      } as any)
      .select("*")
      .single();

    if (!error && data) {
      return jsonResponse({ ok: true, payment: data }, 201);
    }

    if (error?.code !== "23505") {
      console.error("[payments/create] Failed to create order:", error);
      return jsonResponse({ ok: false, error: error?.message || "Failed to create order" }, 500);
    }
  }

  return jsonResponse({ ok: false, error: "Could not allocate unique order ID" }, 500);
}

export const Route = createFileRoute("/api/payments/create")({
  server: {
    handlers: {
      POST: ({ request }) => handleCreatePayment(request),
    },
  },
});
