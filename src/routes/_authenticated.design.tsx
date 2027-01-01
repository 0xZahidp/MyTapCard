import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { PageLoader } from "@/components/brand/logo-loader";
import { supabase } from "@/integrations/supabase/client";
import { useCard } from "@/hooks/use-card";
import { useProStatus } from "@/hooks/use-pro";
import {
  CARD_ACCENTS,
  accentColors,
  bannerAccent,
  cardThemeClass,
  softAccent,
  solidAccent,
} from "@/lib/card-accent";
import { pickDesign, type DesignFields } from "@/lib/design-preview";
import { CARD_FONTS, fontCss, fontLinks, type FontCategory } from "@/lib/fonts";
import { CardFrame } from "@/components/design/card-frame";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  Check,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Lock,
  Monitor,
  Smartphone,
} from "lucide-react";
import { useTr } from "@/hooks/use-tr";

export const Route = createFileRoute("/_authenticated/design")({
  head: () => ({
    meta: [{ title: "Design — MyTapCard" }],
    links: fontLinks(CARD_FONTS.map((f) => f.id)),
  }),
  component: DesignPage,
});

const BUTTON_STYLES = [
  { id: "rounded", name: "Rounded", className: "rounded-lg" },
  { id: "pill", name: "Pill", className: "rounded-full" },
  { id: "square", name: "Square", className: "rounded-[3px]" },
];

const BACKGROUNDS = [
  { id: "hero", name: "Soft hero" },
  { id: "sand", name: "Warm sand" },
  { id: "solid", name: "Solid" },
  { id: "linen", name: "Linen" },
  { id: "mesh", name: "Mesh" },
  { id: "studio", name: "Studio" },
  { id: "aurora", name: "Aurora" },
  { id: "carbon", name: "Carbon" },
  { id: "paper", name: "Paper" },
];

const BACKGROUND_PREVIEW_CLASS: Record<string, string> = {
  hero: "bg-hero",
  sand: "bg-gradient-sand",
  solid: "bg-background",
  linen: "bg-linen",
  mesh: "bg-mesh",
  studio: "bg-studio",
  aurora: "bg-aurora",
  carbon: "bg-carbon",
  paper: "bg-paper",
};

const AVATAR_SHAPES = [
  { id: "circle", name: "Circle", className: "rounded-full" },
  { id: "rounded", name: "Rounded", className: "rounded-2xl" },
  { id: "square", name: "Square", className: "rounded-none" },
];

const CARD_RADII = [
  { id: "none", name: "Sharp", className: "rounded-none" },
  { id: "sm", name: "Subtle", className: "rounded-lg" },
  { id: "xl", name: "Smooth", className: "rounded-2xl" },
  { id: "lg", name: "Pillow", className: "rounded-[2rem]" },
];

const THEMES = ["system", "light", "dark"] as const;
const THEME_NAMES = { system: "System", light: "Light", dark: "Dark" } as const;

interface Template {
  id: string;
  name: string;
  tagline: string;
  patch: Partial<DesignFields>;
}

