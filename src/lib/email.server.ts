// Server-only Resend email client and branded HTML email builders.

export interface SendEmailInput {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export interface SendEmailResult {
  id: string;
}

/** Escape user-supplied strings before interpolating into HTML email templates. */
export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function parseSender(rawFrom: string): { name?: string; email: string } {
  const match = rawFrom.match(/^(?:"?([^"]*)"?\s*)?<([^>]+)>$/);
  if (match) {
    const name = match[1]?.trim();
    const email = match[2].trim();
    return name ? { name, email } : { email };
  }
  return { email: rawFrom.trim() };
}

async function sendViaResend(
  apiKey: string,
  from: string,
  input: SendEmailInput,
): Promise<SendEmailResult> {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [input.to],
      subject: input.subject,
      html: input.html,
      text: input.text,
    }),
  });

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new Error(`Resend API error (${response.status}): ${body || response.statusText}`);
  }

  const data = (await response.json()) as { id?: string };
  return { id: data.id ?? "unknown" };
}

async function sendViaBrevo(
  apiKey: string,
  from: string,
  input: SendEmailInput,
): Promise<SendEmailResult> {
  const sender = parseSender(from);
  const response = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: {
      "api-key": apiKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      sender: { name: sender.name || "MyTapCard", email: sender.email },
      to: [{ email: input.to }],
      subject: input.subject,
      htmlContent: input.html,
      textContent: input.text,
    }),
  });

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new Error(`Brevo API error (${response.status}): ${body || response.statusText}`);
  }

  const data = (await response.json()) as { messageId?: string };
  return { id: data.messageId ?? "brevo-ok" };
}

/** Send a transactional email via Resend with automatic Brevo failover. */
export async function sendEmail(input: SendEmailInput): Promise<SendEmailResult> {
  const resendKey = process.env.RESEND_API_KEY?.replace(/^\uFEFF/, "").trim();
  const brevoKey = process.env.BREVO_API_KEY?.replace(/^\uFEFF/, "").trim();
  const from = process.env.EMAIL_FROM?.trim() || "MyTapCard <noreply@mytapcard.space>";

  if (!resendKey && !brevoKey) {
    throw new Error("Missing email provider API key: configure RESEND_API_KEY or BREVO_API_KEY");
  }

  if (resendKey) {
    try {
      return await sendViaResend(resendKey, from, input);
    } catch (resendErr) {
      if (!brevoKey) throw resendErr;
      console.warn("[email] Resend failed, falling back to Brevo:", resendErr);
      return await sendViaBrevo(brevoKey, "MyTapCard <noreply@mytapcard.space>", input);
    }
  }

  return await sendViaBrevo(brevoKey!, "MyTapCard <noreply@mytapcard.space>", input);
}

export interface ProEndingEmailParams {
  displayName: string | null;
  username: string | null;
  /** The free trial, rather than Pro that was paid for or given */
  trial: boolean;
  daysRemaining: number;
  proUntilIso: string;
  brandingHidden: boolean;
  appUrl: string;
}

/** Build the subject, HTML, and plain-text body of the "your Pro ends soon" email. */
export function buildProEndingEmail(params: ProEndingEmailParams): {
  subject: string;
  html: string;
  text: string;
} {
  const baseUrl = params.appUrl.replace(/\/+$/, "");
  const upgradeUrl = `${baseUrl}/subscription`;
  const profileUrl = params.username
    ? `${baseUrl}/${encodeURIComponent(params.username)}`
    : baseUrl;

  const name = params.displayName?.trim() || params.username?.trim() || "there";
  const safeName = escapeHtml(name);
  const safeUpgradeUrl = escapeHtml(upgradeUrl);
  const safeProfileUrl = escapeHtml(profileUrl);

  const dayLabel = params.daysRemaining === 1 ? "1 day" : `${params.daysRemaining} days`;
  const formattedEndDate = new Date(params.proUntilIso).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "Asia/Dhaka",
  });

  const plan = params.trial ? "Pro trial" : "Pro";
  const button = params.trial ? "Keep Pro" : "Extend Pro";
  const shortUsername =
    params.username && params.username.length < 5
      ? `Your short username "${params.username}": it gets longer, so your card link changes`
      : null;
  const losses = [
    shortUsername,
    params.brandingHidden ? "Your card without the MyTapCard name on it" : null,
    "The verified badge next to your name",
    "New link schedules, email signatures, and the QR and NFC visit report",
  ].filter((item): item is string => !!item);

  const subject = `Your MyTapCard ${plan} ends in ${dayLabel}`;

  const html = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(subject)}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#f4f4f7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#111827;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f4f4f7;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e5e7eb;">
            <tr>
              <td style="background:linear-gradient(135deg,#111827 0%,#312e81 100%);padding:28px 32px;text-align:left;">
                <span style="display:inline-block;font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#c7d2fe;margin-bottom:8px;">MyTapCard Pro</span>
                <h1 style="margin:0;font-size:22px;line-height:1.3;font-weight:700;color:#ffffff;">Your ${plan} ends in ${escapeHtml(dayLabel)}</h1>
              </td>
            </tr>
            <tr>
              <td style="padding:32px;">
                <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#374151;">Hi ${safeName},</p>
                <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#374151;">
                  Your MyTapCard ${plan} ends on <strong>${escapeHtml(formattedEndDate)}</strong>.
                  Your card and links stay online, but some things turn off.
                </p>

                <div style="background-color:#f9fafb;border:1px solid #e5e7eb;border-radius:12px;padding:18px 20px;margin:24px 0;">
                  <p style="margin:0 0 10px;font-size:13px;font-weight:700;text-transform:uppercase;letter-spacing:0.04em;color:#4f46e5;">What you would lose</p>
                  <ul style="margin:0;padding-left:18px;font-size:14px;line-height:1.7;color:#374151;">
                    ${losses.map((item) => `<li>${escapeHtml(item)}</li>`).join("\n                    ")}
                  </ul>
                </div>

                <table role="presentation" cellspacing="0" cellpadding="0" style="margin:28px 0;">
                  <tr>
                    <td align="center" style="border-radius:10px;background-color:#4f46e5;">
                      <a href="${safeUpgradeUrl}" target="_blank" style="display:inline-block;padding:14px 28px;font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:10px;">${button}</a>
                    </td>
                  </tr>
                </table>

                <p style="margin:0 0 8px;font-size:13px;line-height:1.6;color:#6b7280;">
                  Manage your subscription anytime at <a href="${safeUpgradeUrl}" style="color:#4f46e5;text-decoration:underline;">${safeUpgradeUrl}</a>.
                </p>
                <p style="margin:0;font-size:13px;line-height:1.6;color:#6b7280;">
                  Your public card: <a href="${safeProfileUrl}" style="color:#4f46e5;text-decoration:underline;">${safeProfileUrl}</a>
                </p>
              </td>
            </tr>
            <tr>
              <td style="padding:20px 32px;background-color:#f9fafb;border-top:1px solid #e5e7eb;font-size:12px;line-height:1.5;color:#9ca3af;">
                You received this email because your MyTapCard ${plan} is ending soon.
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  const text = [
    `Hi ${name},`,
    "",
    `Your MyTapCard ${plan} ends in ${dayLabel} (on ${formattedEndDate}).`,
    "Your card and links stay online, but some things turn off.",
    "",
    "What you would lose:",
    ...losses.map((item) => `- ${item}`),
    "",
    `${button}: ${upgradeUrl}`,
    `Your card: ${profileUrl}`,
  ].join("\n");

  return { subject, html, text };
}
