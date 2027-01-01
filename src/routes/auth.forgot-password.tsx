import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { MailCheck } from "lucide-react";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { useText } from "@/hooks/use-language";
import { AuthLink, AuthShell, WithEmail } from "@/components/auth/auth-shell";
import { AuthField, friendlyAuthError, SubmitButton } from "@/components/auth/auth-fields";

export const Route = createFileRoute("/auth/forgot-password")({
  head: () => ({ meta: [{ title: "Reset password — MyTapCard" }] }),
  component: ForgotPage,
});

function ForgotPage() {
  const t = useText();
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = z.string().trim().email().safeParse(email);
    if (!parsed.success) {
      setError(t.invalidEmail);
      return;
    }
    setError(undefined);
    setLoading(true);
    const { error: sendError } = await supabase.auth.resetPasswordForEmail(parsed.data, {
      redirectTo: `${window.location.origin}/auth/reset-password`,
    });
    setLoading(false);
    if (sendError) {
      setError(friendlyAuthError(sendError.message, t));
      return;
    }
    setSentTo(parsed.data);
  }

  return (
    <AuthShell
      title={sentTo ? t.checkEmail : t.forgotTitle}
      subtitle={sentTo ? undefined : t.forgotSubtitle}
      footer={<AuthLink to="/auth/login">{t.backToSignIn}</AuthLink>}
    >
      {sentTo ? (
        <div className="rounded-2xl bg-secondary/60 p-5">
          <MailCheck className="h-8 w-8 text-primary" />
          <p className="mt-3">
            <WithEmail text={t.resetOnItsWay} email={sentTo} />
          </p>
          <p className="mt-2 text-sm text-muted-foreground">{t.checkSpam}</p>
        </div>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <AuthField
            id="email"
            label={t.email}
            type="email"
            autoComplete="email"
            autoCapitalize="none"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={error}
          />
          <SubmitButton loading={loading}>{t.sendResetLink}</SubmitButton>
        </form>
      )}
    </AuthShell>
  );
}
