import { cn } from "@/lib/utils";

/**
 * Geometric M + Card + NFC brand mark matching the MyTapCard brand sheet.
 */
export function MyTapCardMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn("h-6 w-6", className)}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="mtc-fold-left" x1="10" y1="16" x2="34" y2="52" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FAF9FF" />
          <stop offset="100%" stopColor="#C8C3D8" />
        </linearGradient>
        <linearGradient id="mtc-fold-right" x1="32" y1="16" x2="50" y2="52" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#D6D1E6" />
        </linearGradient>
        <linearGradient id="mtc-nfc" x1="42" y1="8" x2="58" y2="24" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#A855F7" />
          <stop offset="100%" stopColor="#6D28D9" />
        </linearGradient>
      </defs>

      {/* Left tilted card/ribbon leg of M */}
      <path
        d="M10.5 47.2C8.8 44.5 9.4 40.9 11.2 36.8L18.4 20.6C20.2 16.6 24.9 15.8 27.9 18.9L36.8 28.1L23.5 48.2C20.6 52.5 13.4 51.9 10.5 47.2Z"
        fill="url(#mtc-fold-left)"
      />

      {/* Inner fold shadow */}
      <path
        d="M23.5 34.5L36.8 28.1L30.5 38.8L23.5 34.5Z"
        fill="#6D28D9"
        fillOpacity="0.28"
      />

      {/* Right vertical card leg of M */}
      <rect
        x="34"
        y="17"
        width="13.5"
        height="34.5"
        rx="6.75"
        fill="url(#mtc-fold-right)"
      />

      {/* NFC Signal Waves (top-right) */}
      <path
        d="M46.5 15.2C49.5 15.2 51.8 17.5 51.8 20.5"
        stroke="url(#mtc-nfc)"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <path
        d="M46.5 9.5C52.6 9.5 57.5 14.4 57.5 20.5"
        stroke="url(#mtc-nfc)"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function MyTapCardLogo({
  size = "md",
  className,
  showWordmark = true,
}: {
  size?: "sm" | "md" | "lg";
  className?: string;
  showWordmark?: boolean;
}) {
  const boxClass =
    size === "sm"
      ? "h-8 w-8 rounded-lg"
      : size === "lg"
        ? "h-10 w-10 rounded-xl"
        : "h-9 w-9 rounded-xl";
  const markClass = size === "sm" ? "h-5 w-5" : size === "lg" ? "h-7 w-7" : "h-6 w-6";
  const textClass = size === "sm" ? "text-base" : size === "lg" ? "text-xl" : "text-lg";

  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <span
        className={cn(
          "flex items-center justify-center bg-[#190D30] shadow-soft ring-1 ring-white/15",
          boxClass,
        )}
      >
        <MyTapCardMark className={markClass} />
      </span>
      {showWordmark && (
        <span className={cn("font-display font-bold tracking-tight", textClass)}>
          MyTapCard
        </span>
      )}
    </span>
  );
}
