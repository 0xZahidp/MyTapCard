import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SortableRow, type RowControls } from "@/components/links/sortable-row";
import { MessageSquareQuote, Megaphone, StickyNote, Sparkles } from "lucide-react";
import { useTr } from "@/hooks/use-tr";

export interface CardRow {
  id: string;
  group_id: string | null;
  kind: string;
  title: string | null;
  content: string;
  author: string | null;
  image_url: string | null;
  cta_label: string | null;
  cta_url: string | null;
  bg_color: string | null;
  text_color: string | null;
  position: number;
  hidden: boolean;
}

const KIND_OPTIONS = [
  { value: "note", label: "Plain note", icon: StickyNote },
  { value: "quote", label: "Quote", icon: MessageSquareQuote },
  { value: "highlight", label: "Highlight", icon: Sparkles },
  { value: "ad", label: "Advertisement", icon: Megaphone },
];

export function CardEditor({
  card,
  onChange,
  onDelete,
  controls,
  isPro = false,
}: {
  card: CardRow;
  onChange: (id: string, patch: Partial<CardRow>) => void;
  onDelete: (id: string) => void;
  controls: RowControls;
  isPro?: boolean;
}) {
  const { tr } = useTr();
  const kind = KIND_OPTIONS.find((k) => k.value === card.kind) ?? KIND_OPTIONS[0];
  return (
    <SortableRow
      icon={<kind.icon className="h-4 w-4" />}
      title={card.title?.trim() || tr(kind.label)}
      subtitle={card.content.trim() || tr("Tap to write something")}
      shown={!card.hidden}
      onShownChange={(shown) => onChange(card.id, { hidden: !shown })}
      onDelete={() => onDelete(card.id)}
      controls={controls}
    >
      <div className="grid gap-2 sm:grid-cols-[160px_1fr]">
        <Select value={card.kind} onValueChange={(v) => onChange(card.id, { kind: v })}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {KIND_OPTIONS.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                <span className="flex items-center gap-2">
                  <o.icon className="h-3.5 w-3.5" /> {tr(o.label)}
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Input
          placeholder={tr("Title (optional)")}
          value={card.title ?? ""}
          onChange={(e) => onChange(card.id, { title: e.target.value || null })}
        />
      </div>
      <div className="mt-2 space-y-2">
        <Textarea
          rows={3}
          placeholder={card.kind === "quote" ? tr("“Your quote here…”") : tr("Card content…")}
          value={card.content}
          onChange={(e) => onChange(card.id, { content: e.target.value })}
        />

        {card.kind === "quote" && (
          <Input
            placeholder={tr("Author (optional)")}
            value={card.author ?? ""}
            onChange={(e) => onChange(card.id, { author: e.target.value || null })}
          />
        )}

        {card.kind === "ad" && (
          <>
            <Input
              placeholder={tr("Image URL (optional)")}
              value={card.image_url ?? ""}
              onChange={(e) => onChange(card.id, { image_url: e.target.value || null })}
            />
            <div className="grid gap-2 sm:grid-cols-2">
              <Input
                placeholder={tr("Button label (optional)")}
                value={card.cta_label ?? ""}
                onChange={(e) => onChange(card.id, { cta_label: e.target.value || null })}
              />
              <Input
                placeholder="https://link.com"
                value={card.cta_url ?? ""}
                onChange={(e) => onChange(card.id, { cta_url: e.target.value || null })}
              />
            </div>
          </>
        )}

        <div className="flex flex-wrap items-center gap-3">
          {(card.kind === "highlight" ||
            card.kind === "ad" ||
            card.kind === "note" ||
            card.kind === "quote") && (
            <label className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
              {" "}
              {tr("Background")}{" "}
              <input
                type="color"
                value={card.bg_color || "#1B3C53"}
                onChange={(e) => onChange(card.id, { bg_color: e.target.value })}
                className="h-7 w-9 cursor-pointer rounded border border-border bg-transparent"
              />
              {card.bg_color && (
                <button
                  onClick={() => onChange(card.id, { bg_color: null })}
                  className="text-xs underline"
                >
                  {tr("Reset")}
                </button>
              )}
            </label>
          )}
          <label
            className={`flex items-center gap-2 text-xs font-medium ${isPro ? "text-muted-foreground" : "text-muted-foreground/60"}`}
          >
            <span className="flex items-center gap-1">
              {" "}
              {tr("Text")}{" "}
              {!isPro && (
                <span className="rounded-full bg-gradient-primary px-1.5 py-0.5 text-xs font-bold text-primary-foreground">
                  {tr("PRO")}
                </span>
              )}
            </span>
            <input
              type="color"
              disabled={!isPro}
              value={card.text_color || "#ffffff"}
              onChange={(e) => onChange(card.id, { text_color: e.target.value })}
              className="h-7 w-9 cursor-pointer rounded border border-border bg-transparent disabled:cursor-not-allowed disabled:opacity-50"
            />
            {card.text_color && isPro && (
              <button
                onClick={() => onChange(card.id, { text_color: null })}
                className="text-xs underline"
              >
                {tr("Reset")}
              </button>
            )}
          </label>
        </div>
      </div>
    </SortableRow>
  );
}
