import { useState, type ClipboardEvent } from "react";
import { Link } from "@tanstack/react-router";
import EmojiPicker, { EmojiStyle, Theme as EmojiTheme } from "emoji-picker-react";
import { CalendarClock, Crown, Smile } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { LinkIcon } from "@/components/links/link-icon";
import { SortableRow, type RowControls } from "@/components/links/sortable-row";
import { detectLink } from "@/lib/detect-link";
import {
  describeLink,
  EMAIL_PLATFORMS,
  SOCIAL_PLATFORM_GROUPS,
  type LinkRow,
} from "@/lib/link-platforms";
import { fromLocalInput, getScheduleStatus, toLocalInput } from "@/lib/link-schedule";
import { useTr } from "@/hooks/use-tr";

const PHONE_COUNTRIES = [
  { code: "+880", label: "BD +880" },
  { code: "+1", label: "US/CA +1" },
  { code: "+44", label: "UK +44" },
  { code: "+91", label: "IN +91" },
  { code: "+92", label: "PK +92" },
  { code: "+971", label: "UAE +971" },
  { code: "+966", label: "SA +966" },
  { code: "+60", label: "MY +60" },
  { code: "+65", label: "SG +65" },
  { code: "+61", label: "AU +61" },
  { code: "+49", label: "DE +49" },
];

const PHONE_SOCIAL_PLATFORMS = new Set(["whatsapp", "signal", "viber"]);

