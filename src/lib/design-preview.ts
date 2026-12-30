import { useEffect, useMemo, useState } from "react";

/** The profile fields the Design page can change. */
export interface DesignFields {
  theme: string;
  accent_color: string;
  custom_accent_from: string | null;
  custom_accent_to: string | null;
  button_style: string;
  background_style: string;
  font_family: string;
  avatar_shape: string;
  card_radius: string;
  branding_hidden: boolean;
  verified_badge_enabled: boolean;
}

const KEYS: Array<keyof DesignFields> = [
  "theme",
  "accent_color",
  "custom_accent_from",
  "custom_accent_to",
  "button_style",
  "background_style",
  "font_family",
  "avatar_shape",
  "card_radius",
  "branding_hidden",
  "verified_badge_enabled",
];

export const PREVIEW_READY = "mytapcard:preview-ready";
export const PREVIEW_DESIGN = "mytapcard:preview-design";

export function pickDesign(source: Partial<DesignFields>): Partial<DesignFields> {
  return Object.fromEntries(KEYS.filter((key) => key in source).map((key) => [key, source[key]]));
}

/**
 * Used by the public card. When the Design page shows the card in a frame, it sends each change
 * here, so the preview updates without reloading. Does nothing for visitors.
 */
export function useDesignPreview<T extends object>(profile: T): T {
  const [design, setDesign] = useState<Partial<DesignFields> | null>(null);

  useEffect(() => {
    if (window.parent === window) return;
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== window.parent) return;
      if (event.data?.type === PREVIEW_DESIGN) setDesign(pickDesign(event.data.design));
    };
    window.addEventListener("message", onMessage);
    window.parent.postMessage({ type: PREVIEW_READY }, window.location.origin);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  return useMemo(() => (design ? { ...profile, ...design } : profile), [profile, design]);
}
