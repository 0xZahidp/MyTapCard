import { createFileRoute, Outlet, Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useAuth } from "@/hooks/use-auth";
import { useProStatus } from "@/hooks/use-pro";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { PageLoader } from "@/components/brand/logo-loader";
import { CardSwitcher } from "@/components/cards/card-switcher";
import { LanguageSwitch } from "@/components/language-switch";
import { CardProvider, useCard } from "@/hooks/use-card";
import { useSaveLanguage } from "@/hooks/use-save-language";
import { MyTapCardLogo } from "@/components/brand/mytapcard-logo";
import {
  User,
  Link2,
  QrCode,
  Eye,
  LogOut,
  LayoutDashboard,
  Mail,
  MoreHorizontal,
  Wallet,
  Palette,
  Settings as SettingsIcon,
  ShieldCheck,
  Crown,
  CalendarClock,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useTr } from "@/hooks/use-tr";

export const Route = createFileRoute("/_authenticated")({
  component: AuthLayout,
});

const nav = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/profile", label: "Profile", icon: User },
  { to: "/links", label: "Links", icon: Link2 },
  { to: "/financial", label: "Financial", icon: Wallet },
  { to: "/design", label: "Design", icon: Palette },
  { to: "/share", label: "Share", icon: QrCode },
  { to: "/signature", label: "Email signature", icon: Mail },
  { to: "/preview", label: "Preview", icon: Eye },
  { to: "/subscription", label: "Subscription", icon: Crown },
  { to: "/settings", label: "Settings", icon: SettingsIcon },
] as const;

// Phones: these sit in the bottom bar, everything else is under "More"
const TAB_ROUTES = ["/dashboard", "/links", "/share", "/profile"];
const tabs = [
  { to: "/dashboard", label: "Home", icon: LayoutDashboard },
  { to: "/links", label: "Links", icon: Link2 },
  { to: "/share", label: "Share", icon: QrCode },
  { to: "/profile", label: "Profile", icon: User },
] as const;

