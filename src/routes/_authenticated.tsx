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
  const { user, loading } = useAuth();
  const { isAdmin, isPro, isTrial, proUntil } = useProStatus();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [trialDialogOpen, setTrialDialogOpen] = useState(false);
  const [usernameDialogOpen, setUsernameDialogOpen] = useState(false);
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const navItems = isAdmin
    ? [...nav, { to: "/admin" as const, label: "Admin", icon: ShieldCheck }]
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

        if (nextUsername) return;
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

  if (loading || !user)
    return (
      <div className="grid min-h-screen place-items-center text-muted-foreground">Loading…</div>
    );

  async function logout() {
    await supabase.auth.signOut();
    navigate({ to: "/" });
  }

  const trialDaysLeft = proUntil
    ? Math.max(0, Math.ceil((new Date(proUntil).getTime() - Date.now()) / 86400000))
    : 0;
  const expiryLabel = isTrial ? "trial" : "Pro";

  return (
    <div className="min-h-dvh bg-background">
      <header className="sticky top-0 z-30 border-b border-border bg-card/90 pt-safe backdrop-blur md:hidden">
        <div className="flex h-14 items-center justify-between px-4">
          <Link to="/dashboard" aria-label="Dashboard">
            <MyTapCardLogo size="sm" />
          </Link>
          <PlanBadge isAdmin={isAdmin} isPro={isPro} isTrial={isTrial} />
        </div>
      </header>

      <div className="flex">
        <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-border bg-card md:flex">
          <div className="flex h-16 items-center px-5">
            <Link to="/dashboard">
              <MyTapCardLogo size="md" />
            </Link>
          </div>
          <nav className="flex-1 space-y-1 overflow-y-auto p-3" aria-label="Main">
            {navItems.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                aria-current={isActive(item.to) ? "page" : undefined}
                className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-smooth ${isActive(item.to) ? "bg-gradient-primary text-primary-foreground shadow-soft" : "text-muted-foreground hover:bg-secondary hover:text-foreground"}`}
              >
                <item.icon className="h-4 w-4" /> {item.label}
              </Link>
            ))}
          </nav>
          <div className="space-y-2 p-3">
            <div className="flex items-center justify-between gap-2 rounded-xl bg-secondary/60 p-3 text-xs">
              <span className="truncate font-semibold">{user.email}</span>
              <PlanBadge isAdmin={isAdmin} isPro={isPro} isTrial={isTrial} />
            </div>
            <Button variant="outline" size="sm" className="w-full" onClick={logout}>
              <LogOut className="h-4 w-4" /> Sign out
            </Button>
          </div>
        </aside>

        <main className="min-w-0 flex-1">
          <div className="mx-auto max-w-4xl px-4 pb-28 pt-5 md:px-8 md:py-10">
            <Outlet />
          </div>
        </main>
      </div>

      <nav
        aria-label="Main"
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
              {tab.label}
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
            More
          </button>
        </div>
      </nav>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          side="bottom"
          className="max-h-[85dvh] overflow-y-auto rounded-t-3xl bg-card p-5 md:hidden"
        >
          <SheetTitle className="text-left text-lg">More</SheetTitle>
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
                <item.icon className="h-5 w-5" /> {item.label}
              </Link>
            ))}
          </div>
          <Button variant="outline" className="mt-4 w-full" onClick={logout}>
            <LogOut className="h-4 w-4" /> Sign out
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
            <DialogTitle>Set your username</DialogTitle>
            <DialogDescription>
              Your public card needs a username before people can open and share your profile link.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setUsernameDialogOpen(false)}>
              Later
            </Button>
            <Button asChild variant="hero" onClick={() => setUsernameDialogOpen(false)}>
              <Link to="/profile">Set username</Link>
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
            <DialogTitle>Your {expiryLabel} is ending soon</DialogTitle>
            <DialogDescription>
              {trialDaysLeft <= 0
                ? `Your ${expiryLabel} ends today. Keep Pro active to continue using Pro features without interruption.`
                : `Your ${expiryLabel} ends in ${trialDaysLeft} day${trialDaysLeft === 1 ? "" : "s"}. Keep Pro active to continue using Pro features without interruption.`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setTrialDialogOpen(false)}>
              Later
            </Button>
            <Button asChild variant="hero" onClick={() => setTrialDialogOpen(false)}>
              <Link to="/subscription">View options</Link>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

const tabClass = (active: boolean) =>
  `flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${active ? "text-primary" : "text-muted-foreground"}`;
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
  if (!isAdmin && !isPro) return null;
  return (
    <span className="shrink-0 rounded-full bg-secondary px-2.5 py-1 text-[11px] font-bold">
      {isAdmin ? "Admin" : isTrial ? "Trial" : "Pro"}
    </span>
  );
}
