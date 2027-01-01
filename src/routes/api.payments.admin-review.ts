import { createFileRoute } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { escapeHtml, sendEmail } from "@/lib/email.server";
import {
  authenticateBearerUser,
  fulfillProOrder,
  isAdminUser,
  jsonResponse,
} from "@/lib/payments.server";

async function notifyClientPaymentResult(params: {
  userId: string;
  orderId: string;
  action: "approve" | "reject";
  amount: number;
  currency: string;
  rejectionReason?: string | null;
}) {
  if (!process.env.RESEND_API_KEY?.trim() || !process.env.EMAIL_FROM?.trim()) {
    return;
  }

  try {
    const { data } = await supabaseAdmin.auth.admin.getUserById(params.userId);
    const email = data?.user?.email;
    if (!email) return;

    const appUrl = (process.env.VITE_PUBLIC_BASE_URL?.trim() || "https://mytapcard.space").replace(
      /\/+$/,
      "",
    );

    if (params.action === "approve") {
      const subject = `Payment approved (${params.orderId}) — MyTapCard Pro is active`;
      await sendEmail({
        to: email,
        subject,
        html: `<p>Your Wise payment of <strong>${params.amount} ${escapeHtml(params.currency)}</strong> (Order <code>${escapeHtml(params.orderId)}</code>) has been approved.</p><p>Your MyTapCard Pro subscription is now active for 1 year. Manage your card at <a href="${escapeHtml(appUrl)}/dashboard">${escapeHtml(appUrl)}/dashboard</a>.</p>`,
        text: `Your Wise payment of ${params.amount} ${params.currency} (Order ${params.orderId}) has been approved. Your MyTapCard Pro subscription is now active for 1 year: ${appUrl}/dashboard`,
      });
    } else {
      const reason = params.rejectionReason?.trim();
      const subject = `Payment update (${params.orderId}) — MyTapCard`;
      await sendEmail({
        to: email,
        subject,
        html: `<p>Your Wise payment submission for Order <code>${escapeHtml(params.orderId)}</code> could not be verified.${reason ? ` Reason: ${escapeHtml(reason)}` : ""}</p><p>Please resubmit from <a href="${escapeHtml(appUrl)}/subscription">${escapeHtml(appUrl)}/subscription</a> or contact support@zahidp.com.</p>`,
        text: `Your Wise payment submission for Order ${params.orderId} could not be verified.${reason ? ` Reason: ${reason}` : ""} Please resubmit at ${appUrl}/subscription or contact support@zahidp.com.`,
      });
    }
  } catch (err) {
    console.error("[payments/admin-review] Notification email failed (non-fatal):", err);
  }
}

async function handleAdminReview(request: Request): Promise<Response> {
  const auth = await authenticateBearerUser(request);
  if (!auth.ok) return auth.response;

  const admin = await isAdminUser(auth.userId);
  if (!admin) {
    return jsonResponse({ ok: false, error: "Forbidden: Admin access required" }, 403);
  }

  let body: { paymentId?: string; action?: string; rejectionReason?: string } = {};
  try {
    body = (await request.json()) as {
      paymentId?: string;
      action?: string;
      rejectionReason?: string;
    };
  } catch {
    return jsonResponse({ ok: false, error: "Invalid JSON body" }, 400);
  }

  const paymentId = body.paymentId?.trim();
  const action = body.action;
  if (!paymentId || (action !== "approve" && action !== "reject")) {
    return jsonResponse({ ok: false, error: "paymentId and valid action are required" }, 400);
  }

  const { data: payment, error: loadErr } = await supabaseAdmin
    .from("payments" as any)
    .select("*")
    .eq("id", paymentId)
    .maybeSingle();

  if (loadErr || !payment) {
    return jsonResponse({ ok: false, error: "Payment not found" }, 404);
  }

  const payRow = payment as any;
  if (payRow.status === "completed" || payRow.status === "rejected") {
    return jsonResponse({ ok: false, error: `Payment already ${payRow.status}` }, 400);
  }

  const nowIso = new Date().toISOString();
  const patch =
    action === "approve"
      ? {
          status: "completed",
          verified_at: nowIso,
          rejection_reason: null,
        }
      : {
          status: "rejected",
          verified_at: nowIso,
          rejection_reason: body.rejectionReason?.trim() || null,
        };

  const { data: updated, error: updateErr } = await supabaseAdmin
    .from("payments" as any)
    .update(patch as any)
    .eq("id", payRow.id)
    .select("*")
    .single();

  if (updateErr) {
    return jsonResponse({ ok: false, error: updateErr.message }, 500);
  }

  if (action === "approve") {
    await fulfillProOrder(payRow.user_id, 365);
  }

  await notifyClientPaymentResult({
    userId: payRow.user_id,
    orderId: payRow.order_id,
    action,
    amount: Number(payRow.expected_amount),
    currency: payRow.currency,
    rejectionReason: body.rejectionReason,
  });

  return jsonResponse({ ok: true, payment: updated });
}

export const Route = createFileRoute("/api/payments/admin-review")({
  server: {
    handlers: {
      POST: ({ request }) => handleAdminReview(request),
    },
  },
});