const TEMPLATES: Template[] = [
  {
    id: "midnight",
    name: "Midnight",
    tagline: "Deep & focused",
    patch: {
      accent_color: "deep",
      button_style: "rounded",
      background_style: "hero",
      font_family: "inter",
      card_radius: "xl",
      avatar_shape: "circle",
    },
  },
  {
    id: "sunset",
    name: "Sunset",
    tagline: "Warm & bold",
    patch: {
      accent_color: "sunset",
      button_style: "pill",
      background_style: "sand",
      font_family: "poppins",
      card_radius: "lg",
      avatar_shape: "circle",
    },
  },
  {
    id: "editorial",
    name: "Editorial",
    tagline: "Classic serif",
    patch: {
      accent_color: "deep",
      button_style: "square",
      background_style: "solid",
      font_family: "playfair",
      card_radius: "sm",
      avatar_shape: "rounded",
    },
  },
  {
    id: "ocean",
    name: "Ocean",
    tagline: "Cool & clean",
    patch: {
      accent_color: "ocean",
      button_style: "rounded",
      background_style: "hero",
      font_family: "space",
      card_radius: "xl",
      avatar_shape: "circle",
    },
  },
  {
    id: "forest",
    name: "Forest",
    tagline: "Earthy & calm",
    patch: {
      accent_color: "forest",
      button_style: "pill",
      background_style: "hero",
      font_family: "inter",
      card_radius: "xl",
      avatar_shape: "rounded",
    },
  },
  {
    id: "violet",
    name: "Violet Pop",
    tagline: "Vibrant & modern",
    patch: {
      accent_color: "violet",
      button_style: "pill",
      background_style: "hero",
      font_family: "poppins",
      card_radius: "lg",
      avatar_shape: "circle",
    },
  },
  {
    id: "goldleaf",
    name: "Goldleaf",
    tagline: "Luxury & premium",
    patch: {
      accent_color: "gold",
      button_style: "pill",
      background_style: "solid",
      font_family: "playfair",
      card_radius: "lg",
      avatar_shape: "circle",
      custom_accent_from: "#8B5E00",
      custom_accent_to: "#FFD700",
    },
  },
  {
    id: "atelier",
    name: "Atelier",
    tagline: "Editorial studio",
    patch: {
      accent_color: "graphite",
      button_style: "square",
      background_style: "linen",
      font_family: "cormorant",
      card_radius: "sm",
      avatar_shape: "rounded",
    },
  },
  {
    id: "founder",
    name: "Founder",
    tagline: "Sharp & investor-ready",
    patch: {
      accent_color: "indigo",
      button_style: "rounded",
      background_style: "studio",
      font_family: "sora",
      card_radius: "xl",
      avatar_shape: "circle",
    },
  },
  {
    id: "creator",
    name: "Creator",
    tagline: "Bright social energy",
    patch: {
      accent_color: "coral",
      button_style: "pill",
      background_style: "mesh",
      font_family: "fraunces",
      card_radius: "lg",
      avatar_shape: "circle",
    },
  },
  {
    id: "wellness",
    name: "Wellness",
    tagline: "Soft & welcoming",
    patch: {
      accent_color: "mint",
      button_style: "pill",
      background_style: "linen",
      font_family: "manrope",
      card_radius: "xl",
      avatar_shape: "rounded",
    },
  },
  {
    id: "portfolio",
    name: "Portfolio",
    tagline: "Clean showcase",
    patch: {
      accent_color: "rose",
      button_style: "rounded",
      background_style: "hero",
      font_family: "libre",
      card_radius: "xl",
      avatar_shape: "square",
    },
  },
  {
    id: "platinum",
    name: "Platinum",
    tagline: "Polished consultant",
    patch: {
      accent_color: "platinum",
      button_style: "rounded",
      background_style: "paper",
      font_family: "sora",
      card_radius: "xl",
      avatar_shape: "rounded",
    },
  },
  {
    id: "neon",
    name: "Neon Night",
    tagline: "High-contrast tech",
    patch: {
      accent_color: "neon",
      button_style: "pill",
      background_style: "carbon",
      font_family: "space",
      card_radius: "lg",
      avatar_shape: "circle",
    },
  },
  {
    id: "aurora",
    name: "Aurora",
    tagline: "Premium gradient",
    patch: {
      accent_color: "emerald",
      button_style: "rounded",
      background_style: "aurora",
      font_family: "manrope",
      card_radius: "lg",
      avatar_shape: "circle",
    },
  },
  {
    id: "ruby",
    name: "Ruby",
    tagline: "Bold personal brand",
    patch: {
      accent_color: "ruby",
      button_style: "pill",
      background_style: "studio",
      font_family: "fraunces",
      card_radius: "xl",
      avatar_shape: "rounded",
    },
  },
];

type Profile = DesignFields & {
  username: string | null;
  display_name: string | null;
  public_enabled: boolean;
};

const PREMIUM_STYLES: Template[] = [
  {
    id: "executive",
    name: "Executive",
    tagline: "Silver & precise",
    patch: {
      accent_color: "platinum",
      background_style: "paper",
      font_family: "sora",
      button_style: "rounded",
      card_radius: "xl",
      avatar_shape: "rounded",
    },
  },
  {
    id: "creative",
    name: "Creative",
    tagline: "Warm & expressive",
    patch: {
      accent_color: "coral",
      background_style: "mesh",
      font_family: "fraunces",
      button_style: "pill",
      card_radius: "lg",
      avatar_shape: "circle",
    },
  },
  {
    id: "wellness-pro",
    name: "Wellness",
    tagline: "Fresh & calm",
    patch: {
      accent_color: "emerald",
      background_style: "aurora",
      font_family: "manrope",
      button_style: "pill",
      card_radius: "xl",
      avatar_shape: "rounded",
    },
  },
  {
    id: "luxury",
    name: "Luxury",
    tagline: "Gold on black",
    patch: {
      accent_color: "gold",
      background_style: "carbon",
      font_family: "cormorant",
      button_style: "pill",
      card_radius: "lg",
      avatar_shape: "circle",
      custom_accent_from: "#8B5E00",
      custom_accent_to: "#FFD700",
    },
  },
];

