/**
 * Dry-run-by-default script to prepare (and later send, only with --confirm-send)
 * the 2027 paid subscription notice email to exported users via Resend.
 *
 * Usage:
 *   node scripts/send-2027-notice.mjs                  # Dry run (default, sends NOTHING)
 *   node scripts/send-2027-notice.mjs --test-to=you@domain.com --confirm-send
 *   node scripts/send-2027-notice.mjs --confirm-send   # Live batch send (requires RESEND_API_KEY & EMAIL_FROM)
 */
import fs from "node:fs";
import path from "node:path";

const NEW_DOMAIN = "https://mytapcard.space";
const OLD_DOMAIN_EXPIRY = "January 21, 2027";
const SUBSCRIPTION_YEAR = "2027";
const ANNUAL_PRICE_LABEL = "500 BDT / year";
const BATCH_SIZE = 50; // Resend /emails/batch supports up to 100; 50 is conservative & safe
const BATCH_DELAY_MS = 1000; // 1s pause between batches to stay well below rate limits

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIdx = line.indexOf("=");
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function build2027NoticeEmail({ fullName, appUrl }) {
  const baseUrl = appUrl.replace(/\/+$/, "");
  const subscriptionUrl = `${baseUrl}/subscription`;
  const greetingName = fullName?.trim() || "there";
  const safeName = escapeHtml(greetingName);
  const safeSubUrl = escapeHtml(subscriptionUrl);
  const safeBaseUrl = escapeHtml(baseUrl);

  const subject = `Important update: MyTapCard is moving to mytapcard.space & 2027 Pro plans`;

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
                <span style="display:inline-block;font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#c7d2fe;margin-bottom:8px;">MyTapCard Update</span>
                <h1 style="margin:0;font-size:22px;line-height:1.3;font-weight:700;color:#ffffff;">New Domain &amp; 2027 Pro Plan Update</h1>
              </td>
            </tr>
            <tr>
              <td style="padding:32px;">
                <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#374151;">Hi ${safeName},</p>
                <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#374151;">
                  Thank you for being a part of MyTapCard. We are sharing two important updates ahead of ${SUBSCRIPTION_YEAR}:
                </p>
                <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#374151;">
                  <strong>1. New Domain:</strong> Our current domain (<code>mytapcard.online</code>) expires on <strong>${OLD_DOMAIN_EXPIRY}</strong>. We are migrating to <a href="${safeBaseUrl}" style="color:#4f46e5;text-decoration:underline;">${safeBaseUrl}</a>. Please update any saved bookmarks or QR/NFC links to use <strong>mytapcard.space</strong>.
                </p>
                <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#374151;">
                  <strong>2. ${SUBSCRIPTION_YEAR} Pro Subscription:</strong> Your Free account, profile, and links will remain free. Starting in ${SUBSCRIPTION_YEAR}, Pro features (custom short usernames, white-label branding removal, verified badge, and full Business Card Studio exports) will require an active yearly Pro subscription (<strong>${escapeHtml(ANNUAL_PRICE_LABEL)}</strong>).
                </p>

                <div style="background-color:#f9fafb;border:1px solid #e5e7eb;border-radius:12px;padding:18px 20px;margin:24px 0;">
                  <p style="margin:0 0 10px;font-size:13px;font-weight:700;text-transform:uppercase;letter-spacing:0.04em;color:#4f46e5;">What stays the same</p>
                  <ul style="margin:0;padding-left:18px;font-size:14px;line-height:1.7;color:#374151;">
                    <li>Your existing profile, links, and Free features stay active with no disruption.</li>
                    <li>You can activate or extend your yearly Pro plan anytime from your Subscription page.</li>
                    <li>Access your account at <a href="${safeBaseUrl}" style="color:#4f46e5;text-decoration:underline;">${safeBaseUrl}</a>.</li>
                  </ul>
                </div>

                <table role="presentation" cellspacing="0" cellpadding="0" style="margin:28px 0;">
                  <tr>
                    <td align="center" style="border-radius:10px;background-color:#4f46e5;">
                      <a href="${safeSubUrl}" target="_blank" style="display:inline-block;padding:14px 28px;font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:10px;">View Subscription Plan</a>
                    </td>
                  </tr>
                </table>

                <p style="margin:0;font-size:13px;line-height:1.6;color:#6b7280;">
                  Questions? Simply reply to this email and we will be happy to help.
                </p>
              </td>
            </tr>
            <tr>
              <td style="padding:20px 32px;background-color:#f9fafb;border-top:1px solid #e5e7eb;font-size:12px;line-height:1.5;color:#9ca3af;">
                You received this service notice because you have a registered MyTapCard account.
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  const text = [
    `Hi ${greetingName},`,
    "",
    `Thank you for being a part of MyTapCard. We are sharing two important updates ahead of ${SUBSCRIPTION_YEAR}:`,
    "",
    `1. New Domain: mytapcard.online expires on ${OLD_DOMAIN_EXPIRY}. We are migrating to ${baseUrl}. Please update any saved bookmarks or QR/NFC links to use mytapcard.space.`,
    `2. ${SUBSCRIPTION_YEAR} Pro Subscription: Your Free account, profile, and links remain free. Starting in ${SUBSCRIPTION_YEAR}, Pro features will require an active yearly Pro subscription (${ANNUAL_PRICE_LABEL}).`,
    "",
    `View Subscription Plan: ${subscriptionUrl}`,
  ].join("\n");

  return { subject, html, text };
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main() {
  const rootDir = process.cwd();
  loadEnvFile(path.join(rootDir, ".env.local"));
  loadEnvFile(path.join(rootDir, ".env"));

  const args = process.argv.slice(2);
  const confirmSend = args.includes("--confirm-send");
  const testToArg = args.find((a) => a.startsWith("--test-to="));
  const testTo = testToArg ? testToArg.slice("--test-to=".length).trim() : null;

  const exportDir = path.join(rootDir, "exports");
  const usersPath = path.join(exportDir, "users.json");
  const sentLogPath = path.join(exportDir, "2027-notice-sent-log.json");

  if (!fs.existsSync(usersPath)) {
    console.error("Missing exports/users.json. Run `node scripts/export-users.mjs` first.");
    process.exit(1);
  }

  const rawUsers = JSON.parse(fs.readFileSync(usersPath, "utf8"));
  const recipients = testTo
    ? [{ id: "test", email: testTo, full_name: "Test User" }]
    : rawUsers.filter((u) => typeof u.email === "string" && u.email.includes("@"));

  const alreadySent = fs.existsSync(sentLogPath)
    ? new Set(JSON.parse(fs.readFileSync(sentLogPath, "utf8")).sentEmails ?? [])
    : new Set();

  const pendingRecipients = recipients.filter((u) => !alreadySent.has(u.email));
  const sampleEmail = build2027NoticeEmail({
    fullName: pendingRecipients[0]?.full_name || "Alex",
    appUrl: NEW_DOMAIN,
  });

  fs.mkdirSync(exportDir, { recursive: true });
  fs.writeFileSync(path.join(exportDir, "2027-notice-preview.html"), sampleEmail.html, "utf8");

  if (!confirmSend) {
    const dryRunSummary = {
      mode: "DRY_RUN (no emails sent)",
      totalExportedUsers: rawUsers.length,
      validEmailRecipients: recipients.length,
      alreadySentSkipped: alreadySent.size,
      pendingToSend: pendingRecipients.length,
      batchSize: BATCH_SIZE,
      estimatedBatches: Math.ceil(pendingRecipients.length / BATCH_SIZE),
      subject: sampleEmail.subject,
      from: process.env.EMAIL_FROM || "(unset — configure EMAIL_FROM before live send)",
      resendApiKeyConfigured: Boolean(process.env.RESEND_API_KEY?.trim()),
      previewHtmlFile: "exports/2027-notice-preview.html",
    };

    fs.writeFileSync(
      path.join(exportDir, "2027-notice-dry-run.json"),
      JSON.stringify(dryRunSummary, null, 2),
      "utf8",
    );

    console.log("DRY RUN COMPLETE — NO EMAILS WERE SENT.");
    console.log(JSON.stringify(dryRunSummary, null, 2));
    return;
  }

  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.EMAIL_FROM?.trim();
  if (!apiKey || !from) {
    console.error("Cannot send: RESEND_API_KEY and EMAIL_FROM must be set in environment.");
    process.exit(1);
  }

  console.log(`Sending ${pendingRecipients.length} emails in batches of ${BATCH_SIZE}...`);
  const sentEmails = [...alreadySent];
  const failures = [];

  for (let i = 0; i < pendingRecipients.length; i += BATCH_SIZE) {
    const chunk = pendingRecipients.slice(i, i + BATCH_SIZE);
    const payload = chunk.map((u) => {
      const built = build2027NoticeEmail({ fullName: u.full_name, appUrl: NEW_DOMAIN });
      return {
        from,
        to: [u.email],
        subject: built.subject,
        html: built.html,
        text: built.text,
      };
    });

    const response = await fetch("https://api.resend.com/emails/batch", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const body = await response.text().catch(() => "");
      console.error(`Batch ${i / BATCH_SIZE + 1} failed (${response.status}): ${body}`);
      for (const u of chunk) failures.push({ email: u.email, error: body || response.statusText });
    } else {
      for (const u of chunk) sentEmails.push(u.email);
      fs.writeFileSync(sentLogPath, JSON.stringify({ sentEmails, failures }, null, 2), "utf8");
      console.log(`Batch ${i / BATCH_SIZE + 1}: sent ${chunk.length} emails`);
    }

    if (i + BATCH_SIZE < pendingRecipients.length) {
      await sleep(BATCH_DELAY_MS);
    }
  }

  fs.writeFileSync(sentLogPath, JSON.stringify({ sentEmails, failures }, null, 2), "utf8");
  console.log(`Done. Sent: ${sentEmails.length - alreadySent.size}, Failed: ${failures.length}`);
}

main().catch((err) => {
  console.error("Unexpected error:", err);
  process.exit(1);
});
