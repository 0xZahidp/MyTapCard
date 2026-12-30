export interface SignatureData {
  name: string;
  title: string;
  company: string;
  phone: string;
  email: string;
  cardUrl: string;
  photoUrl: string | null;
  color: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const FONT = "font-family:Arial,Helvetica,sans-serif;";

/** Email apps ignore stylesheets, so this uses a plain table with inline styles. */
export function buildSignatureHtml(data: SignatureData): string {
  const color = /^#[0-9a-f]{6}$/i.test(data.color) ? data.color : "#6D28D9";
  const role = [data.title, data.company].map((part) => part.trim()).filter(Boolean);
  const phone = data.phone.trim();
  const email = data.email.trim();
  const contact: string[] = [];
  if (phone) {
    contact.push(
      `<a href="tel:${escapeHtml(phone.replace(/[^\d+]/g, ""))}" style="color:#5a4e75;text-decoration:none;">${escapeHtml(phone)}</a>`,
    );
  }
  if (email) {
    contact.push(
      `<a href="mailto:${escapeHtml(email)}" style="color:#5a4e75;text-decoration:none;">${escapeHtml(email)}</a>`,
    );
  }
  const photo =
    data.photoUrl && /^https:\/\//i.test(data.photoUrl)
      ? `<td style="padding:0 16px 0 0;vertical-align:top;"><img src="${escapeHtml(data.photoUrl)}" width="72" height="72" alt="" style="display:block;width:72px;height:72px;border-radius:50%;object-fit:cover;"></td>`
      : "";

  return [
    `<table cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;${FONT}"><tr>`,
    photo,
    `<td style="padding:0 0 0 16px;border-left:3px solid ${color};vertical-align:top;${FONT}">`,
    `<div style="font-size:16px;line-height:22px;font-weight:bold;color:#190d30;">${escapeHtml(data.name.trim())}</div>`,
    role.length
      ? `<div style="font-size:13px;line-height:20px;color:#5a4e75;">${role.map(escapeHtml).join(" &middot; ")}</div>`
      : "",
    contact.length
      ? `<div style="font-size:13px;line-height:20px;color:#5a4e75;">${contact.join(" &nbsp;|&nbsp; ")}</div>`
      : "",
    `<div style="padding-top:6px;font-size:13px;line-height:20px;"><a href="${escapeHtml(data.cardUrl)}" style="color:${color};font-weight:bold;text-decoration:none;">View my digital card</a></div>`,
    `</td></tr></table>`,
  ].join("");
}

export function buildSignatureText(data: SignatureData): string {
  return [
    data.name.trim(),
    [data.title.trim(), data.company.trim()].filter(Boolean).join(" · "),
    [data.phone.trim(), data.email.trim()].filter(Boolean).join(" | "),
    data.cardUrl,
  ]
    .filter(Boolean)
    .join("\n");
}
