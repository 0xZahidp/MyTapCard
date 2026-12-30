import { useState } from "react";
import { ChevronLeft, ChevronRight, ExternalLink, Search, ShieldCheck } from "lucide-react";
import { PlanLabel } from "@/components/admin/plan-label";
import { planOf, shortDate, userName, type UserRow } from "@/components/admin/types";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";

const PAGE_SIZE = 15;
const DURATIONS = [
  { label: "1 month", days: 30 },
  { label: "3 months", days: 90 },
  { label: "6 months", days: 180 },
  { label: "1 year", days: 365 },
];
const FILTERS = [
  { id: "all", label: "All" },
  { id: "pro", label: "Pro" },
  { id: "trial", label: "Trial" },
  { id: "free", label: "Free" },
  { id: "admin", label: "Admins" },
] as const;
export type UserFilter = (typeof FILTERS)[number]["id"];

interface UsersPanelProps {
  users: UserRow[];
  /** Everyone in the database; more than `users` when there are too many to load */
  total: number;
  adminIds: Set<string>;
  myId: string;
  referrals: Record<string, number>;
  filter: UserFilter;
  onFilter: (filter: UserFilter) => void;
  busy: boolean;
  onGrant: (user: UserRow, days: number, label: string) => Promise<void>;
  onRevoke: (user: UserRow) => void;
  onAdmin: (user: UserRow, value: boolean) => void;
}

export function UsersPanel({
  users,
  total,
  adminIds,
  myId,
  referrals,
  filter,
  onFilter,
  busy,
  onGrant,
  onRevoke,
  onAdmin,
}: UsersPanelProps) {
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState<string | null>(null);

  const matches = (user: UserRow, id: UserFilter) =>
    id === "all" || (id === "admin" ? adminIds.has(user.id) : planOf(user) === id);
  const wanted = query.trim().toLowerCase().replace(/^@/, "");
  const found = users.filter(
    (user) =>
      matches(user, filter) &&
      (!wanted ||
        [user.display_name, user.username, user.id, user.referral_code].some((text) =>
          text?.toLowerCase().includes(wanted),
        )),
  );
  const pages = Math.max(1, Math.ceil(found.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const rows = found.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  const open = users.find((user) => user.id === openId);

  return (
    <div className="space-y-4">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          className="h-11 bg-card pl-9"
          aria-label="Search users"
          placeholder="Search name, username or referral code"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setPage(1);
          }}
        />
      </div>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:px-0">
        {FILTERS.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={filter === item.id}
            onClick={() => {
              onFilter(item.id);
              setPage(1);
            }}
            className={`h-9 shrink-0 rounded-full border px-3.5 text-sm font-medium transition-smooth ${filter === item.id ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-muted-foreground hover:text-foreground"}`}
          >
            {item.label} {users.filter((user) => matches(user, item.id)).length}
          </button>
        ))}
      </div>
      {total > users.length && (
        <p className="text-sm text-muted-foreground">
          Showing and searching the newest {users.length} of {total} users.
        </p>
      )}

      <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card shadow-soft">
        {rows.map((user) => (
          <li key={user.id}>
            <button
              type="button"
              onClick={() => setOpenId(user.id)}
              className="flex w-full items-center gap-3 px-4 py-3 text-left transition-smooth hover:bg-secondary/50"
            >
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5 font-medium">
                  <span className="truncate">{userName(user, user.id)}</span>
                  {adminIds.has(user.id) && (
                    <ShieldCheck className="h-4 w-4 shrink-0 text-primary" aria-label="Admin" />
                  )}
                </span>
                <span className="block truncate text-sm text-muted-foreground">
                  {user.username ? `@${user.username}` : "No username"} · joined{" "}
                  {shortDate(user.created_at)}
                </span>
              </span>
              <PlanLabel user={user} />
              <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
            </button>
          </li>
        ))}
        {rows.length === 0 && (
          <li className="p-8 text-center text-sm text-muted-foreground">No users found.</li>
        )}
      </ul>

      {pages > 1 && (
        <div className="flex items-center justify-between gap-2">
          <Button variant="outline" disabled={current <= 1} onClick={() => setPage(current - 1)}>
            <ChevronLeft /> Back
          </Button>
          <span className="text-sm text-muted-foreground">
            Page {current} of {pages}
          </span>
          <Button
            variant="outline"
            disabled={current >= pages}
            onClick={() => setPage(current + 1)}
          >
            Next <ChevronRight />
          </Button>
        </div>
      )}

      <Dialog open={!!open} onOpenChange={(value) => !value && setOpenId(null)}>
        <DialogContent className="max-w-md">
          {open && (
            <>
              <DialogHeader>
                <DialogTitle className="flex flex-wrap items-center gap-2 pr-6 text-left">
                  {userName(open, open.id)} <PlanLabel user={open} />
                </DialogTitle>
                <DialogDescription className="text-left">
                  {planOf(open) !== "free" && open.pro_until
                    ? `Pro until ${shortDate(open.pro_until)}. `
                    : ""}
                  {referrals[open.id] ?? 0} referrals.
                </DialogDescription>
              </DialogHeader>

              <div>
                <h3 className="mb-2 text-sm font-semibold">
                  {planOf(open) === "free" ? "Give Pro for" : "Add more Pro time"}
                </h3>
                <div className="grid grid-cols-2 gap-2">
                  {DURATIONS.map((item) => (
                    <Button
                      key={item.days}
                      variant="outline"
                      disabled={busy}
                      onClick={() => onGrant(open, item.days, item.label)}
                    >
                      {item.label}
                    </Button>
                  ))}
                </div>
              </div>

              <label className="flex items-center justify-between gap-4 rounded-xl bg-secondary/50 px-3 py-2.5">
                <span>
                  <span className="block text-sm font-medium">Admin</span>
                  <span className="block text-xs text-muted-foreground">
                    {open.id === myId
                      ? "You can't remove your own access here."
                      : "Can see every payment and change every user."}
                  </span>
                </span>
                <Switch
                  checked={adminIds.has(open.id)}
                  disabled={busy || open.id === myId}
                  onCheckedChange={(value) => onAdmin(open, value)}
                />
              </label>

              <div className="grid gap-2 sm:grid-cols-2">
                {open.username && (
                  <Button asChild variant="outline">
                    <a href={`/${open.username}`} target="_blank" rel="noreferrer">
                      <ExternalLink /> Open card
                    </a>
                  </Button>
                )}
                {planOf(open) !== "free" && (
                  <Button
                    variant="ghost"
                    className="text-destructive hover:text-destructive"
                    disabled={busy}
                    onClick={() => onRevoke(open)}
                  >
                    Remove Pro
                  </Button>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
