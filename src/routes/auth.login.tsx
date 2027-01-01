import { createFileRoute, Link, useNavigate, useRouter } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { z } from "zod";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useText } from "@/hooks/use-language";
import { AuthLink, AuthShell } from "@/components/auth/auth-shell";
import {
  AuthField,
  friendlyAuthError,
  GoogleButton,
  SubmitButton,
} from "@/components/auth/auth-fields";
import { useAuth } from "@/hooks/use-auth";
import { redirectWithFallback, waitForVerifiedAuthSession } from "@/lib/auth-session";
import type { Text } from "@/lib/text";

export const Route = createFileRoute("/auth/login")({
  head: () => ({ meta: [{ title: "Log in — MyTapCard" }] }),
  component: LoginPage,
});

const schema = (t: Text) =>
  z.object({
    email: z.string().trim().email(t.invalidEmail),
    password: z.string().min(1, t.enterPassword),
  });

function LoginPage() {
  const t = useText();
  const navigate = useNavigate();
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!authLoading && user) {
      void redirectWithFallback(() => navigate({ to: "/dashboard", replace: true }), "/dashboard");
    }
  }, [authLoading, navigate, user]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = schema(t).safeParse({ email, password });
    if (!parsed.success) {
      const fields = parsed.error.flatten().fieldErrors;
      setErrors({ email: fields.email?.[0], password: fields.password?.[0] });
      return;
    }
    setErrors({});
    setLoading(true);
    const { data, error } = await supabase.auth.signInWithPassword(parsed.data);
    if (error) {
      setLoading(false);
      setErrors({ password: friendlyAuthError(error.message, t) });
      return;
    }
    if (!data.session) {
      setLoading(false);
      toast.error(t.noSession);
      return;
    }

    try {
      await waitForVerifiedAuthSession();
    } catch (sessionError) {
      setLoading(false);
      toast.error(sessionError instanceof Error ? sessionError.message : t.sessionFailed);
      return;
    }

    await router.invalidate();
    setLoading(false);
    toast.success(t.welcomeBack);
    await redirectWithFallback(() => navigate({ to: "/dashboard", replace: true }), "/dashboard");
  }

  return (
    <AuthShell
      title={t.loginTitle}
      subtitle={t.loginSubtitle}
      footer={
        <>
          {t.newHere} <AuthLink to="/auth/register">{t.createAnAccount}</AuthLink>
        </>
      }
    >
      <GoogleButton />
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
          error={errors.email}
        />
        <AuthField
          id="password"
          label={t.password}
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={errors.password}
        />
        <div className="-mt-2 text-right">
          <Link
            to="/auth/forgot-password"
            className="inline-flex min-h-11 items-center text-sm font-medium text-primary hover:underline"
          >
            {t.forgotLink}
          </Link>
        </div>
        <SubmitButton loading={loading}>{t.signIn}</SubmitButton>
      </form>
    </AuthShell>
  );
}
