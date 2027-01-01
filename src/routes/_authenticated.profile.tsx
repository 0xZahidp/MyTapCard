import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { isMissingColumn } from "@/lib/missing-column";
import { z } from "zod";
import { PageLoader } from "@/components/brand/logo-loader";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useCard } from "@/hooks/use-card";
import { useProStatus } from "@/hooks/use-pro";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useGlobalLoading } from "@/components/ui/loading-overlay";
import { Switch } from "@/components/ui/switch";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { FormattedBio } from "@/components/formatted-bio";
import {
  Bold,
  CheckCircle2,
  Copy,
  ExternalLink,
  Heading2,
  Italic,
  Link as LinkIcon,
  List,
  Loader2,
  Quote,
  Save,
  Trash2,
  User as UserIcon,
  Upload,
  Phone,
} from "lucide-react";
import { ConfirmDialog, type Confirmation } from "@/components/admin/confirm-dialog";
import { compressImage } from "@/lib/image";
import { ImageCropDialog } from "@/components/image-crop-dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useTr } from "@/hooks/use-tr";

export const Route = createFileRoute("/_authenticated/profile")({
  head: () => ({ meta: [{ title: "Profile — MyTapCard" }] }),
  component: ProfilePage,
});

const USERNAME_RE = /^[a-zA-Z0-9_]+$/;

const PHONE_COUNTRIES = [
  { code: "+880", label: "BD +880" },
  { code: "+1", label: "US/CA +1" },
  { code: "+44", label: "UK +44" },
  { code: "+971", label: "UAE +971" },
  { code: "+966", label: "SA +966" },
  { code: "+60", label: "MY +60" },
  { code: "+65", label: "SG +65" },
  { code: "+91", label: "IN +91" },
  { code: "+92", label: "PK +92" },
  { code: "+61", label: "AU +61" },
  { code: "+49", label: "DE +49" },
];

interface Profile {
  id: string;
  username: string | null;
  display_name: string | null;
  job_title: string | null;
  company: string | null;
  bio: string | null;
  avatar_url: string | null;
  public_enabled: boolean;
  theme: string;
  cta_enabled: boolean;
  cta_label: string;
  cta_url: string | null;
}

