import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { MailCheck } from "lucide-react";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { AuthLink, AuthShell } from "@/components/auth/auth-shell";
import { AuthField, friendlyAuthError, SubmitButton } from "@/components/auth/auth-fields";

export const Route = createFileRoute("/auth/forgot-password")({
  head: () => ({ meta: [{ title: "Reset password — MyTapCard" }] }),
  component: ForgotPage,
});

function ForgotPage() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = z.string().trim().email().safeParse(email);
    if (!parsed.success) {
      setError("Enter a valid email");
      return;
    }
    setError(undefined);
    setLoading(true);
    const { error: sendError } = await supabase.auth.resetPasswordForEmail(parsed.data, {
      redirectTo: `${window.location.origin}/auth/reset-password`,
    });
    setLoading(false);
    if (sendError) {
      setError(friendlyAuthError(sendError.message));
      return;
    }
    setSentTo(parsed.data);
  }

  return (
    <AuthShell
      title={sentTo ? "Check your email" : "Forgot your password?"}
      subtitle={sentTo ? undefined : "We'll email you a link to set a new one."}
      footer={<AuthLink to="/auth/login">Back to sign in</AuthLink>}
    >
      {sentTo ? (
        <div className="rounded-2xl bg-secondary/60 p-5">
          <MailCheck className="h-8 w-8 text-primary" />
          <p className="mt-3">
            If <strong className="break-all">{sentTo}</strong> has an account, a reset link is on
            its way.
          </p>
          <p className="mt-2 text-sm text-muted-foreground">
            Can't find it? Look in your spam folder.
          </p>
        </div>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <AuthField
            id="email"
            label="Email"
            type="email"
            autoComplete="email"
            autoCapitalize="none"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={error}
          />
          <SubmitButton loading={loading}>Send reset link</SubmitButton>
        </form>
      )}
    </AuthShell>
  );
}
