import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { fontCss, fontLinks } from "@/lib/fonts";
import { PageLoader } from "@/components/brand/logo-loader";
import { supabase } from "@/integrations/supabase/client";
import { useCard } from "@/hooks/use-card";
import { useProStatus } from "@/hooks/use-pro";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { FolderPlus, Pencil, Plus, Sticker, Trash2, Type } from "lucide-react";
import { ReorderButtons } from "@/components/ui/reorder-buttons";
import { moveItem } from "@/lib/reorder";
import { savePositions, type MixedItem } from "@/lib/reorder-mixed";
import { deleteGroupRows, restoreGroup, restoreItem } from "@/lib/restore-item";
import { showUndo } from "@/lib/undo-toast";
import { CardEditor, type CardRow } from "@/components/cards/card-editor";
import { LinkAnalytics } from "@/components/analytics/link-analytics";
import { LinkEditor } from "@/components/links/link-editor";
import { QuickAdd } from "@/components/links/quick-add";
import { SortableList, type RowControls } from "@/components/links/sortable-row";
import type { DetectedLink } from "@/lib/detect-link";
import type { LinkRow } from "@/lib/link-platforms";
import { useTr } from "@/hooks/use-tr";

export const Route = createFileRoute("/_authenticated/links")({
  head: () => ({
    meta: [{ title: "Links — MyTapCard" }],
    links: fontLinks(GROUP_FONTS.map((f) => f.id)),
  }),
  component: LinksPage,
});

const GROUP_FONTS = [
  { id: "", name: "Default" },
  { id: "jakarta", name: "Plus Jakarta" },
  { id: "inter", name: "Inter" },
  { id: "poppins", name: "Poppins" },
  { id: "playfair", name: "Playfair" },
  { id: "space", name: "Space Grotesk" },
  { id: "mono", name: "Mono" },
];

/** Sent after an undo, because the page may have been left and opened again since the delete */
const LINKS_CHANGED = "mytapcard:links-changed";

