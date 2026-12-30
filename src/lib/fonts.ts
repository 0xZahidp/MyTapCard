export type FontCategory = "sans" | "serif" | "display" | "mono";

export interface CardFont {
  id: string;
  name: string;
  category: FontCategory;
  css: string;
  /** The family as Google Fonts spells it. Missing when every page already loads it. */
  google?: string;
}

// None of the fonts below has Bangla letters, so Bangla always falls through to this one.
const BANGLA = "'Hind Siliguri'";

const SANS = `${BANGLA}, system-ui, sans-serif`;
const SERIF = `${BANGLA}, Georgia, serif`;
const MONO = `${BANGLA}, ui-monospace, monospace`;

/** Loaded on every page: the app's own font, and Bangla. */
export const APP_FONTS_HREF =
  "https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap";

export const CARD_FONTS: CardFont[] = [
  {
    id: "jakarta",
    name: "Plus Jakarta",
    category: "sans",
    css: `'Plus Jakarta Sans', ${SANS}`,
  },
  {
    id: "inter",
    name: "Inter",
    category: "sans",
    css: `'Inter', ${SANS}`,
    google: "Inter:wght@400;500;600;700",
  },
  {
    id: "poppins",
    name: "Poppins",
    category: "sans",
    css: `'Poppins', ${SANS}`,
    google: "Poppins:wght@400;500;600;700",
  },
  {
    id: "space",
    name: "Space Grotesk",
    category: "sans",
    css: `'Space Grotesk', ${SANS}`,
    google: "Space+Grotesk:wght@400;500;600;700",
  },
  {
    id: "dmsans",
    name: "DM Sans",
    category: "sans",
    css: `'DM Sans', ${SANS}`,
    google: "DM+Sans:wght@400;500;600;700",
  },
  {
    id: "montserrat",
    name: "Montserrat",
    category: "sans",
    css: `'Montserrat', ${SANS}`,
    google: "Montserrat:wght@400;500;600;700",
  },
  {
    id: "manrope",
    name: "Manrope",
    category: "sans",
    css: `'Manrope', ${SANS}`,
    google: "Manrope:wght@400;500;600;700",
  },
  {
    id: "sora",
    name: "Sora",
    category: "sans",
    css: `'Sora', ${SANS}`,
    google: "Sora:wght@400;500;600;700",
  },
  {
    id: "playfair",
    name: "Playfair",
    category: "serif",
    css: `'Playfair Display', ${SERIF}`,
    google: "Playfair+Display:wght@400;500;600;700",
  },
  {
    id: "lora",
    name: "Lora",
    category: "serif",
    css: `'Lora', ${SERIF}`,
    google: "Lora:wght@400;500;600;700",
  },
  {
    id: "merriweather",
    name: "Merriweather",
    category: "serif",
    css: `'Merriweather', ${SERIF}`,
    google: "Merriweather:wght@400;700",
  },
  {
    id: "cormorant",
    name: "Cormorant",
    category: "serif",
    css: `'Cormorant Garamond', ${SERIF}`,
    google: "Cormorant+Garamond:wght@500;600;700",
  },
  {
    id: "libre",
    name: "Libre Baskerville",
    category: "serif",
    css: `'Libre Baskerville', ${SERIF}`,
    google: "Libre+Baskerville:wght@400;700",
  },
  {
    id: "bebas",
    name: "Bebas Neue",
    category: "display",
    css: `'Bebas Neue', ${BANGLA}, Impact, sans-serif`,
    google: "Bebas+Neue",
  },
  {
    id: "caveat",
    name: "Caveat",
    category: "display",
    css: `'Caveat', ${BANGLA}, cursive`,
    google: "Caveat:wght@500;700",
  },
  {
    id: "archivo",
    name: "Archivo Black",
    category: "display",
    css: `'Archivo Black', ${BANGLA}, Impact, sans-serif`,
    google: "Archivo+Black",
  },
  {
    id: "fraunces",
    name: "Fraunces",
    category: "display",
    css: `'Fraunces', ${SERIF}`,
    google: "Fraunces:opsz,wght@9..144,400;9..144,500;9..144,600;9..144,700",
  },
  {
    id: "mono",
    name: "JetBrains Mono",
    category: "mono",
    css: `'JetBrains Mono', ${MONO}`,
    google: "JetBrains+Mono:wght@400;500;600;700",
  },
  {
    id: "firacode",
    name: "Fira Code",
    category: "mono",
    css: `'Fira Code', ${MONO}`,
    google: "Fira+Code:wght@400;500;600;700",
  },
  {
    id: "roboto-mono",
    name: "Roboto Mono",
    category: "mono",
    css: `'Roboto Mono', ${MONO}`,
    google: "Roboto+Mono:wght@400;500;600;700",
  },
];

/** What a card uses when nobody picked a font; also the database default. */
export const DEFAULT_CARD_FONT = "inter";

const byId = new Map(CARD_FONTS.map((font) => [font.id, font]));

export function fontCss(id: string | null | undefined): string | undefined {
  return id ? byId.get(id)?.css : undefined;
}

/** Stylesheet links for just these fonts, ready for a route's `head`. */
export function fontLinks(ids: Array<string | null | undefined>) {
  const families = [...new Set(ids)].flatMap((id) => (id && byId.get(id)?.google) || []);
  if (families.length === 0) return [];
  const query = families.map((family) => `family=${family}`).join("&");
  return [{ rel: "stylesheet", href: `https://fonts.googleapis.com/css2?${query}&display=swap` }];
}
