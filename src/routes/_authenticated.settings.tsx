import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useProStatus } from "@/hooks/use-pro";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordField } from "@/components/ui/password-field";
import { useGlobalLoading } from "@/components/ui/loading-overlay";
import { Textarea } from "@/components/ui/textarea";
import {
  KeyRound,
  Link as LinkIcon,
  ShieldCheck,
  Sparkles,
  Crown,
  Copy,
  Gift,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { InstallApp } from "@/components/install-app";
import { YourData } from "@/components/settings/your-data";
import { LanguageAndEmails } from "@/components/settings/language-and-emails";
import { getOAuthRedirectUrl } from "@/lib/oauth";
import { useTr } from "@/hooks/use-tr";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({ meta: [{ title: "Settings — MyTapCard" }] }),
  component: SettingsPage,
});

function SettingsPage() {
  const { tr, date, num } = useTr();
  const { user } = useAuth();
  const { isPro, proUntil, referralCode } = useProStatus();
  const [currentPwd, setCurrentPwd] = useState("");
  const [pwd, setPwd] = useState("");
  const [pwd2, setPwd2] = useState("");
  const [savingPwd, setSavingPwd] = useState(false);
  const [linking, setLinking] = useState(false);
  const [unlinking, setUnlinking] = useState(false);
  const [identities, setIdentities] = useState<{ provider: string; id: string }[]>([]);
  const [reqMsg, setReqMsg] = useState("");
  const [reqStatus, setReqStatus] = useState<string | null>(null);
  const [referralPage, setReferralPage] = useState(1);
  const [referrals, setReferrals] = useState<
    Array<{
      id: string;
      referred_id: string;
      created_at: string;
      rewarded: boolean;
      name?: string | null;
    }>
  >([]);
  useGlobalLoading(savingPwd || linking || unlinking, "settings-actions");

  useEffect(() => {
    supabase.auth.getUserIdentities().then(({ data }) => {
      const ids = (data?.identities ?? []).map((i) => ({
        provider: i.provider,
        id: i.identity_id ?? i.id,
      }));
      setIdentities(ids);
    });
    if (user) {
      supabase
        .from("pro_requests" as any)
        .select("status")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(1)
        .then(({ data }) => setReqStatus((data as any[])?.[0]?.status ?? null));
      (async () => {
        const { data: refs } = await supabase
          .from("referrals" as any)
          .select("id, referred_id, created_at, rewarded")
          .eq("referrer_id", user.id)
          .order("created_at", { ascending: false });
        const list = (refs as any[]) ?? [];
        if (list.length === 0) {
          setReferrals([]);
          return;
        }
        const ids = list.map((r) => r.referred_id);
        const { data: profs } = await supabase
          .from("profiles")
          .select("id, display_name, username")
          .in("id", ids);
        const nameMap = new Map(
          ((profs as any[]) ?? []).map((p) => [p.id, p.display_name ?? p.username]),
        );
        setReferrals(list.map((r) => ({ ...r, name: nameMap.get(r.referred_id) ?? null })));
      })();
    }
  }, [user]);

  const referralCount = referrals.length;
  const monthRewards = referrals.filter(
    (r) => r.rewarded && Date.now() - new Date(r.created_at).getTime() < 30 * 86400000,
  ).length;
  const remainingThisMonth = Math.max(0, 10 - monthRewards);
  const referralsPerPage = 10;
  const referralPageCount = Math.max(1, Math.ceil(referrals.length / referralsPerPage));
  const visibleReferrals = referrals.slice(
    (referralPage - 1) * referralsPerPage,
    referralPage * referralsPerPage,
  );
  useEffect(() => {
    setReferralPage((page) => Math.min(page, referralPageCount));
  }, [referralPageCount]);

  async function requestPro() {
    if (!user) return;
    const { error } = await supabase
      .from("pro_requests" as any)
      .insert({ user_id: user.id, message: reqMsg } as any);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(tr("Request submitted — admins will review it."));
    setReqStatus("pending");
    setReqMsg("");
  }

  const referralUrl = referralCode
    ? `${typeof window !== "undefined" ? window.location.origin : ""}/auth/register?ref=${referralCode}`
    : "";
  function copyRef() {
    if (!referralUrl) return;
    navigator.clipboard.writeText(referralUrl);
    toast.success(tr("Referral link copied"));
  }

  const hasExistingPassword =
    user?.app_metadata?.provider === "email" ||
    ((user?.app_metadata?.providers as string[] | undefined)?.includes("email") ?? false) ||
    identities.some((i) => i.provider === "email") ||
    (!identities.length && user?.app_metadata?.provider !== "google");

  async function changePassword() {
    if (hasExistingPassword && !currentPwd) {
      toast.error(tr("Please enter your current password"));
      return;
    }
    if (pwd.length < 8) {
      toast.error(tr("Password must be at least 8 characters"));
      return;
    }
    if (pwd !== pwd2) {
      toast.error(tr("Passwords don't match"));
      return;
    }
    if (hasExistingPassword && currentPwd === pwd) {
      toast.error(tr("New password must be different from current password"));
      return;
    }

    setSavingPwd(true);

    if (hasExistingPassword && user?.email) {
      const { error: verifyError } = await supabase.auth.signInWithPassword({
        email: user.email,
        password: currentPwd,
      });

      if (verifyError) {
        setSavingPwd(false);
        toast.error(tr("Current password is incorrect"));
        return;
      }
    }

    const { error } = await supabase.auth.updateUser({ password: pwd });
    setSavingPwd(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    setCurrentPwd("");
    setPwd("");
    setPwd2("");
    toast.success(tr("Password updated successfully"));
  }

  async function linkGoogle() {
    setLinking(true);
    const { error } = await supabase.auth.linkIdentity({
      provider: "google",
      options: {
        redirectTo: getOAuthRedirectUrl("/settings"),
        queryParams: { prompt: "select_account" },
      },
    });
    if (error) {
      toast.error(error.message);
      setLinking(false);
      return;
    }

    toast.info(tr("Opening Google connection…"));
    setLinking(false);
  }

  async function unlinkGoogle() {
    setUnlinking(true);
    const { data } = await supabase.auth.getUserIdentities();
    const google = data?.identities?.find((i) => i.provider === "google");
    if (!google) {
      setUnlinking(false);
      return;
    }
    const { error } = await supabase.auth.unlinkIdentity(google);
    setUnlinking(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(tr("Google disconnected"));
    setIdentities((prev) => prev.filter((i) => i.provider !== "google"));
  }

  const hasGoogle = identities.some((i) => i.provider === "google");

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold sm:text-3xl">{tr("Settings")}</h1>
        <p className="mt-1 text-muted-foreground">
          {tr("Your plan, language, emails and how you sign in.")}
        </p>
      </header>

      <section className="rounded-3xl border border-border bg-card p-6 shadow-soft">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-semibold">
              <Sparkles className="h-4 w-4" /> {tr("Plan")}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {isPro
                ? tr("Pro features unlocked.")
                : tr("Free plan — request Pro to unlock everything.")}
              {proUntil && new Date(proUntil).getTime() > Date.now() && (
                <> {tr("Pro until {date}.", { date: date(proUntil) })}</>
              )}
            </p>
          </div>
          <div
            className={`rounded-full px-3 py-1 text-xs font-bold ${isPro ? "bg-gradient-gold text-foreground" : "bg-secondary text-foreground"}`}
          >
            {isPro ? (
              <>
                <Crown className="mr-1 inline h-3 w-3" /> {tr("PRO")}
              </>
            ) : (
              tr("FREE")
            )}
          </div>
        </div>
        {!isPro && (
          <div className="mt-4 space-y-2">
            <Label htmlFor="reqmsg">{tr("Request Pro upgrade")}</Label>
            <Textarea
              id="reqmsg"
              rows={2}
              value={reqMsg}
              onChange={(e) => setReqMsg(e.target.value)}
              placeholder={tr("Tell admins why you need Pro (optional)")}
            />
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs text-muted-foreground">
                {reqStatus === "pending"
                  ? tr("Your previous request is awaiting review.")
                  : reqStatus === "rejected"
                    ? tr("Last request was rejected — you can submit again.")
                    : tr("An admin will review your request.")}
              </span>
              <Button variant="hero" onClick={requestPro} disabled={reqStatus === "pending"}>
                <Crown className="h-4 w-4" />{" "}
                {reqStatus === "pending" ? tr("Pending…") : tr("Request Pro")}
              </Button>
            </div>
          </div>
        )}
      </section>

      {user && <LanguageAndEmails userId={user.id} />}

      <InstallApp />

      <section className="rounded-3xl border border-border bg-card p-6 shadow-soft">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <Gift className="h-4 w-4" /> {tr("Refer & earn")}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {tr("Get 3 days of Pro for each friend who signs up. Up to 10 rewards in 30 days.")}
        </p>
        <div className="mt-3 flex gap-2">
          <Input readOnly value={referralUrl} className="font-mono text-xs" />
          <Button variant="outline" onClick={copyRef}>
            <Copy className="h-4 w-4" /> {tr("Copy")}
          </Button>
        </div>
        <div className="mt-3 grid grid-cols-3 gap-3 text-center">
          <div className="rounded-xl bg-secondary/50 p-3">
            <div className="text-2xl font-bold">{num(referralCount)}</div>
            <div className="text-xs text-muted-foreground">{tr("Total referrals")}</div>
          </div>
          <div className="rounded-xl bg-secondary/50 p-3">
            <div className="text-2xl font-bold">{num(monthRewards)}</div>
            <div className="text-xs text-muted-foreground">{tr("Rewards this month")}</div>
          </div>
          <div className="rounded-xl bg-gradient-gold/40 p-3">
            <div className="text-2xl font-bold">{num(remainingThisMonth)}</div>
            <div className="text-xs text-muted-foreground">{tr("Remaining capacity")}</div>
          </div>
        </div>
        {referrals.length > 0 && (
          <div className="mt-4 overflow-hidden rounded-xl border border-border">
            <table className="w-full text-sm">
              <thead className="bg-secondary/50 text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 text-left">{tr("Friend")}</th>
                  <th className="px-3 py-2 text-left">{tr("Joined")}</th>
                  <th className="px-3 py-2 text-right">{tr("Reward")}</th>
                </tr>
              </thead>
              <tbody>
                {visibleReferrals.map((r) => (
                  <tr key={r.id} className="border-t border-border">
                    <td className="px-3 py-2">{r.name ?? r.referred_id.slice(0, 8)}</td>
                    <td className="px-3 py-2 text-muted-foreground">{date(r.created_at)}</td>
                    <td className="px-3 py-2 text-right">
                      {r.rewarded ? (
                        <span className="font-medium text-primary">{tr("+3 days Pro")}</span>
                      ) : (
                        <span className="text-muted-foreground">{tr("capped")}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="flex items-center justify-between gap-3 border-t border-border bg-secondary/30 px-3 py-2">
              <div className="text-xs text-muted-foreground">
                {tr("Page {page} of {total}", { page: referralPage, total: referralPageCount })}
              </div>
              <div className="flex gap-1">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setReferralPage((page) => Math.max(1, page - 1))}
                  disabled={referralPage <= 1}
                >
                  <ChevronLeft className="h-4 w-4" /> {tr("Prev")}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setReferralPage((page) => Math.min(referralPageCount, page + 1))}
                  disabled={referralPage >= referralPageCount}
                >
                  {tr("Next")} <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </div>
        )}
      </section>

      <section className="rounded-3xl border border-border bg-card p-6 shadow-soft">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <KeyRound className="h-4 w-4" /> {tr("Change password")}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {tr("Use at least 8 characters. We recommend a unique passphrase.")}
        </p>
        <div className="mt-4 space-y-3">
          {hasExistingPassword && (
            <div className="space-y-2">
              <Label htmlFor="current-pwd">{tr("Current password")}</Label>
              <PasswordField
                showLabel={tr("Show password")}
                hideLabel={tr("Hide password")}
                id="current-pwd"
                value={currentPwd}
                onChange={(e) => setCurrentPwd(e.target.value)}
                autoComplete="current-password"
                placeholder={tr("Enter your current password")}
              />
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="pwd">{tr("New password")}</Label>
              <PasswordField
                showLabel={tr("Show password")}
                hideLabel={tr("Hide password")}
                id="pwd"
                value={pwd}
                onChange={(e) => setPwd(e.target.value)}
                autoComplete="new-password"
                placeholder={tr("At least 8 characters")}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="pwd2">{tr("Confirm new password")}</Label>
              <PasswordField
                showLabel={tr("Show password")}
                hideLabel={tr("Hide password")}
                id="pwd2"
                value={pwd2}
                onChange={(e) => setPwd2(e.target.value)}
                autoComplete="new-password"
                placeholder={tr("Repeat new password")}
              />
            </div>
          </div>
        </div>
        <div className="mt-4 flex justify-end">
          <Button
            variant="hero"
            onClick={changePassword}
            disabled={savingPwd || (hasExistingPassword ? !currentPwd : false) || !pwd || !pwd2}
          >
            {savingPwd ? tr("Updating…") : tr("Update password")}
          </Button>
        </div>
      </section>

      <section className="rounded-3xl border border-border bg-card p-6 shadow-soft">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <LinkIcon className="h-4 w-4" /> {tr("Connected accounts")}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {tr("Sign in faster by linking your Google account.")}
        </p>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-secondary/30 p-4">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-card shadow-soft">
              <span className="text-lg font-bold">G</span>
            </div>
            <div>
              <div className="font-semibold">{tr("Google")}</div>
              <div className="text-xs text-muted-foreground">
                {hasGoogle ? tr("Connected") : tr("Not connected")}
              </div>
            </div>
          </div>
          {hasGoogle ? (
            <Button variant="outline" size="sm" onClick={unlinkGoogle} disabled={unlinking}>
              {unlinking ? tr("Disconnecting…") : tr("Disconnect")}
            </Button>
          ) : (
            <Button variant="hero" size="sm" onClick={linkGoogle} disabled={linking}>
              {linking ? tr("Opening…") : tr("Connect Google")}
            </Button>
          )}
        </div>
        <div className="mt-3 flex items-start gap-2 text-xs text-muted-foreground">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            {tr(
              "We never post on your behalf. Linking is used solely to let you sign in with one tap.",
            )}
          </span>
        </div>
      </section>

      {user && <YourData user={user} />}
    </div>
  );
}