interface Group {
  id: string;
  title: string;
  position: number;
  hidden: boolean;
  font_family: string | null;
  accent_from: string | null;
  accent_to: string | null;
}
function LinksPage() {
  const { tr } = useTr();
  const { cardId } = useCard();
  const { isPro, loading: proLoading } = useProStatus();
  const [groups, setGroups] = useState<Group[]>([]);
  const [links, setLinks] = useState<LinkRow[]>([]);
  const [cards, setCards] = useState<CardRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [openId, setOpenId] = useState<string | null>(null);
  // Order as last saved, and saves still running
  const savedPositions = useRef(new Map<string, number>());
  const saving = useRef<Promise<void>>(Promise.resolve());

  async function reload() {
    const [g, l, c] = await Promise.all([
      supabase.from("link_groups").select("*").eq("user_id", cardId).order("position"),
      supabase.from("links").select("*").eq("user_id", cardId).order("position"),
      supabase
        .from("link_cards" as any)
        .select("*")
        .eq("user_id", cardId)
        .order("position"),
    ]);
    setGroups((g.data ?? []) as Group[]);
    setLinks((l.data ?? []) as LinkRow[]);
    setCards((c.data ?? []) as any as CardRow[]);
    savedPositions.current = new Map(
      [...(l.data ?? []), ...((c.data ?? []) as any as CardRow[])].map((row) => [
        row.id,
        row.position,
      ]),
    );
    setLoading(false);
  }
  useEffect(() => {
    reload();
    window.addEventListener(LINKS_CHANGED, reload);
    return () => window.removeEventListener(LINKS_CHANGED, reload);
  }, [cardId]);

  async function addGroup() {
    const { error } = await supabase.from("link_groups").insert({
      user_id: cardId,
      title: tr("New group"),
      position: Math.max(-1, ...groups.map((g) => g.position)) + 1,
    });
    if (error) toast.error(error.message);
    else reload();
  }
  /** Goes after everything else; counting rows is not enough once some are deleted. */
  function nextPosition(groupId: string | null) {
    return Math.max(-1, ...scopeItems(groupId).map((item) => item.position)) + 1;
  }
  async function addLink(groupId: string | null, found?: DetectedLink) {
    const existing =
      found &&
      links.find(
        (l) => l.type === found.type && l.platform === found.platform && l.value === found.value,
      );
    if (existing) {
      setOpenId(existing.id);
      toast.info(tr("This link is already on your card."));
      return true;
    }
    await saving.current;
    const { data, error } = await supabase
      .from("links")
      .insert({
        user_id: cardId,
        group_id: groupId,
        label: found?.label ?? "",
        type: found?.type ?? "url",
        platform: found?.platform ?? null,
        value: found?.value ?? "",
        position: nextPosition(groupId),
      })
      .select("id")
      .single();
    if (error) {
      toast.error(error.message);
      return false;
    }
    await reload();
    // Open it only when there is something left to fill in or check
    setOpenId(!found || found.assumedCountry ? data.id : null);
    if (found?.assumedCountry) toast.info(tr("Check the country code of this number."));
    else if (found) toast.success(tr("Added to your card"));
    return true;
  }
  async function addCard(groupId: string | null) {
    await saving.current;
    const { data, error } = await supabase
      .from("link_cards")
      .insert({
        user_id: cardId,
        group_id: groupId,
        kind: "note",
        content: "",
        position: nextPosition(groupId),
      })
      .select("id")
      .single();
    if (error) {
      toast.error(error.message);
      return;
    }
    await reload();
    setOpenId(data.id);
  }

  /** Shows the new order right away, then saves the rows that moved. */
  function reorder(ids: string[]) {
    const place = new Map(ids.map((id, position) => [id, position]));
    const move = <T extends { id: string; position: number }>(rows: T[]) =>
      rows.map((row) => (place.has(row.id) ? { ...row, position: place.get(row.id)! } : row));
    setLinks(move);
    setCards(move);
    // One save at a time, so quick moves can't overwrite each other out of order
    saving.current = saving.current.then(async () => {
      const changed: MixedItem[] = ids
        .map((id, position) => ({
          id,
          position,
          table: links.some((l) => l.id === id) ? ("links" as const) : ("link_cards" as const),
        }))
        .filter((item) => savedPositions.current.get(item.id) !== item.position);
      const message = await savePositions(changed);
      if (message) {
        toast.error(tr("Couldn't save the new order: {error}", { error: message }));
        await reload();
        return;
      }
      for (const item of changed) savedPositions.current.set(item.id, item.position);
    });
  }

  async function updateGroup(id: string, patch: Partial<Group>) {
    setGroups((gs) => gs.map((g) => (g.id === id ? { ...g, ...patch } : g)));
    const { error } = await supabase.from("link_groups").update(patch).eq("id", id);
    if (error) toast.error(error.message);
  }
  async function updateLink(id: string, patch: Partial<LinkRow>) {
    setLinks((ls) => ls.map((l) => (l.id === id ? { ...l, ...patch } : l)));
    const { error } = await supabase.from("links").update(patch).eq("id", id);
    if (error) toast.error(error.message);
  }
  async function updateCard(id: string, patch: Partial<CardRow>) {
    setCards((cs) => cs.map((c) => (c.id === id ? { ...c, ...patch } : c)));
    const { error } = await supabase
      .from("link_cards" as any)
      .update(patch as any)
      .eq("id", id);
    if (error) toast.error(error.message);
  }
  /** Hides the group right away, deletes it, then offers to bring all of it back. */
  function deleteGroup(id: string) {
    const index = groups.findIndex((g) => g.id === id);
    setGroups((gs) => gs.filter((g) => g.id !== id));
    setLinks((ls) => ls.filter((l) => l.group_id !== id));
    setCards((cs) => cs.filter((c) => c.group_id !== id));
    saving.current = saving.current.then(async () => {
      const { deleted, error } = await deleteGroupRows(id, index);
      if (error) {
        toast.error(tr("Couldn't delete the group: {error}", { error }));
        // Some of it may be gone already, so put that back
        const undone = await restoreGroup(deleted);
        await reload();
        if (!undone.error) return;
      }
      const count = deleted.links.length + deleted.cards.length;
      showUndo(tr, count ? "Group and what was in it" : "Group", () => {
        const restored = saving.current.then(() => restoreGroup(deleted));
        saving.current = restored.then(() => undefined);
        return restored.then((result) => {
          if (!result.error) window.dispatchEvent(new Event(LINKS_CHANGED));
          return result;
        });
      });
    });
  }
  /** Hides the row right away, deletes it, then offers to bring it back. */
  function deleteItem(table: MixedItem["table"], row: LinkRow | CardRow) {
    const name = table === "links" ? "Link" : "Card";
    const index = scopeItems(row.group_id).findIndex(
      (item) => (item.kind === "link" ? item.link.id : item.card.id) === row.id,
    );
    if (table === "links") setLinks((ls) => ls.filter((l) => l.id !== row.id));
    else setCards((cs) => cs.filter((c) => c.id !== row.id));
    saving.current = saving.current.then(async () => {
      const { error } = await supabase
        .from(table as "links")
        .delete()
        .eq("id", row.id);
      if (error) {
        toast.error(tr("Couldn't delete it: {error}", { error: error.message }));
        await reload();
        return;
      }
      showUndo(tr, name, () => {
        const restored = saving.current.then(() => restoreItem({ table, row, index }));
        saving.current = restored.then(() => undefined);
        return restored.then(({ error, groupGone }) => {
          if (!error) window.dispatchEvent(new Event(LINKS_CHANGED));
          return { error, note: groupGone ? "outside its deleted group" : undefined };
        });
      });
    });
  }

  // Links and cards of one group (or none), in the order people see them
  function scopeItems(groupId: string | null) {
    const ls = links
      .filter((l) => l.group_id === groupId)
      .map((l) => ({ kind: "link" as const, position: l.position, link: l }));
    const cs = cards
      .filter((c) => c.group_id === groupId)
      .map((c) => ({ kind: "card" as const, position: c.position, card: c }));
    return [...ls, ...cs].sort((a, b) => a.position - b.position);
  }

  if (loading || proLoading) return <PageLoader />;

  const ungrouped = scopeItems(null);

  function renderRows(items: ReturnType<typeof scopeItems>) {
    const ids = items.map((it) => (it.kind === "link" ? it.link.id : it.card.id));
    return (
      <SortableList ids={ids} onReorder={reorder}>
        {items.map((it, index) => {
          const id = ids[index];
          const controls: RowControls = {
            index,
            total: ids.length,
            open: openId === id,
            onToggle: () => setOpenId((current) => (current === id ? null : id)),
            onMove: (delta) => {
              const target = index + delta;
              if (target < 0 || target >= ids.length) return;
              const next = [...ids];
              [next[index], next[target]] = [next[target], next[index]];
              reorder(next);
            },
          };
          return it.kind === "link" ? (
            <LinkEditor
              key={id}
              link={it.link}
              isPro={isPro}
              onChange={updateLink}
              onDelete={() => deleteItem("links", it.link)}
              controls={controls}
            />
          ) : (
            <CardEditor
              key={id}
              card={it.card}
              isPro={isPro}
              onChange={updateCard}
              onDelete={() => deleteItem("link_cards", it.card)}
              controls={controls}
            />
          );
        })}
      </SortableList>
    );
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold sm:text-3xl">{tr("Your links")}</h1>
        <p className="mt-1 text-sm text-muted-foreground sm:text-base">
          {tr("Tap a link to edit it. Drag the handle to change the order.")}
        </p>
      </header>

      <section className="rounded-3xl border border-border bg-card p-4 shadow-soft sm:p-6">
        <QuickAdd onAdd={(found) => addLink(null, found)} />
        <div className="mt-3 grid grid-cols-3 gap-2 sm:flex [&>button]:px-2 sm:[&>button]:px-3">
          <Button variant="outline" size="sm" onClick={() => addLink(null)}>
            <Pencil className="h-4 w-4" /> {tr("By hand")}
          </Button>
          <Button variant="outline" size="sm" onClick={() => addCard(null)}>
            <Sticker className="h-4 w-4" /> {tr("Text card")}
          </Button>
          <Button variant="outline" size="sm" onClick={addGroup}>
            <FolderPlus className="h-4 w-4" /> {tr("Group")}
          </Button>
        </div>
      </section>

      {groups.length === 0 && ungrouped.length === 0 && (
        <p className="rounded-3xl border-2 border-dashed border-border p-8 text-center text-sm text-muted-foreground">
          {tr("No links yet. Paste your first one above.")}
        </p>
      )}

      {ungrouped.length > 0 && renderRows(ungrouped)}

      {groups.map((g, gi) => {
        const items = scopeItems(g.id);
        return (
          <section
            key={g.id}
            className="rounded-3xl border border-border bg-secondary/30 p-3 sm:p-5"
          >
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <ReorderButtons
                index={gi}
                total={groups.length}
                onMove={async (delta) => {
                  const next = await moveItem(groups, gi, delta, "link_groups");
                  if (next) setGroups(next);
                }}
              />
              <Input
                value={g.title}
                onChange={(e) => updateGroup(g.id, { title: e.target.value })}
                className="min-w-0 flex-1 border-0 bg-transparent px-1 text-base font-semibold focus-visible:ring-0"
                style={{ fontFamily: fontCss(g.font_family) }}
              />
              <GroupStyleControls group={g} onChange={updateGroup} isPro={isPro} />
              <Switch
                checked={!g.hidden}
                onCheckedChange={(v) => updateGroup(g.id, { hidden: !v })}
              />
              <Button
                variant="ghost"
                size="icon"
                aria-label={tr("Delete group")}
                onClick={() => deleteGroup(g.id)}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
            <div className="space-y-3">
              {items.length > 0 && renderRows(items)}
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" onClick={() => addLink(g.id)}>
                  <Plus className="h-4 w-4" /> {tr("Add link")}
                </Button>
                <Button variant="outline" size="sm" onClick={() => addCard(g.id)}>
                  <Sticker className="h-4 w-4" /> {tr("Add card")}
                </Button>
              </div>
            </div>
          </section>
        );
      })}

      <LinkAnalytics isPro={isPro} userId={cardId} links={links} />
    </div>
  );
}