function ProfilePage() {
  const { tr } = useTr();
  const { user } = useAuth();
  const { cardId, isMainCard, reloadCards } = useCard();
  const navigate = useNavigate();
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const { isPro, isTrial, loading: proLoading } = useProStatus();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [savedProfile, setSavedProfile] = useState<Profile | null>(null);
  const [phone, setPhone] = useState<string>("");
  const [savedPhone, setSavedPhone] = useState<string>("");
  const [phoneLinkId, setPhoneLinkId] = useState<string | null>(null);
  const [phoneCountry, setPhoneCountry] = useState<string>("+880");
  const [localPhoneNumber, setLocalPhoneNumber] = useState<string>("");
  const [saving, setSaving] = useState(false);
  const [savingUsername, setSavingUsername] = useState(false);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [cropSrc, setCropSrc] = useState<string | null>(null);
  const [cropOpen, setCropOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const bioRef = useRef<HTMLTextAreaElement>(null);
  useGlobalLoading(saving || savingUsername || uploading, "profile-actions");

  useEffect(() => {
    Promise.all([
      supabase.from("profiles").select("*").eq("id", cardId).maybeSingle(),
      supabase
        .from("links")
        .select("id, value")
        .eq("user_id", cardId)
        .eq("type", "phone")
        .maybeSingle(),
    ]).then(([profileRes, linkRes]) => {
      const nextProfile = profileRes.data as Profile;
      setProfile(nextProfile);
      setSavedProfile(nextProfile);
      if (linkRes.data?.value) {
        const val = linkRes.data.value;
        setPhone(val);
        setSavedPhone(val);
        setPhoneLinkId(linkRes.data.id);
        const match = PHONE_COUNTRIES.find((c) => val.startsWith(c.code));
        if (match) {
          setPhoneCountry(match.code);
          setLocalPhoneNumber(val.slice(match.code.length).trim());
        } else {
          setLocalPhoneNumber(val);
        }
      }
      setLoading(false);
    });
  }, [cardId]);

  const phoneDirty = phone !== savedPhone;
  const hasUnsavedChanges =
    (!!profile && !!savedProfile && JSON.stringify(profile) !== JSON.stringify(savedProfile)) ||
    phoneDirty;
  const usernameDirty = profile?.username !== savedProfile?.username;
  const usernameError = getUsernameError(profile?.username ?? "", isPro);

  useEffect(() => {
    if (!hasUnsavedChanges) return;
    const warnBeforeLeaving = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", warnBeforeLeaving);
    return () => window.removeEventListener("beforeunload", warnBeforeLeaving);
  }, [hasUnsavedChanges]);

  async function save() {
    if (!profile) return;
    if (profile.username) {
      const error = getUsernameError(profile.username, isPro);
      if (error) {
        toast.error(tr(error));
        return;
      }
    }
    setSaving(true);
    const details = {
      username: profile.username,
      display_name: profile.display_name,
      bio: profile.bio,
      avatar_url: profile.avatar_url,
      public_enabled: profile.public_enabled,
      theme: profile.theme,
      cta_enabled: profile.cta_enabled,
      cta_label: profile.cta_label,
      cta_url: profile.cta_url,
    };
    const job = {
      job_title: profile.job_title?.trim() || null,
      company: profile.company?.trim() || null,
    };
    const update = (values: object) =>
      supabase
        .from("profiles")
        .update(values as any)
        .eq("id", cardId);
    let { error } = await update({ ...details, ...job });
    // Until the SQL for job title and company has been run, save everything else
    const jobSkipped = isMissingColumn(error);
    if (jobSkipped) ({ error } = await update(details));

    // Sync phone link to links table
    if (phoneDirty) {
      if (phone.trim()) {
        if (phoneLinkId) {
          await supabase.from("links").update({ value: phone.trim() }).eq("id", phoneLinkId);
        } else {
          const { data: newLink } = await supabase
            .from("links")
            .insert({
              user_id: cardId,
              type: "phone",
              label: "Phone",
              value: phone.trim(),
              position: 0,
            })
            .select("id")
            .single();
          if (newLink) setPhoneLinkId(newLink.id);
        }
      } else if (phoneLinkId) {
        await supabase.from("links").delete().eq("id", phoneLinkId);
        setPhoneLinkId(null);
      }
      setSavedPhone(phone);
    }

    setSaving(false);
    if (error) {
      toast.error(tr(getProfileSaveError(error)));
      return;
    }
    if (jobSkipped && (job.job_title || job.company)) {
      setSavedProfile((current) => ({
        ...profile,
        job_title: current?.job_title ?? null,
        company: current?.company ?? null,
      }));
      toast.warning(tr("Saved, except job title and company. Those aren't available yet."));
      return;
    }
    setSavedProfile({ ...profile });
    void reloadCards();
    toast.success(tr("Profile saved"));
  }

  async function saveUsername() {
    if (!profile || !usernameDirty) return;
    const errorMessage = getUsernameError(profile.username ?? "", isPro);
    if (errorMessage) {
      toast.error(tr(errorMessage));
      return;
    }

    setSavingUsername(true);
    const { error } = await supabase
      .from("profiles")
      .update({ username: profile.username } as any)
      .eq("id", cardId);
    setSavingUsername(false);

    if (error) {
      toast.error(tr(getProfileSaveError(error)));
      return;
    }

    setSavedProfile((current) => (current ? { ...current, username: profile.username } : current));
    void reloadCards();
    toast.success(tr("Username saved"));
  }

  function handleFileSelected(file: File) {
    if (!profile) return;
    if (!file.type.startsWith("image/")) {
      toast.error(tr("Please choose an image"));
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error(tr("Image is too large (max 10MB)"));
      return;
    }
    const url = URL.createObjectURL(file);
    setCropSrc(url);
    setCropOpen(true);
  }

  function handleCloseCrop() {
    if (cropSrc) {
      URL.revokeObjectURL(cropSrc);
      setCropSrc(null);
    }
    setCropOpen(false);
  }

  async function handleCroppedBlob(croppedBlob: Blob) {
    if (!user || !profile) return;
    setUploading(true);
    try {
      const blob = await compressImage(croppedBlob, {
        maxSize: 512,
        quality: 0.85,
        mime: "image/webp",
      });
      const path = `${user.id}/avatar-${Date.now()}.webp`;
      const { error: upErr } = await supabase.storage.from("avatars").upload(path, blob, {
        contentType: "image/webp",
        upsert: true,
        cacheControl: "3600",
      });
      if (upErr) throw upErr;
      const { data } = supabase.storage.from("avatars").getPublicUrl(path);
      const url = data.publicUrl;
      setProfile({ ...profile, avatar_url: url });
      const { error } = await supabase
        .from("profiles")
        .update({ avatar_url: url })
        .eq("id", cardId);
      if (error) throw error;
      setSavedProfile((current) => (current ? { ...current, avatar_url: url } : current));
      void reloadCards();
      toast.success(tr("Photo updated"));
    } catch (e: any) {
      toast.error(e.message ?? tr("Upload failed"));
    } finally {
      setUploading(false);
    }
  }

  async function removeAvatar() {
    if (!profile) return;
    setProfile({ ...profile, avatar_url: null });
    const { error } = await supabase.from("profiles").update({ avatar_url: null }).eq("id", cardId);
    if (error) {
      setProfile(profile);
      toast.error(error.message);
      return;
    }
    setSavedProfile((current) => (current ? { ...current, avatar_url: null } : current));
    void reloadCards();
    toast.success(tr("Photo removed"));
  }

  async function deleteCard() {
    const { error } = await supabase.rpc("delete_card", { _card_id: cardId });
    if (error) {
      toast.error(tr(error.message));
      return;
    }
    toast.success(tr("Card deleted"));
    await reloadCards();
    void navigate({ to: "/dashboard" });
  }

  function formatBio(kind: "bold" | "italic" | "link" | "list" | "quote" | "heading") {
    if (!profile) return;
    const textarea = bioRef.current;
    const value = profile.bio ?? "";
    const start = textarea?.selectionStart ?? value.length;
    const end = textarea?.selectionEnd ?? value.length;
    const selected = value.slice(start, end);

    const wrappers = {
      bold: ["**", "**", "important detail"],
      italic: ["_", "_", "short emphasis"],
      link: ["[", "](https://example.com)", "your link"],
      list: ["- ", "", selected || "First point"],
      quote: ["> ", "", selected || "Short quote"],
      heading: ["## ", "", selected || "Section title"],
    } as const;

    const [before, after, fallback] = wrappers[kind];
    const nextText = `${value.slice(0, start)}${before}${selected || fallback}${after}${value.slice(end)}`;
    const cursor = start + before.length + (selected || fallback).length + after.length;

    setProfile({ ...profile, bio: nextText });
    window.requestAnimationFrame(() => {
      bioRef.current?.focus();
      bioRef.current?.setSelectionRange(cursor, cursor);
    });
  }

  if (loading || proLoading) return <PageLoader />;
  if (!profile) return <div>{tr("No profile")}</div>;

  const publicUrl = savedProfile?.username
    ? `${window.location.origin}/${savedProfile.username}`
    : null;

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold sm:text-3xl">{tr("Your profile")}</h1>
        <p className="mt-1 text-muted-foreground">
          {tr("This is what people see when they tap or scan your card.")}
        </p>
      </header>

      {publicUrl && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-card p-4 shadow-soft">
          <div className="flex-1 min-w-0">
            <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {tr("Your public URL")}
            </div>
            <div className="truncate font-mono text-sm">{publicUrl}</div>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              navigator.clipboard.writeText(publicUrl);
              toast.success(tr("Copied"));
            }}
          >
            <Copy className="h-4 w-4" /> {tr("Copy")}
          </Button>
          <Button asChild variant="ghost" size="sm">
            <a href={publicUrl} target="_blank" rel="noreferrer">
              <ExternalLink className="h-4 w-4" /> {tr("Open")}
            </a>
          </Button>
        </div>
      )}

      <section className="rounded-3xl border border-border bg-card p-4 shadow-soft sm:p-6">
        <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-start">
          <div className="relative">
            <Avatar className="h-28 w-28 ring-4 ring-secondary">
              <AvatarImage src={profile.avatar_url ?? undefined} alt={tr("Profile preview")} />
              <AvatarFallback className="bg-gradient-primary text-primary-foreground">
                <UserIcon className="h-10 w-10" />
              </AvatarFallback>
            </Avatar>
            {uploading && (
              <div className="absolute inset-0 grid place-items-center rounded-full bg-background/70 text-xs font-medium">
                {tr("Uploading…")}
              </div>
            )}
          </div>
          <div className="flex-1 space-y-2 text-center sm:text-left">
            <Label>{tr("Profile photo")}</Label>
            <p className="text-sm text-muted-foreground">
              {tr("PNG, JPG, or WebP — auto-resized to 512px and compressed to save space.")}
            </p>
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleFileSelected(f);
                e.target.value = "";
              }}
            />
            <div className="flex flex-wrap justify-center gap-2 sm:justify-start">
              <Button
                type="button"
                variant="hero"
                size="sm"
                onClick={() => fileRef.current?.click()}
                disabled={uploading}
              >
                <Upload className="h-4 w-4" />{" "}
                {profile.avatar_url ? tr("Change photo") : tr("Upload photo")}
              </Button>
              {profile.avatar_url && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={removeAvatar}
                  disabled={uploading}
                >
                  <Trash2 className="h-4 w-4" /> {tr("Remove")}
                </Button>
              )}
            </div>
          </div>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="username">
              {tr("Username")}
              {isPro ? (
                <span className="ml-2 rounded-full bg-gradient-primary px-2 py-0.5 text-xs font-bold text-primary-foreground">
                  {isTrial ? tr("TRIAL") : tr("PRO")}
                </span>
              ) : (
                <span className="ml-2 text-xs font-normal text-muted-foreground">
                  {tr("(min 5 chars · Pro for shorter)")}
                </span>
              )}
            </Label>
            <div className="flex gap-2">
              <div
                className={`flex min-w-0 flex-1 items-center rounded-xl border bg-background pl-3 transition-colors ${usernameDirty ? "border-primary" : "border-input"}`}
              >
                <span className="text-sm text-muted-foreground">/</span>
                <input
                  id="username"
                  placeholder={tr("yourname")}
                  value={profile.username ?? ""}
                  onChange={(e) =>
                    setProfile({ ...profile, username: e.target.value.replace(/\s/g, "") })
                  }
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void saveUsername();
                  }}
                  aria-invalid={usernameDirty && !!usernameError}
                  aria-describedby="username-status"
                  className="h-10 min-w-0 flex-1 bg-transparent px-2 text-sm outline-none"
                />
              </div>
              <Button
                type="button"
                variant={usernameDirty ? "hero" : "outline"}
                onClick={saveUsername}
                disabled={!usernameDirty || savingUsername || !!usernameError}
                className="shrink-0"
              >
                {savingUsername ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : usernameDirty ? (
                  <Save className="h-4 w-4" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" />
                )}
                <span className="hidden sm:inline">
                  {savingUsername ? tr("Saving") : usernameDirty ? tr("Save") : tr("Saved")}
                </span>
              </Button>
            </div>
            <p
              id="username-status"
              className={`text-xs ${usernameDirty && usernameError ? "text-destructive" : "text-muted-foreground"}`}
              aria-live="polite"
            >
              {usernameDirty
                ? (usernameError && tr(usernameError)) ||
                  tr("Save to update your public profile URL.")
                : savedProfile?.username
                  ? tr("Your username is saved and live.")
                  : tr("Choose a username to publish your profile URL.")}
            </p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="display">{tr("Display name")}</Label>
            <Input
              id="display"
              value={profile.display_name ?? ""}
              onChange={(e) => setProfile({ ...profile, display_name: e.target.value })}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="job-title">{tr("Job title")}</Label>
            <Input
              id="job-title"
              maxLength={80}
              placeholder={tr("Product Designer")}
              value={profile.job_title ?? ""}
              onChange={(e) => setProfile({ ...profile, job_title: e.target.value })}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="company">{tr("Company")}</Label>
            <Input
              id="company"
              maxLength={80}
              placeholder={tr("Company name")}
              value={profile.company ?? ""}
              onChange={(e) => setProfile({ ...profile, company: e.target.value })}
            />
          </div>
        </div>

        {/* Primary Phone Number Section */}
        <div className="mt-4 rounded-2xl border border-border/80 bg-secondary/20 p-4 shadow-soft">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <Label
                htmlFor="profile-phone"
                className="flex items-center gap-2 text-sm font-semibold"
              >
                <Phone className="h-4 w-4 text-primary" /> {tr("Primary Phone Number")}
              </Label>
              <p className="text-xs text-muted-foreground">
                {tr("Used on your card, for NFC taps and when someone saves your contact.")}{" "}
                {phone.trim()
                  ? tr("Leave empty to disable phone sharing.")
                  : tr("Currently empty (disabled on card & share).")}
              </p>
            </div>
            <div className="flex w-full items-center gap-2 sm:w-auto sm:min-w-[320px]">
              <Select
                value={phoneCountry}
                onValueChange={(val) => {
                  setPhoneCountry(val);
                  const combined = localPhoneNumber.trim()
                    ? `${val} ${localPhoneNumber.trim()}`
                    : "";
                  setPhone(combined);
                }}
              >
                <SelectTrigger className="w-[115px] shrink-0 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PHONE_COUNTRIES.map((c) => (
                    <SelectItem key={c.code} value={c.code} className="text-xs">
                      {c.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input
                id="profile-phone"
                type="tel"
                placeholder="1712-345678"
                value={localPhoneNumber}
                onChange={(e) => {
                  const cleaned = e.target.value;
                  setLocalPhoneNumber(cleaned);
                  const combined = cleaned.trim() ? `${phoneCountry} ${cleaned.trim()}` : "";
                  setPhone(combined);
                }}
                className="flex-1 font-mono text-sm"
              />
            </div>
          </div>
          {phone.trim() ? (
            <div className="mt-2.5 flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400 font-medium">
              <CheckCircle2 className="h-3.5 w-3.5" />
              {tr("On your card as:")} <span className="font-mono font-semibold">{phone}</span>
            </div>
          ) : (
            <div className="mt-2 text-xs text-muted-foreground/80 italic">
              {tr("Phone option in your Share & Card sections is currently disabled.")}
            </div>
          )}
        </div>
        <div className="mt-4 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Label htmlFor="bio">{tr("Bio")}</Label>
            <div className="flex flex-wrap gap-1 rounded-xl bg-secondary p-1">
              {[
                { type: "bold", label: tr("Bold"), icon: Bold },
                { type: "italic", label: tr("Italic"), icon: Italic },
                { type: "link", label: tr("Link"), icon: LinkIcon },
                { type: "heading", label: tr("Heading"), icon: Heading2 },
                { type: "quote", label: tr("Quote"), icon: Quote },
                { type: "list", label: tr("List"), icon: List },
              ].map(({ type, label, icon: Icon }) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => formatBio(type as Parameters<typeof formatBio>[0])}
                  className="rounded-lg p-2 text-muted-foreground transition-smooth hover:bg-card hover:text-foreground"
                  aria-label={label}
                  title={label}
                >
                  <Icon className="h-4 w-4" />
                </button>
              ))}
            </div>
          </div>
          <Textarea
            id="bio"
            ref={bioRef}
            rows={3}
            placeholder={tr("A short tagline about you...")}
            value={profile.bio ?? ""}
            onChange={(e) => setProfile({ ...profile, bio: e.target.value })}
          />
          <p className="text-xs text-muted-foreground">
            {tr(
              "Supports **bold**, _italic_, [links](https://example.com), ## headings, > quotes, and - bullet lines.",
            )}
          </p>
          {(profile.bio ?? "").trim() && (
            <div className="rounded-2xl border border-border bg-secondary/30 p-4 text-sm text-muted-foreground">
              <div className="mb-2 text-xs font-semibold uppercase tracking-wider">
                {tr("Preview")}
              </div>
              <FormattedBio value={profile.bio} className="space-y-2 text-foreground" />
            </div>
          )}
        </div>
      </section>

      <section className="rounded-3xl border border-border bg-card p-4 shadow-soft sm:p-6">
        <h2 className="text-lg font-semibold">{tr("Settings")}</h2>
        <div className="mt-4 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="font-medium">{tr("Public profile")}</div>
              <div className="text-sm text-muted-foreground">
                {tr("Anyone with the link can view your card.")}
              </div>
            </div>
            <Switch
              checked={profile.public_enabled}
              onCheckedChange={(v) => setProfile({ ...profile, public_enabled: v })}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="font-medium">{tr("Theme")}</div>
              <div className="text-sm text-muted-foreground">
                {tr("System follows each visitor's phone or computer.")}
              </div>
            </div>
            <div className="flex gap-1 rounded-xl bg-secondary p-1">
              {(["system", "light", "dark"] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => setProfile({ ...profile, theme: t })}
                  className={`rounded-lg px-3 py-1.5 text-sm font-medium capitalize transition-smooth ${profile.theme === t ? "bg-card shadow-soft" : "text-muted-foreground"}`}
                >
                  {tr(THEME_NAMES[t])}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="rounded-3xl border border-border bg-card p-4 shadow-soft sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold">{tr("Hero call-to-action button")}</h2>
            <p className="text-sm text-muted-foreground">
              {tr("The big highlighted button shown right under your bio.")}
            </p>
          </div>
          <Switch
            checked={profile.cta_enabled}
            onCheckedChange={(v) => setProfile({ ...profile, cta_enabled: v })}
          />
        </div>
        {profile.cta_enabled && (
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="cta_label">{tr("Button text")}</Label>
              <Input
                id="cta_label"
                value={profile.cta_label ?? ""}
                onChange={(e) => setProfile({ ...profile, cta_label: e.target.value })}
                placeholder={tr("Let's Work Together")}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="cta_url">{tr("Button link")}</Label>
              <Input
                id="cta_url"
                value={profile.cta_url ?? ""}
                onChange={(e) => setProfile({ ...profile, cta_url: e.target.value || null })}
                placeholder="https://… or mailto:you@email.com"
              />
            </div>
          </div>
        )}
      </section>

      {!isMainCard && (
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-destructive/30 bg-card p-4 shadow-soft sm:p-6">
          <div className="min-w-0 flex-1 basis-48">
            <h2 className="text-lg font-semibold">{tr("Delete this card")}</h2>
            <p className="text-sm text-muted-foreground">
              {tr("Its links, payment methods and visits are deleted too. Your other cards stay.")}
            </p>
          </div>
          <Button
            variant="outline"
            className="text-destructive"
            onClick={() =>
              setConfirmation({
                title: tr("Delete this card?"),
                text: tr("People who open its link won't find it anymore. This can't be undone."),
                action: tr("Delete card"),
                destructive: true,
                run: deleteCard,
              })
            }
          >
            <Trash2 className="h-4 w-4" /> {tr("Delete card")}
          </Button>
        </section>
      )}
      <ConfirmDialog confirmation={confirmation} onClose={() => setConfirmation(null)} />

      <p role="status" className="sr-only">
        {hasUnsavedChanges ? tr("Unsaved changes") : ""}
      </p>
      {(hasUnsavedChanges || saving) && (
        <div className="sticky bottom-[calc(5rem+env(safe-area-inset-bottom))] z-20 flex items-center justify-between gap-3 rounded-2xl border border-border bg-card/95 p-3 shadow-lg backdrop-blur md:bottom-4">
          <span className="min-w-0 text-sm font-semibold">{tr("Unsaved changes")}</span>
          <Button variant="hero" onClick={save} disabled={saving} className="shrink-0">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            {saving ? tr("Saving…") : tr("Save profile")}
          </Button>
        </div>
      )}

      <ImageCropDialog
        open={cropOpen}
        imageSrc={cropSrc}
        onClose={handleCloseCrop}
        onCropComplete={handleCroppedBlob}
      />
    </div>
  );
}

const THEME_NAMES = { system: "System", light: "Light", dark: "Dark" } as const;

function getUsernameError(username: string, isPro: boolean) {
  if (!username) return "Username is required";
  if (!USERNAME_RE.test(username)) return "Use only letters, numbers, and underscores";
  if (username.length > 30) return "Username must be 30 characters or fewer";
  const minLength = isPro ? 3 : 5;
  if (username.length < minLength) {
    return isPro
      ? "Username must be at least 3 characters"
      : "Free usernames need 5 characters; Pro supports 3";
  }
  return null;
}

function getProfileSaveError(error: { code?: string; message: string }) {
  if (error.code === "23505" || /duplicate|unique/i.test(error.message)) {
    return "That username is already taken. Try another one.";
  }
  return error.message;
}
