import { Globe, Link2, Mail, MessageSquare, Phone } from "lucide-react";

const TYPE_ICONS = { url: Globe, phone: Phone, email: Mail, sms: MessageSquare, social: Link2 };

export function LinkIcon({
  link,
}: {
  link: { type: string; platform: string | null; emoji?: string | null };
}) {
  if (link.emoji) return <span className="leading-none">{link.emoji}</span>;
  if (link.platform) {
    return (
      <img
        src={`/brand-icons/${link.platform}.svg`}
        alt=""
        className="h-full w-full bg-white object-contain p-1.5"
      />
    );
  }
  const Icon = TYPE_ICONS[link.type as keyof typeof TYPE_ICONS] ?? Link2;
  return <Icon className="h-4 w-4" />;
}
