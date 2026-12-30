import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { isMissingColumn } from "@/lib/missing-column";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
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
import { compressImage } from "@/lib/image";
import { ImageCropDialog } from "@/components/image-crop-dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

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
  const { user } = useAuth();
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
    if (!user) return;
    Promise.all([
      supabase
        .from("profiles")
        .select("*")
        .eq("id", user.id)
        .maybeSingle(),
      supabase
        .from("links")
        .select("id, value")
        .eq("user_id", user.id)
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
  }, [user]);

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
    if (!profile || !user) return;
    if (profile.username) {
      const error = getUsernameError(profile.username, isPro);
      if (error) {
        toast.error(error);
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
        .eq("id", user.id);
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
              user_id: user.id,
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
      toast.error(getProfileSaveError(error));
      return;
    }
    if (jobSkipped && (job.job_title || job.company)) {
      setSavedProfile((current) => ({
        ...profile,
        job_title: current?.job_title ?? null,
        company: current?.company ?? null,
      }));
      toast.warning("Saved, except job title and company. Those aren't available yet.");
      return;
    }
    setSavedProfile({ ...profile });
    toast.success("Profile saved");
  }

  async function saveUsername() {
    if (!profile || !user || !usernameDirty) return;
    const errorMessage = getUsernameError(profile.username ?? "", isPro);
    if (errorMessage) {
      toast.error(errorMessage);
      return;
    }

    setSavingUsername(true);
    const { error } = await supabase
      .from("profiles")
      .update({ username: profile.username } as any)
      .eq("id", user.id);
    setSavingUsername(false);

    if (error) {
      toast.error(getProfileSaveError(error));
      return;
    }

    setSavedProfile((current) => (current ? { ...current, username: profile.username } : current));
    toast.success("Username saved");
  }

  function handleFileSelected(file: File) {
    if (!user || !profile) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Please choose an image");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error("Image is too large (max 10MB)");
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
      const blob = await compressImage(croppedBlob, { maxSize: 512, quality: 0.85, mime: "image/webp" });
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
        .eq("id", user.id);
      if (error) throw error;
      setSavedProfile((current) => (current ? { ...current, avatar_url: url } : current));
      toast.success(`Photo updated (${(blob.size / 1024).toFixed(0)} KB)`);
    } catch (e: any) {
      toast.error(e.message ?? "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  async function removeAvatar() {
    if (!user || !profile) return;
    setProfile({ ...profile, avatar_url: null });
    const { error } = await supabase
      .from("profiles")
      .update({ avatar_url: null })
      .eq("id", user.id);
    if (error) {
      setProfile(profile);
      toast.error(error.message);
      return;
    }
    setSavedProfile((current) => (current ? { ...current, avatar_url: null } : current));
    toast.success("Photo removed");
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

  if (loading || proLoading) return <div className="text-muted-foreground">Loading…</div>;
  if (!profile) return <div>No profile</div>;

  const publicUrl = savedProfile?.username
    ? `${window.location.origin}/${savedProfile.username}`
    : null;

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold sm:text-3xl">Your profile</h1>
        <p className="mt-1 text-muted-foreground">
          This is what people see when they tap or scan your card.
        </p>
      </header>

      {publicUrl && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-card p-4 shadow-soft">
          <div className="flex-1 min-w-0">
            <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Your public URL
            </div>
            <div className="truncate font-mono text-sm">{publicUrl}</div>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              navigator.clipboard.writeText(publicUrl);
              toast.success("Copied");
            }}
          >
            <Copy className="h-4 w-4" /> Copy
          </Button>
          <Button asChild variant="ghost" size="sm">
            <a href={publicUrl} target="_blank" rel="noreferrer">
              <ExternalLink className="h-4 w-4" /> Open
            </a>
          </Button>
        </div>
      )}

      <section className="rounded-3xl border border-border bg-card p-4 shadow-soft sm:p-6">
        <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-start">
          <div className="relative">
            <Avatar className="h-28 w-28 ring-4 ring-secondary">
              <AvatarImage src={profile.avatar_url ?? undefined} alt="Profile preview" />
              <AvatarFallback className="bg-gradient-primary text-primary-foreground">
                <UserIcon className="h-10 w-10" />
              </AvatarFallback>
            </Avatar>
            {uploading && (
              <div className="absolute inset-0 grid place-items-center rounded-full bg-background/70 text-xs font-medium">
                Uploading…
              </div>
            )}
          </div>
          <div className="flex-1 space-y-2 text-center sm:text-left">
            <Label>Profile photo</Label>
            <p className="text-sm text-muted-foreground">
              PNG, JPG, or WebP — auto-resized to 512px and compressed to save space.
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
                {profile.avatar_url ? "Change photo" : "Upload photo"}
              </Button>
              {profile.avatar_url && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={removeAvatar}
                  disabled={uploading}
                >
                  <Trash2 className="h-4 w-4" /> Remove
                </Button>
              )}
            </div>
          </div>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="username">
              Username
              {isPro ? (
                <span className="ml-2 rounded-full bg-gradient-primary px-2 py-0.5 text-[10px] font-bold text-primary-foreground">
                  {isTrial ? "TRIAL" : "PRO"}
                </span>
              ) : (
                <span className="ml-2 text-xs font-normal text-muted-foreground">
                  (min 5 chars · Pro for shorter)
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
                  placeholder="yourname"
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
                  {savingUsername ? "Saving" : usernameDirty ? "Save" : "Saved"}
                </span>
              </Button>
            </div>
            <p
              id="username-status"
              className={`text-xs ${usernameDirty && usernameError ? "text-destructive" : "text-muted-foreground"}`}
              aria-live="polite"
            >
              {usernameDirty
                ? usernameError || "Save to update your public profile URL."
                : savedProfile?.username
                  ? "Your username is saved and live."
                  : "Choose a username to publish your profile URL."}
            </p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="display">Display name</Label>
            <Input
              id="display"
              value={profile.display_name ?? ""}
              onChange={(e) => setProfile({ ...profile, display_name: e.target.value })}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="job-title">Job title</Label>
            <Input
              id="job-title"
              maxLength={80}
              placeholder="Product Designer"
              value={profile.job_title ?? ""}
              onChange={(e) => setProfile({ ...profile, job_title: e.target.value })}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="company">Company</Label>
            <Input
              id="company"
              maxLength={80}
              placeholder="Company name"
              value={profile.company ?? ""}
              onChange={(e) => setProfile({ ...profile, company: e.target.value })}
            />
          </div>
        </div>

        {/* Primary Phone Number Section */}
        <div className="mt-4 rounded-2xl border border-border/80 bg-secondary/20 p-4 shadow-soft">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <Label htmlFor="profile-phone" className="flex items-center gap-2 text-sm font-semibold">
                <Phone className="h-4 w-4 text-primary" /> Primary Phone Number
              </Label>
              <p className="text-xs text-muted-foreground">
                Powers your digital business card, NFC tap, and 1-tap contact save (.vcf).
                {phone.trim() ? " Leave empty to disable phone sharing." : " Currently empty (disabled on card & share)."}
              </p>
            </div>
            <div className="flex w-full items-center gap-2 sm:w-auto sm:min-w-[320px]">
              <Select
                value={phoneCountry}
                onValueChange={(val) => {
                  setPhoneCountry(val);
                  const combined = localPhoneNumber.trim() ? `${val} ${localPhoneNumber.trim()}` : "";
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
              Active on your smart card as: <span className="font-mono font-semibold">{phone}</span>
            </div>
          ) : (
            <div className="mt-2 text-xs text-muted-foreground/80 italic">
              Phone option in your Share &amp; Card sections is currently disabled.
            </div>
          )}
        </div>
        <div className="mt-4 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Label htmlFor="bio">Bio</Label>
            <div className="flex flex-wrap gap-1 rounded-xl bg-secondary p-1">
              {[
                { type: "bold", label: "Bold", icon: Bold },
                { type: "italic", label: "Italic", icon: Italic },
                { type: "link", label: "Link", icon: LinkIcon },
                { type: "heading", label: "Heading", icon: Heading2 },
                { type: "quote", label: "Quote", icon: Quote },
                { type: "list", label: "List", icon: List },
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
            placeholder="A short tagline about you..."
            value={profile.bio ?? ""}
            onChange={(e) => setProfile({ ...profile, bio: e.target.value })}
          />
          <p className="text-xs text-muted-foreground">
            Supports **bold**, _italic_, [links](https://example.com), ## headings, &gt; quotes, and
            - bullet lines.
          </p>
          {(profile.bio ?? "").trim() && (
            <div className="rounded-2xl border border-border bg-secondary/30 p-4 text-sm text-muted-foreground">
              <div className="mb-2 text-xs font-semibold uppercase tracking-wider">Preview</div>
              <FormattedBio value={profile.bio} className="space-y-2 text-foreground" />
            </div>
          )}
        </div>
      </section>

      <section className="rounded-3xl border border-border bg-card p-4 shadow-soft sm:p-6">
        <h2 className="text-lg font-semibold">Settings</h2>
        <div className="mt-4 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="font-medium">Public profile</div>
              <div className="text-sm text-muted-foreground">
                Anyone with the link can view your card.
              </div>
            </div>
            <Switch
              checked={profile.public_enabled}
              onCheckedChange={(v) => setProfile({ ...profile, public_enabled: v })}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="font-medium">Theme</div>
              <div className="text-sm text-muted-foreground">How your public profile looks.</div>
            </div>
            <div className="flex gap-1 rounded-xl bg-secondary p-1">
              {(["system", "light", "dark"] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => setProfile({ ...profile, theme: t })}
                  className={`rounded-lg px-3 py-1.5 text-sm font-medium capitalize transition-smooth ${profile.theme === t ? "bg-card shadow-soft" : "text-muted-foreground"}`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="rounded-3xl border border-border bg-card p-4 shadow-soft sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold">Hero call-to-action button</h2>
            <p className="text-sm text-muted-foreground">
              The big highlighted button shown right under your bio.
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
              <Label htmlFor="cta_label">Button text</Label>
              <Input
                id="cta_label"
                value={profile.cta_label ?? ""}
                onChange={(e) => setProfile({ ...profile, cta_label: e.target.value })}
                placeholder="Let's Work Together"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="cta_url">Button link</Label>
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

      <div className="sticky bottom-[calc(5rem+env(safe-area-inset-bottom))] z-20 flex gap-3 rounded-2xl border border-border bg-card/95 p-3 shadow-lg backdrop-blur items-center justify-between md:bottom-4">
        <div className="min-w-0" aria-live="polite">
          <div className="text-sm font-semibold">
            {hasUnsavedChanges ? "Unsaved changes" : "All changes saved"}
          </div>
          <div className="hidden text-xs text-muted-foreground sm:block">
            {hasUnsavedChanges
              ? "Save before leaving this page so your public card stays up to date."
              : "Your public profile is up to date."}
          </div>
        </div>
        <Button
          variant={hasUnsavedChanges ? "hero" : "outline"}
          onClick={save}
          disabled={saving || !hasUnsavedChanges}
          className="shrink-0"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          {saving ? "Saving…" : "Save profile"}
        </Button>
      </div>

      <ImageCropDialog
        open={cropOpen}
        imageSrc={cropSrc}
        onClose={handleCloseCrop}
        onCropComplete={handleCroppedBlob}
      />
    </div>
  );
}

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
