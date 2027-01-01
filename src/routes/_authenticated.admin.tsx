import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { CreditCard, Crown, Inbox, RefreshCw, ShieldCheck, UserPlus, Users } from "lucide-react";
import { ConfirmDialog, type Confirmation } from "@/components/admin/confirm-dialog";
import { MethodsPanel } from "@/components/admin/methods-panel";
import { isWaiting, ReviewPanel } from "@/components/admin/review-panel";
import {
  planOf,
  userName,
  type IntlPaymentRow,
  type ProPaymentMethod,
  type ReqRow,
  type UserRow,
} from "@/components/admin/types";
import { UsersPanel, type UserFilter } from "@/components/admin/users-panel";
import { PageLoader } from "@/components/brand/logo-loader";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({ meta: [{ title: "Admin — MyTapCard" }] }),
  component: AdminPage,
});

/** Only decides what to show. The database itself refuses changes from anyone who isn't an admin. */
function AdminPage() {
  const { user } = useAuth();
  const [access, setAccess] = useState<"loading" | "ok" | "deny" | "error">("loading");
  const [attempt, setAttempt] = useState(0);
  const userId = user?.id;

  useEffect(() => {
    if (!userId) return;
    let active = true;
    setAccess("loading");
    supabase
      .from("user_roles" as any)
      .select("role")
      .eq("user_id", userId)
      .then(({ data, error }) => {
        if (!active) return;
        if (error) return setAccess("error");
        setAccess((data as any[])?.some((row) => row.role === "admin") ? "ok" : "deny");
      });
    return () => {
      active = false;
    };
  }, [userId, attempt]);

  if (!userId || access === "loading") return <PageLoader label="Opening admin…" />;
  if (access === "ok") return <AdminHome myId={userId} />;
  return (
    <div className="rounded-3xl border border-border bg-card p-8 text-center shadow-soft">
      <ShieldCheck className="mx-auto h-8 w-8 text-muted-foreground" />
      <h1 className="mt-3 text-xl font-bold">
        {access === "deny" ? "Admins only" : "Couldn't check your access"}
      </h1>
      <p className="mt-1 text-sm text-muted-foreground">
        {access === "deny"
          ? `${user?.email ?? "This account"} isn't an admin.`
          : "Check your connection and try again."}
      </p>
      {access === "error" && (
        <Button className="mt-4" variant="outline" onClick={() => setAttempt((n) => n + 1)}>
          Try again
        </Button>
      )}
    </div>
  );
}

type Tab = "review" | "users" | "methods";
const WEEK = 7 * 86400000;

