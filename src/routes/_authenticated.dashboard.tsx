import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import QRCode from "qrcode";
import { motion, type Variants } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useCard } from "@/hooks/use-card";
import { useProStatus } from "@/hooks/use-pro";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { SetupChecklist } from "@/components/setup-checklist";
import { FirstCardGuide } from "@/components/first-card-guide";
import { InstallApp } from "@/components/install-app";
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Circle,
  Copy,
  Crown,
  Download,
  ExternalLink,
  Eye,
  Link2,
  MousePointerClick,
  QrCode,
  Share2,
  Sparkles,
  UserPlus,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  daysAgo,
  fetchEvents,
  fetchTotals,
  groupByDay,
  isTap,
  type CardEvent,
  type CardTotals,
} from "@/lib/analytics";
import { withSource } from "@/lib/visit-source";
import { useTr } from "@/hooks/use-tr";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({ meta: [{ title: "Dashboard — MyTapCard" }] }),
  component: DashboardPage,
});

// Lightweight, 60fps Native Number Counter (Zero bundle weight)
function AnimatedNumber({ value }: { value: number }) {
  const { num } = useTr();
  const [displayValue, setDisplayValue] = useState(0);

  useEffect(() => {
    if (value === 0) {
      setDisplayValue(0);
      return;
    }
    let startTimestamp: number | null = null;
    const duration = 600; // ms

    const step = (timestamp: number) => {
      if (!startTimestamp) startTimestamp = timestamp;
      const progress = Math.min((timestamp - startTimestamp) / duration, 1);
      // easeOutExpo for a snappy, satisfying counter
      const ease = progress === 1 ? 1 : 1 - Math.pow(2, -10 * progress);
      setDisplayValue(Math.round(ease * value));
      if (progress < 1) {
        window.requestAnimationFrame(step);
      }
    };

    const animId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(animId);
  }, [value]);

  return <span>{num(displayValue)}</span>;
}

const containerVariants: Variants = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: {
      staggerChildren: 0.05,
    },
  },
};

const itemVariants: Variants = {
  hidden: { opacity: 0, y: 10 },
  show: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.3,
      ease: [0.25, 0.1, 0.25, 1],
    },
  },
};

