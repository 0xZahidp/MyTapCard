import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useCard } from "@/hooks/use-card";
import { Button } from "@/components/ui/button";
import { ExternalLink } from "lucide-react";
import { PhoneMockup } from "@/components/ui/phone-mockup";
import { useTr } from "@/hooks/use-tr";

export const Route = createFileRoute("/_authenticated/preview")({
  head: () => ({ meta: [{ title: "Preview — MyTapCard" }] }),
  component: PreviewPage,
});

function PreviewPage() {
  const { tr } = useTr();
  const { cardId } = useCard();
  const [username, setUsername] = useState<string | null>(null);

  useEffect(() => {
    supabase
      .from("profiles")
      .select("username")
      .eq("id", cardId)
      .maybeSingle()
      .then(({ data }) => setUsername(data?.username ?? null));
  }, [cardId]);

  if (!username)
    return (
      <div className="text-muted-foreground">
        {tr("Set a username on your profile to preview.")}
      </div>
    );
  const url = `/${username}`;

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold sm:text-3xl">{tr("Preview")}</h1>
          <p className="mt-1 text-muted-foreground">
            {tr("This is exactly what visitors will see.")}
          </p>
        </div>
        <Button asChild variant="hero">
          <a href={url} target="_blank" rel="noreferrer">
            <ExternalLink className="h-4 w-4" /> {tr("Open in new tab")}
          </a>
        </Button>
      </header>
      <div className="flex justify-center py-4 bg-secondary/30 rounded-3xl border border-border">
        <PhoneMockup src={url} />
      </div>
    </div>
  );
}