export function LinkEditor({
  link,
  isPro,
  onChange,
  onDelete,
  controls,
}: {
  link: LinkRow;
  isPro: boolean;
  onChange: (id: string, p: Partial<LinkRow>) => void;
  onDelete: (id: string) => void;
  controls: RowControls;
}) {
  const { tr } = useTr();
  // A full URL (such as a WhatsApp group invite) must not go through the phone field
  const shouldUsePhoneInput =
    !/^https?:/i.test(link.value) &&
    (link.type === "phone" ||
      link.type === "sms" ||
      (link.type === "social" && !!link.platform && PHONE_SOCIAL_PLATFORMS.has(link.platform)));
  const { title, subtitle } = describeLink(link, tr);
  const status = getScheduleStatus(link);

  /** Pasting into an empty link fills in its type and platform too. */
  function onPaste(event: ClipboardEvent<HTMLInputElement>) {
    if (link.value.trim()) return;
    const found = detectLink(event.clipboardData.getData("text"));
    if (!found) return;
    event.preventDefault();
    onChange(link.id, {
      type: found.type,
      platform: found.platform,
      value: found.value,
      ...(link.label.trim() ? {} : { label: found.label }),
    });
  }

  return (
    <SortableRow
      icon={<LinkIcon link={link} />}
      title={title}
      subtitle={
        status !== "always" && status !== "live" ? (
          <span className={status === "invalid" ? "text-destructive" : "text-primary"}>
            {tr(SCHEDULE_TEXT[status])}
          </span>
        ) : (
          subtitle || tr("Tap to finish this link")
        )
      }
      shown={!link.hidden}
      onShownChange={(shown) => onChange(link.id, { hidden: !shown })}
      onDelete={() => onDelete(link.id)}
      controls={controls}
    >
      <div className="flex gap-2">
        <Popover>
          <PopoverTrigger asChild>
            <button
              type="button"
              className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-border bg-card text-xl transition-smooth hover:border-primary/40"
              aria-label={link.emoji ? tr("Change emoji") : tr("Pick emoji")}
            >
              {link.emoji || <Smile className="h-4 w-4 text-muted-foreground" />}
            </button>
          </PopoverTrigger>
          <PopoverContent className="w-auto border-0 bg-transparent p-0 shadow-none">
            <div className="overflow-hidden rounded-2xl shadow-elegant">
              <EmojiPicker
                onEmojiClick={(e) => onChange(link.id, { emoji: e.emoji })}
                emojiStyle={EmojiStyle.NATIVE}
                theme={EmojiTheme.AUTO}
                width={320}
                height={380}
                previewConfig={{ showPreview: false }}
                skinTonesDisabled
              />
            </div>
            {link.emoji && (
              <button
                type="button"
                onClick={() => onChange(link.id, { emoji: null })}
                className="mt-2 w-full rounded-md bg-card py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
              >
                {tr("Remove emoji")}
              </button>
            )}
          </PopoverContent>
        </Popover>
        <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-[140px_1fr]">
          <Select
            value={link.type}
            onValueChange={(v) =>
              onChange(link.id, {
                type: v,
                platform:
                  v === link.type && (v === "social" || v === "email") ? link.platform : null,
              })
            }
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="url">{tr("Website")}</SelectItem>
              <SelectItem value="phone">{tr("Phone")}</SelectItem>
              <SelectItem value="email">{tr("Email")}</SelectItem>
              <SelectItem value="sms">{tr("SMS")}</SelectItem>
              <SelectItem value="social">{tr("Social")}</SelectItem>
            </SelectContent>
          </Select>
          <Input
            placeholder={tr("Label (e.g. Portfolio)")}
            value={link.label}
            onChange={(e) => onChange(link.id, { label: e.target.value })}
          />
        </div>
      </div>
      <div
        className={`mt-2 grid gap-2 ${link.type === "email" || link.type === "social" ? "sm:grid-cols-[180px_1fr]" : ""}`}
      >
        {link.type === "email" ? (
          <Select
            value={link.platform ?? ""}
            onValueChange={(v) => onChange(link.id, { platform: v })}
          >
            <SelectTrigger>
              <SelectValue placeholder={tr("Mail app")} />
            </SelectTrigger>
            <SelectContent>
              {EMAIL_PLATFORMS.map((p) => (
                <SelectItem key={p.value} value={p.value}>
                  {p.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : link.type === "social" ? (
          <Select
            value={link.platform ?? ""}
            onValueChange={(v) => onChange(link.id, { platform: v })}
          >
            <SelectTrigger>
              <SelectValue placeholder={tr("Platform")} />
            </SelectTrigger>
            <SelectContent>
              {SOCIAL_PLATFORM_GROUPS.map((group, index) => (
                <SelectGroup key={group.label}>
                  {index > 0 && <SelectSeparator />}
                  <SelectLabel className="text-xs text-muted-foreground">
                    {tr(group.label)}
                  </SelectLabel>
                  {group.items.map((p) => (
                    <SelectItem key={p.value} value={p.value}>
                      {p.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              ))}
            </SelectContent>
          </Select>
        ) : null}
        {shouldUsePhoneInput ? (
          <PhoneNumberInput
            value={link.value}
            onChange={(value) => onChange(link.id, { value })}
            placeholder={tr(placeholderFor(link.type, link.platform))}
          />
        ) : (
          <Input
            placeholder={tr(placeholderFor(link.type, link.platform))}
            value={link.value}
            onPaste={onPaste}
            onChange={(e) => onChange(link.id, { value: e.target.value })}
          />
        )}
      </div>
      <ScheduleEditor link={link} isPro={isPro} onChange={onChange} />
    </SortableRow>
  );
}

const SCHEDULE_TEXT = {
  always: "",
  live: "Showing now",
  upcoming: "Not started yet",
  ended: "Ended, hidden from your card",
  invalid: "The end must be after the start, so this link is hidden",
} as const;

function ScheduleEditor({
  link,
  isPro,
  onChange,
}: {
  link: LinkRow;
  isPro: boolean;
  onChange: (id: string, p: Partial<LinkRow>) => void;
}) {
  const { tr } = useTr();
  const status = getScheduleStatus(link);
  const [open, setOpen] = useState(false);

  // A schedule set while on Pro can still be seen and removed afterwards
  if (!isPro && status === "always") {
    return (
      <Link
        to="/subscription"
        className="mt-2 inline-flex min-h-9 items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
      >
        <CalendarClock className="h-4 w-4" /> {tr("Schedule")}
        <Crown className="h-3.5 w-3.5 text-yellow-500" aria-label={tr("Pro feature")} />
      </Link>
    );
  }

  return (
    <div className="mt-2">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="inline-flex min-h-9 items-center gap-1.5 text-left text-xs font-medium text-muted-foreground hover:text-foreground"
      >
        <CalendarClock className="h-4 w-4 shrink-0" /> {tr("Schedule")}{" "}
        {status !== "always" && (
          <span className={status === "invalid" ? "text-destructive" : "text-primary"}>
            · {tr(SCHEDULE_TEXT[status])}
          </span>
        )}
      </button>
      {open && (
        <div className="mt-1 rounded-xl bg-secondary/40 p-3">
          <div className="grid gap-3 sm:grid-cols-2">
            {(
              [
                ["starts_at", "Show from"],
                ["ends_at", "Hide after"],
              ] as const
            ).map(([field, label]) => (
              <label key={field} className="min-w-0 space-y-1 text-xs font-medium">
                <span>{tr(label)}</span>
                <Input
                  type="datetime-local"
                  disabled={!isPro}
                  value={toLocalInput(link[field])}
                  onChange={(e) => onChange(link.id, { [field]: fromLocalInput(e.target.value) })}
                />
              </label>
            ))}
          </div>
          <div className="mt-2 flex items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground">{tr("Uses your local time.")}</p>
            {status !== "always" && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onChange(link.id, { starts_at: null, ends_at: null })}
              >
                {tr("Remove schedule")}
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function placeholderFor(type: string, platform?: string | null) {
  switch (type) {
    case "phone":
      return "1712345678";
    case "email":
      return "you@example.com";
    case "sms":
      return "1712345678";
    case "social":
      if (platform === "whatsapp") return "1712345678";
      if (platform === "signal" || platform === "viber") return "Phone number";
      return "username, invite, phone number, or URL";
    default:
      return "https://…";
  }
}

function PhoneNumberInput({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}) {
  const { tr } = useTr();
  const [selectedCode, setSelectedCode] = useState(detectDialCode(value) ?? "+880");
  const selected = detectDialCode(value) ?? selectedCode;
  const localValue = getLocalPhoneValue(value, selected);

  return (
    <div className="space-y-1">
      <div className="grid gap-2 sm:grid-cols-[140px_1fr]">
        <Select
          value={selected}
          onValueChange={(code) => {
            setSelectedCode(code);
            onChange(formatInternationalPhone(localValue, code));
          }}
        >
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PHONE_COUNTRIES.map((country) => (
              <SelectItem key={country.code} value={country.code}>
                {country.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Input
          inputMode="tel"
          placeholder={placeholder}
          value={localValue}
          onChange={(e) => onChange(formatInternationalPhone(e.target.value, selected))}
          onBlur={(e) => onChange(formatInternationalPhone(e.target.value, selected))}
        />
      </div>
      <p className="text-xs text-muted-foreground">
        {tr("Saved as {number}.", {
          number: formatInternationalPhone(localValue, selected) || "…",
        })}
      </p>
    </div>
  );
}

function detectDialCode(value: string) {
  const compact = value.replace(/[^\d+]/g, "");
  return PHONE_COUNTRIES.find((country) => compact.startsWith(country.code))?.code ?? null;
}

function getLocalPhoneValue(value: string, dialCode: string) {
  const compact = value.trim().replace(/[^\d+]/g, "");
  if (compact.startsWith(dialCode)) return compact.slice(dialCode.length);
  if (compact.startsWith("+")) return compact;
  return compact.replace(/^0+/, "");
}

function formatInternationalPhone(value: string, dialCode: string) {
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("+")) return `+${trimmed.slice(1).replace(/\D/g, "")}`;
  const digits = trimmed.replace(/\D/g, "").replace(/^0+/, "");
  return digits ? `${dialCode}${digits}` : "";
}
