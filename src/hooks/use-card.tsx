import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { PageLoader } from "@/components/brand/logo-loader";
import { supabase } from "@/integrations/supabase/client";
import { isMissingColumn } from "@/lib/missing-column";

export const MAX_CARDS = 5;

export interface CardInfo {
  id: string;
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
}

interface CardContextValue {
  /** The card that is being edited. The first card has the same id as the account. */
  cardId: string;
  isMainCard: boolean;
  cards: CardInfo[];
  /** False until the SQL for more cards has been run */
  canHaveMore: boolean;
  selectCard: (id: string) => void;
  /** Reads the names and photos again, after they changed */
  reloadCards: () => Promise<void>;
}

const CardContext = createContext<CardContextValue | null>(null);

const FIELDS = "id, username, display_name, avatar_url";

export function CardProvider({ userId, children }: { userId: string; children: ReactNode }) {
  const storageKey = `mytapcard_card:${userId}`;
  const [cardId, setCardId] = useState(() => localStorage.getItem(storageKey) ?? userId);
  const [cards, setCards] = useState<CardInfo[] | null>(null);
  const [canHaveMore, setCanHaveMore] = useState(false);

  const selectCard = useCallback(
    (id: string) => {
      setCardId(id);
      localStorage.setItem(storageKey, id);
    },
    [storageKey],
  );

  const reloadCards = useCallback(async () => {
    const mine = await supabase
      .from("profiles")
      .select(FIELDS)
      .eq("owner_id", userId)
      .order("created_at");
    let found = mine.data;
    if (isMissingColumn(mine.error)) {
      found = (await supabase.from("profiles").select(FIELDS).eq("id", userId)).data;
    } else if (!mine.error) setCanHaveMore(true);

    const list = found ?? [];
    setCards([...list].sort((a, b) => Number(b.id === userId) - Number(a.id === userId)));
    // The card was deleted on another device, or belongs to someone who used this browser before
    setCardId((current) =>
      current === userId || list.some((card) => card.id === current) ? current : userId,
    );
  }, [userId]);

  useEffect(() => {
    void reloadCards();
  }, [reloadCards]);

  const value = useMemo(
    () => ({
      cardId,
      isMainCard: cardId === userId,
      cards: cards ?? [],
      canHaveMore,
      selectCard,
      reloadCards,
    }),
    [cardId, userId, cards, canHaveMore, selectCard, reloadCards],
  );

  // The first card always exists. Another one has to be checked before its pages open.
  if (!cards && cardId !== userId) return <PageLoader fullScreen />;
  return <CardContext.Provider value={value}>{children}</CardContext.Provider>;
}

export function useCard(): CardContextValue {
  const value = useContext(CardContext);
  if (!value) throw new Error("useCard only works on the signed-in pages");
  return value;
}
