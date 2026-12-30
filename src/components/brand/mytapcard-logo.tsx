import { useId } from "react";
import { cn } from "@/lib/utils";

/**
 * Geometric M + Card + NFC brand mark matching the MyTapCard brand sheet.
 */
export function MyTapCardMark({ className }: { className?: string }) {
  // Unique per logo: a hidden copy with the same ids would leave this one blank
  const id = useId();
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn("h-6 w-6", className)}
      aria-hidden="true"
    >
      <defs>
        <linearGradient
          id={`${id}-leg-l`}
          x1="12"
          y1="48"
          x2="26"
          y2="18"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#C8C3D8" />
          <stop offset="100%" stopColor="#FAF9FF" />
        </linearGradient>
        <linearGradient
          id={`${id}-mid`}
          x1="20"
          y1="18"
          x2="38"
          y2="40"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#D6D1E6" />
        </linearGradient>
        <linearGradient
          id={`${id}-leg-r`}
          x1="43"
          y1="18"
          x2="43"
          y2="50"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#FAF9FF" />
          <stop offset="100%" stopColor="#C8C3D8" />
        </linearGradient>
        <linearGradient
          id={`${id}-nfc`}
          x1="46"
          y1="7"
          x2="58"
          y2="20"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#A855F7" />
          <stop offset="100%" stopColor="#6D28D9" />
        </linearGradient>
      </defs>

      <path
        d="M15.5 45.5L22.5 22.5"
        stroke={`url(#${id}-leg-l)`}
        strokeWidth="11.5"
        strokeLinecap="round"
      />
      <path
        d="M43.5 22.5V45.5"
        stroke={`url(#${id}-leg-r)`}
        strokeWidth="11.5"
        strokeLinecap="round"
      />
      <path
        d="M22.5 22.5L33 35.5L43.5 22.5"
        stroke="#190D30"
        strokeOpacity="0.28"
        strokeWidth="13.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M22.5 22.5L33 35L43.5 22.5"
        stroke={`url(#${id}-mid)`}
        strokeWidth="10.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="nfc-wave"
        d="M47.5 14.2C50.2 14.2 52.3 16.3 52.3 19"
        stroke={`url(#${id}-nfc)`}
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <path
        className="nfc-wave nfc-wave-outer"
        d="M47.5 8.8C53.2 8.8 57.8 13.4 57.8 19"
        stroke={`url(#${id}-nfc)`}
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
        <span className={cn("font-display font-bold tracking-tight", textClass)}>MyTapCard</span>
      )}
    </span>
  );
}
