import { createFileRoute, notFound, redirect, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { FormattedBio } from "@/components/formatted-bio";
import {
  User as UserIcon,
  ChevronRight,
  Copy,
  Wallet,
  Link2,
  Mail,
  Phone,
  MessageSquare,
  Globe,
  Send,
  Sparkles,
  Quote,
  Megaphone,
  StickyNote,
  BadgeCheck,
} from "lucide-react";
import { toast } from "sonner";
import { TiltCard } from "@/components/cards/tilt-card";
import { SaveContactActions } from "@/components/cards/save-contact-button";
import { LanguageSwitch } from "@/components/language-switch";
import { useText } from "@/hooks/use-language";
import type { VCardContact } from "@/lib/vcard";
import { CONTACT_SAVE, PROFILE_VIEW } from "@/lib/analytics";
import {
  accentColors,
  bannerAccent,
  cardThemeClass,
  initials,
  softAccent,
  solidAccent,
} from "@/lib/card-accent";
import { PaymentIcon } from "@/components/payments/payment-icon";
import { useDesignPreview } from "@/lib/design-preview";
import { DEFAULT_CARD_FONT, fontCss, fontLinks } from "@/lib/fonts";
import { isLinkLive } from "@/lib/link-schedule";
import { isMissingColumn } from "@/lib/missing-column";
import { bankRows, isBankType, PAYMENT_LABELS, wiseLink } from "@/lib/payment-methods";
import { shareImagePath } from "@/lib/share-image";
import { TEXT } from "@/lib/text";
import { readSource, withoutSource } from "@/lib/visit-source";

export const Route = createFileRoute("/$username")({
  // Printed cards say /@name. Usernames can't contain "@", so this is always the same card.
  beforeLoad: ({ params, location }) => {
    if (params.username.startsWith("@")) {
      throw redirect({
        to: "/$username",
        params: { username: params.username.slice(1) },
        search: location.search,
        statusCode: 301,
        replace: true,
      });
    }
  },
  loader: async ({ params }) => {
    const { data: profile } = await supabase
      .from("profiles")
      .select("*")
      .eq("username", params.username)
      .eq("public_enabled", true)
      .maybeSingle();
    if (!profile) throw notFound();
    const [{ data: groups }, { data: links }, { data: cards }, { data: financial }] =
      await Promise.all([
        supabase
          .from("link_groups")
          .select("*")
          .eq("user_id", profile.id)
          .eq("hidden", false)
          .order("position"),
        supabase
          .from("links")
          .select("*")
          .eq("user_id", profile.id)
          .eq("hidden", false)
          .order("position"),
        supabase
          .from("link_cards" as any)
          .select("*")
          .eq("user_id", profile.id)
          .eq("hidden", false)
          .order("position"),
        profile.financial_enabled
          ? supabase
              .from("financial_methods")
              .select("*")
              .eq("user_id", profile.id)
              .eq("hidden", false)
              .order("position")
          : Promise.resolve({ data: [] as any[] }),
      ]);
    return {
      profile,
      groups: groups ?? [],
      // Leave out unfinished links, and scheduled ones outside their start and end time
      links: (links ?? []).filter((link) => link.value?.trim() && isLinkLive(link)),
      cards: (cards ?? []) as any[],
      // Leave out methods that have nothing to pay to yet
      financial: (financial ?? []).filter((method) => method.value?.trim()),
    };
  },
  head: ({ loaderData }) => {
    if (!loaderData) return {};
    const name = loaderData.profile.display_name || loaderData.profile.username;
    const username = loaderData.profile.username;
    const bio =
      loaderData.profile.bio ||
      `Connect with ${name} on MyTapCard. Tap to view links, save contact info to your phone, or scan the QR code.`;
    const image = `https://mytapcard.space${shareImagePath(loaderData.profile)}`;
    const canonicalUrl = `https://mytapcard.space/${username}`;
    const socialLinks = loaderData.links
      .map((l: any) => l.value)
      .filter((v: string) => typeof v === "string" && /^https?:\/\//i.test(v));

    return {
      meta: [
        { title: `${name} (@${username}) — Digital Business Card | MyTapCard` },
        { name: "description", content: bio },
        {
          name: "keywords",
          content: `${name}, ${username}, digital business card, NFC card, contact profile, MyTapCard, smart card`,
        },
        { name: "robots", content: "index, follow, max-image-preview:large" },
        { property: "og:site_name", content: "MyTapCard" },
        { property: "og:title", content: `${name} — Digital Business Card` },
        { property: "og:description", content: bio },
        { property: "og:type", content: "profile" },
        { property: "og:url", content: canonicalUrl },
        { property: "og:image", content: image },
        { property: "og:image:secure_url", content: image },
        { property: "og:image:alt", content: `The digital card of ${name}` },
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:title", content: `${name} (@${username}) | MyTapCard` },
        { name: "twitter:description", content: bio },
        { name: "twitter:image", content: image },
        { name: "twitter:image:alt", content: `The digital card of ${name}` },
      ],
      links: [
        { rel: "canonical", href: canonicalUrl },
        // Only the fonts this card uses
        ...fontLinks([
          loaderData.profile.font_family || DEFAULT_CARD_FONT,
          ...loaderData.groups.map((group) => group.font_family),
        ]),
      ],
      scripts: [
        {
          type: "application/ld+json",
          children: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "ProfilePage",
            dateCreated: loaderData.profile.created_at,
            mainEntity: {
              "@type": "Person",
              name: name,
              alternateName: `@${username}`,
              description: loaderData.profile.bio || undefined,
              image: loaderData.profile.avatar_url || undefined,
              url: canonicalUrl,
              sameAs: socialLinks.length > 0 ? socialLinks : undefined,
            },
            // User text must not be able to close this script tag and run code
          }).replace(/</g, "\\u003c"),
        },
      ],
    };
  },
  notFoundComponent: ProfileNotFound,
  component: PublicProfile,
});