function AdminHome({ myId }: { myId: string }) {
  const [users, setUsers] = useState<UserRow[]>([]);
  const [totalUsers, setTotalUsers] = useState(0);
  const [requests, setRequests] = useState<ReqRow[]>([]);
  const [payments, setPayments] = useState<IntlPaymentRow[]>([]);
  const [methods, setMethods] = useState<ProPaymentMethod[]>([]);
  const [referrals, setReferrals] = useState<Record<string, number>>({});
  const [adminIds, setAdminIds] = useState<Set<string>>(new Set());
  const [problems, setProblems] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const busyRef = useRef(false);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [tab, setTab] = useState<Tab>("review");
  const [filter, setFilter] = useState<UserFilter>("all");

  async function reload() {
    setRefreshing(true);
    const [profiles, reqs, refs, roles, ways, intl] = await Promise.all([
      supabase
        .from("profiles")
        .select("*", { count: "exact" })
        .order("created_at", { ascending: false })
        .limit(1000),
      supabase
        .from("pro_requests" as any)
        .select(
          "id, user_id, status, message, kind, amount, currency, payment_ref, created_at, reviewed_at",
        )
        .order("created_at", { ascending: false }),
      supabase.from("referrals" as any).select("referrer_id"),
      supabase
        .from("user_roles" as any)
        .select("user_id, role")
        .eq("role", "admin"),
      supabase
        .from("pro_payment_methods" as any)
        .select("id, method, label, account, instructions, enabled, position")
        .order("position"),
      supabase
        .from("payments" as any)
        .select("*")
        .order("created_at", { ascending: false }),
    ]);
    // A part that fails keeps what it showed before, and is named at the top of the page
    if (!profiles.error) {
      const all = profiles.data ?? [];
      // One row for each person: extra cards belong to the first one
      const rows = all.filter((row) => !row.owner_id || row.owner_id === row.id);
      setUsers(rows as unknown as UserRow[]);
      setTotalUsers((profiles.count ?? all.length) - (all.length - rows.length));
    }
    if (!reqs.error) setRequests((reqs.data ?? []) as unknown as ReqRow[]);
    if (!intl.error) setPayments((intl.data ?? []) as unknown as IntlPaymentRow[]);
    if (!ways.error) setMethods((ways.data ?? []) as unknown as ProPaymentMethod[]);
    if (!roles.error)
      setAdminIds(new Set(((roles.data ?? []) as any[]).map((row) => row.user_id as string)));
    if (!refs.error) {
      const counts: Record<string, number> = {};
      for (const row of (refs.data ?? []) as any[])
        counts[row.referrer_id] = (counts[row.referrer_id] ?? 0) + 1;
      setReferrals(counts);
    }
    setProblems(
      [
        profiles.error && "users",
        reqs.error && "Pro requests",
        intl.error && "international payments",
        ways.error && "payment methods",
        roles.error && "admins",
        refs.error && "referrals",
      ].filter((item): item is string => !!item),
    );
    setLoading(false);
    setRefreshing(false);
  }
  useEffect(() => {
    void reload();
  }, []);

  /** Runs one change at a time: approving twice would add two years. */
  async function change(id: string, done: string, run: () => PromiseLike<string | null>) {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusyId(id);
    try {
      const error = await run();
      if (error) toast.error(error);
      else toast.success(done);
      await reload();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "That didn't work. Please try again.");
    } finally {
      busyRef.current = false;
      setBusyId(null);
    }
  }
  const rpc = async (name: string, params: Record<string, unknown>) =>
    (await supabase.rpc(name as any, params as any)).error?.message ?? null;

  const userMap = useMemo(() => new Map(users.map((user) => [user.id, user])), [users]);

  function decideRequest(row: ReqRow, action: "approve" | "reject") {
    const name = userName(userMap.get(row.user_id), row.user_id);
    if (action === "reject") {
      setConfirmation({
        title: "Reject this request?",
        text: `${name} won't get what they asked for. They can send a new request.`,
        action: "Reject",
        destructive: true,
        run: () =>
          change(row.id, "Request rejected", () =>
            rpc("reject_pro_request", { _request_id: row.id }),
          ),
      });
    } else if (row.kind === "cancel") {
      setConfirmation({
        title: `End Pro for ${name}?`,
        text: "They asked for this. Their Pro features stop now.",
        action: "End Pro",
        destructive: true,
        run: () =>
          change(row.id, "Pro ended", () => rpc("cancel_pro_request", { _request_id: row.id })),
      });
    } else {
      void change(row.id, `${name} has Pro for 1 more year`, () =>
        row.kind === "extend"
          ? rpc("extend_pro_request", { _request_id: row.id, _days: 365 })
          : rpc("approve_pro_request", { _request_id: row.id }),
      );
    }
  }

  function decidePayment(row: IntlPaymentRow, action: "approve" | "reject") {
    const send = (rejectionReason?: string) =>
      change(row.id, action === "approve" ? "Approved. Pro is on." : "Payment rejected", () =>
        reviewPayment(row.id, action, rejectionReason),
      );
    if (action === "approve") void send();
    else
      setConfirmation({
        title: "Reject this payment?",
        text: `Order ${row.order_id} from ${userName(userMap.get(row.user_id), row.user_id)}.`,
        action: "Reject",
        destructive: true,
        askReason: true,
        run: send,
      });
  }

  function setAdmin(user: UserRow, value: boolean) {
    const name = userName(user, user.id);
    setConfirmation({
      title: value ? `Make ${name} an admin?` : `Remove ${name} as admin?`,
      text: value
        ? "They can see every payment and receipt, and change every user, including you."
        : "They can no longer open this page.",
      action: value ? "Make admin" : "Remove admin",
      destructive: !value,
      run: () =>
        change(user.id, value ? "Admin added" : "Admin removed", async () => {
          const table = supabase.from("user_roles" as any);
          const { error } = value
            ? await table.insert({ user_id: user.id, role: "admin" } as any)
            : await table.delete().eq("user_id", user.id).eq("role", "admin");
          return error?.message ?? null;
        }),
    });
  }

  async function saveMethod(id: string, patch: Partial<ProPaymentMethod>) {
    const { error } = await supabase
      .from("pro_payment_methods" as any)
      .update(patch as any)
      .eq("id", id);
    if (error) {
      toast.error(`Not saved: ${error.message}`);
      return false;
    }
    setMethods((rows) => rows.map((row) => (row.id === id ? { ...row, ...patch } : row)));
    toast.success("Saved");
    return true;
  }

  async function addMethod(method: string, label: string) {
    // Starts turned off, so customers don't see it before it has a number
    const { error } = await supabase.from("pro_payment_methods" as any).insert({
      method,
      label,
      account: "",
      enabled: false,
      position: Math.max(-1, ...methods.map((row) => row.position)) + 1,
    } as any);
    if (error) toast.error(error.message);
    else {
      toast.success(`${label} added. Fill it in, then turn it on.`);
      await reload();
    }
  }

  if (loading) return <PageLoader label="Opening admin…" />;

  const waiting = [...requests, ...payments].filter((row) => isWaiting(row.status)).length;
  const openUsers = (next: UserFilter) => {
    setFilter(next);
    setTab("users");
  };

  return (
    <div className="space-y-5">
      <header className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold sm:text-3xl">Admin</h1>
          <p className="mt-1 text-muted-foreground">Payments, users and how people pay you.</p>
        </div>
        <Button
          variant="outline"
          size="icon"
          aria-label="Refresh"
          disabled={refreshing}
          onClick={reload}
        >
          <RefreshCw className={refreshing ? "animate-spin" : ""} />
        </Button>
      </header>

      {problems.length > 0 && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          Couldn't load: {problems.join(", ")}. The numbers below may be incomplete.
          <Button size="sm" variant="outline" disabled={refreshing} onClick={reload}>
            Try again
          </Button>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat icon={Inbox} label="To review" value={waiting} onClick={() => setTab("review")} />
        <Stat icon={Users} label="Users" value={totalUsers} onClick={() => openUsers("all")} />
        <Stat
          icon={Crown}
          label="On Pro"
          value={users.filter((user) => planOf(user) === "pro").length}
          onClick={() => openUsers("pro")}
        />
        <Stat
          icon={UserPlus}
          label="New this week"
          value={users.filter((u) => Date.now() - new Date(u.created_at).getTime() < WEEK).length}
          onClick={() => openUsers("all")}
        />
      </div>

      <Tabs value={tab} onValueChange={(value) => setTab(value as Tab)}>
        <TabsList className="grid h-11 w-full grid-cols-3 rounded-xl">
          <TabsTrigger value="review" className="h-full gap-1.5 rounded-lg px-1">
            To review
            {waiting > 0 && (
              <span className="min-w-5 rounded-full bg-primary px-1.5 text-xs leading-5 text-primary-foreground">
                {waiting}
              </span>
            )}
          </TabsTrigger>
          <TabsTrigger value="users" className="h-full rounded-lg px-1">
            Users
          </TabsTrigger>
          <TabsTrigger value="methods" className="h-full gap-1.5 rounded-lg px-1">
            <CreditCard className="hidden h-4 w-4 sm:block" /> Payments
          </TabsTrigger>
        </TabsList>
        <TabsContent value="review" className="mt-4">
          <ReviewPanel
            requests={requests}
            payments={payments}
            users={userMap}
            referrals={referrals}
            busyId={busyId}
            onRequest={decideRequest}
            onPayment={decidePayment}
          />
        </TabsContent>
        <TabsContent value="users" className="mt-4">
          <UsersPanel
            users={users}
            total={totalUsers}
            adminIds={adminIds}
            myId={myId}
            referrals={referrals}
            filter={filter}
            onFilter={setFilter}
            busy={!!busyId}
            onGrant={(user, days, label) =>
              change(user.id, `Added ${label} of Pro`, () =>
                rpc("admin_grant_pro", { _user_id: user.id, _days: days }),
              )
            }
            onRevoke={(user) =>
              setConfirmation({
                title: `Remove Pro from ${userName(user, user.id)}?`,
                text: "Their Pro time is deleted, and a short username may be changed to a longer one. Printed cards with the old username would stop working.",
                action: "Remove Pro",
                destructive: true,
                run: () =>
                  change(user.id, "Pro removed", () =>
                    rpc("admin_set_pro", { _user_id: user.id, _is_pro: false }),
                  ),
              })
            }
            onAdmin={setAdmin}
          />
        </TabsContent>
        {/* Stays in the page, so switching tabs doesn't lose what was typed */}
        <TabsContent value="methods" forceMount className="mt-4 data-[state=inactive]:hidden">
          <MethodsPanel methods={methods} onSave={saveMethod} onAdd={addMethod} />
        </TabsContent>
      </Tabs>

      <ConfirmDialog confirmation={confirmation} onClose={() => setConfirmation(null)} />
    </div>
  );
}

