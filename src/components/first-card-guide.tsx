import { useEffect, useRef, useState, type FormEvent } from "react";
import QRCode from "qrcode";
import { toast } from "sonner";
import { ArrowRight, Camera, Copy, ExternalLink, Loader2, MessageCircle } from "lucide-react";
import { ImageCropDialog } from "@/components/image-crop-dialog";
import { PhoneNumberInput } from "@/components/links/phone-number-input";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useTr } from "@/hooks/use-tr";
import { supabase } from "@/integrations/supabase/client";
import { getPhotoError, saveAvatar } from "@/lib/avatar";
import {
  getProfileSaveError,
  getUsernameError,
  isUsernameTaken,
  similarUsernames,
  suggestUsername,
} from "@/lib/username";
import { withSource } from "@/lib/visit-source";

export const GUIDE_STEPS = { name: 0, photo: 1, whatsapp: 2, share: 3 } as const;
type Step = (typeof GUIDE_STEPS)[keyof typeof GUIDE_STEPS];

interface GuideProfile {
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
  job_title?: string | null;
}

interface GuideLink {
  id: string;
  type: string;
  platform: string | null;
  value: string;
}

const isWhatsApp = (link: GuideLink) =>
  link.type === "social" && link.platform === "whatsapp" && !/^https?:/i.test(link.value);

/** The first thing that is still missing, or sharing when the card is ready */
function firstOpenStep(profile: GuideProfile, links: GuideLink[]): Step {
  if (!profile.username) return GUIDE_STEPS.name;
  if (!profile.avatar_url || !profile.job_title?.trim()) return GUIDE_STEPS.photo;
  return links.length ? GUIDE_STEPS.share : GUIDE_STEPS.whatsapp;
}

