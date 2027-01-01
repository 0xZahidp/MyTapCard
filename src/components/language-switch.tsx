import { Languages } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { cn } from "@/lib/utils";

/** Named in the language it switches to, so people who need it can read it. */
export function LanguageSwitch({ className }: { className?: string }) {
  const { lang, setLang } = useLanguage();
  const next = lang === "en" ? "bn" : "en";
  return (
    <button
      type="button"
      lang={next}
      onClick={() => setLang(next)}
      className={cn("inline-flex items-center justify-center gap-1.5 font-medium", className)}
    >
      <Languages className="h-4 w-4 shrink-0" aria-hidden />
      {next === "bn" ? "বাংলা" : "English"}
    </button>
  );
}
