import { createFileRoute } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { shareImagePath } from "@/lib/share-image";

const moveTo = (location: string) =>
  new Response(null, {
    status: 302,
    headers: { location, "cache-control": "public, max-age=300" },
  });

/** The preview picture of a card link. Its address changes whenever the card does. */
export const Route = createFileRoute("/api/share-image/$username")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const { data: card } = await supabase
          .from("profiles")
          .select("*")
          .eq("username", params.username)
          .eq("public_enabled", true)
          .maybeSingle();
        if (!card?.username) return moveTo("/og-image.png");

        // One address per version, so made-up ones can't keep the server drawing
        const { pathname, search } = new URL(request.url);
        const current = shareImagePath(card);
        if (pathname + search !== current) return moveTo(current);

        try {
          // Loaded only here: it is large, and no other page needs it
          const { drawShareImage } = await import("@/lib/share-image.server");
          const image = await drawShareImage({ ...card, username: card.username });
          return new Response(new Uint8Array(image), {
            headers: {
              "content-type": "image/png",
              "cache-control": "public, max-age=86400, s-maxage=86400",
            },
          });
        } catch (error) {
          console.error("[share-image]", error);
          return moveTo("/og-image.png");
        }
      },
    },
  },
});