function ProfileNotFound() {
  const t = useText();
  return (
    <div className="grid min-h-screen place-items-center bg-hero px-4">
      <div className="rounded-3xl glass p-10 text-center">
        <h1 className="text-3xl font-bold">{t.profileNotFound}</h1>
        <p className="mt-2 text-muted-foreground">{t.profileNotFoundHint}</p>
        <Link to="/" className="mt-4 inline-block text-sm font-semibold underline">
          {t.backHome}
        </Link>
      </div>
    </div>
  );
}

function buildHref(link: { type: string; platform: string | null; value: string }) {
  const v = link.value.trim();
  if (!v) return "#";
  switch (link.type) {
    case "phone":
      return `tel:${normalizePhoneForUri(v)}`;
    case "email":
      switch (link.platform) {
        case "gmail":
          return `https://mail.google.com/mail/?view=cm&to=${encodeURIComponent(v)}`;
        case "outlook":
          return `https://outlook.live.com/mail/0/deeplink/compose?to=${encodeURIComponent(v)}`;
        case "yahoo":
          return `https://compose.mail.yahoo.com/?to=${encodeURIComponent(v)}`;
        case "proton":
          return `https://mail.proton.me/u/0/inbox?to=${encodeURIComponent(v)}`;
        case "apple-mail":
        case "custom-email":
        default:
          return `mailto:${v}`;
      }
    case "sms":
      return `sms:${normalizePhoneForUri(v)}`;
    case "social": {
      if (/^https?:\/\//.test(v)) return v;
      const handle = v.replace(/^@/, "");
      switch (link.platform) {
        case "whatsapp":
          return `https://wa.me/${normalizePhoneForUri(handle).replace(/\D/g, "")}`;
        case "telegram":
          return `https://t.me/${handle}`;
        case "discord":
          return `https://discord.gg/${handle}`;
        case "wechat":
          return `weixin://dl/chat?${handle}`;
        case "signal":
          return `https://signal.me/#p/${normalizePhoneForUri(handle)}`;
        case "line":
          return `https://line.me/R/ti/p/${handle.startsWith("@") ? handle : "@" + handle}`;
        case "viber":
          return `viber://chat?number=${normalizePhoneForUri(handle)}`;
        case "messenger":
          return `https://m.me/${handle}`;
        case "facebook":
          return `https://facebook.com/${handle}`;
        case "instagram":
          return `https://instagram.com/${handle}`;
        case "linkedin":
          return `https://linkedin.com/in/${handle}`;
        case "x":
          return `https://x.com/${handle}`;
        case "threads":
          return `https://threads.net/@${handle}`;
        case "youtube":
          return `https://youtube.com/@${handle}`;
        case "tiktok":
          return `https://tiktok.com/@${handle}`;
        case "github":
          return `https://github.com/${handle}`;
        case "snapchat":
          return `https://snapchat.com/add/${handle}`;
        case "pinterest":
          return `https://pinterest.com/${handle}`;
        case "reddit":
          return `https://reddit.com/user/${handle}`;
        case "medium":
          return `https://medium.com/@${handle}`;
        case "dribbble":
          return `https://dribbble.com/${handle}`;
        case "behance":
          return `https://behance.net/${handle}`;
        case "gitlab":
          return `https://gitlab.com/${handle}`;
        case "devto":
          return `https://dev.to/${handle}`;
        case "stackoverflow":
          return `https://stackoverflow.com/users/${handle}`;
        case "fiverr":
          return `https://fiverr.com/${handle}`;
        case "upwork":
          return `https://upwork.com/freelancers/${handle}`;
        case "freelancer":
          return `https://freelancer.com/u/${handle}`;
        case "crunchbase":
          return `https://crunchbase.com/person/${handle}`;
        case "wellfound":
          return `https://wellfound.com/u/${handle}`;
        case "ens":
          return `https://app.ens.domains/${handle}`;
        case "lens":
          return `https://hey.xyz/u/${handle}`;
        case "farcaster":
          return `https://warpcast.com/${handle}`;
        case "opensea":
          return `https://opensea.io/${handle}`;
        case "magiceden":
          return `https://magiceden.io/u/${handle}`;
        case "metamask":
        case "ethereum":
          return `https://etherscan.io/address/${handle}`;
        case "solana":
          return `https://solscan.io/account/${handle}`;
        case "bitcoin":
          return `bitcoin:${handle}`;
        case "walletconnect":
          return v;
        case "debank":
          return `https://debank.com/profile/${handle}`;
        case "google-maps":
        case "booking":
        case "store":
          return /^https?:\/\//.test(v) ? v : `https://${v}`;
        case "twitch":
          return `https://twitch.tv/${handle}`;
        case "spotify":
          return `https://open.spotify.com/user/${handle}`;
        case "skype":
          return `skype:${handle}?chat`;
        case "slack":
          return v;
        case "patreon":
          return `https://patreon.com/${handle}`;
        case "substack":
          return `https://${handle}.substack.com`;
        case "quora":
          return `https://quora.com/profile/${handle}`;
        case "tumblr":
          return `https://${handle}.tumblr.com`;
        case "mastodon": {
          const match = handle.match(/^([^@]+)@(.+)$/);
          return match ? `https://${match[2]}/@${match[1]}` : v;
        }
        case "bluesky":
          return `https://bsky.app/profile/${handle}`;
        case "clubhouse":
          return `https://clubhouse.com/@${handle}`;
        default:
          return v;
      }
    }
    default:
      return /^https?:\/\//.test(v) ? v : `https://${v}`;
  }
}

function normalizePhoneForUri(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return trimmed;
  if (trimmed.startsWith("+")) return `+${trimmed.slice(1).replace(/\D/g, "")}`;
  const digits = trimmed.replace(/\D/g, "");
  if (/^01\d{9}$/.test(digits)) return `+880${digits.slice(1)}`;
  return digits ? `+${digits}` : trimmed;
}

const SOCIAL_ICON_FILES: Record<string, string> = {
  facebook: "facebook.svg",
  instagram: "instagram.svg",
  linkedin: "linkedin.svg",
  x: "x.svg",
  threads: "threads.svg",
  youtube: "youtube.svg",
  tiktok: "tiktok.svg",
  github: "github.svg",
  whatsapp: "whatsapp.svg",
  telegram: "telegram.svg",
  discord: "discord.svg",
  wechat: "wechat.svg",
  signal: "signal.svg",
  line: "line.svg",
  viber: "viber.svg",
  messenger: "messenger.svg",
  snapchat: "snapchat.svg",
  pinterest: "pinterest.svg",
  reddit: "reddit.svg",
  medium: "medium.svg",
  dribbble: "dribbble.svg",
  behance: "behance.svg",
  gitlab: "gitlab.svg",
  devto: "devto.svg",
  stackoverflow: "stackoverflow.svg",
  fiverr: "fiverr.svg",
  upwork: "upwork.svg",
  freelancer: "freelancer.svg",
  crunchbase: "crunchbase.svg",
  wellfound: "wellfound.svg",
  ens: "ens.svg",
  lens: "lens.svg",
  farcaster: "farcaster.svg",
  "google-maps": "google-maps.svg",
  booking: "booking.svg",
  store: "store.svg",
  twitch: "twitch.svg",
  spotify: "spotify.svg",
  skype: "skype.svg",
  slack: "slack.svg",
  patreon: "patreon.svg",
  substack: "substack.svg",
  quora: "quora.svg",
  tumblr: "tumblr.svg",
  mastodon: "mastodon.svg",
  bluesky: "bluesky.svg",
  clubhouse: "clubhouse.svg",
};

const SOCIAL_LABELS: Record<string, string> = {
  facebook: "Facebook",
  instagram: "Instagram",
  linkedin: "LinkedIn",
  x: "X",
  threads: "Threads",
  youtube: "YouTube",
  tiktok: "TikTok",
  github: "GitHub",
  whatsapp: "WhatsApp",
  telegram: "Telegram",
  discord: "Discord",
  wechat: "WeChat",
  signal: "Signal",
  line: "LINE",
  viber: "Viber",
  messenger: "Messenger",
  snapchat: "Snapchat",
  pinterest: "Pinterest",
  reddit: "Reddit",
  medium: "Medium",
  dribbble: "Dribbble",
  behance: "Behance",
  gitlab: "GitLab",
  devto: "Dev.to",
  stackoverflow: "Stack Overflow",
  fiverr: "Fiverr",
  upwork: "Upwork",
  freelancer: "Freelancer",
  crunchbase: "Crunchbase",
  wellfound: "AngelList / Wellfound",
  ens: "ENS",
  lens: "Lens",
  farcaster: "Farcaster",
  "google-maps": "Google Maps Location",
  booking: "Booking Link",
  store: "Store",
  twitch: "Twitch",
  spotify: "Spotify",
  skype: "Skype",
  slack: "Slack",
  patreon: "Patreon",
  substack: "Substack",
  quora: "Quora",
  tumblr: "Tumblr",
  mastodon: "Mastodon",
  bluesky: "Bluesky",
  clubhouse: "Clubhouse",
};

const EMAIL_ICON_FILES: Record<string, string> = {
  gmail: "gmail.svg",
  outlook: "outlook.svg",
  yahoo: "yahoo.svg",
  proton: "proton.svg",
  "apple-mail": "apple-mail.svg",
  "custom-email": "custom-email.svg",
};

const EMAIL_LABELS: Record<string, string> = {
  gmail: "Gmail",
  outlook: "Outlook",
  yahoo: "Yahoo Mail",
  proton: "Proton Mail",
  "apple-mail": "Apple Mail",
};

/** Text the app filled in by itself is translated; what someone typed is not. */
function orTranslated(own: string | null | undefined, english: string, translated: string) {
  const text = own?.trim();
  return !text || text === english ? translated : text;
}

const LINK_TYPE_ICON_FILES: Record<string, string> = {
  email: "",
  phone: "",
  sms: "",
  url: "",
};

const BTN_RADIUS: Record<string, string> = {
  rounded: "rounded-2xl",
  pill: "rounded-full",
  square: "rounded-md",
};

const BG_CLASS: Record<string, string> = {
  hero: "bg-hero",
  sand: "bg-gradient-sand",
  solid: "bg-background",
  linen: "bg-linen",
  mesh: "bg-mesh",
  studio: "bg-studio",
  aurora: "bg-aurora",
  carbon: "bg-carbon",
  paper: "bg-paper",
};

function buildFinancialHref(m: { type: string; value: string }) {
  const v = m.value.trim();
  if (!v) return null;
  switch (m.type) {
    case "paypal":
      if (/^https?:\/\//.test(v)) return v;
      if (v.includes("@")) return `mailto:${v}`;
      return `https://paypal.me/${v.replace(/^@/, "")}`;
    case "stripe":
      return /^https?:\/\//.test(v) ? v : `https://${v}`;
    case "wise":
      return wiseLink(v);
    case "venmo":
      return `https://venmo.com/${v.replace(/^@/, "")}`;
    case "cashapp":
      return `https://cash.app/${v.startsWith("$") ? v : "$" + v}`;
    default:
      return null;
  }
}

/** Fire-and-forget; the database lets anyone record visits to a public card. */
function logEvent(userId: string, type: string, platform: string | null, linkId?: string) {
  // The owner's in-app preview loads this page in a frame, which isn't a real visit
  if (window.self !== window.top) return;
  const source = readSource(window.location.search);
  const event = { user_id: userId, link_id: linkId ?? null, link_type: type, platform };
  const record = async () => {
    let { error } = await supabase
      .from("link_clicks")
      .insert({ ...event, ...(source ? { source } : {}) });
    // Until the SQL for visit sources has been run, still count the visit
    if (isMissingColumn(error)) ({ error } = await supabase.from("link_clicks").insert(event));
    if (error) console.error("Could not record visit:", error.message);
  };
  void record();
}

function PublicProfile() {
  const t = useText();
  const { profile: savedProfile, groups, links, cards, financial } = Route.useLoaderData();
  const profile = useDesignPreview(savedProfile);
  const ungroupedLinks = links.filter((l: any) => !l.group_id);
  const visibility: "both" | "links" | "financial" = (profile as any).share_visibility ?? "both";
  // ?tab override (from share QR codes)
  const queryTab =
    typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("tab") : null;
  const showLinksTab = visibility !== "financial" && queryTab !== "financial";
  const showFinancialTab =
    profile.financial_enabled &&
    financial.length > 0 &&
    visibility !== "links" &&
    queryTab !== "links";
  const showTabs = showLinksTab && showFinancialTab;
  const initialTab: "links" | "financial" = !showLinksTab ? "financial" : "links";
  const [tab, setTab] = useState<"links" | "financial">(initialTab);

  function logClick(link: any) {
    logEvent(profile.id, link.type, link.platform ?? null, link.id);
  }

  const proUntil = (profile as any).pro_until ? new Date((profile as any).pro_until).getTime() : 0;
  const isPro = !!(profile as any).is_pro || proUntil > Date.now();
  const showVerifiedBadge = isPro && (profile as any).verified_badge_enabled !== false;
  const accent = accentColors(
    profile.accent_color,
    profile.custom_accent_from,
    profile.custom_accent_to,
  );
  const btnRadius = BTN_RADIUS[(profile as any).button_style ?? "rounded"] ?? BTN_RADIUS.rounded;
  const bgClass = BG_CLASS[(profile as any).background_style ?? "hero"] ?? BG_CLASS.hero;
  const accentStyle = solidAccent(accent.from, accent.to);
  const iconStyle = softAccent(accent.from, accent.to);
  const fontFamily = fontCss(profile.font_family) ?? fontCss(DEFAULT_CARD_FONT);
  const avatarShape = (profile as any).avatar_shape ?? "circle";
  const avatarRadius =
    avatarShape === "square"
      ? "rounded-none"
      : avatarShape === "rounded"
        ? "rounded-2xl"
        : "rounded-full";
  const cardRadiusKey = (profile as any).card_radius ?? "xl";
  const cardRadius =
    cardRadiusKey === "sm"
      ? "rounded-xl"
      : cardRadiusKey === "lg"
        ? "rounded-[2rem]"
        : cardRadiusKey === "none"
          ? "rounded-none"
          : "rounded-3xl";

  useEffect(() => {
    logEvent(profile.id, PROFILE_VIEW, "profile");
  }, [profile.id]);

  // Pro-only animation classes
  const proCard = isPro ? "pro-rise" : "";
  const proSave = isPro ? "pro-shimmer" : "";

  const ctaEnabled = (profile as any).cta_enabled !== false;
  const ctaLabel = orTranslated(profile.cta_label, TEXT.en.workTogether, t.workTogether);
  const plainFinancialTitle = [undefined, "", TEXT.en.financial].includes(
    profile.financial_title?.trim(),
  );
  const financialTitle = plainFinancialTitle
    ? t.financial
    : orTranslated(profile.financial_title, TEXT.en.sendPayment, t.sendPayment);
  const ctaFallback =
    ungroupedLinks.find((l: any) => l.type === "email") ||
    links.find((l: any) => l.type === "email");
  const ctaHref = (profile as any).cta_url || (ctaFallback ? buildHref(ctaFallback) : null);

  // Build interleaved items per scope
  function scopeItems(groupId: string | null) {
    const ls = links
      .filter((l: any) => l.group_id === groupId)
      .map((l: any) => ({ kind: "link", position: l.position, item: l }));
    const cs = (cards as any[])
      .filter((c) => c.group_id === groupId)
      .map((c) => ({ kind: "card", position: c.position, item: c }));
    return [...ls, ...cs].sort((a, b) => a.position - b.position);
  }
  const ungroupedItems = scopeItems(null);

  const primaryPhone = links.find((l: any) => l.type === "phone")?.value || null;
  const primaryEmail = links.find((l: any) => l.type === "email")?.value || null;
  const contactData: VCardContact = {
    name: profile.display_name || profile.username || "Contact",
    username: profile.username || undefined,
    bio: profile.bio || undefined,
    avatarUrl: profile.avatar_url || undefined,
    jobTitle: profile.job_title,
    company: profile.company,
    phone: primaryPhone,
    email: primaryEmail,
    url: typeof window !== "undefined" ? withoutSource(window.location.href) : undefined,
  };
  const nameInitials = initials(profile.display_name || profile.username);
  const role = [profile.job_title, profile.company].filter((part) => part?.trim()).join(" · ");

  return (
    <div
      className={cardThemeClass(profile.theme)}
      style={{ fontFamily, fontSynthesisWeight: "none" }}
    >
      {/* A font being tried out on the Design page; saved fonts are in the page head */}
      {profile.font_family !== savedProfile.font_family &&
        fontLinks([profile.font_family]).map((link) => <link key={link.href} {...link} />)}
      <div className={`min-h-screen ${bgClass} text-foreground`}>
        <div className="mx-auto max-w-md px-3 pb-10 pt-4 sm:px-4 sm:pt-8">
          {/* Profile card */}
          <TiltCard className={cardRadius} style={isPro ? { animationDelay: "0ms" } : undefined}>
            <section
              className={`${cardRadius} overflow-hidden bg-card px-5 pb-5 text-center text-card-foreground shadow-soft ${proCard}`}
            >
              <div className="-mx-5 h-20" style={bannerAccent(accent.from, accent.to)} />
              <div className="relative mx-auto -mt-14 mb-3 w-fit">
                <Avatar className={`h-28 w-28 ring-4 ring-card ${avatarRadius}`}>
                  <AvatarImage
                    src={profile.avatar_url ?? undefined}
                    alt={profile.display_name ?? profile.username ?? ""}
                    className={`object-cover ${avatarRadius}`}
                  />
                  <AvatarFallback
                    className={`text-3xl font-bold ${avatarRadius}`}
                    style={iconStyle}
                  >
                    {nameInitials || <UserIcon className="h-8 w-8" />}
                  </AvatarFallback>
                </Avatar>
              </div>
              <h1
                className="text-balance break-words text-[1.625rem] font-bold leading-tight"
                style={{ fontFamily: "inherit" }}
              >
                {profile.display_name ?? profile.username}
                {showVerifiedBadge && (
                  <span
                    className="ml-1.5 inline-block align-[-0.1em]"
                    style={{ color: iconStyle.color }}
                    role="img"
                    aria-label={t.verified}
                    title={t.verified}
                  >
                    <BadgeCheck className="h-[0.9em] w-[0.9em]" />
                  </span>
                )}
              </h1>
              {role && <p className="mt-1.5 text-base font-medium leading-snug">{role}</p>}
              {profile.username && (
                <div className="mt-1 text-sm text-muted-foreground">@{profile.username}</div>
              )}
              {profile.bio && (
                <FormattedBio
                  value={profile.bio}
                  className="mt-3 space-y-2 text-[0.9375rem] leading-relaxed text-muted-foreground"
                />
              )}

              {/* 1-Tap Save Contact (vCard) & Native Share */}
              <SaveContactActions
                contact={contactData}
                onSave={() => logEvent(profile.id, CONTACT_SAVE, "profile")}
                accentStyle={accentStyle}
                btnRadius={btnRadius}
                className="mt-5"
                saveClassName={proSave}
              />
            </section>
          </TiltCard>

          {/* CTA */}
          {ctaEnabled && ctaHref && (
            <a
              href={ctaHref}
              className={`mt-3 flex items-center justify-center gap-2 border border-border bg-card px-5 py-3.5 font-semibold text-card-foreground shadow-soft transition-smooth hover:bg-secondary ${btnRadius} ${proCard}`}
              style={isPro ? { animationDelay: "100ms" } : undefined}
            >
              <Sparkles className="h-4 w-4 shrink-0" style={{ color: iconStyle.color }} />
              <span className="min-w-0 break-words">{ctaLabel}</span>
            </a>
          )}

          {showTabs && (
            <div className="mt-3 grid grid-cols-2 gap-1 rounded-2xl bg-card p-1 text-card-foreground shadow-soft">
              <button
                onClick={() => setTab("links")}
                aria-pressed={tab === "links"}
                className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold transition-smooth ${tab === "links" ? "bg-secondary text-secondary-foreground" : "text-muted-foreground"}`}
              >
                <Link2 className="h-4 w-4" /> {t.links}
              </button>
              <button
                onClick={() => setTab("financial")}
                aria-pressed={tab === "financial"}
                className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold transition-smooth ${tab === "financial" ? "bg-secondary text-secondary-foreground" : "text-muted-foreground"}`}
              >
                <Wallet className="h-4 w-4" /> {t.financial}
              </button>
            </div>
          )}

          {showLinksTab && (showTabs ? tab === "links" : true) && (
            <div className="mt-3 space-y-3">
              {ungroupedItems.length > 0 && (
                <div className={proCard} style={isPro ? { animationDelay: "180ms" } : undefined}>
                  <LinkCard title={t.links} hideTitle radius={cardRadius}>
                    {ungroupedItems.map((it: any, i: number) =>
                      it.kind === "link" ? (
                        <LinkRow
                          key={it.item.id}
                          link={it.item}
                          iconStyle={iconStyle}
                          btnRadius={btnRadius}
                          onClick={() => logClick(it.item)}
                        />
                      ) : (
                        <CardBlock
                          key={it.item.id}
                          card={it.item}
                          accentStyle={accentStyle}
                          btnRadius={btnRadius}
                          delay={i * 60}
                        />
                      ),
                    )}
                  </LinkCard>
                </div>
              )}
              {groups.map((g: any, i: number) => {
                const items = scopeItems(g.id);
                if (items.length === 0) return null;
                const groupAccent = g.accent_from
                  ? solidAccent(g.accent_from, g.accent_to || g.accent_from)
                  : accentStyle;
                const groupIcon = g.accent_from
                  ? softAccent(g.accent_from, g.accent_to || g.accent_from)
                  : iconStyle;
                return (
                  <div
                    key={g.id}
                    className={proCard}
                    style={isPro ? { animationDelay: `${260 + i * 80}ms` } : undefined}
                  >
                    <LinkCard
                      title={g.title || t.links}
                      radius={cardRadius}
                      fontFamily={fontCss(g.font_family)}
                    >
                      {items.map((it: any, ii: number) =>
                        it.kind === "link" ? (
                          <LinkRow
                            key={it.item.id}
                            link={it.item}
                            iconStyle={groupIcon}
                            btnRadius={btnRadius}
                            onClick={() => logClick(it.item)}
                          />
                        ) : (
                          <CardBlock
                            key={it.item.id}
                            card={it.item}
                            accentStyle={groupAccent}
                            btnRadius={btnRadius}
                            delay={ii * 60}
                          />
                        ),
                      )}
                    </LinkCard>
                  </div>
                );
              })}
            </div>
          )}

          {showFinancialTab && (showTabs ? tab === "financial" : true) && (
            <div
              className={`mt-3 ${proCard}`}
              style={isPro ? { animationDelay: "180ms" } : undefined}
            >
              <LinkCard
                title={financialTitle}
                hideTitle={showTabs && plainFinancialTitle}
                radius={cardRadius}
              >
                {financial.map((m: any) => (
                  <FinancialItem key={m.id} method={m} iconStyle={iconStyle} />
                ))}
              </LinkCard>
            </div>
          )}

          <div className="mt-6 flex flex-wrap items-center justify-center gap-2 text-xs text-muted-foreground">
            {!profile.branding_hidden && (
              <Link
                to="/"
                className="inline-flex h-9 items-center gap-1 rounded-full bg-card/80 px-3 font-medium hover:text-foreground"
              >
                © {new Date().getFullYear()}{" "}
                <span className="font-bold text-foreground">MyTapCard</span>
              </Link>
            )}
            <LanguageSwitch className="h-9 rounded-full bg-card/80 px-3 hover:text-foreground" />
          </div>
        </div>
      </div>
    </div>
  );
}

function LinkCard({
  title,
  hideTitle,
  children,
  radius,
  fontFamily,
}: {
  title: string;
  /** Keep the heading for screen readers only */
  hideTitle?: boolean;
  children: React.ReactNode;
  radius: string;
  fontFamily?: string;
}) {
  return (
    <section
      className={`bg-card p-3 text-card-foreground shadow-soft ${radius}`}
      style={fontFamily ? { fontFamily } : undefined}
    >
      <h2
        className={hideTitle ? "sr-only" : "px-2 pb-2.5 pt-1 text-base font-semibold"}
        style={{ fontFamily: "inherit" }}
      >
        {title}
      </h2>
      <div className="space-y-2">{children}</div>
    </section>
  );
}

function linkIcon(link: any) {
  const iconFile =
    link.type === "social" && link.platform
      ? SOCIAL_ICON_FILES[link.platform]
      : link.type === "email" && link.platform
        ? EMAIL_ICON_FILES[link.platform]
        : LINK_TYPE_ICON_FILES[link.type] || LINK_TYPE_ICON_FILES.url;
  if (iconFile) return <BrandIcon file={iconFile} alt={link.platform || link.type} />;
  if (link.type === "email") return <Mail className="h-4 w-4" />;
  if (link.type === "phone") return <Phone className="h-4 w-4" />;
  if (link.type === "sms") return <MessageSquare className="h-4 w-4" />;
  if (link.type === "social") {
    const p = link.platform;
    if (p === "telegram" || p === "whatsapp") return <Send className="h-4 w-4" />;
    return <Link2 className="h-4 w-4" />;
  }
  return <Globe className="h-4 w-4" />;
}

function BrandIcon({ file, alt }: { file: string; alt: string }) {
  return (
    <img
      src={`/brand-icons/${file}`}
      alt=""
      title={alt}
      className="h-full w-full rounded-lg bg-white object-contain p-1.5"
      loading="lazy"
    />
  );
}

function LinkRow({
  link,
  iconStyle,
  btnRadius,
  onClick,
}: {
  link: any;
  iconStyle: React.CSSProperties;
  btnRadius?: string;
  onClick?: () => void;
}) {
  const t = useText();
  const href = buildHref(link);
  const isExternal = href.startsWith("http");
  const automatic =
    link.type === "email" && link.platform
      ? EMAIL_LABELS[link.platform] || t.customEmail
      : link.type === "social" && link.platform
        ? SOCIAL_LABELS[link.platform] || link.platform
        : t.linkTypes[link.type] || t.link;
  const label =
    link.type === "social"
      ? link.label?.trim() || automatic
      : orTranslated(link.label, TEXT.en.linkTypes[link.type], automatic);
  const subtext = formatLinkSubtext(link);
  const radius = btnRadius || "rounded-2xl";
  return (
    <a
      href={href}
      target={isExternal ? "_blank" : undefined}
      rel={isExternal ? "noreferrer" : undefined}
      onClick={onClick}
      className={`group flex items-center justify-between gap-3 ${radius} bg-secondary/60 px-3 py-2.5 font-medium text-secondary-foreground transition-smooth hover:-translate-y-0.5 hover:bg-secondary`}
    >
      <span className="flex min-w-0 items-center gap-3">
        <span
          className={`grid h-9 w-9 shrink-0 place-items-center ${radius === "rounded-full" ? "rounded-full" : "rounded-xl"} text-base`}
          style={iconStyle}
        >
          {link.emoji ? <span className="leading-none">{link.emoji}</span> : linkIcon(link)}
        </span>
        <span className="min-w-0">
          <span className="block truncate">{label}</span>
          {subtext && (
            <span className="block truncate text-[0.8125rem] font-normal text-muted-foreground">
              {subtext}
            </span>
          )}
        </span>
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
    </a>
  );
}

function formatLinkSubtext(link: any) {
  const value = (link.value ?? "").trim();
  if (!value) return null;
  if (link.type === "social") {
    if (/^https?:\/\//.test(value)) return extractPlatformUsername(value, link.platform);
    if (["whatsapp", "signal", "viber"].includes(link.platform)) return value;
    if (link.platform === "discord") return value;
    return value.startsWith("@") ? value : `@${value}`;
  }
  return value;
}

function extractPlatformUsername(value: string, platform?: string | null) {
  try {
    const url = new URL(value);
    const parts = url.pathname.split("/").filter(Boolean);
    const first = parts[0] ?? "";
    const last = parts[parts.length - 1] ?? "";
    const handle =
      platform === "youtube" && first.startsWith("@")
        ? first
        : platform === "linkedin" && first === "in"
          ? parts[1]
          : platform === "stackoverflow" && first === "users"
            ? (parts[2] ?? parts[1])
            : platform === "reddit" && first === "user"
              ? parts[1]
              : platform === "medium" && first.startsWith("@")
                ? first
                : platform === "threads" && first.startsWith("@")
                  ? first
                  : last || first || url.hostname.replace(/^www\./, "");
    if (!handle) return value;
    return handle.startsWith("@") ? handle : `@${handle}`;
  } catch {
    return value;
  }
}

function CopyableField({
  label,
  value,
  copyable,
}: {
  label: string;
  value: string;
  copyable: boolean;
}) {
  const t = useText();
  return (
    <div className="flex items-start justify-between gap-2 rounded-lg bg-card/60 px-3 py-2 text-card-foreground">
      <div className="min-w-0">
        <div className="text-xs uppercase tracking-wide text-muted-foreground">{label}</div>
        <div className="break-words font-mono text-sm">{value}</div>
      </div>
      {copyable && (
        <button
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            navigator.clipboard.writeText(value);
            toast.success(t.fieldCopied(label));
          }}
          className="shrink-0 rounded-md p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground"
          aria-label={t.copyField(label)}
        >
          <Copy className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}

function FinancialItem({ method, iconStyle }: { method: any; iconStyle?: React.CSSProperties }) {
  const t = useText();
  const href = buildFinancialHref(method);
  const englishType = PAYMENT_LABELS[method.type] ?? method.type;
  const typeLabel = t.payments[method.type] ?? englishType;
  const copyable = method.copyable !== false;
  const isBank = isBankType(method.type);
  const label = orTranslated(method.label || (isBank && method.bank_name), englishType, typeLabel);

  if (isBank) {
    const rows = bankRows(method, t);
    return (
      <div className="rounded-2xl bg-secondary/60 p-4 text-secondary-foreground">
        <div className="flex items-center gap-3">
          <PaymentIcon type={method.type} bankName={method.bank_name} style={iconStyle} />
          <div className="min-w-0 flex-1">
            <div className="truncate font-semibold">{label}</div>
            <div className="text-xs text-muted-foreground">{typeLabel}</div>
          </div>
        </div>
        <div className="mt-3 space-y-1.5">
          {rows.map((row) => (
            <CopyableField key={row.label} {...row} copyable={copyable} />
          ))}
        </div>
        {method.note && <div className="mt-2 text-xs text-muted-foreground">{method.note}</div>}
        {copyable && (
          <button
            type="button"
            onClick={() => {
              const text = rows.map((row) => `${row.label}: ${row.value}`).join("\n");
              navigator.clipboard.writeText(text);
              toast.success(t.bankCopied);
            }}
            className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-card text-sm font-semibold text-card-foreground"
          >
            <Copy className="h-4 w-4" /> {t.copyAll}
          </button>
        )}
      </div>
    );
  }

  const inner = (
    <div className="flex items-start gap-3">
      <PaymentIcon type={method.type} style={iconStyle} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <div className="truncate font-semibold">{label}</div>
          {label !== typeLabel && <div className="text-xs text-muted-foreground">{typeLabel}</div>}
        </div>
        <div className="mt-0.5 flex items-center gap-2 text-sm text-muted-foreground">
          <span className={`truncate ${method.type === "wise" && href ? "" : "font-mono"}`}>
            {method.type === "wise" && href ? t.payWithWise : method.value}
          </span>
          {copyable && (
            <button
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                navigator.clipboard.writeText(method.value);
                toast.success(t.copied);
              }}
              className="rounded-md p-1 hover:bg-card"
              aria-label={t.copy}
            >
              <Copy className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        {method.type === "wise" && method.account_holder?.trim() && (
          <div className="mt-1 text-xs text-muted-foreground">
            {t.accountName(method.account_holder)}
          </div>
        )}
        {method.note && <div className="mt-1 text-xs text-muted-foreground">{method.note}</div>}
      </div>
    </div>
  );

  if (href) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noreferrer"
        className="block rounded-2xl bg-secondary/60 p-4 text-secondary-foreground transition-smooth hover:-translate-y-0.5 hover:bg-secondary"
      >
        {inner}
      </a>
    );
  }
  return <div className="rounded-2xl bg-secondary/60 p-4 text-secondary-foreground">{inner}</div>;
}

function CardBlock({
  card,
  accentStyle,
  btnRadius,
  delay = 0,
}: {
  card: any;
  accentStyle: React.CSSProperties;
  btnRadius?: string;
  delay?: number;
}) {
  const t = useText();
  const radius = btnRadius || "rounded-2xl";
  const customStyle: React.CSSProperties = {};
  if (card.bg_color) customStyle.background = card.bg_color;
  if (card.text_color) customStyle.color = card.text_color;

  const motionProps = {
    initial: { opacity: 0, y: 12, scale: 0.98 },
    animate: { opacity: 1, y: 0, scale: 1 },
    transition: {
      duration: 0.45,
      delay: delay / 1000,
      ease: [0.22, 1, 0.36, 1] as [number, number, number, number],
    },
  };

  if (card.kind === "quote") {
    return (
      <motion.blockquote
        {...motionProps}
        className={`${radius} border-l-4 bg-secondary/40 p-4 text-secondary-foreground italic`}
        style={{
          borderLeftColor: (accentStyle as any)?.background ? undefined : "currentColor",
          ...customStyle,
        }}
      >
        <Quote className="mb-2 h-4 w-4 opacity-50" />
        <p className="text-sm leading-relaxed">{card.content}</p>
        {card.author && (
          <footer className="mt-2 text-xs font-semibold opacity-70">— {card.author}</footer>
        )}
      </motion.blockquote>
    );
  }

  if (card.kind === "highlight") {
    const bg = card.bg_color
      ? customStyle
      : { ...accentStyle, color: card.text_color || accentStyle.color };
    return (
      <motion.div
        {...motionProps}
        className={`${radius} px-4 py-4 shadow-soft`}
        style={bg as React.CSSProperties}
      >
        <div className="flex items-start gap-3">
          <Sparkles className="h-5 w-5 shrink-0" />
          <div className="min-w-0">
            {card.title && <div className="font-semibold">{card.title}</div>}
            <p className="mt-0.5 text-sm leading-relaxed opacity-95">{card.content}</p>
          </div>
        </div>
      </motion.div>
    );
  }

  if (card.kind === "ad") {
    return (
      <motion.div
        {...motionProps}
        className={`overflow-hidden ${radius} bg-card text-card-foreground shadow-elegant ring-1 ring-border`}
        style={customStyle}
      >
        {card.image_url && (
          <img
            src={card.image_url}
            alt={card.title ?? "Advertisement"}
            className="h-32 w-full object-cover"
            loading="lazy"
          />
        )}
        <div className="p-4">
          {card.title && <div className="font-semibold">{card.title}</div>}
          {card.content && (
            <p className="mt-1 text-sm leading-relaxed opacity-90">{card.content}</p>
          )}
          {card.cta_url && (
            <a
              href={card.cta_url}
              target="_blank"
              rel="noreferrer"
              className={`mt-3 inline-flex items-center gap-1 ${radius} px-3 py-2 text-xs font-semibold text-white shadow-soft`}
              style={accentStyle}
            >
              <Megaphone className="h-3.5 w-3.5" /> {card.cta_label || t.learnMore}
            </a>
          )}
        </div>
      </motion.div>
    );
  }

  // note / default
  return (
    <motion.div
      {...motionProps}
      className={`${radius} bg-secondary/40 p-4 text-secondary-foreground`}
      style={customStyle}
    >
      <div className="flex items-start gap-3">
        <StickyNote className="h-4 w-4 shrink-0 opacity-60" />
        <div className="min-w-0">
          {card.title && <div className="font-semibold">{card.title}</div>}
          <p className="text-sm leading-relaxed">{card.content}</p>
        </div>
      </div>
    </motion.div>
  );
}
