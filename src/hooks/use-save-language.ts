import { useEffect } from "react";
import { useLanguage } from "@/hooks/use-language";
import { supabase } from "@/integrations/supabase/client";

/** Remembers the language for the emails, which are sent when nobody is looking. */
export function useSaveLanguage(userId: string | undefined) {
  const { chosen: lang } = useLanguage();
  useEffect(() => {
    if (!userId) return;
    const key = `mytapcard_lang_saved:${userId}`;
    const saved = localStorage.getItem(key);
    if (saved === lang) return;
    // On a new device only fill in what is missing: the person didn't choose anything here yet
    void supabase
      .from("account_settings")
      .upsert({ user_id: userId, language: lang }, { ignoreDuplicates: saved === null })
      .then(({ error }) => {
        if (!error) localStorage.setItem(key, lang);
      });
  }, [userId, lang]);
}
