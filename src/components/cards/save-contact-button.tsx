import { useState } from "react";
import { UserPlus, Share2, Check, Download } from "lucide-react";
import { toast } from "sonner";
import { useText } from "@/hooks/use-language";
import { downloadVCard, type VCardContact } from "@/lib/vcard";

interface SaveContactActionsProps {
  contact: VCardContact;
  onSave?: () => void;
  accentStyle?: React.CSSProperties;
  btnRadius?: string;
  className?: string;
  /** Extra classes for the main button only */
  saveClassName?: string;
}

export function SaveContactActions({
  contact,
  onSave,
  accentStyle,
  btnRadius = "rounded-xl",
  className = "",
  saveClassName = "",
}: SaveContactActionsProps) {
  const t = useText();
  const [copied, setCopied] = useState(false);

  const handleSaveContact = () => {
    downloadVCard(contact);
    onSave?.();
    toast.success(t.contactDownloaded, {
      description: t.contactDownloadedHint,
    });
  };

  const handleShare = async () => {
    const shareData = {
      title: `${contact.name} — MyTapCard`,
      text: contact.bio || t.shareText(contact.name),
      url: contact.url || window.location.href,
    };

    if (navigator.share && navigator.canShare && navigator.canShare(shareData)) {
      try {
        await navigator.share(shareData);
      } catch (err: any) {
        if (err.name !== "AbortError") {
          fallbackCopy();
        }
      }
    } else {
      fallbackCopy();
    }
  };

  const fallbackCopy = () => {
    const url = contact.url || window.location.href;
    navigator.clipboard.writeText(url);
    setCopied(true);
    toast.success(t.linkCopied);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <button
        type="button"
        onClick={handleSaveContact}
        className={`flex-1 flex items-center justify-center gap-2 py-3.5 px-4 font-semibold text-base text-white shadow-soft transition-smooth hover:opacity-95 hover:scale-[1.01] active:scale-[0.99] ${btnRadius} ${saveClassName}`}
        style={accentStyle}
      >
        <UserPlus className="h-4 w-4 shrink-0" />
        <span>{t.saveContact}</span>
      </button>

      <button
        type="button"
        onClick={handleShare}
        className={`flex items-center justify-center p-4 font-semibold text-sm bg-card text-foreground border border-border shadow-soft transition-smooth hover:bg-secondary/70 active:scale-95 ${btnRadius}`}
        title={t.shareProfile}
        aria-label={t.shareProfile}
      >
        {copied ? (
          <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
        ) : (
          <Share2 className="h-4 w-4" />
        )}
      </button>
    </div>
  );
}