function AuthLayout() {
  const { tr } = useTr();
  const { user, loading } = useAuth();
  const { isAdmin, isPro, isTrial, proUntil } = useProStatus();
  const navigate = useNavigate();
  useSaveLanguage(user?.id);
  const [open, setOpen] = useState(false);
  const [trialDialogOpen, setTrialDialogOpen] = useState(false);
  const [usernameDialogOpen, setUsernameDialogOpen] = useState(false);
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const navItems = isAdmin
    ? [...nav, { to: "/admin" as const, label: tr("Admin"), icon: ShieldCheck }]
    : nav;
  const isActive = (to: string) => pathname === to || pathname.startsWith(`${to}/`);
  const moreItems = navItems.filter((item) => !TAB_ROUTES.includes(item.to));
  const moreActive = moreItems.some((item) => isActive(item.to));

  useEffect(() => {
    if (!loading && !user) {
      void navigate({ to: "/auth/login" });
    }
  }, [loading, navigate, user]);

  useEffect(() => {
    if (!user) return;

    let cancelled = false;
    supabase
      .from("profiles")
      .select("username")
      .eq("id", user.id)
      .maybeSingle()
      .then(({ data }) => {
        if (cancelled) return;
        const nextUsername = ((data as any)?.username as string | null | undefined) ?? null;

        // The dashboard has its own guide for this
        if (nextUsername || window.location.pathname === "/dashboard") return;
        const today = new Date().toISOString().slice(0, 10);
        const noticeKey = `username-missing-notice:${user.id}:${today}`;
        if (window.localStorage.getItem(noticeKey)) return;

        setUsernameDialogOpen(true);
        window.localStorage.setItem(noticeKey, "shown");
      });

    return () => {
      cancelled = true;
    };
  }, [user]);

  useEffect(() => {
    if (!user || !isPro || !proUntil) return;

    const expiresAt = new Date(proUntil).getTime();
    const daysLeft = Math.ceil((expiresAt - Date.now()) / 86400000);
    if (daysLeft < 0 || daysLeft > 3) return;

    const noticeKey = `pro-ending-dialog:${user.id}:${new Date(proUntil).toISOString().slice(0, 10)}`;
    if (window.localStorage.getItem(noticeKey)) return;

    setTrialDialogOpen(true);
    window.localStorage.setItem(noticeKey, "shown");
  }, [isPro, proUntil, user]);

  if (loading || !user) return <PageLoader fullScreen />;

  async function logout() {
    await supabase.auth.signOut();
    navigate({ to: "/" });
  }

  const trialDaysLeft = proUntil
    ? Math.max(0, Math.ceil((new Date(proUntil).getTime() - Date.now()) / 86400000))
    : 0;
  const expiryLabel = isTrial ? "trial" : "Pro";

  return (
    <CardProvider key={user.id} userId={user.id}>
      <div className="min-h-dvh bg-background">
        <header className="sticky top-0 z-30 border-b border-border bg-card/90 pt-safe backdrop-blur md:hidden">
          <div className="flex h-14 items-center justify-between px-4">
            <Link to="/dashboard" aria-label={tr("Dashboard")}>
              <MyTapCardLogo size="sm" />
            </Link>
            <div className="flex items-center gap-1">
              <PlanBadge isAdmin={isAdmin} isPro={isPro} isTrial={isTrial} />
              <CardSwitcher isPro={isPro} compact />
            </div>
          </div>
        </header>

        <div className="flex">
          <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-border bg-card md:flex">
            <div className="flex h-16 items-center px-5">
              <Link to="/dashboard">
                <MyTapCardLogo size="md" />
              </Link>
            </div>
            <div className="px-3">
              <CardSwitcher isPro={isPro} />
            </div>
            <nav className="flex-1 space-y-1 overflow-y-auto p-3" aria-label={tr("Main")}>
              {navItems.map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  aria-current={isActive(item.to) ? "page" : undefined}
                  className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-smooth ${isActive(item.to) ? "bg-gradient-primary text-primary-foreground shadow-soft" : "text-muted-foreground hover:bg-secondary hover:text-foreground"}`}
                >
                  <item.icon className="h-4 w-4" /> {tr(item.label)}
                </Link>
              ))}
            </nav>
            <div className="space-y-2 p-3">
              <div className="flex items-center justify-between gap-2 rounded-xl bg-secondary/60 p-3 text-xs">
                <span className="truncate font-semibold">{user.email}</span>
                <PlanBadge isAdmin={isAdmin} isPro={isPro} isTrial={isTrial} />
              </div>
              {pathname !== "/admin" && (
                <LanguageSwitch className="min-h-10 w-full rounded-xl text-sm text-muted-foreground hover:bg-secondary hover:text-foreground" />
              )}
              <Button variant="outline" size="sm" className="w-full" onClick={logout}>
                <LogOut className="h-4 w-4" /> {tr("Sign out")}
              </Button>
            </div>
          </aside>

          <main className="min-w-0 flex-1">
            <div className="mx-auto max-w-4xl px-4 pb-28 pt-5 md:px-8 md:py-10">
              <CardPages />
            </div>
          </main>
        </div>

        <nav
          aria-label={tr("Main")}
          className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 pb-safe backdrop-blur md:hidden"
        >
          <div className="mx-auto grid h-16 max-w-md grid-cols-5">
            {tabs.map((tab) => (
              <Link
                key={tab.to}
                to={tab.to}
                aria-current={isActive(tab.to) ? "page" : undefined}
                className={tabClass(isActive(tab.to))}
              >
                <span className={tabIconClass(isActive(tab.to))}>
                  <tab.icon className="h-5 w-5" />
                </span>
                {tr(tab.label)}
              </Link>
            ))}
            <button
              type="button"
              aria-haspopup="dialog"
              onClick={() => setOpen(true)}
              className={tabClass(moreActive)}
            >
              <span className={tabIconClass(moreActive)}>
                <MoreHorizontal className="h-5 w-5" />
              </span>
              {tr("More")}
            </button>
          </div>
        </nav>

        <Sheet open={open} onOpenChange={setOpen}>
          <SheetContent
            side="bottom"
            className="max-h-[85dvh] overflow-y-auto rounded-t-3xl bg-card p-5 md:hidden"
          >
            <SheetTitle className="text-left text-lg">{tr("More")}</SheetTitle>
            <SheetDescription className="truncate pr-8 text-left">{user.email}</SheetDescription>
            <div className="mt-4 grid grid-cols-3 gap-2">
              {moreItems.map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={() => setOpen(false)}
                  aria-current={isActive(item.to) ? "page" : undefined}
                  className={`flex min-h-24 flex-col items-center justify-center gap-2 rounded-2xl p-2 text-center text-xs font-medium ${isActive(item.to) ? "bg-gradient-primary text-primary-foreground" : "bg-secondary/60"}`}
                >
                  <item.icon className="h-5 w-5" /> {tr(item.label)}
                </Link>
              ))}
            </div>
            {pathname !== "/admin" && (
              <LanguageSwitch className="mt-4 min-h-11 w-full rounded-xl bg-secondary/60 text-sm" />
            )}
            <Button variant="outline" className="mt-2 w-full" onClick={logout}>
              <LogOut className="h-4 w-4" /> {tr("Sign out")}
            </Button>
            <div className="pb-safe" />
          </SheetContent>
        </Sheet>

        <Dialog open={usernameDialogOpen} onOpenChange={setUsernameDialogOpen}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <div className="mb-2 grid h-11 w-11 place-items-center rounded-xl bg-gradient-primary text-primary-foreground">
                <User className="h-5 w-5" />
              </div>
              <DialogTitle>{tr("Set your username")}</DialogTitle>
              <DialogDescription>
                {tr(
                  "Your public card needs a username before people can open and share your profile link.",
                )}
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={() => setUsernameDialogOpen(false)}>
                {tr("Later")}
              </Button>
              <Button asChild variant="hero" onClick={() => setUsernameDialogOpen(false)}>
                <Link to="/profile">{tr("Set username")}</Link>
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        <Dialog open={trialDialogOpen} onOpenChange={setTrialDialogOpen}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <div className="mb-2 grid h-11 w-11 place-items-center rounded-xl bg-gradient-gold text-foreground">
                <CalendarClock className="h-5 w-5" />
              </div>
              <DialogTitle>
                {tr(isTrial ? "Your Pro trial is ending soon" : "Your Pro plan is ending soon")}
              </DialogTitle>
              <DialogDescription>
                {trialDaysLeft <= 0
                  ? tr("It ends today. Renew to keep your Pro features.")
                  : trialDaysLeft === 1
                    ? tr("It ends tomorrow. Renew to keep your Pro features.")
                    : tr("It ends in {days} days. Renew to keep your Pro features.", {
                        days: trialDaysLeft,
                      })}
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={() => setTrialDialogOpen(false)}>
                {tr("Later")}
              </Button>
              <Button asChild variant="hero" onClick={() => setTrialDialogOpen(false)}>
                <Link to="/subscription">{tr("View options")}</Link>
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </CardProvider>
  );
}

/** Starts the page over for another card, so nothing of the previous one is left in it. */
function CardPages() {
  const { cardId } = useCard();
  return <Outlet key={cardId} />;
}

const tabClass = (active: boolean) =>
  `flex flex-col items-center justify-center gap-0.5 text-xs font-semibold ${active ? "text-primary" : "text-muted-foreground"}`;
const tabIconClass = (active: boolean) =>
  `grid h-7 w-12 place-items-center rounded-full transition-smooth ${active ? "bg-secondary" : ""}`;

function PlanBadge({
  isAdmin,
  isPro,
  isTrial,
}: {
  isAdmin: boolean;
  isPro: boolean;
  isTrial: boolean;
}) {
  const { tr } = useTr();
  if (!isAdmin && !isPro) return null;
  return (
    <span className="shrink-0 rounded-full bg-secondary px-2.5 py-1 text-xs font-bold">
      {isAdmin ? tr("Admin") : isTrial ? tr("Trial") : tr("Pro")}
    </span>
  );
}