/** Makes a card that can be shared, in four small steps. Every step is saved right away. */
export function FirstCardGuide({
  userId,
  cardId,
  profile,
  links,
  startAt,
  onSaved,
  onClose,
}: {
  userId: string;
  cardId: string;
  profile: GuideProfile;
  links: GuideLink[];
  startAt?: Step;
  /** Something was saved, so the page behind should read it again */
  onSaved: () => void;
  onClose: () => void;
}) {
  const { tr } = useTr();
  const [step, setStep] = useState<Step>(() => startAt ?? firstOpenStep(profile, links));
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState(profile.display_name ?? "");
  const [savedUsername, setSavedUsername] = useState(profile.username);
  const [username, setUsername] = useState(
    () => profile.username ?? suggestUsername(profile.display_name ?? ""),
  );
  // Follows the name until the person types a username
  const [ownUsername, setOwnUsername] = useState(!!profile.username);
  const [error, setError] = useState<string | null>(null);
  const [ideas, setIdeas] = useState<string[]>([]);
  const [photo, setPhoto] = useState(profile.avatar_url);
  const [job, setJob] = useState(profile.job_title ?? "");
  const [cropSrc, setCropSrc] = useState<string | null>(null);
  const [whatsapp, setWhatsapp] = useState(() => links.find(isWhatsApp)?.value ?? "");
  const hasPhone = links.some((link) => link.type === "phone");
  const [alsoCalls, setAlsoCalls] = useState(!hasPhone);
  const fileRef = useRef<HTMLInputElement>(null);

  const cardUrl = savedUsername ? `${window.location.origin}/${savedUsername}` : "";
  const host = window.location.host;

  function goTo(next: Step) {
    setError(null);
    setIdeas([]);
    setStep(next);
  }

  /** Runs one save at a time and says what went wrong in the form */
  async function run(save: () => Promise<Step | null>) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const next = await save();
      if (next !== null) goTo(next);
    } catch (problem) {
      setError(tr(problem instanceof Error ? problem.message : "Could not save. Try again."));
    } finally {
      setBusy(false);
    }
  }

  const saveName = () =>
    run(async () => {
      const cleanName = name.trim();
      if (!cleanName) throw new Error("Write your name");
      // Without Pro rules: a shorter one would change when the trial ends
      const usernameError = savedUsername ? null : getUsernameError(username, false);
      if (usernameError) {
        throw new Error(/^\w{1,4}$/.test(username) ? "Use at least 5 characters" : usernameError);
      }
      const { error: failed } = await supabase
        .from("profiles")
        .update({ display_name: cleanName, ...(savedUsername ? {} : { username }) })
        .eq("id", cardId);
      if (failed) {
        if (!savedUsername && isUsernameTaken(failed)) setIdeas(similarUsernames(username));
        throw new Error(getProfileSaveError(failed));
      }
      if (!savedUsername) setSavedUsername(username);
      onSaved();
      return GUIDE_STEPS.photo;
    });

  const saveJob = () =>
    run(async () => {
      if (job.trim() !== (profile.job_title ?? "")) {
        const { error: failed } = await supabase
          .from("profiles")
          .update({ job_title: job.trim() || null })
          .eq("id", cardId);
        if (failed) throw new Error(failed.message);
        onSaved();
      }
      return GUIDE_STEPS.whatsapp;
    });

  const saveWhatsApp = () =>
    run(async () => {
      if (whatsapp.replace(/\D/g, "").length < 9) throw new Error("Check the number");
      // Read again, so going back and forth never adds the same link twice
      const { data, error: readFailed } = await supabase
        .from("links")
        .select("id, type, platform, value, position")
        .eq("user_id", cardId);
      if (readFailed) throw new Error(readFailed.message);
      const current = data.find(isWhatsApp);
      let position = Math.max(-1, ...data.map((link) => link.position)) + 1;
      if (current) {
        const { error: failed } = await supabase
          .from("links")
          .update({ value: whatsapp })
          .eq("id", current.id);
        if (failed) throw new Error(failed.message);
      }
      const added = [
        ...(current
          ? []
          : [{ type: "social", platform: "whatsapp", label: "WhatsApp", value: whatsapp }]),
        ...(alsoCalls && !data.some((link) => link.type === "phone")
          ? [{ type: "phone", platform: null, label: "Phone", value: whatsapp }]
          : []),
      ].map((link) => ({ ...link, user_id: cardId, position: position++ }));
      if (added.length) {
        const { error: failed } = await supabase.from("links").insert(added);
        if (failed) throw new Error(failed.message);
      }
      onSaved();
      return GUIDE_STEPS.share;
    });

  function pickPhoto(file: File) {
    const problem = getPhotoError(file);
    if (problem) setError(tr(problem));
    else {
      setError(null);
      setCropSrc(URL.createObjectURL(file));
    }
  }

  function closeCrop() {
    if (cropSrc) URL.revokeObjectURL(cropSrc);
    setCropSrc(null);
  }

  const submit = (save: () => void) => (event: FormEvent) => {
    event.preventDefault();
    save();
  };

  const titles = [
    [tr("Let's make your card"), tr("It takes about a minute. You can change everything later.")],
    [tr("Add a face to it"), tr("People trust a card with a photo more.")],
    [tr("How do people reach you?"), tr("One tap on your card opens a WhatsApp chat with you.")],
    [tr("Your card is ready"), tr("Send it to one person now, and see how it looks.")],
  ][step];

  const problem = error && (
    <p id="guide-error" role="alert" className="text-sm font-medium text-destructive">
      {error}
    </p>
  );

  return (
    <>
      <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
        <DialogContent className="max-h-[92dvh] max-w-[94vw] grid-cols-[minmax(0,1fr)] overflow-y-auto p-5 sm:max-w-md sm:p-6">
          <DialogHeader className="space-y-1 text-left">
            <div
              role="progressbar"
              aria-label={tr("Step {number} of {total}", { number: step + 1, total: 4 })}
              aria-valuemin={1}
              aria-valuemax={4}
              aria-valuenow={step + 1}
              className="mb-3 mr-8 grid grid-cols-4 gap-1.5"
            >
              {[0, 1, 2, 3].map((index) => (
                <span
                  key={index}
                  className={`h-1.5 rounded-full ${index <= step ? "bg-primary" : "bg-secondary"}`}
                />
              ))}
            </div>
            <DialogTitle className="text-xl font-bold">{titles[0]}</DialogTitle>
            <DialogDescription className="text-sm">{titles[1]}</DialogDescription>
          </DialogHeader>

          {step === GUIDE_STEPS.name && (
            <form onSubmit={submit(saveName)} className="space-y-4" noValidate>
              <div className="space-y-2">
                <Label htmlFor="guide-name">{tr("Your name")}</Label>
                <Input
                  id="guide-name"
                  autoComplete="name"
                  maxLength={80}
                  className="h-12 text-base"
                  value={name}
                  onChange={(event) => {
                    setName(event.target.value);
                    if (!ownUsername) setUsername(suggestUsername(event.target.value));
                  }}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="guide-username">{tr("The link to your card")}</Label>
                <div className="flex h-12 items-center rounded-xl border border-input bg-background pl-3 focus-within:border-primary">
                  <span className="max-w-[50%] shrink-0 truncate text-sm text-muted-foreground">
                    {host}/
                  </span>
                  <input
                    id="guide-username"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    autoComplete="off"
                    maxLength={30}
                    placeholder={tr("yourname")}
                    disabled={!!savedUsername}
                    aria-invalid={!!error}
                    aria-describedby={error ? "guide-error" : "guide-username-hint"}
                    className="h-full min-w-0 flex-1 bg-transparent pr-3 text-base font-semibold outline-none disabled:opacity-60"
                    value={username}
                    onChange={(event) => {
                      setOwnUsername(true);
                      setIdeas([]);
                      setError(null);
                      setUsername(event.target.value.replace(/\s/g, "").toLowerCase());
                    }}
                  />
                </div>
                {ideas.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {ideas.map((idea) => (
                      <Button
                        key={idea}
                        type="button"
                        variant="outline"
                        className="min-h-11"
                        onClick={() => {
                          setOwnUsername(true);
                          setUsername(idea);
                          setIdeas([]);
                          setError(null);
                        }}
                      >
                        {idea}
                      </Button>
                    ))}
                  </div>
                )}
                <p id="guide-username-hint" className="text-xs text-muted-foreground">
                  {savedUsername
                    ? tr("You can change your link on the Profile page.")
                    : tr("English letters, numbers and _ only. At least 5.")}
                </p>
              </div>
              {problem}
              <NextButton busy={busy} label={tr("Continue")} />
            </form>
          )}

          {step === GUIDE_STEPS.photo && (
            <form onSubmit={submit(saveJob)} className="space-y-4" noValidate>
              <div className="flex items-center gap-4">
                <Avatar className="h-20 w-20 shrink-0 ring-4 ring-secondary">
                  <AvatarImage src={photo ?? undefined} alt="" />
                  <AvatarFallback className="bg-gradient-primary text-2xl font-bold text-primary-foreground">
                    {(name.trim() || "?").charAt(0).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) pickPhoto(file);
                    event.target.value = "";
                  }}
                />
                <Button
                  type="button"
                  variant={photo ? "outline" : "hero"}
                  className="min-h-11"
                  onClick={() => fileRef.current?.click()}
                >
                  <Camera className="h-4 w-4" />
                  {photo ? tr("Change photo") : tr("Choose a photo")}
                </Button>
              </div>
              <div className="space-y-2">
                <Label htmlFor="guide-job">{tr("What do you do?")}</Label>
                <Input
                  id="guide-job"
                  maxLength={80}
                  autoComplete="organization-title"
                  placeholder={tr("For example: Shop owner, Teacher, Designer")}
                  className="h-12 text-base"
                  value={job}
                  onChange={(event) => setJob(event.target.value)}
                />
              </div>
              {problem}
              <NextButton
                busy={busy}
                label={photo || job.trim() ? tr("Continue") : tr("Skip for now")}
                quiet={!photo && !job.trim()}
              />
            </form>
          )}

          {step === GUIDE_STEPS.whatsapp && (
            <form onSubmit={submit(saveWhatsApp)} className="space-y-4" noValidate>
              <div className="space-y-2">
                <Label htmlFor="guide-whatsapp">{tr("Your WhatsApp number")}</Label>
                <PhoneNumberInput
                  id="guide-whatsapp"
                  value={whatsapp}
                  onChange={(value) => {
                    setError(null);
                    setWhatsapp(value);
                  }}
                  placeholder="1712345678"
                />
              </div>
              {!hasPhone && (
                <label className="flex min-h-11 items-center gap-3 text-sm">
                  <Checkbox
                    checked={alsoCalls}
                    onCheckedChange={(checked) => setAlsoCalls(checked === true)}
                  />
                  {tr("People can call this number too")}
                </label>
              )}
              <p className="rounded-xl bg-secondary/60 p-3 text-xs text-muted-foreground">
                {tr("Everyone who opens your card can see this number.")}
              </p>
              {problem}
              <NextButton busy={busy} label={tr("Add to my card")} disabled={!whatsapp} />
              <Button
                type="button"
                variant="ghost"
                className="min-h-11 w-full"
                disabled={busy}
                onClick={() => goTo(GUIDE_STEPS.share)}
              >
                {tr("Skip for now")}
              </Button>
            </form>
          )}

          {step === GUIDE_STEPS.share && <ShareStep cardUrl={cardUrl} onDone={onClose} />}

          {(step === GUIDE_STEPS.photo || step === GUIDE_STEPS.whatsapp) && (
            <button
              type="button"
              disabled={busy}
              onClick={() => goTo((step - 1) as Step)}
              className="min-h-11 text-sm font-medium text-muted-foreground hover:text-foreground"
            >
              {tr("Back")}
            </button>
          )}
        </DialogContent>
      </Dialog>

      <ImageCropDialog
        open={!!cropSrc}
        imageSrc={cropSrc}
        onClose={closeCrop}
        onCropComplete={async (cropped) => {
          setPhoto(await saveAvatar(userId, cardId, cropped));
          onSaved();
        }}
      />
    </>
  );
}

