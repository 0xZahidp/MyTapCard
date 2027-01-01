import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { MailCheck } from "lucide-react";
import { z } from "zod";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { useText } from "@/hooks/use-language";
import { AuthLink, AuthShell, WithEmail } from "@/components/auth/auth-shell";
import {
  AuthField,
  friendlyAuthError,
  GoogleButton,
  SubmitButton,
} from "@/components/auth/auth-fields";
import type { Text } from "@/lib/text";

export const Route = createFileRoute("/auth/register")({
  head: () => ({ meta: [{ title: "Create your MyTapCard" }] }),
  component: RegisterPage,
});

const schema = (t: Text) =>
  z.object({
    name: z.string().trim().min(1, t.addName).max(80, t.nameTooLong),
    email: z.string().trim().email(t.invalidEmail),
    password: z.string().min(6, t.passwordTooShort).max(72, t.passwordTooLong),
  });

type Errors = { name?: string; email?: string; password?: string };

function RegisterPage() {
  const t = useText();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [loading, setLoading] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = schema(t).safeParse({ name, email, password });
    if (!parsed.success) {
      const fields = parsed.error.flatten().fieldErrors;
      setErrors({
        name: fields.name?.[0],
        email: fields.email?.[0],
        password: fields.password?.[0],
      });
      return;
    }
    setErrors({});
    setLoading(true);
    const ref = new URLSearchParams(window.location.search).get("ref") ?? undefined;
    const { data, error } = await supabase.auth.signUp({
      email: parsed.data.email,
      password: parsed.data.password,
      options: {
        emailRedirectTo: `${window.location.origin}/dashboard`,
        data: { full_name: parsed.data.name, ...(ref ? { ref } : {}) },
      },
    });
    setLoading(false);
    if (error) {
      setErrors({ email: friendlyAuthError(error.message, t) });
      return;
    }
    if (data.session) {
      toast.success(t.accountCreated);
      window.location.assign("/dashboard");
    } else {
      setSentTo(parsed.data.email);
    }
  }

  async function resend() {
    if (!sentTo) return;
    setLoading(true);
    const { error } = await supabase.auth.resend({
      type: "signup",
      email: sentTo,
      options: { emailRedirectTo: `${window.location.origin}/dashboard` },
    });
    setLoading(false);
    if (error) toast.error(friendlyAuthError(error.message, t));
    else toast.success(t.sentAgain);
  }

  if (sentTo) {
    return (
      <AuthShell
        title={t.checkEmail}
        subtitle={t.oneLastStep}
        footer={
          <>
            {t.alreadyConfirmed} <AuthLink to="/auth/login">{t.signIn}</AuthLink>
          </>
        }
      >
        <div className="rounded-2xl bg-secondary/60 p-5">
          <MailCheck className="h-8 w-8 text-primary" />
          <p className="mt-3">
            <WithEmail text={t.tapTheLink} email={sentTo} />
          </p>
          <p className="mt-2 text-sm text-muted-foreground">{t.checkSpam}</p>
        </div>
        <Button
          variant="outline"
          size="lg"
          className="mt-4 w-full"
          onClick={resend}
          disabled={loading}
        >
          {t.sendAgain}
        </Button>
        <Button variant="ghost" className="mt-2 w-full" onClick={() => setSentTo(null)}>
          {t.differentEmail}
        </Button>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title={t.registerTitle}
      subtitle={t.registerSubtitle}
      footer={
        <>
          {t.haveAccount} <AuthLink to="/auth/login">{t.signIn}</AuthLink>
        </>
      }
    >
      <GoogleButton />
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <AuthField
          id="name"
          label={t.yourName}
          autoComplete="name"
          placeholder={t.nameExample}
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={errors.name}
        />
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
          autoComplete="new-password"
          hint={t.atLeast6}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={errors.password}
        />
        <SubmitButton loading={loading}>{t.createAccount}</SubmitButton>
      </form>
    </AuthShell>
  );
}
