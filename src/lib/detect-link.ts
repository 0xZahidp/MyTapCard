export interface DetectedLink {
  type: "url" | "phone" | "email" | "social";
  platform: string | null;
  value: string;
  label: string;
  /** The country code was assumed, so the person should check the number. */
  assumedCountry?: boolean;
}

const EMAIL_PROVIDERS: Array<[RegExp, string]> = [
  [/^(gmail|googlemail)\.com$/, "gmail"],
  [/^(outlook|hotmail|live|msn)\./, "outlook"],
  [/^(yahoo\.|ymail\.com$)/, "yahoo"],
  [/^(proton\.me|protonmail\.com|pm\.me)$/, "proton"],
  [/^(icloud|me|mac)\.com$/, "apple-mail"],
];

interface SiteRule {
  hosts: string[];
  platform: string;
  /** Matches paths that are just a profile; group 1 is the username. Other paths keep the full URL. */
  profile?: RegExp;
}

const NAME = "([\\w.-]+)";
const plain = new RegExp(`^/@?${NAME}/?$`);
const atName = new RegExp(`^/@${NAME}/?$`);
const under = (folder: string) => new RegExp(`^/${folder}/@?${NAME}/?$`);

// One-word paths on these sites that are pages, not usernames
const NOT_USERNAMES = new Set(
  "about explore groups hashtag help home i intent login marketplace p reel reels search settings share stories tv watch profile.php joinchat".split(
    " ",
  ),
);

const SITES: SiteRule[] = [
  { hosts: ["instagram.com"], platform: "instagram", profile: plain },
  { hosts: ["facebook.com", "fb.com", "fb.me"], platform: "facebook", profile: plain },
  { hosts: ["m.me"], platform: "messenger", profile: plain },
  { hosts: ["messenger.com"], platform: "messenger" },
  { hosts: ["x.com", "twitter.com"], platform: "x", profile: plain },
  { hosts: ["threads.net", "threads.com"], platform: "threads", profile: atName },
  { hosts: ["youtube.com"], platform: "youtube", profile: atName },
  { hosts: ["youtu.be"], platform: "youtube" },
  { hosts: ["tiktok.com"], platform: "tiktok", profile: atName },
  { hosts: ["snapchat.com"], platform: "snapchat", profile: under("add") },
  { hosts: ["pinterest.com"], platform: "pinterest", profile: plain },
  { hosts: ["pin.it"], platform: "pinterest" },
  { hosts: ["reddit.com"], platform: "reddit", profile: under("(?:user|u)") },
  { hosts: ["twitch.tv"], platform: "twitch", profile: plain },
  { hosts: ["open.spotify.com"], platform: "spotify", profile: under("user") },
  { hosts: ["slack.com"], platform: "slack" },
  { hosts: ["patreon.com"], platform: "patreon", profile: plain },
  { hosts: ["substack.com"], platform: "substack" },
  { hosts: ["quora.com"], platform: "quora", profile: under("profile") },
  { hosts: ["tumblr.com"], platform: "tumblr" },
  { hosts: ["mastodon.social", "mastodon.online"], platform: "mastodon" },
  { hosts: ["bsky.app"], platform: "bluesky", profile: under("profile") },
  { hosts: ["clubhouse.com"], platform: "clubhouse", profile: atName },
  { hosts: ["linkedin.com"], platform: "linkedin", profile: under("in") },
  { hosts: ["github.com"], platform: "github", profile: plain },
  { hosts: ["gitlab.com"], platform: "gitlab", profile: plain },
  { hosts: ["behance.net"], platform: "behance", profile: plain },
  { hosts: ["dribbble.com"], platform: "dribbble", profile: plain },
  { hosts: ["medium.com"], platform: "medium", profile: atName },
  { hosts: ["dev.to"], platform: "devto", profile: plain },
  { hosts: ["stackoverflow.com"], platform: "stackoverflow" },
  { hosts: ["fiverr.com"], platform: "fiverr", profile: plain },
  { hosts: ["upwork.com"], platform: "upwork" },
  { hosts: ["freelancer.com"], platform: "freelancer", profile: under("u") },
  { hosts: ["crunchbase.com"], platform: "crunchbase" },
  { hosts: ["wellfound.com"], platform: "wellfound", profile: under("u") },
  { hosts: ["app.ens.domains"], platform: "ens", profile: plain },
  { hosts: ["hey.xyz"], platform: "lens", profile: under("u") },
  { hosts: ["warpcast.com", "farcaster.xyz"], platform: "farcaster", profile: plain },
  { hosts: ["t.me", "telegram.me"], platform: "telegram", profile: plain },
  { hosts: ["discord.gg"], platform: "discord", profile: plain },
  { hosts: ["discord.com"], platform: "discord", profile: under("invite") },
  { hosts: ["line.me"], platform: "line" },
  { hosts: ["maps.app.goo.gl", "maps.google.com"], platform: "google-maps" },
  { hosts: ["calendly.com", "cal.com"], platform: "booking" },
];

