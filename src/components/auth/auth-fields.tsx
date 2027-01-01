import { useState, type ComponentProps } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordField } from "@/components/ui/password-field";
import { useText } from "@/hooks/use-language";
import { getOAuthRedirectUrl } from "@/lib/oauth";
import type { Text } from "@/lib/text";

/** Labelled input with its error message underneath. */
export function AuthField({
  id,
  label,
  error,
  hint,
  type = "text",
  ...props
}: ComponentProps<typeof Input> & { id: string; label: string; error?: string; hint?: string }) {
  const t = useText();
  const note = error ?? hint;
  const field = {
    id,
    className: "h-12",
    "aria-invalid": error ? true : undefined,
    "aria-describedby": note ? `${id}-note` : undefined,
    ...props,
  };
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      {type === "password" ? (
        <PasswordField {...field} showLabel={t.showPassword} hideLabel={t.hidePassword} />
      ) : (
        <Input {...field} type={type} />
      )}
      {note && (
        <p
          id={`${id}-note`}
          role={error ? "alert" : undefined}
          className={`text-xs ${error ? "font-medium text-destructive" : "text-muted-foreground"}`}
        >
          {note}
        </p>
      )}
    </div>
  );
}

export function SubmitButton({ loading, children }: { loading: boolean; children: string }) {
  return (
    <Button type="submit" variant="hero" size="lg" className="w-full" disabled={loading}>
      {loading && <Loader2 className="animate-spin" />} {children}
    </Button>
  );
}

export function GoogleButton() {
  const t = useText();
  const [loading, setLoading] = useState(false);

  async function signIn() {
    setLoading(true);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: getOAuthRedirectUrl("/dashboard"),
        queryParams: { prompt: "select_account" },
      },
    });
    if (error) toast.error(friendlyAuthError(error.message, t));
    setLoading(false);
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="lg"
        className="w-full"
        onClick={signIn}
        disabled={loading}
      >
        <GoogleIcon /> {t.google}
      </Button>
      <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground">
        <div className="h-px flex-1 bg-border" /> {t.orEmail}
        <div className="h-px flex-1 bg-border" />
      </div>
    </>
  );
}

export function friendlyAuthError(message: string, t: Text): string {
  if (/invalid login credentials/i.test(message)) return t.wrongLogin;
  if (/email not confirmed/i.test(message)) return t.confirmFirst;
  if (/already registered/i.test(message)) return t.emailTaken;
  if (/rate limit|too many|only request this after/i.test(message)) return t.tooManyTries;
  if (/failed to fetch|network/i.test(message)) return t.offline;
  return message;
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden>
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.75h3.57c2.08-1.92 3.28-4.74 3.28-8.07z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.75c-.99.66-2.25 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.12c-.22-.66-.35-1.36-.35-2.12s.13-1.46.35-2.12V7.04H2.18A10.99 10.99 0 0 0 1 12c0 1.78.42 3.46 1.18 4.96l3.66-2.84z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.07.56 4.21 1.64l3.15-3.15C17.46 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.04l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38z"
      />
    </svg>
  );
}
