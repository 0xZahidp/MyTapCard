import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { AuthLink, AuthShell } from "@/components/auth/auth-shell";
import { AuthField, friendlyAuthError, SubmitButton } from "@/components/auth/auth-fields";
import { useAuth } from "@/hooks/use-auth";

export const Route = createFileRoute("/auth/reset-password")({
  head: () => ({ meta: [{ title: "Set new password — MyTapCard" }] }),
  component: ResetPage,
});

function ResetPage() {
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<{ password?: string; confirm?: string }>({});
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < 6) {
      setErrors({ password: "Use at least 6 characters" });
      return;
    }
    if (password !== confirm) {
      setErrors({ confirm: "The passwords don't match" });
      return;
    }
    setErrors({});
    setLoading(true);
    const { error } = await supabase.auth.updateUser({ password });
    setLoading(false);
    if (error) {
      setErrors({ password: friendlyAuthError(error.message) });
      return;
    }
    toast.success("Password updated.");
    navigate({ to: "/dashboard" });
  }

  // The email link signs the person in; without that there is no account to update
  if (!authLoading && !user) {
    return (
      <AuthShell
        title="This link has expired"
        subtitle="Reset links work once and only for a short time."
        footer={<AuthLink to="/auth/login">Back to sign in</AuthLink>}
      >
        <Button asChild variant="hero" size="lg" className="w-full">
          <Link to="/auth/forgot-password">Get a new link</Link>
        </Button>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Set a new password" subtitle="You'll use it the next time you sign in.">
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <AuthField
          id="password"
          label="New password"
          type="password"
          autoComplete="new-password"
          hint="At least 6 characters"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={errors.password}
        />
        <AuthField
          id="confirm"
          label="Type it again"
          type="password"
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          error={errors.confirm}
        />
        <SubmitButton loading={loading || authLoading}>Save password</SubmitButton>
      </form>
    </AuthShell>
  );
}