function DashboardPage() {
  const { tr, date, num } = useTr();
  const { user } = useAuth();
  const { cardId, isMainCard, reloadCards } = useCard();
  const { isPro, isTrial, proUntil, loading: proLoading } = useProStatus();
  const [profile, setProfile] = useState<any>(null);
  const [counts, setCounts] = useState({ links: 0, financial: 0 });
  const [totals, setTotals] = useState<CardTotals | null>(null);
  const [events, setEvents] = useState<CardEvent[]>([]);
  const [linksList, setLinksList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [qrOpen, setQrOpen] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  // "next" starts at the first thing that is missing
  const [guide, setGuide] = useState<"next" | 0 | 1 | null>(null);
  const [domainNoticeDismissed, setDomainNoticeDismissed] = useState(() => {
    if (typeof window === "undefined") return false;
    return window.localStorage.getItem("mytapcard_domain_notice_dismissed_v1") === "1";
  });

  const loadCard = useCallback(async () => {
    try {
      const [{ data: p }, { count: lc }, { count: fc }, { data: lData }] = await Promise.all([
        supabase.from("profiles").select("*").eq("id", cardId).maybeSingle(),
        supabase.from("links").select("id", { count: "exact", head: true }).eq("user_id", cardId),
        supabase
          .from("financial_methods")
          .select("id", { count: "exact", head: true })
          .eq("user_id", cardId),
        supabase.from("links").select("id, label, type, platform, value").eq("user_id", cardId),
      ]);

      setProfile(p);
      setCounts({ links: lc ?? 0, financial: fc ?? 0 });
      setLinksList(lData ?? []);
    } catch (err) {
      console.error("Error loading dashboard data:", err);
    } finally {
      setLoading(false);
    }
  }, [cardId]);

  useEffect(() => {
    void loadCard();

    // Loaded separately so the page doesn't wait for analytics
    Promise.all([fetchTotals(cardId), fetchEvents(cardId, daysAgo(29))])
      .then(([nextTotals, nextEvents]) => {
        setTotals(nextTotals);
        setEvents(nextEvents);
      })
      .catch((err) => {
        console.error("Error loading analytics:", err);
        toast.error(tr("Your analytics couldn't be loaded."));
      });
  }, [cardId, loadCard]);

  // A card without a link can't be shared, so start with that. Closing it once is enough.
  const guideKey = `mytapcard_guide_closed:${cardId}`;
  const needsGuide = !!profile && !profile.username && !proLoading && (isMainCard || isPro);
  useEffect(() => {
    if (needsGuide && localStorage.getItem(guideKey) !== "1") setGuide("next");
  }, [needsGuide, guideKey]);

  const publicUrl = profile?.username ? `${window.location.origin}/${profile.username}` : null;

  // "Show my QR code" on the icon of the installed app
  useEffect(() => {
    if (publicUrl && new URLSearchParams(window.location.search).has("qr")) setQrOpen(true);
  }, [publicUrl]);

  // Generate QR code for quick modal
  useEffect(() => {
    if (publicUrl) {
      QRCode.toDataURL(withSource(publicUrl, "qr"), {
        width: 400,
        margin: 2,
        color: { dark: "#1B3C53", light: "#FFFFFF" },
      }).then(setQrDataUrl);
    }
  }, [publicUrl]);

  const week = useMemo(() => groupByDay(events, 7), [events]);
  const weekViews = week.reduce((sum, day) => sum + day.views, 0);
  const weekTaps = week.reduce((sum, day) => sum + day.taps, 0);
  const weekMax = Math.max(1, ...week.map((day) => Math.max(day.views, day.taps)));

  const topLinks = useMemo(() => {
    const byLink = new Map<string, number>();
    for (const event of events) {
      if (isTap(event) && event.link_id) {
        byLink.set(event.link_id, (byLink.get(event.link_id) ?? 0) + 1);
      }
    }
    return [...byLink]
      .map(([id, count]) => {
        const link = linksList.find((item) => item.id === id);
        return {
          id,
          count,
          label: link?.label || link?.platform || link?.type || tr("Deleted link"),
        };
      })
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
  }, [events, linksList, tr]);

  // Pro Expiry Calculation
  const daysLeft = proUntil
    ? Math.max(0, Math.ceil((new Date(proUntil).getTime() - Date.now()) / 86400000))
    : null;
  const expiryLabel = isTrial ? "trial" : "Pro";
  const showExpiryNotice = isPro && proUntil && daysLeft !== null;
  const isExpiringSoon = showExpiryNotice && daysLeft <= 7;

  const dismissDomainNotice = () => {
    setDomainNoticeDismissed(true);
    if (typeof window !== "undefined") {
      window.localStorage.setItem("mytapcard_domain_notice_dismissed_v1", "1");
    }
  };

  const newDomainUrl = profile?.username ? `https://mytapcard.space/${profile.username}` : null;

  const handleCopyLink = () => {
    if (!publicUrl) return;
    navigator.clipboard.writeText(publicUrl);
    toast.success(tr("Card link copied to clipboard"));
  };

  const handleDownloadQr = () => {
    if (!qrDataUrl) return;
    const a = document.createElement("a");
    a.href = qrDataUrl;
    a.download = `${profile?.username || "mytapcard"}-qr.png`;
    a.click();
  };

  const role = [profile?.job_title, profile?.company].filter(Boolean).join(" · ");

  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="show"
      className="space-y-4 sm:space-y-6"
    >
      <motion.header variants={itemVariants} className="flex items-center justify-between gap-3">
        <h1 className="min-w-0 truncate text-2xl font-bold sm:text-3xl">
          {profile?.display_name
            ? tr("Hi, {name}", { name: profile.display_name.split(" ")[0] })
            : tr("Welcome")}
        </h1>
        <Button variant="ghost" size="sm" disabled={!profile} onClick={() => setGuide("next")}>
          <Sparkles className="text-primary" /> {tr("Guide")}
        </Button>
      </motion.header>

      {/* Your card */}
      <motion.section variants={itemVariants}>
        {publicUrl ? (
          <div className="rounded-3xl bg-night p-5 text-white shadow-elegant sm:p-7">
            <div className="flex items-center gap-4">
              <Avatar className="h-16 w-16 shrink-0 ring-2 ring-white/30">
                <AvatarImage src={profile?.avatar_url ?? undefined} alt="" />
                <AvatarFallback className="bg-white/15 text-xl font-bold text-white">
                  {(profile?.display_name || profile?.username || "?").charAt(0).toUpperCase()}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <div className="truncate text-lg font-bold">
                  {profile?.display_name || profile?.username}
                </div>
                {role && <div className="truncate text-sm text-white/80">{role}</div>}
                <div className="truncate text-sm text-white/70">
                  {publicUrl.replace(/^https?:\/\//, "")}
                </div>
              </div>
            </div>
            <div className="mt-5 grid grid-cols-3 gap-2">
              <CardAction
                icon={QrCode}
                label={tr("Show QR")}
                onClick={() => setQrOpen(true)}
                primary
              />
              <CardAction icon={Copy} label={tr("Copy link")} onClick={handleCopyLink} />
              <CardAction icon={ExternalLink} label={tr("Open")} href={publicUrl} />
            </div>
          </div>
        ) : (
          <div className="rounded-3xl border border-dashed border-border bg-card p-6">
            <h2 className="text-lg font-semibold">{tr("Pick your username")}</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {tr("It becomes the link to your card, so you can start sharing.")}
            </p>
            <Button
              variant="hero"
              className="mt-4"
              disabled={!profile}
              onClick={() => setGuide("next")}
            >
              {tr("Make my card")} <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        )}
      </motion.section>

      {!isMainCard && !proLoading && !isPro && (
        <motion.section
          variants={itemVariants}
          className="flex flex-wrap items-center gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-100"
        >
          <AlertTriangle className="h-5 w-5 shrink-0" />
          <p className="min-w-0 flex-1 basis-48">
            {tr("This card is hidden, because extra cards need Pro. Nothing is deleted.")}
          </p>
          <Button asChild variant="hero" size="sm">
            <Link to="/subscription">{tr("See Pro")}</Link>
          </Button>
        </motion.section>
      )}

      {/* Waits for the visits, so a finished card never shows it for a moment */}
      {profile && totals && (
        <SetupChecklist
          cardId={cardId}
          profile={profile}
          linkCount={counts.links}
          views={totals.views}
          onGuide={setGuide}
        />
      )}

      {publicUrl && <InstallApp banner />}

      {/* Domain Migration Warning */}
      {isMainCard && !domainNoticeDismissed && Date.now() < Date.parse("2027-01-22T00:00:00Z") && (
        <motion.section
          variants={itemVariants}
          aria-label={tr("Domain notice")}
          className="flex items-center gap-2 rounded-2xl border border-amber-300 bg-amber-50 py-1 pl-3 pr-1 text-sm text-amber-950 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-100"
        >
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400 max-[359px]:hidden" />
          <p className="min-w-0 flex-1 truncate font-medium">
            <span className="sm:hidden">{tr("Old links stop Jan 21")}</span>
            <span className="hidden sm:inline">
              {tr("mytapcard.online links stop working on January 21, 2027")}
            </span>
          </p>
          {newDomainUrl && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label={tr("Copy new link")}
              className="h-10 shrink-0 px-2 font-semibold text-amber-950 underline underline-offset-2 hover:bg-amber-200/60 dark:text-amber-100 dark:hover:bg-amber-900/60"
              onClick={() => {
                navigator.clipboard.writeText(newDomainUrl);
                toast.success(tr("New link copied"), {
                  description: tr("Use it in your bios, QR codes and NFC cards."),
                });
              }}
            >
              {tr("Copy")}
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={tr("Dismiss domain notice")}
            onClick={dismissDomainNotice}
            className="h-10 w-10 shrink-0 text-amber-900 hover:bg-amber-200/60 dark:text-amber-200 dark:hover:bg-amber-900/60"
          >
            <X className="h-4 w-4" />
          </Button>
        </motion.section>
      )}

      {/* Pro Expiry Alert */}
      {showExpiryNotice && (
        <motion.section
          variants={itemVariants}
          className={`flex flex-wrap items-center gap-3 rounded-2xl border p-4 shadow-soft ${
            isExpiringSoon ? "border-amber-300 bg-amber-50 text-amber-950" : "border-border bg-card"
          }`}
        >
          {isExpiringSoon ? (
            <AlertTriangle className="h-5 w-5 shrink-0" />
          ) : (
            <CalendarClock className="h-5 w-5 shrink-0 text-primary" />
          )}
          <div className="min-w-0 flex-1 text-sm">
            <div className="flex flex-wrap items-center gap-2 font-semibold">
              <span>
                {isTrial
                  ? daysLeft <= 0
                    ? tr("Your Pro trial ends today")
                    : isExpiringSoon
                      ? tr("Your Pro trial ends soon")
                      : tr("Your Pro trial is active")
                  : daysLeft <= 0
                    ? tr("Your Pro plan ends today")
                    : isExpiringSoon
                      ? tr("Your Pro plan ends soon")
                      : tr("Your Pro plan is active")}
              </span>
              {!isTrial && <Crown className="h-4 w-4 text-yellow-500" />}
            </div>
            <div className={isExpiringSoon ? "text-amber-900/80" : "text-muted-foreground"}>
              {daysLeft <= 0
                ? tr("Renew now to keep Pro features active.")
                : isExpiringSoon
                  ? daysLeft === 1
                    ? tr("1 day left. Renew to keep your Pro features.")
                    : tr("{days} days left. Renew to keep your Pro features.", { days: daysLeft })
                  : tr("Until {date}. We'll remind you before it ends.", { date: date(proUntil) })}
            </div>
          </div>
          <Button
            asChild
            variant={isExpiringSoon ? "outline" : "hero"}
            size="sm"
            className={isExpiringSoon ? "border-amber-400 bg-white" : undefined}
          >
            <Link to="/subscription">{isExpiringSoon ? tr("Renew") : tr("Manage")}</Link>
          </Button>
        </motion.section>
      )}

      <motion.section variants={itemVariants} aria-label={tr("Totals")}>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat
            icon={Eye}
            label={tr("Profile views")}
            value={totals?.views ?? 0}
            note={tr("{count} in the last 7 days", { count: weekViews })}
          />
          <Stat
            icon={MousePointerClick}
            label={tr("Link taps")}
            value={totals?.taps ?? 0}
            note={tr("{count} in the last 7 days", { count: weekTaps })}
          />
          <Stat
            icon={UserPlus}
            label={tr("Contacts saved")}
            value={totals?.saves ?? 0}
            note={tr("All time")}
          />
          <Stat icon={Link2} label={tr("Links")} value={counts.links} note={tr("On your card")} />
        </div>
      </motion.section>

      <motion.div variants={itemVariants} className="grid gap-4 lg:grid-cols-3">
        <section className="rounded-3xl border border-border bg-card p-4 shadow-soft sm:p-6 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold">{tr("Last 7 days")}</h2>
            <div className="flex gap-3 text-xs text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-sand" /> {tr("Views")}
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-primary" /> {tr("Taps")}
              </span>
            </div>
          </div>
          {weekViews + weekTaps > 0 ? (
            <ul className="mt-5 grid grid-cols-7 gap-1.5 sm:gap-3">
              {week.map((day) => (
                <li
                  key={day.key}
                  className="text-center"
                  aria-label={tr("{day}: {views} views, {taps} taps", {
                    day: date(day.date, { weekday: "long" }),
                    views: day.views,
                    taps: day.taps,
                  })}
                >
                  <div className="flex h-32 items-end justify-center gap-0.5 sm:gap-1">
                    <Bar value={day.views} max={weekMax} className="bg-sand" />
                    <Bar value={day.taps} max={weekMax} className="bg-primary" />
                  </div>
                  <div className="mt-2 text-xs font-medium text-muted-foreground">
                    {date(day.date, { weekday: "short" })}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <div className="mt-4 rounded-2xl bg-secondary/40 p-6 text-center">
              <p className="text-sm text-muted-foreground">
                {tr("No visits this week. Share your card to get some.")}
              </p>
              <Button asChild variant="hero" size="sm" className="mt-3">
                <Link to="/share">
                  <Share2 /> {tr("Share your card")}
                </Link>
              </Button>
            </div>
          )}
        </section>

        <section className="rounded-3xl border border-border bg-card p-4 shadow-soft sm:p-6">
          <h2 className="text-lg font-bold">{tr("Top links")}</h2>
          <p className="text-xs text-muted-foreground">{tr("Last 30 days")}</p>
          {topLinks.length > 0 ? (
            <ol className="mt-4 space-y-3">
              {topLinks.map((link) => (
                <li key={link.id}>
                  <div className="flex justify-between gap-3 text-sm">
                    <span className="truncate font-medium capitalize">{link.label}</span>
                    <span className="font-semibold tabular-nums">{num(link.count)}</span>
                  </div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-secondary">
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{ width: `${(link.count / topLinks[0].count) * 100}%` }}
                    />
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <p className="mt-4 text-sm text-muted-foreground">
              {tr("Your most tapped links will show up here.")}
            </p>
          )}
          <Link
            to="/links"
            className="mt-3 flex min-h-11 items-center justify-between text-sm font-semibold text-primary"
          >
            {tr("See all links")} <ArrowRight className="h-4 w-4" />
          </Link>
        </section>
      </motion.div>

      {/* Quick QR Dialog Modal */}
      <Dialog open={qrOpen} onOpenChange={setQrOpen}>
        <DialogContent className="sm:max-w-sm max-w-[90vw] p-6 text-center">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold">{tr("Scan to open my card")}</DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              {tr("Let someone point their phone camera at this code.")}
            </DialogDescription>
          </DialogHeader>

          {qrDataUrl && (
            <div className="my-4 flex justify-center">
              <div className="rounded-2xl border border-border bg-white p-3 shadow-soft">
                <img
                  src={qrDataUrl}
                  alt={tr("Quick QR Code")}
                  className="h-56 w-56 object-contain"
                />
              </div>
            </div>
          )}

          <div className="flex items-center justify-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleCopyLink}
              className="transition-smooth"
            >
              <Copy className="h-4 w-4" /> {tr("Copy Link")}
            </Button>
            <Button
              variant="hero"
              size="sm"
              onClick={handleDownloadQr}
              className="transition-smooth"
            >
              <Download className="h-4 w-4" /> {tr("Download")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {guide !== null && profile && user && (
        <FirstCardGuide
          userId={user.id}
          cardId={cardId}
          profile={profile}
          links={linksList}
          startAt={guide === "next" ? undefined : guide}
          onSaved={() => {
            void loadCard();
            void reloadCards();
          }}
          onClose={() => {
            localStorage.setItem(guideKey, "1");
            setGuide(null);
          }}
        />
      )}
    </motion.div>
  );
}

function CardAction({
  icon: Icon,
  label,
  href,
  onClick,
  primary = false,
}: {
  icon: typeof QrCode;
  label: string;
  href?: string;
  onClick?: () => void;
  primary?: boolean;
}) {
  const className = `flex min-h-16 flex-col items-center justify-center gap-1.5 rounded-2xl text-xs font-semibold transition-smooth active:scale-95 ${primary ? "bg-white text-[#190d30]" : "bg-white/10 text-white hover:bg-white/20"}`;
  const content = (
    <>
      <Icon className="h-5 w-5" /> {label}
    </>
  );
  return href ? (
    <a href={href} target="_blank" rel="noreferrer" className={className}>
      {content}
    </a>
  ) : (
    <button type="button" onClick={onClick} className={className}>
      {content}
    </button>
  );
}

function Stat({
  icon: Icon,
  label,
  value,
  note,
}: {
  icon: typeof Eye;
  label: string;
  value: number;
  note: string;
}) {
  return (
    <div className="rounded-2xl border border-border bg-card p-4 shadow-soft">
      <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
        <Icon className="h-4 w-4 shrink-0 text-primary" /> {label}
      </div>
      <div className="mt-2 font-display text-3xl font-bold tabular-nums">
        <AnimatedNumber value={value} />
      </div>
      <p className="mt-0.5 text-xs text-muted-foreground">{note}</p>
    </div>
  );
}

function Bar({ value, max, className }: { value: number; max: number; className: string }) {
  const { num } = useTr();
  return (
    <div className="flex h-full w-full max-w-5 flex-col items-center justify-end">
      {value > 0 && (
        <span className="mb-1 text-xs font-semibold tabular-nums text-muted-foreground">
          {num(value)}
        </span>
      )}
      <div
        className={`w-full rounded-t-md ${className}`}
        style={{ height: value > 0 ? `${Math.max(4, (value / max) * 82)}%` : "2px" }}
      />
    </div>
  );
}
