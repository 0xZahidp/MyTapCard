import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { BarChart3, Crown, Download, Eye, Loader2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  daysAgo,
  eventsToCsv,
  fetchEvents,
  fetchTotals,
  groupBySource,
  isTap,
  type CardEvent,
  type CardTotals,
} from "@/lib/analytics";
import { useTr } from "@/hooks/use-tr";

const TYPE_LABELS: Record<string, string> = {
  url: "Website",
  email: "Email",
  phone: "Phone",
  sms: "SMS",
  social: "Social",
};

interface NamedLink {
  id: string;
  label: string;
  type: string;
  platform: string | null;
}

export function LinkAnalytics({
  isPro,
  userId,
  links,
}: {
  isPro: boolean;
  userId: string;
  links: NamedLink[];
}) {
  const { tr } = useTr();
  const [totals, setTotals] = useState<CardTotals | null>(null);
  const [events, setEvents] = useState<CardEvent[]>([]);
  const [failed, setFailed] = useState(false);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (!isPro) return;
    let active = true;
    Promise.all([fetchTotals(userId), fetchEvents(userId, daysAgo(29))])
      .then(([nextTotals, nextEvents]) => {
        if (!active) return;
        setTotals(nextTotals);
        setEvents(nextEvents);
      })
      .catch((error) => {
        console.error("Error loading analytics:", error);
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [isPro, userId]);

  const sources = useMemo(() => groupBySource(events), [events]);
  const types = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const event of events) {
      if (isTap(event)) counts[event.link_type] = (counts[event.link_type] ?? 0) + 1;
    }
    return Object.entries(counts)
      .map(([key, count]) => ({ key, label: TYPE_LABELS[key] ?? key, count }))
      .sort((a, b) => b.count - a.count);
  }, [events]);

  async function downloadCsv() {
    setExporting(true);
    try {
      const all = await fetchEvents(userId);
      if (all.length === 0) {
        toast.info(tr("Nothing to download yet. Share your card first."));
        return;
      }
      const names = new Map(
        links.map((link) => [
          link.id,
          link.label.trim() || link.platform || TYPE_LABELS[link.type] || link.type,
        ]),
      );
      const url = URL.createObjectURL(
        new Blob([eventsToCsv(all, names)], { type: "text/csv;charset=utf-8" }),
      );
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `mytapcard-analytics-${new Date().toISOString().slice(0, 10)}.csv`;
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      toast.success(tr("{count} rows downloaded", { count: all.length }));
    } catch (error) {
      console.error("Error exporting analytics:", error);
      toast.error(tr("Couldn't download your analytics. Please try again."));
    } finally {
      setExporting(false);
    }
  }

  if (!isPro) {
    return (
      <section className="flex flex-wrap items-center gap-3 rounded-3xl border-2 border-dashed border-border bg-card/60 p-4 sm:p-5">
        <span className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-primary text-primary-foreground">
          <BarChart3 className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold">{tr("Detailed analytics")}</div>
          <p className="text-xs text-muted-foreground">
            {tr("See QR and NFC visits, taps by link type, and download a CSV.")}
          </p>
        </div>
        <Button asChild variant="hero" size="sm">
          <Link to="/subscription">
            <Crown className="h-4 w-4" /> {tr("Upgrade")}
          </Link>
        </Button>
      </section>
    );
  }

  return (
    <section className="rounded-3xl border border-border bg-card p-4 shadow-soft sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">{tr("Analytics")}</h2>
          <p className="text-xs text-muted-foreground">{tr("All-time totals")}</p>
        </div>
        <Button variant="outline" size="sm" onClick={downloadCsv} disabled={exporting}>
          {exporting ? <Loader2 className="animate-spin" /> : <Download />} {tr("CSV")}
        </Button>
      </div>

      {failed ? (
        <p className="mt-4 rounded-2xl bg-secondary/40 p-4 text-sm text-muted-foreground">
          {tr("Analytics couldn't be loaded. Refresh the page to try again.")}
        </p>
      ) : (
        <>
          <div className="mt-4 grid grid-cols-3 gap-2 sm:gap-3">
            <Total icon={Eye} label={tr("Views")} value={totals?.views} />
            <Total icon={BarChart3} label={tr("Taps")} value={totals?.taps} />
            <Total icon={UserPlus} label={tr("Saves")} value={totals?.saves} />
          </div>
          <div className="mt-6 grid gap-6 sm:grid-cols-2">
            <Breakdown
              title={tr("Where visitors came from")}
              empty={tr("No visits in the last 30 days.")}
              rows={sources.some((row) => row.count > 0) ? sources : []}
            />
            <Breakdown
              title={tr("Taps by link type")}
              empty={tr("No taps in the last 30 days.")}
              rows={types}
            />
          </div>
        </>
      )}
    </section>
  );
}

function Total({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Eye;
  label: string;
  value: number | undefined;
}) {
  const { num } = useTr();
  return (
    <div className="rounded-2xl bg-secondary/50 p-3 sm:p-4">
      <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        <Icon className="h-3.5 w-3.5" /> {label}
      </div>
      <div className="mt-1 text-2xl font-bold tabular-nums">
        {value === undefined ? "–" : num(value)}
      </div>
    </div>
  );
}

function Breakdown({
  title,
  empty,
  rows,
}: {
  title: string;
  empty: string;
  rows: Array<{ key: string; label: string; count: number }>;
}) {
  const { tr, num } = useTr();
  const max = Math.max(1, ...rows.map((row) => row.count));
  return (
    <div>
      <h3 className="text-sm font-semibold">{title}</h3>
      <p className="text-xs text-muted-foreground">{tr("Last 30 days")}</p>
      {rows.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ul className="mt-3 space-y-3">
          {rows.map((row) => (
            <li key={row.key}>
              <div className="flex justify-between text-sm">
                <span>{tr(row.label)}</span>
                <span className="font-semibold tabular-nums">{num(row.count)}</span>
              </div>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-secondary">
                <div
                  className="h-full rounded-full bg-primary"
                  style={{ width: `${(row.count / max) * 100}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
