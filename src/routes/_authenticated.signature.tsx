import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Code, Copy, Crown } from "lucide-react";
import { toast } from "sonner";
import { PageLoader } from "@/components/brand/logo-loader";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useCard } from "@/hooks/use-card";
import { useProStatus } from "@/hooks/use-pro";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { buildSignatureHtml, buildSignatureText, type SignatureData } from "@/lib/email-signature";
import { withSource } from "@/lib/visit-source";
import { useTr } from "@/hooks/use-tr";

export const Route = createFileRoute("/_authenticated/signature")({
  head: () => ({ meta: [{ title: "Email signature — MyTapCard" }] }),
  component: SignaturePage,
});

const FIELDS = [
  { key: "name", label: "Name", type: "text", placeholder: "Your name" },
  { key: "title", label: "Job title", type: "text", placeholder: "Product Designer" },
  { key: "company", label: "Company", type: "text", placeholder: "Company name" },
  { key: "phone", label: "Phone", type: "tel", placeholder: "+880 1712 345678" },
  { key: "email", label: "Email", type: "email", placeholder: "you@example.com" },
] as const;

function SignaturePage() {
  const { tr } = useTr();
  const { user } = useAuth();
  const { cardId } = useCard();
  const { isPro, loading: proLoading } = useProStatus();
  const [data, setData] = useState<SignatureData | null>(null);
  const [showPhoto, setShowPhoto] = useState(true);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([
      supabase.from("profiles").select("*").eq("id", cardId).maybeSingle(),
      supabase
        .from("links")
        .select("type, value")
        .eq("user_id", cardId)
        .in("type", ["phone", "email"])
        .eq("hidden", false)
        .order("position"),
    ]).then(([{ data: profile }, { data: links }]) => {
      if (!active) return;
      if (profile?.username) {
        setData({
          name: profile.display_name ?? profile.username,
          title: profile.job_title ?? "",
          company: profile.company ?? "",
          phone: links?.find((link) => link.type === "phone")?.value ?? "",
          email: links?.find((link) => link.type === "email")?.value ?? user?.email ?? "",
          // Always the main domain: a signature stays in people's inboxes for years.
          cardUrl: withSource(`https://mytapcard.space/${profile.username}`, "email"),
          photoUrl: profile.avatar_url,
          color: "#6D28D9",
        });
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [user, cardId]);

  const signature = useMemo(
    () => (data ? { ...data, photoUrl: showPhoto ? data.photoUrl : null } : null),
    [data, showPhoto],
  );
  const html = useMemo(() => (signature ? buildSignatureHtml(signature) : ""), [signature]);

  async function copySignature() {
    if (!signature) return;
    try {
      await navigator.clipboard.write([
        new ClipboardItem({
          "text/html": new Blob([html], { type: "text/html" }),
          "text/plain": new Blob([buildSignatureText(signature)], { type: "text/plain" }),
        }),
      ]);
      toast.success(tr("Signature copied. Paste it into your email settings."));
    } catch {
      toast.error(tr("This browser blocked copying. Use “Copy HTML” instead."));
    }
  }

  async function copyHtml() {
    try {
      await navigator.clipboard.writeText(html);
      toast.success(tr("HTML copied"));
    } catch {
      toast.error(tr("This browser blocked copying."));
    }
  }

  if (loading || proLoading) return <PageLoader />;

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-2xl font-bold sm:text-3xl">{tr("Email signature")}</h1>
        <p className="mt-1 text-sm text-muted-foreground sm:text-base">
          {tr("Put your card at the bottom of every email you send.")}
        </p>
      </header>

      {!data ? (
        <div className="rounded-3xl border border-dashed border-border bg-card p-8 text-center">
          <p className="text-muted-foreground">
            {tr("Set a username first, so your card has a link.")}
          </p>
          <Button asChild variant="hero" className="mt-4">
            <Link to="/profile">{tr("Set username")}</Link>
          </Button>
        </div>
      ) : (
        <>
          <section className="rounded-3xl border border-border bg-card p-4 shadow-soft sm:p-6">
            <h2 className="text-base font-semibold">{tr("Preview")}</h2>
            <div className="mt-3 overflow-x-auto rounded-2xl border border-border bg-white p-4">
              {/* Safe: buildSignatureHtml escapes every value it inserts. */}
              <div dangerouslySetInnerHTML={{ __html: html }} />
            </div>
            <div className="mt-4 flex flex-col gap-2 sm:flex-row">
              {isPro ? (
                <>
                  <Button variant="hero" onClick={copySignature}>
                    <Copy /> {tr("Copy signature")}
                  </Button>
                  <Button variant="outline" onClick={copyHtml}>
                    <Code /> {tr("Copy HTML")}
                  </Button>
                </>
              ) : (
                <Button asChild variant="hero">
                  <Link to="/subscription">
                    <Crown /> {tr("Upgrade to Pro to copy it")}
                  </Link>
                </Button>
              )}
            </div>
          </section>

          <section className="rounded-3xl border border-border bg-card p-4 shadow-soft sm:p-6">
            <h2 className="text-base font-semibold">{tr("Details")}</h2>
            <p className="text-sm text-muted-foreground">
              {tr("Changes here only affect this signature, not your card.")}
            </p>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {FIELDS.map((field) => (
                <div key={field.key} className="space-y-2">
                  <Label htmlFor={`signature-${field.key}`}>{tr(field.label)}</Label>
                  <Input
                    id={`signature-${field.key}`}
                    type={field.type}
                    placeholder={field.placeholder && tr(field.placeholder)}
                    value={data[field.key]}
                    onChange={(e) => setData({ ...data, [field.key]: e.target.value })}
                  />
                </div>
              ))}
              <div className="space-y-2">
                <Label htmlFor="signature-color">{tr("Color")}</Label>
                <input
                  id="signature-color"
                  type="color"
                  value={data.color}
                  onChange={(e) => setData({ ...data, color: e.target.value })}
                  className="block h-11 w-full cursor-pointer rounded-xl border border-input bg-card p-1"
                />
              </div>
            </div>
            {data.photoUrl && (
              <label className="mt-4 flex items-center justify-between gap-4 rounded-2xl bg-secondary/50 p-4">
                <span>
                  <span className="block text-sm font-medium">{tr("Show my photo")}</span>
                  <span className="block text-xs text-muted-foreground">
                    {tr(
                      "Some older versions of Outlook can't show it. Turn it off if it looks broken.",
                    )}
                  </span>
                </span>
                <Switch checked={showPhoto} onCheckedChange={setShowPhoto} />
              </label>
            )}
          </section>

          <section className="rounded-3xl border border-border bg-card p-4 text-sm shadow-soft sm:p-6">
            <h2 className="text-base font-semibold">{tr("How to add it")}</h2>
            <p className="mt-2 text-muted-foreground">
              <strong className="text-foreground">{tr("Gmail (on a computer):")}</strong>{" "}
              {tr(
                "Settings → See all settings → General → Signature → Create new, then paste and save.",
              )}
            </p>
            <p className="mt-2 text-muted-foreground">
              <strong className="text-foreground">{tr("Outlook:")}</strong>{" "}
              {tr("open Settings, search for “signature”, then paste and save.")}
            </p>
          </section>
        </>
      )}
    </div>
  );
}
