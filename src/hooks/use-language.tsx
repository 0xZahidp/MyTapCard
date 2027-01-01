import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useRouterState } from "@tanstack/react-router";
import { createIsomorphicFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { TEXT } from "@/lib/text";

export type Language = keyof typeof TEXT;

const COOKIE = "mytapcard_lang";

/** What the visitor chose before, or else the first language of their phone or browser. */
function pickLanguage(cookies: string, preferred: string): Language {
  const chosen = cookies.match(new RegExp(`(?:^|;\\s*)${COOKIE}=(en|bn)`))?.[1];
  if (chosen) return chosen as Language;
  return /^bn\b/i.test(preferred.trim()) ? "bn" : "en";
}

/** Known on the server too, so the page never starts in the wrong language. */
export const detectLanguage = createIsomorphicFn()
  .server(() => {
    const { headers } = getRequest();
    return pickLanguage(headers.get("cookie") ?? "", headers.get("accept-language") ?? "");
  })
  .client(() => pickLanguage(document.cookie, navigator.language));

/** Everything except the admin page. */
export const isTranslated = (routeId: string | undefined) =>
  routeId === "/" ||
  routeId === "/$username" ||
  !!routeId?.startsWith("/auth/") ||
  (!!routeId?.startsWith("/_authenticated/") && routeId !== "/_authenticated/admin");

interface LanguageState {
  /** What to show here: always English on pages that aren't translated */
  lang: Language;
  /** What the person chose, whatever page this is */
  chosen: Language;
  setLang: (lang: Language) => void;
}

const LanguageContext = createContext<LanguageState>({
  lang: "en",
  chosen: "en",
  setLang: () => {},
});

export function LanguageProvider({
  initial,
  children,
}: {
  initial: Language;
  children: ReactNode;
}) {
  const [chosen, setChosen] = useState(initial);
  const translated = useRouterState({
    select: (state) => isTranslated(state.matches[state.matches.length - 1]?.routeId),
  });

  const lang = translated ? chosen : "en";

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  function choose(next: Language) {
    setChosen(next);
    document.cookie = `${COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
  }

  return (
    <LanguageContext.Provider value={{ lang, chosen, setLang: choose }}>
      {children}
    </LanguageContext.Provider>
  );
}

export const useLanguage = () => useContext(LanguageContext);

/** The words of the current language, like `t.signIn`. */
export const useText = () => TEXT[useLanguage().lang];
