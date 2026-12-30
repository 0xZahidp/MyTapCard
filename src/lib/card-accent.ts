import type { CSSProperties } from "react";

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

/** A quiet version of the same colour for icons and the photo background. */
export function softAccent(from: string, to: string, dark: boolean): CSSProperties {
  // Many accents start very dark, so dark cards use the lighter end
  const [base, tint, ink] = dark ? [to, 22, 50] : [from, 14, 65];
  return {
    background: `color-mix(in oklab, ${base} ${tint}%, var(--card))`,
    color: `color-mix(in oklab, ${base} ${ink}%, var(--foreground))`,
  };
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