const FONT_CATEGORIES: Array<{ id: FontCategory; name: string }> = [
  { id: "sans", name: "Clean" },
  { id: "serif", name: "Classic" },
  { id: "display", name: "Expressive" },
  { id: "mono", name: "Typewriter" },
];

function DesignPage() {
  const { tr } = useTr();
  const { cardId } = useCard();
  const { isPro, loading: proLoading } = useProStatus();
  const [p, setP] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [device, setDevice] = useState<"mobile" | "desktop">("mobile");
  const [previewOpen, setPreviewOpen] = useState(true);
  const tabsRef = useRef<HTMLDivElement>(null);
  const saved = useRef<Profile | null>(null);
  const unsaved = useRef<Partial<DesignFields>>({});
  const saveTimer = useRef<number | undefined>(undefined);
  const saveQueue = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    supabase
      .from("profiles")
      .select("*")
      .eq("id", cardId)
      .maybeSingle()
      .then(({ data }) => {
        saved.current = data as unknown as Profile;
        setP(saved.current);
        setLoading(false);
      });
  }, [cardId]);

  const save = useCallback(() => {
    window.clearTimeout(saveTimer.current);
    const patch = unsaved.current;
    if (Object.keys(patch).length === 0) return;
    unsaved.current = {};
    // One at a time, so an older choice can't overwrite a newer one
    saveQueue.current = saveQueue.current.then(async () => {
      const { error } = await supabase
        .from("profiles")
        .update(patch as any)
        .eq("id", cardId);
      if (!error) {
        if (saved.current) saved.current = { ...saved.current, ...patch };
        return;
      }
      toast.error(tr("Couldn't save your design: {error}", { error: error.message }));
      // Go back to what visitors see, keeping anything chosen since
      if (saved.current) setP({ ...saved.current, ...unsaved.current });
    });
  }, [cardId]);

  // Don't lose a color that was still being dragged when leaving the page
  useEffect(() => save, [save]);

  function update(patch: Partial<DesignFields>, delay = 0) {
    if (patch.branding_hidden && !isPro) {
      toast.error(tr("Hiding MyTapCard branding is a Pro feature"));
      return;
    }
    setP((current) => (current ? { ...current, ...patch } : current));
    unsaved.current = { ...unsaved.current, ...patch };
    window.clearTimeout(saveTimer.current);
    if (delay) saveTimer.current = window.setTimeout(save, delay);
    else save();
  }

  // Start each tab at its top, but don't move the page if it isn't scrolled that far
  function showTabStart() {
    const tabs = tabsRef.current;
    if (!tabs) return;
    const offset = parseFloat(getComputedStyle(tabs).scrollMarginTop) || 0;
    if (tabs.getBoundingClientRect().top < offset) tabs.scrollIntoView({ block: "start" });
  }

  const design = useMemo(() => (p ? pickDesign(p) : {}), [p]);

  if (loading || proLoading) return <PageLoader />;
  if (!p)
    return (
      <div className="text-muted-foreground">
        {tr("Your profile couldn't be loaded. Try again.")}
      </div>
    );

  const cardUrl = p.username && p.public_enabled ? `/${p.username}` : null;
  const accent = accentColors(p.accent_color, p.custom_accent_from, p.custom_accent_to);
  const themeClass = cardThemeClass(p.theme);

  return (
    <div
      className={`[--bar:calc(3.5rem+env(safe-area-inset-top))] md:[--bar:0px] ${previewOpen ? "[--preview:min(15rem,30dvh)]" : "[--preview:3rem]"}`}
    >
      <header className="mb-4 flex items-start justify-between gap-3 lg:mb-6">
        <div>
          <h1 className="text-2xl font-bold sm:text-3xl">{tr("Design")}</h1>
          <p className="mt-1 text-muted-foreground">{tr("Saved as you tap.")}</p>
        </div>
        {cardUrl && (
          <Button asChild variant="outline" size="sm">
            <a href={cardUrl} target="_blank" rel="noreferrer">
              <ExternalLink className="h-4 w-4" /> {tr("Open card")}
            </a>
          </Button>
        )}
      </header>

      <div
        className={`lg:grid lg:gap-6 ${device === "mobile" ? "lg:grid-cols-[minmax(0,1fr)_300px]" : "lg:grid-cols-[minmax(0,1fr)_400px]"}`}
      >
        {/* Phones: stays at the top while the options scroll. Larger screens: beside them. */}
        <aside className="sticky top-(--bar) z-20 -mx-4 h-(--preview) bg-background px-4 md:-mx-8 md:px-8 lg:top-6 lg:order-2 lg:mx-0 lg:h-auto lg:self-start lg:px-0">
          <div className="mb-3 hidden items-center justify-between lg:flex">
            <h2 className="text-sm font-semibold">{tr("Live preview")}</h2>
            <div className="inline-flex rounded-lg bg-secondary p-0.5">
              {(
                [
                  ["mobile", "Phone preview", Smartphone],
                  ["desktop", "Computer preview", Monitor],
                ] as const
              ).map(([id, label, Icon]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setDevice(id)}
                  aria-label={tr(label)}
                  aria-pressed={device === id}
                  className={`rounded-md px-2.5 py-1.5 transition-smooth ${device === id ? "bg-card text-foreground shadow-soft" : "text-muted-foreground"}`}
                >
                  <Icon className="h-4 w-4" />
                </button>
              ))}
            </div>
          </div>

          <div className="relative flex h-full items-center justify-center rounded-2xl bg-secondary lg:block lg:h-auto lg:bg-transparent">
            {cardUrl ? (
              <CardFrame
                key={device}
                src={cardUrl}
                title={tr("Live preview of your card")}
                design={design}
                screenWidth={device === "mobile" ? 375 : 1280}
                className={`pointer-events-none aspect-[4/5] h-full rounded-xl border-x-4 border-foreground/90 lg:pointer-events-auto lg:h-auto lg:w-full ${previewOpen ? "" : "max-lg:hidden"} ${device === "mobile" ? "lg:aspect-[1/2] lg:max-h-[calc(100dvh-8rem)] lg:rounded-[2rem] lg:border-8" : "lg:aspect-[4/3] lg:border-[6px]"}`}
              />
            ) : (
              <p
                className={`px-14 text-center text-sm text-muted-foreground lg:rounded-2xl lg:border lg:border-dashed lg:border-border lg:p-8 ${previewOpen ? "" : "max-lg:hidden"}`}
              >
                {p.username
                  ? tr("Your card is private. Make it public in Profile to see it here.")
                  : tr("Set a username in Profile to see your card here.")}
              </p>
            )}
            {!previewOpen && (
              <span className="text-sm font-semibold lg:hidden">{tr("Live preview")}</span>
            )}
            <button
              type="button"
              onClick={() => setPreviewOpen(!previewOpen)}
              aria-expanded={previewOpen}
              aria-label={previewOpen ? tr("Hide preview") : tr("Show preview")}
              className="absolute right-1 top-1 grid h-10 w-10 place-items-center rounded-full text-muted-foreground lg:hidden"
            >
              {previewOpen ? (
                <ChevronUp className="h-5 w-5" />
              ) : (
                <ChevronDown className="h-5 w-5" />
              )}
            </button>
          </div>
        </aside>

        <Tabs
          ref={tabsRef}
          defaultValue="templates"
          onValueChange={showTabStart}
          className="min-w-0 scroll-mt-[calc(var(--bar)+var(--preview)-1px)] lg:order-1 lg:scroll-mt-0"
        >
          <div className="sticky top-[calc(var(--bar)+var(--preview)-1px)] z-10 -mx-4 bg-background px-4 py-3 md:-mx-8 md:px-8 lg:top-0 lg:mx-0 lg:px-0 lg:pt-0">
            <TabsList className="grid h-11 w-full grid-cols-4 rounded-xl">
              {[
                ["templates", "Templates"],
                ["colors", "Colors"],
                ["font", "Font"],
                ["layout", "Layout"],
              ].map(([id, name]) => (
                <TabsTrigger key={id} value={id} className="h-full rounded-lg px-1">
                  {tr(name)}
                </TabsTrigger>
              ))}
            </TabsList>
          </div>

          <TabsContent value="templates" className="mt-0 space-y-4">
            <Section
              title={tr("Templates")}
              desc={tr("Sets color, font, background and shapes in one tap.")}
            >
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {TEMPLATES.map((t) => (
                  <TemplateButton
                    key={t.id}
                    template={t}
                    active={matches(p, t.patch)}
                    themeClass={themeClass}
                    onClick={() => update(t.patch)}
                  />
                ))}
              </div>
            </Section>
            <Section
              title={tr("Premium styles")}
              desc={isPro ? undefined : tr("Upgrade to Pro to use these.")}
              pro
            >
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4">
                {PREMIUM_STYLES.map((t) => (
                  <TemplateButton
                    key={t.id}
                    template={t}
                    active={matches(p, t.patch)}
                    themeClass={themeClass}
                    locked={!isPro}
                    onClick={() =>
                      isPro ? update(t.patch) : toast.error(tr("Premium styles are a Pro feature"))
                    }
                  />
                ))}
              </div>
            </Section>
          </TabsContent>

          <TabsContent value="colors" className="mt-0 space-y-4">
            <Section
              title={tr("Accent color")}
              desc={tr("Used for the main button, icons and header.")}
            >
              <div className="grid grid-cols-4 gap-x-2 gap-y-3 sm:grid-cols-6">
                {[...Object.entries(CARD_ACCENTS), ["custom", null] as const].map(([id, item]) => {
                  const colors =
                    item ?? accentColors("custom", p.custom_accent_from, p.custom_accent_to);
                  const active = p.accent_color === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => update({ accent_color: id })}
                      aria-pressed={active}
                      className="flex min-w-0 flex-col items-center gap-1.5 rounded-xl py-1 text-xs font-medium"
                    >
                      <span
                        className={`grid h-12 w-12 place-items-center rounded-full ring-offset-2 ring-offset-card ${active ? "ring-2 ring-primary" : ""}`}
                        style={solidAccent(colors.from, colors.to)}
                      >
                        {active && <Check className="h-5 w-5" />}
                      </span>
                      <span className="max-w-full truncate">
                        {item ? tr(item.name) : tr("Custom")}
                      </span>
                    </button>
                  );
                })}
              </div>
              {p.accent_color === "custom" && (
                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  <ColorField
                    label={isPro ? tr("First color") : tr("Color")}
                    value={p.custom_accent_from || accent.from}
                    onChange={(value) => update({ custom_accent_from: value }, 400)}
                  />
                  <ColorField
                    label={tr("Second color")}
                    pro={!isPro}
                    value={p.custom_accent_to || accent.to}
                    onChange={(value) => update({ custom_accent_to: value }, 400)}
                  />
                </div>
              )}
            </Section>
            <Section title={tr("Background")}>
              <div className="grid grid-cols-3 gap-3">
                {BACKGROUNDS.map((b) => (
                  <Option
                    key={b.id}
                    name={tr(b.name)}
                    active={p.background_style === b.id}
                    onClick={() => update({ background_style: b.id })}
                  >
                    <span
                      className={`block h-14 rounded-lg border border-border/60 ${themeClass} ${BACKGROUND_PREVIEW_CLASS[b.id] ?? "bg-card"}`}
                    />
                  </Option>
                ))}
              </div>
            </Section>
            <Section
              title={tr("Light or dark")}
              desc={tr("System follows each visitor's phone or computer setting.")}
            >
              <div className="grid grid-cols-3 gap-1 rounded-xl bg-secondary p-1">
                {THEMES.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => update({ theme: t })}
                    aria-pressed={p.theme === t}
                    className={`rounded-lg px-3 py-2.5 text-sm font-medium capitalize transition-smooth ${p.theme === t ? "bg-card text-foreground shadow-soft" : "text-muted-foreground"}`}
                  >
                    {tr(THEME_NAMES[t])}
                  </button>
                ))}
              </div>
            </Section>
          </TabsContent>

          <TabsContent value="font" className="mt-0 space-y-4">
            {FONT_CATEGORIES.map((category) => (
              <Section key={category.id} title={tr(category.name)}>
                <div className="grid grid-cols-2 gap-3">
                  {CARD_FONTS.filter((f) => f.category === category.id).map((f) => (
                    <Option
                      key={f.id}
                      name={f.name}
                      active={p.font_family === f.id}
                      onClick={() => update({ font_family: f.id })}
                    >
                      <span
                        className="block truncate px-1 py-1 text-center text-lg font-bold"
                        style={{ fontFamily: f.css, fontSynthesisWeight: "none" }}
                      >
                        {p.display_name || p.username || tr("Your name")}
                      </span>
                    </Option>
                  ))}
                </div>
              </Section>
            ))}
          </TabsContent>

          <TabsContent value="layout" className="mt-0 space-y-4">
            <Section title={tr("Buttons")}>
              <div className="grid grid-cols-3 gap-3">
                {BUTTON_STYLES.map((b) => (
                  <Option
                    key={b.id}
                    name={tr(b.name)}
                    active={p.button_style === b.id}
                    onClick={() => update({ button_style: b.id })}
                  >
                    <span
                      className={`block h-10 ${b.className}`}
                      style={solidAccent(accent.from, accent.to)}
                    />
                  </Option>
                ))}
              </div>
            </Section>
            <Section title={tr("Photo")}>
              <div className="grid grid-cols-3 gap-3">
                {AVATAR_SHAPES.map((s) => (
                  <Option
                    key={s.id}
                    name={tr(s.name)}
                    active={p.avatar_shape === s.id}
                    onClick={() => update({ avatar_shape: s.id })}
                  >
                    <span
                      className={`mx-auto block h-12 w-12 ${s.className}`}
                      style={solidAccent(accent.from, accent.to)}
                    />
                  </Option>
                ))}
              </div>
            </Section>
            <Section title={tr("Card corners")}>
              <div className="grid grid-cols-4 gap-2">
                {CARD_RADII.map((r) => (
                  <Option
                    key={r.id}
                    name={tr(r.name)}
                    active={p.card_radius === r.id}
                    onClick={() => update({ card_radius: r.id })}
                  >
                    <span className="block h-12 overflow-hidden">
                      <span
                        className={`block h-24 border-2 border-primary/50 bg-secondary ${r.className}`}
                      />
                    </span>
                  </Option>
                ))}
              </div>
            </Section>
            <Section title={tr("Extras")}>
              <div className="space-y-4">
                <ToggleRow
                  id="verified-badge"
                  label={tr("Verified badge")}
                  desc={tr("A tick beside your name.")}
                  isPro={isPro}
                  checked={isPro && p.verified_badge_enabled !== false}
                  onChange={(v) => update({ verified_badge_enabled: v })}
                />
                <ToggleRow
                  id="hide-branding"
                  label={tr("Hide MyTapCard branding")}
                  desc={tr("Removes the MyTapCard line under your card.")}
                  isPro={isPro}
                  checked={p.branding_hidden}
                  onChange={(v) => update({ branding_hidden: v })}
                />
              </div>
            </Section>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}

