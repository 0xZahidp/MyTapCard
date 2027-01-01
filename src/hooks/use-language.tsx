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

/** Only the public card and the sign-in pages are translated; the rest is still English. */
export const isTranslated = (routeId: string | undefined) =>
  routeId === "/$username" || !!routeId?.startsWith("/auth/");

const LanguageContext = createContext<{ lang: Language; setLang: (lang: Language) => void }>({
  lang: "en",
  setLang: () => {},
});

export function LanguageProvider({
  initial,
  children,
}: {
  initial: Language;
  children: ReactNode;
}) {
  const [lang, setLang] = useState(initial);
  const translated = useRouterState({
    select: (state) => isTranslated(state.matches[state.matches.length - 1]?.routeId),
  });

  useEffect(() => {
    document.documentElement.lang = translated ? lang : "en";
  }, [lang, translated]);

  function choose(next: Language) {
    setLang(next);
    document.cookie = `${COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
  }

  return (
    <LanguageContext.Provider value={{ lang, setLang: choose }}>
      {children}
    </LanguageContext.Provider>
  );
}

export const useLanguage = () => useContext(LanguageContext);

/** The words of the current language, like `t.signIn`. */
export const useText = () => TEXT[useLanguage().lang];