function Stat({
  icon: Icon,
  label,
  value,
  onClick,
}: {
  icon: typeof Users;
  label: string;
  value: number;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex items-center gap-3 rounded-2xl border border-border bg-card p-4 text-left shadow-soft transition-smooth hover:border-primary/40"
    >
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-secondary text-primary">
        <Icon className="h-5 w-5" />
      </span>
      <span className="min-w-0">
        <span className="block text-2xl font-bold leading-tight">{value.toLocaleString()}</span>
        <span className="block text-xs text-muted-foreground sm:text-sm">{label}</span>
      </span>
    </button>
  );
}

/** Returns an error message, or null when it worked. */
async function reviewPayment(
  paymentId: string,
  action: "approve" | "reject",
  rejectionReason?: string,
): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  let token = data.session?.access_token;
  if (!token || (data.session?.expires_at ?? 0) - Date.now() / 1000 < 60) {
    const { data: refreshed } = await supabase.auth.refreshSession();
    token = refreshed.session?.access_token ?? token;
  }
  if (!token) return "Your session ended. Please sign in again.";
  const response = await fetch("/api/payments/admin-review", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ paymentId, action, rejectionReason }),
  });
  const result = (await response.json()) as { ok?: boolean; error?: string };
  return response.ok && result.ok ? null : result.error || "The payment couldn't be reviewed.";
}