function matches(p: Profile, patch: Partial<DesignFields>) {
  return (
    [
      "accent_color",
      "button_style",
      "background_style",
      "font_family",
      "card_radius",
      "avatar_shape",
    ] as const
  ).every((key) => p[key] === patch[key]);
}

function ProTag() {
  const { tr } = useTr();
  return (
    <span className="rounded-full bg-gradient-primary px-2 py-0.5 text-xs font-bold text-primary-foreground">
      {tr("PRO")}
    </span>
  );
}

function Section({
  title,
  desc,
  pro,
  children,
}: {
  title: string;
  desc?: string;
  pro?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-border bg-card p-4 shadow-soft sm:p-5">
      <h2 className="flex items-center gap-2 text-base font-semibold">
        {title}
        {pro && <ProTag />}
      </h2>
      {desc && <p className="mt-0.5 text-sm text-muted-foreground">{desc}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}

function Option({
  name,
  active,
  onClick,
  children,
}: {
  name: string;
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`min-w-0 rounded-xl border-2 p-2 text-left transition-smooth ${active ? "border-primary bg-secondary/40" : "border-border hover:border-primary/40"}`}
    >
      {children}
      <span className="mt-1.5 block truncate text-center text-xs font-medium">{name}</span>
    </button>
  );
}

/** A small drawing of a card in the template's real colors, font and shapes. */
function TemplateButton({
  template,
  active,
  themeClass,
  locked,
  onClick,
}: {
  template: Template;
  active: boolean;
  themeClass: string;
  locked?: boolean;
  onClick: () => void;
}) {
  const { tr } = useTr();
  const { patch } = template;
  const { from, to } = accentColors(patch.accent_color);
  const button = patch.button_style === "square" ? "rounded-sm" : "rounded-full";
  const photo =
    patch.avatar_shape === "square"
      ? "rounded-none"
      : patch.avatar_shape === "rounded"
        ? "rounded-md"
        : "rounded-full";
  const corners =
    patch.card_radius === "lg"
      ? "rounded-2xl"
      : patch.card_radius === "sm"
        ? "rounded-md"
        : "rounded-xl";
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`relative min-w-0 overflow-hidden rounded-2xl border-2 text-left transition-smooth ${active ? "border-primary" : "border-border hover:border-primary/40"} ${locked ? "opacity-70" : ""}`}
    >
      <span
        aria-hidden
        className={`block px-4 py-3 ${themeClass} ${BACKGROUND_PREVIEW_CLASS[patch.background_style ?? "hero"]}`}
      >
        <span
          className={`mx-auto block max-w-28 overflow-hidden bg-card pb-2.5 text-center text-card-foreground shadow-soft ${corners}`}
        >
          <span className="block h-5" style={bannerAccent(from, to)} />
          <span
            className={`mx-auto -mt-3 block h-7 w-7 ring-2 ring-card ${photo}`}
            style={softAccent(from, to)}
          />
          <span
            className="mt-1 block truncate px-1 text-xs font-bold"
            style={{ fontFamily: fontCss(patch.font_family), fontSynthesisWeight: "none" }}
          >
            {tr("Your name")}
          </span>
          <span className={`mx-3 mt-1.5 block h-3 ${button}`} style={solidAccent(from, to)} />
          <span className={`mx-3 mt-1 block h-2 bg-secondary ${button}`} />
        </span>
      </span>
      <span className="block border-t border-border px-3 py-2">
        <span className="block truncate text-sm font-semibold">{template.name}</span>
        <span className="block truncate text-xs text-muted-foreground">{tr(template.tagline)}</span>
      </span>
      {active && (
        <span className="absolute right-2 top-2 grid h-6 w-6 place-items-center rounded-full bg-primary text-primary-foreground">
          <Check className="h-3.5 w-3.5" />
        </span>
      )}
      {locked && (
        <span className="absolute right-2 top-2 grid h-6 w-6 place-items-center rounded-full bg-card shadow-soft">
          <Lock className="h-3.5 w-3.5" />
        </span>
      )}
    </button>
  );
}

