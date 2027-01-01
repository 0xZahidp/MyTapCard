import { createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useText } from "@/hooks/use-language";
import { redirectWithFallback, waitForVerifiedAuthSession } from "@/lib/auth-session";
import { getSafeOAuthNext } from "@/lib/oauth";

export const Route = createFileRoute("/auth/callback")({
  head: () => ({ meta: [{ title: "Finishing sign-in — MyTapCard" }] }),
  component: AuthCallbackPage,
});

function AuthCallbackPage() {
  const navigate = useNavigate();
  const router = useRouter();
  const t = useText();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;

    async function finishOAuth() {
      const url = new URL(window.location.href);
      const hashParams = new URLSearchParams(url.hash.replace(/^#/, ""));
      const next = getSafeOAuthNext(url.searchParams.get("next"));
      const oauthError =
        url.searchParams.get("error_description") ??
        url.searchParams.get("error") ??
        hashParams.get("error_description") ??
        hashParams.get("error");

      try {
        if (oauthError) {
          throw new Error(oauthError);
        }

        const code = url.searchParams.get("code");
        if (code) {
          const { error } = await supabase.auth.exchangeCodeForSession(code);
          if (error) throw error;
        }

        await waitForVerifiedAuthSession();
        await router.invalidate();

        if (!active) return;
        toast.success(next === "/settings" ? t.googleConnected : t.googleSignedIn);
        await redirectWithFallback(() => navigate({ to: next as never, replace: true }), next);
      } catch (error) {
        if (!active) return;
        const fallback = next === "/settings" ? "/settings" : "/auth/login";
        setFailed(true);
        toast.error(error instanceof Error ? error.message : t.googleFailed);
        await navigate({ to: fallback as never, replace: true });
      }
    }

    void finishOAuth();

    return () => {
      active = false;
    };
    // The code in the address works only once, so this must not run again
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navigate, router]);

  return (
    <div className="grid min-h-screen place-items-center bg-background px-4 text-center">
      <div>
        <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        <p className="text-sm text-muted-foreground">
          {failed ? t.googleNotDone : t.googleFinishing}
        </p>
      </div>
    </div>
  );
}
