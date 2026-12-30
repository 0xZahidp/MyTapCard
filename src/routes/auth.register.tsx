import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { MailCheck } from "lucide-react";
import { z } from "zod";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { AuthLink, AuthShell } from "@/components/auth/auth-shell";
import {
  AuthField,
  friendlyAuthError,
  GoogleButton,
  SubmitButton,
} from "@/components/auth/auth-fields";

export const Route = createFileRoute("/auth/register")({
  head: () => ({ meta: [{ title: "Create your MyTapCard" }] }),
  component: RegisterPage,
});

const schema = z.object({
  name: z.string().trim().min(1, "Add your name").max(80, "Use 80 characters or fewer"),
  email: z.string().trim().email("Enter a valid email"),
  password: z.string().min(6, "Use at least 6 characters").max(72, "Use 72 characters or fewer"),
});

type Errors = { name?: string; email?: string; password?: string };

function RegisterPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [loading, setLoading] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = schema.safeParse({ name, email, password });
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
      setErrors({ email: friendlyAuthError(error.message) });
      return;
    }
    if (data.session) {
      toast.success("Account created — enjoy your 14-day Pro trial!");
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
    if (error) toast.error(friendlyAuthError(error.message));
    else toast.success("Email sent again");
  }

  if (sentTo) {
    return (
      <AuthShell
        title="Check your email"
        subtitle="One last step to open your account."
        footer={
          <>
            Already confirmed? <AuthLink to="/auth/login">Sign in</AuthLink>
          </>
        }
      >
        <div className="rounded-2xl bg-secondary/60 p-5">
          <MailCheck className="h-8 w-8 text-primary" />
          <p className="mt-3">
            Tap the link we sent to <strong className="break-all">{sentTo}</strong>.
          </p>
          <p className="mt-2 text-sm text-muted-foreground">
            Can't find it? Look in your spam folder.
          </p>
        </div>
        <Button
          variant="outline"
          size="lg"
          className="mt-4 w-full"
          onClick={resend}
          disabled={loading}
        >
          Send it again
        </Button>
        <Button variant="ghost" className="mt-2 w-full" onClick={() => setSentTo(null)}>
          Use a different email
        </Button>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Create your card"
      subtitle="Free to start. No credit card needed."
      footer={
        <>
          Already have an account? <AuthLink to="/auth/login">Sign in</AuthLink>
        </>
      }
    >
      <GoogleButton />
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <AuthField
          id="name"
          label="Your name"
          autoComplete="name"
          placeholder="Alex Morgan"
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={errors.name}
        />
        <AuthField
          id="email"
          label="Email"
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
          label="Password"
          type="password"
          autoComplete="new-password"
          hint="At least 6 characters"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={errors.password}
        />
        <SubmitButton loading={loading}>Create account</SubmitButton>
      </form>
    </AuthShell>
  );
}