function ColorField({
  label,
  value,
  onChange,
  pro,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** Only for Pro: shown, but can't be changed */
  pro?: boolean;
}) {
  const { tr } = useTr();
  // What is being typed. Only complete colors are passed on.
  const [draft, setDraft] = useState<string | null>(null);
  const id = useId();
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="flex items-center gap-2 text-sm">
        {label}
        {pro && <ProTag />}
      </Label>
      <div className="flex items-center gap-2">
        <input
          type="color"
          aria-label={tr("Pick: {name}", { name: label })}
          disabled={pro}
          value={value}
          onChange={(e) => {
            setDraft(null);
            onChange(e.target.value);
          }}
          className="h-11 w-14 shrink-0 cursor-pointer rounded-lg border border-border bg-transparent p-1 disabled:cursor-not-allowed disabled:opacity-50"
        />
        <Input
          id={id}
          disabled={pro}
          value={draft ?? value}
          maxLength={7}
          autoCapitalize="none"
          spellCheck={false}
          onChange={(e) => {
            const text = e.target.value.trim();
            setDraft(text);
            const hex = text.startsWith("#") ? text : `#${text}`;
            if (/^#[0-9a-f]{6}$/i.test(hex)) onChange(hex);
          }}
          onBlur={() => setDraft(null)}
          className="h-11"
        />
      </div>
    </div>
  );
}

function ToggleRow({
  id,
  label,
  desc,
  isPro,
  checked,
  onChange,
}: {
  id: string;
  label: string;
  desc: string;
  isPro: boolean;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div>
        <Label htmlFor={id} className="flex items-center gap-2 text-sm">
          {label}
          {!isPro && <ProTag />}
        </Label>
        <p className="mt-1 text-sm text-muted-foreground">{desc}</p>
      </div>
      <Switch id={id} checked={checked} disabled={!isPro} onCheckedChange={onChange} />
    </div>
  );
}