function NextButton({
  busy,
  label,
  quiet = false,
  disabled = false,
}: {
  busy: boolean;
  label: string;
  quiet?: boolean;
  disabled?: boolean;
}) {
  return (
    <Button
      type="submit"
      size="lg"
      variant={quiet ? "outline" : "hero"}
      className="w-full"
      disabled={busy || disabled}
    >
      {label}
      {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
    </Button>
  );
}

function ShareStep({ cardUrl, onDone }: { cardUrl: string; onDone: () => void }) {
  const { tr } = useTr();
  const [qr, setQr] = useState("");

  useEffect(() => {
    if (!cardUrl) return;
    let current = true;
    void QRCode.toDataURL(withSource(cardUrl, "qr"), {
      width: 360,
      margin: 2,
      color: { dark: "#1B3C53", light: "#FFFFFF" },
    }).then((image) => current && setQr(image));
    return () => {
      current = false;
    };
  }, [cardUrl]);

  const message = tr("Here is my digital card: {link}", { link: cardUrl });

  return (
    <div className="space-y-4">
      <div className="flex flex-col items-center gap-2 rounded-2xl bg-secondary/60 p-4">
        {qr && (
          <img
            src={qr}
            alt={tr("QR code of your card")}
            className="h-40 w-40 rounded-xl bg-white p-1"
          />
        )}
        <span className="max-w-full truncate text-sm font-semibold">
          {cardUrl.replace(/^https?:\/\//, "")}
        </span>
      </div>
      <Button asChild variant="hero" size="lg" className="w-full">
        <a
          href={`https://wa.me/?text=${encodeURIComponent(message)}`}
          target="_blank"
          rel="noreferrer"
        >
          <MessageCircle className="h-4 w-4" /> {tr("Send on WhatsApp")}
        </a>
      </Button>
      <div className="grid grid-cols-2 gap-2">
        <Button
          variant="outline"
          className="min-h-11"
          onClick={() => {
            void navigator.clipboard.writeText(cardUrl);
            toast.success(tr("Card link copied to clipboard"));
          }}
        >
          <Copy className="h-4 w-4" /> {tr("Copy link")}
        </Button>
        <Button asChild variant="outline" className="min-h-11">
          <a href={cardUrl} target="_blank" rel="noreferrer">
            <ExternalLink className="h-4 w-4" /> {tr("See my card")}
          </a>
        </Button>
      </div>
      <Button variant="ghost" className="min-h-11 w-full" onClick={onDone}>
        {tr("Done")}
      </Button>
    </div>
  );
}
