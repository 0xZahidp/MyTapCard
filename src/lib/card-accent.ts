import type { CSSProperties } from "react";

export const CARD_ACCENTS: Record<string, { name: string; from: string; to: string }> = {
  deep: { name: "Deep Sea", from: "#1B3C53", to: "#456882" },
  sand: { name: "Sand", from: "#D2C1B6", to: "#E9DCD2" },
  ocean: { name: "Ocean", from: "#0EA5E9", to: "#22D3EE" },
  sunset: { name: "Sunset", from: "#F97316", to: "#EC4899" },
  forest: { name: "Forest", from: "#065F46", to: "#10B981" },
  violet: { name: "Violet", from: "#6D28D9", to: "#A855F7" },
  gold: { name: "Golden", from: "#8B5E00", to: "#FFD700" },
  rose: { name: "Rose", from: "#BE123C", to: "#FB7185" },
  mint: { name: "Mint", from: "#047857", to: "#A7F3D0" },
  indigo: { name: "Indigo", from: "#3730A3", to: "#818CF8" },
  graphite: { name: "Graphite", from: "#111827", to: "#6B7280" },
  coral: { name: "Coral", from: "#E11D48", to: "#F59E0B" },
  platinum: { name: "Platinum", from: "#334155", to: "#E2E8F0" },
  emerald: { name: "Emerald", from: "#064E3B", to: "#34D399" },
  ruby: { name: "Ruby", from: "#7F1D1D", to: "#F43F5E" },
  neon: { name: "Neon", from: "#0F172A", to: "#22D3EE" },
};

/** The two colors of a saved accent, with fallbacks for anything missing. */
export function accentColors(
  id: string | null | undefined,
  customFrom?: string | null,
  customTo?: string | null,
): { from: string; to: string } {
  if (id === "custom") {
    return { from: customFrom || "#1B3C53", to: customTo || customFrom || "#456882" };
  }
  return CARD_ACCENTS[id ?? ""] ?? CARD_ACCENTS.deep;
}

function channels(hex: string): number[] | null {
  const match = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!match) return null;
  const full = match[1].length === 3 ? match[1].replace(/./g, "$&$&") : match[1];
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16));
}

/** White, or dark when the middle of the gradient is too light for white text. */
function textOn(from: string, to: string): string {
  const a = channels(from);
  const b = channels(to);
  if (!a || !b) return "#ffffff";
  const [r, g, bl] = a.map((value, i) => {
    const c = (value + b[i]) / 2 / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * bl > 0.3 ? "#190d30" : "#ffffff";
}

/** The card's one strong colour: the main button and highlighted cards. */
export function solidAccent(from: string, to: string): CSSProperties {
  return { background: `linear-gradient(135deg, ${from}, ${to})`, color: textOn(from, to) };
}

/**
 * A quiet version of the same colour for icons and the photo background. The amounts come from
 * styles.css, because only the browser knows if a card that follows the visitor is dark.
 */
export function softAccent(from: string, to: string): CSSProperties {
  const mix = (amount: string, base: string) =>
    `color-mix(in oklab, ${from} var(--${amount}-from), color-mix(in oklab, ${to} var(--${amount}-to), var(--${base})))`;
  return { background: mix("soft", "card"), color: mix("soft-ink", "foreground") };
}

/** Class for the element around a card. "system" follows the visitor's light or dark setting. */
export function cardThemeClass(theme: string | null | undefined): string {
  if (theme === "dark") return "dark";
  return theme === "system" ? "theme-system" : "";
}

export function bannerAccent(from: string, to: string): CSSProperties {
  return {
    background: `linear-gradient(135deg, color-mix(in oklab, ${from} 30%, var(--card)), color-mix(in oklab, ${to} 16%, var(--card)))`,
  };
}

/** First letters of the first and last word, or "" if the name has no letters. */
export function initials(name: string | null | undefined): string {
  const letters = (name ?? "").split(/\s+/).flatMap((word) => word.match(/[\p{L}\p{N}]/u) ?? []);
  const picked = letters.length > 1 ? [letters[0], letters[letters.length - 1]] : letters;
  return picked.join("").toUpperCase();
}
