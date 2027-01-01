import { MyTapCardMark } from "@/components/brand/mytapcard-logo";
import { useLanguage } from "@/hooks/use-language";
import { cn } from "@/lib/utils";

/** The logo as a loader: the card dips like a tap and its NFC waves light up. */
export function LogoLoader({ className }: { className?: string }) {
  return (
    <span className={cn("relative inline-grid h-14 w-14 place-items-center", className)}>
      <span className="logo-loader-ring absolute inset-0 rounded-[28%] bg-primary/30" />
      <span className="logo-loader-tile relative grid h-full w-full place-items-center rounded-[28%] bg-[#190D30] shadow-elegant ring-1 ring-white/15">
        <MyTapCardMark className="logo-loader-mark h-[68%] w-[68%]" />
      </span>
    </span>
  );
}

/** Fills the space of a page or section while its data loads. */
export function PageLoader({ label, fullScreen }: { label?: string; fullScreen?: boolean }) {
  const { lang } = useLanguage();
  return (
    <div
      role="status"
      className={cn(
        "flex flex-col items-center justify-center gap-4 text-sm font-medium text-muted-foreground",
        fullScreen ? "min-h-dvh" : "min-h-[50vh]",
      )}
    >
      <LogoLoader />
      {label ?? (lang === "bn" ? "লোড হচ্ছে…" : "Loading…")}
    </div>
  );
}
