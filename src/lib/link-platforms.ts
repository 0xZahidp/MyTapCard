export const EMAIL_PLATFORMS = [
  { value: "gmail", label: "Gmail" },
  { value: "outlook", label: "Outlook" },
  { value: "yahoo", label: "Yahoo Mail" },
  { value: "proton", label: "Proton Mail" },
  { value: "apple-mail", label: "Apple Mail" },
  { value: "custom-email", label: "Custom Email" },
];

export const SOCIAL_PLATFORM_GROUPS = [
  {
    label: "Messaging",
    items: [
      { value: "whatsapp", label: "WhatsApp" },
      { value: "telegram", label: "Telegram" },
      { value: "discord", label: "Discord" },
      { value: "wechat", label: "WeChat" },
      { value: "signal", label: "Signal" },
      { value: "line", label: "LINE" },
      { value: "viber", label: "Viber" },
      { value: "messenger", label: "Messenger" },
    ],
  },
  {
    label: "Social",
    items: [
      { value: "facebook", label: "Facebook" },
      { value: "instagram", label: "Instagram" },
      { value: "x", label: "X" },
      { value: "threads", label: "Threads" },
      { value: "youtube", label: "YouTube" },
      { value: "tiktok", label: "TikTok" },
      { value: "snapchat", label: "Snapchat" },
      { value: "pinterest", label: "Pinterest" },
      { value: "reddit", label: "Reddit" },
      { value: "twitch", label: "Twitch" },
      { value: "spotify", label: "Spotify" },
      { value: "skype", label: "Skype" },
      { value: "slack", label: "Slack" },
      { value: "patreon", label: "Patreon" },
      { value: "substack", label: "Substack" },
      { value: "quora", label: "Quora" },
      { value: "tumblr", label: "Tumblr" },
      { value: "mastodon", label: "Mastodon" },
      { value: "bluesky", label: "Bluesky" },
      { value: "clubhouse", label: "Clubhouse" },
    ],
  },
  {
    label: "Professional",
    items: [
      { value: "linkedin", label: "LinkedIn" },
      { value: "github", label: "GitHub" },
      { value: "gitlab", label: "GitLab" },
      { value: "behance", label: "Behance" },
      { value: "dribbble", label: "Dribbble" },
      { value: "medium", label: "Medium" },
      { value: "devto", label: "Dev.to" },
      { value: "stackoverflow", label: "Stack Overflow" },
      { value: "fiverr", label: "Fiverr" },
      { value: "upwork", label: "Upwork" },
      { value: "freelancer", label: "Freelancer" },
      { value: "crunchbase", label: "Crunchbase" },
      { value: "wellfound", label: "AngelList / Wellfound" },
    ],
  },
  {
    label: "Web3 / Crypto",
    items: [
      { value: "ens", label: "ENS" },
      { value: "lens", label: "Lens" },
      { value: "farcaster", label: "Farcaster" },
    ],
  },
  {
    label: "Business",
    items: [
      { value: "google-maps", label: "Google Maps Location" },
      { value: "booking", label: "Booking Link" },
      { value: "store", label: "Store" },
    ],
  },
];

export interface LinkRow {
  id: string;
  group_id: string | null;
  label: string;
  type: string;
  platform: string | null;
  value: string;
  position: number;
  hidden: boolean;
  emoji: string | null;
  starts_at?: string | null;
  ends_at?: string | null;
}

const TYPE_LABELS: Record<string, string> = {
  url: "Website",
  phone: "Phone",
  email: "Email",
  sms: "SMS",
};

const PLATFORM_LABELS = new Map(
  [...EMAIL_PLATFORMS, ...SOCIAL_PLATFORM_GROUPS.flatMap((group) => group.items)].map((item) => [
    item.value,
    item.label,
  ]),
);

/** Short name and detail for a link, as shown in lists. */
export function describeLink(
  link: { type: string; platform: string | null; value: string; label?: string },
  tr: (english: string) => string,
) {
  const kind =
    (link.platform && PLATFORM_LABELS.get(link.platform)) || TYPE_LABELS[link.type] || "Link";
  return {
    title: link.label?.trim() || tr(kind),
    subtitle: link.value.trim().replace(/^https?:\/\/(www\.)?/i, ""),
  };
}
