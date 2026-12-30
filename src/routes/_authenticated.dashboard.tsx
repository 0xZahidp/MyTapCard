import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import QRCode from "qrcode";
import { motion, type Variants } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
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
import { OnboardingWizard } from "@/components/onboarding-wizard";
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

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({ meta: [{ title: "Dashboard — MyTapCard" }] }),
  component: DashboardPage,
});

// Lightweight, 60fps Native Number Counter (Zero bundle weight)
function AnimatedNumber({ value }: { value: number }) {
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

  return <span>{displayValue.toLocaleString()}</span>;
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
  const { user } = useAuth();
  const { isPro, isTrial, proUntil } = useProStatus();
  const [profile, setProfile] = useState<any>(null);
  const [counts, setCounts] = useState({ links: 0, financial: 0 });
  const [totals, setTotals] = useState<CardTotals>({ views: 0, taps: 0, saves: 0 });
  const [events, setEvents] = useState<CardEvent[]>([]);
  const [linksList, setLinksList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [qrOpen, setQrOpen] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [wizardOpen, setWizardOpen] = useState(false);
  const [domainNoticeDismissed, setDomainNoticeDismissed] = useState(() => {
    if (typeof window === "undefined") return false;
    return window.localStorage.getItem("mytapcard_domain_notice_dismissed_v1") === "1";
  });

  useEffect(() => {
    if (!user) return;
    (async () => {
      try {
        const [{ data: p }, { count: lc }, { count: fc }, { data: lData }] = await Promise.all([
          supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
          supabase
            .from("links")
            .select("id", { count: "exact", head: true })
            .eq("user_id", user.id),
          supabase
            .from("financial_methods")
            .select("id", { count: "exact", head: true })
            .eq("user_id", user.id),
          supabase.from("links").select("id, label, type, platform, value").eq("user_id", user.id),
        ]);

        setProfile(p);
        setCounts({ links: lc ?? 0, financial: fc ?? 0 });
        setLinksList(lData ?? []);
      } catch (err) {
        console.error("Error loading dashboard data:", err);
      } finally {
        setLoading(false);
      }
    })();

    // Loaded separately so the page doesn't wait for analytics
    Promise.all([fetchTotals(user.id), fetchEvents(user.id, daysAgo(29))])
      .then(([nextTotals, nextEvents]) => {
        setTotals(nextTotals);
        setEvents(nextEvents);
      })
      .catch((err) => {
        console.error("Error loading analytics:", err);
        toast.error("Your analytics couldn't be loaded.");
      });
  }, [user]);

  const publicUrl = profile?.username ? `${window.location.origin}/${profile.username}` : null;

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
        return { id, count, label: link?.label || link?.platform || link?.type || "Deleted link" };
      })
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
  }, [events, linksList]);

  // Profile setup checklist
  const checklist = useMemo(() => {
    return [
      {
        id: "username",
        label: "Set unique username",
        done: Boolean(profile?.username),
        to: "/profile",
      },
      {
        id: "avatar",
        label: "Add profile picture",
        done: Boolean(profile?.avatar_url),
        to: "/profile",
      },
      {
        id: "links",
        label: "Add 2+ contact or social links",
        done: counts.links >= 2,
        to: "/links",
      },
      {
        id: "financial",
        label: "Connect payment or crypto method",
        done: counts.financial >= 1,
        to: "/financial",
      },
    ];
  }, [profile, counts]);

  const completedSteps = checklist.filter((c) => c.done).length;
  const isProfileComplete = completedSteps === checklist.length;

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
    toast.success("Card link copied to clipboard");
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
          {profile?.display_name ? `Hi, ${profile.display_name.split(" ")[0]}` : "Welcome"}
        </h1>
        <Button variant="ghost" size="sm" onClick={() => setWizardOpen(true)}>
          <Sparkles className="text-primary" /> Guide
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
              <CardAction icon={QrCode} label="Show QR" onClick={() => setQrOpen(true)} primary />
              <CardAction icon={Copy} label="Copy link" onClick={handleCopyLink} />
              <CardAction icon={ExternalLink} label="Open" href={publicUrl} />
            </div>
          </div>
        ) : (
          <div className="rounded-3xl border border-dashed border-border bg-card p-6">
            <h2 className="text-lg font-semibold">Pick your username</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              It becomes the link to your card, so you can start sharing.
            </p>
            <Button asChild variant="hero" className="mt-4">
              <Link to="/profile">Set username</Link>
            </Button>
          </div>
        )}
      </motion.section>

      {/* Domain Migration Warning */}
      {!domainNoticeDismissed && (
        <motion.section
          variants={itemVariants}
          role="alert"
          className="relative flex flex-col gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 pr-11 text-amber-950 shadow-soft dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-100 sm:flex-row sm:items-center sm:justify-between sm:pr-12"
        >
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Dismiss domain notice"
            onClick={dismissDomainNotice}
            className="absolute right-2.5 top-2.5 h-8 w-8 text-amber-900 hover:bg-amber-200/60 dark:text-amber-200 dark:hover:bg-amber-900/60"
          >
            <X className="h-4 w-4" />
          </Button>
          <div className="flex min-w-0 items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
            <div className="min-w-0 flex-1 text-sm">
              <div className="font-semibold leading-snug">
                Domain Updated: Switch your shared link to mytapcard.space
              </div>
              <p className="mt-1 text-xs leading-relaxed text-amber-900/85 dark:text-amber-200/85 sm:text-sm">
                <span className="font-mono font-medium">mytapcard.online</span> expires on{" "}
                <strong>January 21, 2027</strong>. Please update your shared links, bios, and QR/NFC
                cards
                {newDomainUrl ? (
                  <>
                    {" "}
                    to:{" "}
                    <span className="break-all font-mono font-semibold underline underline-offset-2">
                      {newDomainUrl}
                    </span>
                  </>
                ) : (
                  "."
                )}
              </p>
            </div>
          </div>
          <div className="flex w-full flex-wrap items-center gap-2 pl-8 sm:w-auto sm:shrink-0 sm:pl-0">
            {newDomainUrl && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="flex-1 border-amber-400 bg-white text-amber-950 hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-900/50 dark:text-amber-100 sm:flex-initial"
                onClick={() => {
                  navigator.clipboard.writeText(newDomainUrl);
                  toast.success("New mytapcard.space link copied");
                }}
              >
                <Copy className="h-3.5 w-3.5" /> Copy New Link
              </Button>
            )}
            <Button
              asChild
              variant="outline"
              size="sm"
              className="flex-1 border-amber-400 bg-white text-amber-950 hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-900/50 dark:text-amber-100 sm:flex-initial"
            >
              <Link to="/share">Share &amp; QR</Link>
            </Button>
          </div>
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
                Your {expiryLabel}{" "}
                {daysLeft <= 0 ? "expires today" : isExpiringSoon ? "expires soon" : "is active"}
              </span>
              {!isTrial && <Crown className="h-4 w-4 text-yellow-500" />}
            </div>
            <div className={isExpiringSoon ? "text-amber-900/80" : "text-muted-foreground"}>
              {daysLeft <= 0
                ? "Renew now to keep Pro features active."
                : isExpiringSoon
                  ? `${daysLeft} day${daysLeft === 1 ? "" : "s"} left. Upgrade or renew to avoid losing Pro features.`
                  : `Expires on ${new Date(proUntil).toLocaleDateString()}. We'll alert you again when it gets close.`}
            </div>
          </div>
          <Button
            asChild
            variant={isExpiringSoon ? "outline" : "hero"}
            size="sm"
            className={isExpiringSoon ? "border-amber-400 bg-white" : undefined}
          >
            <Link to="/subscription">{isExpiringSoon ? "Renew" : "Manage"}</Link>
          </Button>
        </motion.section>
      )}

      <motion.section variants={itemVariants} aria-label="Totals">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat
            icon={Eye}
            label="Profile views"
            value={totals.views}
            note={`${weekViews.toLocaleString()} in the last 7 days`}
          />
          <Stat
            icon={MousePointerClick}
            label="Link taps"
            value={totals.taps}
            note={`${weekTaps.toLocaleString()} in the last 7 days`}
          />
          <Stat icon={UserPlus} label="Contacts saved" value={totals.saves} note="All time" />
          <Stat icon={Link2} label="Links" value={counts.links} note="On your card" />
        </div>
      </motion.section>

      <motion.div variants={itemVariants} className="grid gap-4 lg:grid-cols-3">
        <section className="rounded-3xl border border-border bg-card p-4 shadow-soft sm:p-6 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold">Last 7 days</h2>
            <div className="flex gap-3 text-xs text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-sand" /> Views
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-primary" /> Taps
              </span>
            </div>
          </div>
          {weekViews + weekTaps > 0 ? (
            <ul className="mt-5 grid grid-cols-7 gap-1.5 sm:gap-3">
              {week.map((day) => (
                <li
                  key={day.key}
                  className="text-center"
                  aria-label={`${day.date.toLocaleDateString(undefined, { weekday: "long" })}: ${day.views} views, ${day.taps} taps`}
                >
                  <div className="flex h-32 items-end justify-center gap-0.5 sm:gap-1">
                    <Bar value={day.views} max={weekMax} className="bg-sand" />
                    <Bar value={day.taps} max={weekMax} className="bg-primary" />
                  </div>
                  <div className="mt-2 text-[11px] font-medium text-muted-foreground">
                    {day.date.toLocaleDateString(undefined, { weekday: "short" })}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <div className="mt-4 rounded-2xl bg-secondary/40 p-6 text-center">
              <p className="text-sm text-muted-foreground">
                No visits this week. Share your card to get some.
              </p>
              <Button asChild variant="hero" size="sm" className="mt-3">
                <Link to="/share">
                  <Share2 /> Share your card
                </Link>
              </Button>
            </div>
          )}
        </section>

        <section className="rounded-3xl border border-border bg-card p-4 shadow-soft sm:p-6">
          <h2 className="text-lg font-bold">Top links</h2>
          <p className="text-xs text-muted-foreground">Last 30 days</p>
          {topLinks.length > 0 ? (
            <ol className="mt-4 space-y-3">
              {topLinks.map((link) => (
                <li key={link.id}>
                  <div className="flex justify-between gap-3 text-sm">
                    <span className="truncate font-medium capitalize">{link.label}</span>
                    <span className="font-semibold tabular-nums">{link.count}</span>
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
              Your most tapped links will show up here.
            </p>
          )}
          <Link
            to="/links"
            className="mt-3 flex min-h-11 items-center justify-between text-sm font-semibold text-primary"
          >
            See all links <ArrowRight className="h-4 w-4" />
          </Link>
        </section>
      </motion.div>

      {/* Card Setup Checklist (if not 100% complete) */}
      {!loading && !isProfileComplete && (
        <motion.section
          variants={itemVariants}
          className="rounded-3xl border border-border bg-card p-5 sm:p-6 shadow-soft"
        >
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-primary" />
                <h2 className="text-base font-bold">Card Setup Checklist</h2>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                Complete these steps so your public profile looks professional when tapped.
              </p>
            </div>
            <span className="text-xs font-semibold text-primary">
              {completedSteps} of {checklist.length} Complete
            </span>
          </div>

          {/* Progress bar with smooth width reveal */}
          <div className="mt-3 h-2 w-full rounded-full bg-secondary overflow-hidden">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${(completedSteps / checklist.length) * 100}%` }}
              transition={{ duration: 0.5, ease: "easeOut" }}
              className="h-full bg-gradient-primary rounded-full"
            />
          </div>

          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            {checklist.map((item) => (
              <Link
                key={item.id}
                to={item.to}
                className="flex items-center justify-between rounded-xl border border-border/60 bg-secondary/30 p-3 hover:bg-secondary/60 hover:border-primary/40 transition-colors"
              >
                <div className="flex items-center gap-2.5 text-xs font-medium">
                  {item.done ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  ) : (
                    <Circle className="h-4 w-4 text-muted-foreground shrink-0" />
                  )}
                  <span
                    className={item.done ? "line-through text-muted-foreground" : "text-foreground"}
                  >
                    {item.label}
                  </span>
                </div>
                {!item.done && <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />}
              </Link>
            ))}
          </div>
        </motion.section>
      )}

      {/* Quick QR Dialog Modal */}
      <Dialog open={qrOpen} onOpenChange={setQrOpen}>
        <DialogContent className="sm:max-w-sm max-w-[90vw] p-6 text-center">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold">Scan to open my card</DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Let someone point their phone camera at this code.
            </DialogDescription>
          </DialogHeader>

          {qrDataUrl && (
            <div className="my-4 flex justify-center">
              <div className="rounded-2xl border border-border bg-white p-3 shadow-soft">
                <img src={qrDataUrl} alt="Quick QR Code" className="h-56 w-56 object-contain" />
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
              <Copy className="h-4 w-4" /> Copy Link
            </Button>
            <Button
              variant="hero"
              size="sm"
              onClick={handleDownloadQr}
              className="transition-smooth"
            >
              <Download className="h-4 w-4" /> Download
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* New User Onboarding Wizard */}
      <OnboardingWizard
        userId={user?.id}
        hasCompletedProfile={!!profile?.username}
        forceOpen={wizardOpen}
        onClose={() => setWizardOpen(false)}
      />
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
  return (
    <div className="flex h-full w-full max-w-5 flex-col items-center justify-end">
      {value > 0 && (
        <span className="mb-1 text-[10px] font-semibold tabular-nums text-muted-foreground">
          {value}
        </span>
      )}
      <div
        className={`w-full rounded-t-md ${className}`}
        style={{ height: value > 0 ? `${Math.max(4, (value / max) * 82)}%` : "2px" }}
      />
    </div>
  );
}