function GroupStyleControls({
  group,
  onChange,
  isPro,
}: {
  group: Group;
  onChange: (id: string, p: Partial<Group>) => void;
  isPro: boolean;
}) {
  const { tr } = useTr();
  const swatch =
    group.accent_from && group.accent_to
      ? `linear-gradient(135deg, ${group.accent_from}, ${group.accent_to})`
      : group.accent_from || "#94a3b8";
  return (
    <div className="flex items-center gap-1">
      <Popover>
        <PopoverTrigger asChild>
          <Button variant="ghost" size="icon" title={tr("Group font")}>
            <Type className="h-4 w-4" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-52 p-2">
          <div className="mb-1 flex items-center justify-between px-1">
            <span className="text-xs font-semibold text-muted-foreground">{tr("Group font")}</span>
            {group.font_family && (
              <button
                onClick={() => onChange(group.id, { font_family: null })}
                className="text-xs font-medium text-muted-foreground hover:text-foreground"
              >
                {tr("Reset")}
              </button>
            )}
          </div>
          <div className="space-y-1">
            {GROUP_FONTS.map((f) => (
              <button
                key={f.id}
                onClick={() => onChange(group.id, { font_family: f.id || null })}
                className={`block w-full rounded-md px-3 py-2 text-left text-sm transition-smooth ${(group.font_family ?? "") === f.id ? "bg-secondary font-semibold" : "hover:bg-secondary/60"}`}
                style={{ fontFamily: fontCss(f.id) }}
              >
                {tr(f.name)}
              </button>
            ))}
          </div>
        </PopoverContent>
      </Popover>
      <Popover>
        <PopoverTrigger asChild>
          <Button variant="ghost" size="icon" title={tr("Group color")}>
            <span
              className="h-4 w-4 rounded-full ring-1 ring-border"
              style={{ background: swatch }}
            />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-64 space-y-3 p-3">
          <div className="text-xs font-semibold text-muted-foreground">{tr("Group color")}</div>
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={group.accent_from || "#1B3C53"}
                onChange={(e) => onChange(group.id, { accent_from: e.target.value })}
                className="h-9 w-10 cursor-pointer rounded-md border border-border bg-transparent"
              />
              <Input
                value={group.accent_from ?? ""}
                onChange={(e) => onChange(group.id, { accent_from: e.target.value || null })}
                placeholder={tr("Pick a color")}
                className="h-9"
              />
            </div>
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-muted-foreground">
                  {tr("Gradient end")}
                </span>
                {!isPro && (
                  <span className="rounded-full bg-gradient-primary px-1.5 py-0.5 text-xs font-bold text-primary-foreground">
                    {tr("PRO")}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  disabled={!isPro}
                  value={group.accent_to || group.accent_from || "#456882"}
                  onChange={(e) => onChange(group.id, { accent_to: e.target.value })}
                  className="h-9 w-10 cursor-pointer rounded-md border border-border bg-transparent disabled:cursor-not-allowed disabled:opacity-50"
                />
                <Input
                  disabled={!isPro}
                  value={group.accent_to ?? ""}
                  onChange={(e) => onChange(group.id, { accent_to: e.target.value || null })}
                  placeholder={isPro ? tr("Gradient end") : tr("Upgrade for gradient")}
                  className="h-9"
                />
              </div>
            </div>
          </div>
          <div className="flex justify-between">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => onChange(group.id, { accent_from: null, accent_to: null })}
            >
              {tr("Reset")}
            </Button>
            <div className="h-9 w-20 rounded-md" style={{ background: swatch }} />
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}
