import { useEffect, useState } from "react";
import { Languages } from "lucide-react";
import { toast } from "sonner";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useLanguage } from "@/hooks/use-language";
import { useTr } from "@/hooks/use-tr";
import { supabase } from "@/integrations/supabase/client";

const LANGUAGES = [
  { id: "en", name: "English" },
  { id: "bn", name: "বাংলা" },
] as const;

export function LanguageAndEmails({ userId }: { userId: string }) {
  const { tr } = useTr();
  const { lang, setLang } = useLanguage();
  // Null while loading, and as long as the SQL for it hasn't been run
  const [weekly, setWeekly] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;
    supabase
      .from("account_settings")
      .select("weekly_email")
      .eq("user_id", userId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (active && !error) setWeekly(data?.weekly_email ?? true);
      });
    return () => {
      active = false;
    };
  }, [userId]);

  async function changeWeekly(on: boolean) {
    setWeekly(on);
    const { error } = await supabase
      .from("account_settings")
      .upsert({ user_id: userId, weekly_email: on });
    if (error) {
      setWeekly(!on);
      toast.error(tr("Couldn't save this. Please try again."));
      return;
    }
    toast.success(on ? tr("Weekly email turned on") : tr("Weekly email turned off"));
  }

  return (
    <section className="rounded-3xl border border-border bg-card p-6 shadow-soft">
      <h2 className="flex items-center gap-2 text-lg font-semibold">
        <Languages className="h-4 w-4" /> {tr("Language and emails")}
      </h2>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1 basis-48">
          <div className="font-medium">{tr("Language")}</div>
          <div className="text-sm text-muted-foreground">
            {tr("For these pages and the emails we send you.")}
          </div>
        </div>
        <div className="flex gap-1 rounded-xl bg-secondary p-1">
          {LANGUAGES.map((language) => (
            <button
              key={language.id}
              type="button"
              lang={language.id}
              aria-pressed={lang === language.id}
              onClick={() => setLang(language.id)}
              className={`min-h-11 rounded-lg px-4 text-sm font-medium transition-smooth ${lang === language.id ? "bg-card shadow-soft" : "text-muted-foreground"}`}
            >
              {language.name}
            </button>
          ))}
        </div>
      </div>
      {weekly !== null && (
        <div className="mt-4 flex items-center justify-between gap-4 border-t border-border pt-4">
          <Label htmlFor="weekly-email" className="min-w-0 flex-1 cursor-pointer">
            <span className="block text-base font-medium">{tr("Weekly summary")}</span>
            <span className="mt-1 block text-sm font-normal leading-normal text-muted-foreground">
              {tr("An email on Sunday with your views, link taps and saved contacts.")}
            </span>
          </Label>
          <Switch id="weekly-email" checked={weekly} onCheckedChange={changeWeekly} />
        </div>
      )}
    </section>
  );
}
