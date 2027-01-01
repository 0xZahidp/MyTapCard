import { useState, type FormEvent } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Check, ChevronsUpDown, Crown, Plus } from "lucide-react";
import { toast } from "sonner";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MAX_CARDS, useCard, type CardInfo } from "@/hooks/use-card";
import { useTr } from "@/hooks/use-tr";
import { supabase } from "@/integrations/supabase/client";
import { initials } from "@/lib/card-accent";
import { cn } from "@/lib/utils";

function CardPhoto({ card, className }: { card: CardInfo | undefined; className?: string }) {
  return (
    <Avatar className={cn("h-8 w-8 shrink-0", className)}>
      <AvatarImage src={card?.avatar_url ?? undefined} alt="" />
      <AvatarFallback className="bg-gradient-primary text-xs font-bold text-primary-foreground">
        {initials(card?.display_name || card?.username) || "?"}
      </AvatarFallback>
    </Avatar>
  );
}

/** Chooses which card the signed-in pages show, and makes new ones. */
export function CardSwitcher({
  isPro,
  compact = false,
}: {
  isPro: boolean;
  /** Only the photo, for the top bar on phones */
  compact?: boolean;
}) {
  const { tr } = useTr();
  const navigate = useNavigate();
  const { cardId, cards, canHaveMore, selectCard, reloadCards } = useCard();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [name, setName] = useState("");
  const [creating, setCreating] = useState(false);
  const current = cards.find((card) => card.id === cardId);

  if (!canHaveMore || cards.length === 0) return null;

  const address = (card: CardInfo | undefined) =>
    card?.username ? `/${card.username}` : tr("No username yet");

  function startNewCard() {
    if (!isPro) {
      toast.info(tr("More cards are a Pro feature"));
      void navigate({ to: "/subscription" });
      return;
    }
    setName(cards[0]?.display_name ?? "");
    setDialogOpen(true);
  }

  async function create(event: FormEvent) {
    event.preventDefault();
    setCreating(true);
    const { data, error } = await supabase.rpc("create_card", { _name: name });
    if (error) {
      toast.error(tr(error.message));
      setCreating(false);
      return;
    }
    await reloadCards();
    setCreating(false);
    setDialogOpen(false);
    selectCard(data);
    toast.success(tr("Card created. Pick a username for it."));
    void navigate({ to: "/dashboard" });
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={tr("Switch card")}
          className={cn(
            "flex min-h-11 items-center gap-2 rounded-xl text-left outline-none transition-smooth hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring",
            compact ? "px-1.5" : "w-full border border-border p-2",
          )}
        >
          <CardPhoto card={current} />
          {!compact && (
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold">
                {current?.display_name || current?.username || tr("My card")}
              </span>
              <span className="block truncate text-xs text-muted-foreground">
                {address(current)}
              </span>
            </span>
          )}
          <ChevronsUpDown className="h-4 w-4 shrink-0 text-muted-foreground" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align={compact ? "end" : "start"} className="w-64">
          <DropdownMenuLabel>{tr("Your cards")}</DropdownMenuLabel>
          {cards.map((card) => (
            <DropdownMenuItem
              key={card.id}
              className="min-h-12 gap-2.5 focus:bg-secondary focus:text-foreground"
              onSelect={() => selectCard(card.id)}
            >
              <CardPhoto card={card} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">
                  {card.display_name || card.username || tr("My card")}
                </span>
                <span className="block truncate text-xs text-muted-foreground">
                  {address(card)}
                </span>
              </span>
              {card.id === cardId && <Check className="h-4 w-4 shrink-0 text-primary" />}
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            className="min-h-11 focus:bg-secondary focus:text-foreground"
            disabled={cards.length >= MAX_CARDS}
            onSelect={startNewCard}
          >
            <Plus className="h-4 w-4" />
            {cards.length >= MAX_CARDS ? tr("You can have up to 5 cards") : tr("New card")}
            {!isPro && <Crown className="ml-auto h-4 w-4 text-yellow-500" />}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={dialogOpen} onOpenChange={(open) => !creating && setDialogOpen(open)}>
        <DialogContent className="max-w-md">
          <form onSubmit={create} className="space-y-4">
            <DialogHeader>
              <DialogTitle>{tr("New card")}</DialogTitle>
              <DialogDescription>
                {tr(
                  "For example one for work and one for friends. Each card has its own link, design and visitors.",
                )}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-2">
              <Label htmlFor="new-card-name">{tr("Name on the card")}</Label>
              <Input
                id="new-card-name"
                value={name}
                maxLength={80}
                required
                onChange={(event) => setName(event.target.value)}
              />
            </div>
            <DialogFooter>
              <Button type="submit" variant="hero" disabled={creating || !name.trim()}>
                {creating ? tr("Creating…") : tr("Create card")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
