import { useMemo } from "react";
import { useLanguage, type Language } from "@/hooks/use-language";
import { DASHBOARD_BN } from "@/lib/dashboard-bn";

type Values = Record<string, string | number>;

/**
 * Translates the signed-in pages. The English text is the key, so the code stays readable and a
 * sentence without a translation simply shows in English. `{name}` is replaced by `values.name`.
 */
function translator(lang: Language) {
  const locale = lang === "bn" ? "bn-BD" : undefined;
  const num = (value: number) => value.toLocaleString(locale);
  return {
    lang,
    num,
    tr: (english: string, values?: Values): string => {
      const text = lang === "bn" ? (DASHBOARD_BN[english] ?? english) : english;
      if (!values) return text;
      return text.replace(/\{(\w+)\}/g, (whole, key) => {
        const value = values[key];
        if (value === undefined) return whole;
        return typeof value === "number" ? num(value) : value;
      });
    },
    date: (value: string | number | Date, options?: Intl.DateTimeFormatOptions) =>
      new Date(value).toLocaleDateString(locale, options),
    dateTime: (value: string | number | Date, options?: Intl.DateTimeFormatOptions) =>
      new Date(value).toLocaleString(locale, options),
  };
}

export type Translator = ReturnType<typeof translator>;

export function useTr(): Translator {
  const { lang } = useLanguage();
  return useMemo(() => translator(lang), [lang]);
}