/** Works out what a pasted link, phone number or email is. Returns null if it is none of them. */
export function detectLink(input: string): DetectedLink | null {
  const text = input.trim();
  if (!text) return null;

  const email = text.replace(/^mailto:/i, "").split("?")[0];
  if (/^[^\s@/:]+@[^\s@/:]+\.[a-z]{2,}$/i.test(email)) {
    const domain = email.split("@")[1].toLowerCase();
    const provider = EMAIL_PROVIDERS.find(([pattern]) => pattern.test(domain));
    return { type: "email", platform: provider?.[1] ?? "custom-email", value: email, label: "" };
  }

  return detectPhone(text) ?? detectUrl(text);
}

function detectPhone(input: string): DetectedLink | null {
  const text = input.replace(/^tel:/i, "").trim();
  // An IP address such as 192.168.10.100 is not a phone number
  if (!/^\+?[\d\s().-]+$/.test(text) || /^\d{1,3}(\.\d{1,3}){3}$/.test(text)) return null;
  const digits = text.replace(/\D/g, "");
  if (digits.length < 7 || digits.length > 15) return null;

  const found = { type: "phone" as const, platform: null, label: "" };
  if (text.startsWith("+")) return { ...found, value: `+${digits}` };
  if (digits.startsWith("00")) return { ...found, value: `+${digits.slice(2)}` };
  if (/^01\d{9}$/.test(digits)) return { ...found, value: `+880${digits.slice(1)}` };
  if (/^8801\d{9}$/.test(digits)) return { ...found, value: `+${digits}` };
  return { ...found, value: `+880${digits.replace(/^0+/, "")}`, assumedCountry: true };
}

function detectUrl(text: string): DetectedLink | null {
  if (/\s/.test(text)) return null;
  const hasScheme = /^https?:\/\//i.test(text);
  if (!hasScheme && !/^[\w-]+(\.[\w-]+)*\.[a-z]{2,}(?=[/?#:]|$)/i.test(text)) return null;

  let url: URL;
  try {
    url = new URL(hasScheme ? text : `https://${text}`);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase().replace(/^(www|m|mobile)\./, "");
  const full = hasScheme ? text : `https://${text}`;
  const social = (platform: string, value = full): DetectedLink => ({
    type: "social",
    platform,
    value,
    label: "",
  });

  if (host === "wa.me" || host === "whatsapp.com" || host.endsWith(".whatsapp.com")) {
    const number =
      url.pathname.match(/^\/\+?(\d{7,15})\/?$/)?.[1] ??
      url.searchParams.get("phone")?.replace(/\D/g, "");
    return social("whatsapp", number ? `+${number}` : full);
  }
  if (host === "signal.me") {
    const number = url.hash.match(/^#p\/\+?(\d{7,15})$/)?.[1];
    return social("signal", number ? `+${number}` : full);
  }
  if (/^google\.[a-z.]+$/.test(host) && url.pathname.startsWith("/maps")) {
    return social("google-maps");
  }
  if (host === "goo.gl" && url.pathname.startsWith("/maps")) return social("google-maps");

  const site = SITES.find((rule) => rule.hosts.some((h) => host === h || host.endsWith(`.${h}`)));
  if (site) {
    const name = site.profile && url.pathname.match(site.profile)?.[1];
    const isName = name && !NOT_USERNAMES.has(name.toLowerCase());
    return social(site.platform, isName ? name : full);
  }

  return { type: "url", platform: null, value: full, label: host };
}
