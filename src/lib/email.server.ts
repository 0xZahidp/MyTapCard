// Server-only Resend email client and branded HTML email builders.

export interface SendEmailInput {
  to: string;
  subject: string;
  html: string;
  text: string;
  headers?: Record<string, string>;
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
      headers: input.headers,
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
      headers: input.headers,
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

export type EmailLanguage = "en" | "bn";

const LOCALES = { en: "en-US", bn: "bn-BD" };

interface EmailLayout {
  language: EmailLanguage;
  subject: string;
  /** Small line above the heading */
  label: string;
  heading: string;
  /** HTML between the heading and the button */
  body: string;
  button: { label: string; url: string };
  /** HTML under the button */
  after?: string;
  /** HTML at the bottom: why someone gets this */
  footer: string;
}

const PARAGRAPH = "margin:0 0 16px;font-size:15px;line-height:1.6;color:#374151;";
const SMALL = "margin:0 0 8px;font-size:13px;line-height:1.6;color:#6b7280;";
const link = (url: string, label = url) =>
  `<a href="${escapeHtml(url)}" style="color:#4f46e5;text-decoration:underline;">${escapeHtml(label)}</a>`;

/** The frame around every email. Everything passed in as HTML must already be escaped. */
function emailHtml(layout: EmailLayout): string {
  return `<!DOCTYPE html>
<html lang="${layout.language}">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(layout.subject)}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#f4f4f7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#111827;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f4f4f7;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e5e7eb;">
            <tr>
              <td style="background-color:#25114a;background:linear-gradient(135deg,#190d30 0%,#4c1d95 100%);padding:28px 32px;text-align:left;">
                <span style="display:inline-block;font-size:13px;font-weight:700;color:#d8ccf5;margin-bottom:8px;">${escapeHtml(layout.label)}</span>
                <h1 style="margin:0;font-size:22px;line-height:1.35;font-weight:700;color:#ffffff;">${escapeHtml(layout.heading)}</h1>
              </td>
            </tr>
            <tr>
              <td style="padding:32px;">
                ${layout.body}
                <table role="presentation" cellspacing="0" cellpadding="0" style="margin:28px 0;">
                  <tr>
                    <td align="center" style="border-radius:10px;background-color:#6d28d9;">
                      <a href="${escapeHtml(layout.button.url)}" target="_blank" style="display:inline-block;padding:14px 28px;font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:10px;">${escapeHtml(layout.button.label)}</a>
                    </td>
                  </tr>
                </table>
                ${layout.after ?? ""}
              </td>
            </tr>
            <tr>
              <td style="padding:20px 32px;background-color:#f9fafb;border-top:1px solid #e5e7eb;font-size:12px;line-height:1.5;color:#6b7280;">
                ${layout.footer}
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

const PRO_TEXT = {
  en: {
    plan: (trial: boolean) => (trial ? "Pro trial" : "Pro"),
    days: (days: number) => (days === 1 ? "1 day" : `${days} days`),
    subject: (plan: string, days: string) => `Your MyTapCard ${plan} ends in ${days}`,
    heading: (plan: string, days: string) => `Your ${plan} ends in ${days}`,
    hi: (name: string) => (name ? `Hi ${name},` : "Hi,"),
    ends: (plan: string, date: string) => `Your MyTapCard ${plan} ends on ${date}.`,
    online: "Your card and links stay online, but some things turn off.",
    lose: "What you would lose",
    shortUsername: (username: string) =>
      `Your short username "${username}": it gets longer, so your card link changes`,
    branding: "Your card without the MyTapCard name on it",
    cards: "Your extra cards: they are hidden until you have Pro again",
    badge: "The verified badge next to your name",
    tools: "New link schedules, email signatures, and the QR and NFC visit report",
    button: (trial: boolean) => (trial ? "Keep Pro" : "Extend Pro"),
    yourCard: "Your card:",
    why: (plan: string) => `You received this email because your MyTapCard ${plan} is ending soon.`,
  },
  bn: {
    plan: (trial: boolean) => (trial ? "Pro ট্রায়াল" : "Pro"),
    days: (days: number) => `${days.toLocaleString("bn-BD")} দিন`,
    subject: (plan: string, days: string) => `আপনার MyTapCard ${plan} শেষ হতে আর ${days} বাকি`,
    heading: (plan: string, days: string) => `আপনার ${plan} শেষ হতে আর ${days} বাকি`,
    hi: (name: string) => (name ? `প্রিয় ${name},` : "প্রিয় গ্রাহক,"),
    ends: (plan: string, date: string) => `আপনার MyTapCard ${plan} শেষ হবে ${date} তারিখে।`,
    online: "আপনার কার্ড ও লিংক চালু থাকবে, তবে কিছু সুবিধা বন্ধ হয়ে যাবে।",
    lose: "যা যা আর থাকবে না",
    shortUsername: (username: string) =>
      `আপনার ছোট ইউজারনেম "${username}": এটি লম্বা হয়ে যাবে, তাই কার্ডের লিংক বদলে যাবে`,
    branding: "MyTapCard-এর নাম ছাড়া আপনার কার্ড",
    cards: "আপনার বাড়তি কার্ড: আবার Pro না নেওয়া পর্যন্ত লুকানো থাকবে",
    badge: "আপনার নামের পাশের যাচাইকৃত ব্যাজ",
    tools: "নতুন লিংক শিডিউল, ইমেইল সিগনেচার এবং QR ও NFC ভিজিটের রিপোর্ট",
    button: (trial: boolean) => (trial ? "Pro চালু রাখুন" : "Pro-র মেয়াদ বাড়ান"),
    yourCard: "আপনার কার্ড:",
    why: (plan: string) =>
      `আপনার MyTapCard ${plan} শিগগিরই শেষ হচ্ছে, তাই এই ইমেইলটি পাঠানো হয়েছে।`,
  },
};

export interface ProEndingEmailParams {
  language: EmailLanguage;
  displayName: string | null;
  username: string | null;
  /** The free trial, rather than Pro that was paid for or given */
  trial: boolean;
  daysRemaining: number;
  proUntilIso: string;
  brandingHidden: boolean;
  hasExtraCards: boolean;
  appUrl: string;
}

type BuiltEmail = Omit<SendEmailInput, "to">;

/** Build the subject, HTML, and plain-text body of the "your Pro ends soon" email. */
export function buildProEndingEmail(params: ProEndingEmailParams): BuiltEmail {
  const t = PRO_TEXT[params.language];
  const upgradeUrl = `${params.appUrl}/subscription`;
  const cardUrl = params.username
    ? `${params.appUrl}/${encodeURIComponent(params.username)}`
    : params.appUrl;
  const hi = t.hi(params.displayName?.trim() || params.username?.trim() || "");
  const plan = t.plan(params.trial);
  const days = t.days(params.daysRemaining);
  const button = t.button(params.trial);
  const ends = t.ends(
    plan,
    new Date(params.proUntilIso).toLocaleDateString(LOCALES[params.language], {
      month: "long",
      day: "numeric",
      year: "numeric",
      timeZone: "Asia/Dhaka",
    }),
  );
  const losses = [
    params.username && params.username.length < 5 ? t.shortUsername(params.username) : null,
    params.hasExtraCards ? t.cards : null,
    params.brandingHidden ? t.branding : null,
    t.badge,
    t.tools,
  ].filter((item): item is string => !!item);

  const subject = t.subject(plan, days);
  const html = emailHtml({
    language: params.language,
    subject,
    label: "MyTapCard Pro",
    heading: t.heading(plan, days),
    body: `<p style="${PARAGRAPH}">${escapeHtml(hi)}</p>
                <p style="${PARAGRAPH}"><strong>${escapeHtml(ends)}</strong> ${escapeHtml(t.online)}</p>
                <div style="background-color:#f9fafb;border:1px solid #e5e7eb;border-radius:12px;padding:18px 20px;margin:24px 0;">
                  <p style="margin:0 0 10px;font-size:14px;font-weight:700;color:#6d28d9;">${escapeHtml(t.lose)}</p>
                  <ul style="margin:0;padding-left:18px;font-size:14px;line-height:1.7;color:#374151;">
                    ${losses.map((item) => `<li>${escapeHtml(item)}</li>`).join("\n                    ")}
                  </ul>
                </div>`,
    button: { label: button, url: upgradeUrl },
    after: `<p style="${SMALL}">${escapeHtml(t.yourCard)} ${link(cardUrl)}</p>`,
    footer: escapeHtml(t.why(plan)),
  });

  const text = [
    hi,
    "",
    ends,
    t.online,
    "",
    `${t.lose}:`,
    ...losses.map((item) => `- ${item}`),
    "",
    `${button}: ${upgradeUrl}`,
    `${t.yourCard} ${cardUrl}`,
  ].join("\n");

  return { subject, html, text };
}

const WEEKLY_TEXT = {
  en: {
    subject: (views: string, many: boolean) =>
      `Your card was viewed ${views} ${many ? "times" : "time"} last week`,
    subjectOther: "Your card had visitors last week",
    label: "Your week on MyTapCard",
    hi: (name: string) => (name ? `Hi ${name},` : "Hi,"),
    week: (from: string, to: string) => `This is what happened from ${from} to ${to}.`,
    views: "Views",
    taps: "Link taps",
    saves: "Contacts saved",
    more: (count: string) => `${count} more views than the week before`,
    fewer: (count: string) => `${count} fewer views than the week before`,
    same: "As many views as the week before",
    button: "See your dashboard",
    tip: "Tip: put your card link in your WhatsApp and Facebook bio. People look there first.",
    why: "You get this email once a week when your card had visitors.",
    stop: "Stop this email",
  },
  bn: {
    subject: (views: string) => `গত সপ্তাহে আপনার কার্ড ${views} বার দেখা হয়েছে`,
    subjectOther: "গত সপ্তাহে আপনার কার্ডে ভিজিটর এসেছে",
    label: "MyTapCard-এ আপনার সপ্তাহ",
    hi: (name: string) => (name ? `প্রিয় ${name},` : "প্রিয় গ্রাহক,"),
    week: (from: string, to: string) => `${from} থেকে ${to} পর্যন্ত যা যা হয়েছে:`,
    views: "ভিউ",
    taps: "লিংকে ট্যাপ",
    saves: "কন্টাক্ট সেভ",
    more: (count: string) => `আগের সপ্তাহের চেয়ে ${count}টি ভিউ বেশি`,
    fewer: (count: string) => `আগের সপ্তাহের চেয়ে ${count}টি ভিউ কম`,
    same: "আগের সপ্তাহের সমান ভিউ",
    button: "ড্যাশবোর্ড দেখুন",
    tip: "টিপস: আপনার WhatsApp ও Facebook বায়োতে কার্ডের লিংক দিন। মানুষ আগে সেখানেই দেখে।",
    why: "কার্ডে ভিজিটর এলে সপ্তাহে একবার এই ইমেইল পাঠানো হয়।",
    stop: "এই ইমেইল বন্ধ করুন",
  },
};

export interface WeeklyCard {
  main: boolean;
  name: string;
  username: string | null;
  views: number;
  taps: number;
  saves: number;
  viewsBefore: number;
}

/** Build the email about last week's visitors, with one block for each card. */
export function buildWeeklyEmail(params: {
  language: EmailLanguage;
  cards: WeeklyCard[];
  weekEndIso: string;
  appUrl: string;
  offUrl: string;
}): BuiltEmail {
  const t = WEEKLY_TEXT[params.language];
  const locale = LOCALES[params.language];
  const num = (value: number) => value.toLocaleString(locale);
  const day = (time: number) =>
    new Date(time).toLocaleDateString(locale, {
      month: "long",
      day: "numeric",
      timeZone: "Asia/Dhaka",
    });
  const end = new Date(params.weekEndIso).getTime();
  const week = t.week(day(end - 7 * 86_400_000), day(end - 1));
  const hi = t.hi(params.cards[0].name);
  const views = params.cards.reduce((sum, card) => sum + card.views, 0);
  const subject = views > 0 ? t.subject(num(views), views !== 1) : t.subjectOther;

  const change = (card: WeeklyCard) => {
    const difference = card.views - card.viewsBefore;
    if (difference === 0) return t.same;
    return difference > 0 ? t.more(num(difference)) : t.fewer(num(-difference));
  };
  const numbers = (card: WeeklyCard) =>
    [
      [t.views, card.views],
      [t.taps, card.taps],
      [t.saves, card.saves],
    ] as const;
  const showNames = params.cards.length > 1;

  const html = emailHtml({
    language: params.language,
    subject,
    label: t.label,
    heading: subject,
    body: `<p style="${PARAGRAPH}">${escapeHtml(hi)}</p>
                <p style="${PARAGRAPH}">${escapeHtml(week)}</p>
                ${params.cards
                  .map(
                    (
                      card,
                    ) => `<div style="background-color:#f9fafb;border:1px solid #e5e7eb;border-radius:12px;padding:18px 20px;margin:16px 0;">
                  ${showNames ? `<p style="margin:0 0 12px;font-size:14px;font-weight:700;color:#6d28d9;">${escapeHtml(card.username ? `${card.name} (/${card.username})` : card.name)}</p>` : ""}
                  <table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr>
                    ${numbers(card)
                      .map(
                        ([label, value]) =>
                          `<td width="33%" valign="top"><div style="font-size:26px;font-weight:700;color:#190d30;">${num(value)}</div><div style="font-size:13px;color:#6b7280;">${escapeHtml(label)}</div></td>`,
                      )
                      .join("")}
                  </tr></table>
                  <p style="margin:12px 0 0;font-size:13px;color:#374151;">${escapeHtml(change(card))}</p>
                </div>`,
                  )
                  .join("\n                ")}`,
    button: { label: t.button, url: `${params.appUrl}/dashboard` },
    after: `<p style="${SMALL}">${escapeHtml(t.tip)}</p>`,
    footer: `${escapeHtml(t.why)} ${link(params.offUrl, t.stop)}`,
  });

  const text = [
    hi,
    "",
    week,
    ...params.cards.flatMap((card) => [
      "",
      ...(showNames ? [card.name] : []),
      ...numbers(card).map(([label, value]) => `${label}: ${num(value)}`),
      change(card),
    ]),
    "",
    `${t.button}: ${params.appUrl}/dashboard`,
    "",
    t.why,
    `${t.stop}: ${params.offUrl}`,
  ].join("\n");

  return {
    subject,
    html,
    text,
    // Gives Gmail and others their own "Unsubscribe" button
    headers: {
      "List-Unsubscribe": `<${params.offUrl}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
  };
}
