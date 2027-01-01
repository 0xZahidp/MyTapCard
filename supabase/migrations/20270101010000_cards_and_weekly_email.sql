-- More than one card per account, weekly summary emails, and a lock on the Pro columns.
-- Deletes nothing. Safe to run more than once. Runs completely or not at all.
BEGIN;

-- 1. Every card knows its account -------------------------------------------------------
-- The first card of an account has the same id as the account. Extra cards have their own id.
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS owner_id uuid;
UPDATE public.profiles SET owner_id = id WHERE owner_id IS NULL;

CREATE OR REPLACE FUNCTION public.set_card_owner()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  NEW.owner_id := COALESCE(NEW.owner_id, NEW.id);
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS a_set_card_owner ON public.profiles;
CREATE TRIGGER a_set_card_owner BEFORE INSERT ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_card_owner();

ALTER TABLE public.profiles ALTER COLUMN owner_id SET NOT NULL;
CREATE INDEX IF NOT EXISTS idx_profiles_owner ON public.profiles (owner_id);

-- Profiles, groups and links pointed straight at the account. Groups and links now belong to
-- a card, and the card belongs to the account, so deleting an account still removes everything.
DO $$
DECLARE c record;
BEGIN
  FOR c IN
    SELECT conrelid::regclass AS tbl, conname FROM pg_constraint
    WHERE contype = 'f' AND confrelid = 'auth.users'::regclass
      AND conrelid IN ('public.profiles'::regclass, 'public.links'::regclass, 'public.link_groups'::regclass)
      AND conname <> 'profiles_owner_id_fkey'
  LOOP
    EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', c.tbl, c.conname);
  END LOOP;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'profiles_owner_id_fkey') THEN
    ALTER TABLE public.profiles ADD CONSTRAINT profiles_owner_id_fkey
      FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'links_card_fkey') THEN
    ALTER TABLE public.links ADD CONSTRAINT links_card_fkey
      FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'link_groups_card_fkey') THEN
    ALTER TABLE public.link_groups ADD CONSTRAINT link_groups_card_fkey
      FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;
  END IF;
END $$;

-- These tables have no link to the card, so clean them up when a card is deleted
CREATE OR REPLACE FUNCTION public.clean_up_card()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  DELETE FROM public.link_cards WHERE user_id = OLD.id;
  DELETE FROM public.financial_methods WHERE user_id = OLD.id;
  DELETE FROM public.link_clicks WHERE user_id = OLD.id;
  RETURN OLD;
END $$;
DROP TRIGGER IF EXISTS clean_up_card ON public.profiles;
CREATE TRIGGER clean_up_card AFTER DELETE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.clean_up_card();

-- 2. Who may see and change what --------------------------------------------------------
CREATE OR REPLACE FUNCTION public.owns_card(_card_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.profiles WHERE id = _card_id AND owner_id = auth.uid())
$$;

-- Extra cards are a Pro feature: without Pro they are hidden, not deleted
DROP POLICY IF EXISTS "Public profiles are viewable by everyone" ON public.profiles;
CREATE POLICY "Public profiles are viewable by everyone" ON public.profiles FOR SELECT
  USING (
    owner_id = auth.uid()
    OR (public_enabled AND (id = owner_id OR is_pro OR pro_until > now()))
  );
DROP POLICY IF EXISTS "Users insert own profile" ON public.profiles;
CREATE POLICY "Users insert own profile" ON public.profiles FOR INSERT
  WITH CHECK (auth.uid() = id AND owner_id = id);
DROP POLICY IF EXISTS "Users update own profile" ON public.profiles;
CREATE POLICY "Users update own profile" ON public.profiles FOR UPDATE
  USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid());

DROP POLICY IF EXISTS "Owner manages link groups" ON public.link_groups;
CREATE POLICY "Owner manages link groups" ON public.link_groups FOR ALL
  USING (public.owns_card(user_id)) WITH CHECK (public.owns_card(user_id));
DROP POLICY IF EXISTS "Owner manages links" ON public.links;
CREATE POLICY "Owner manages links" ON public.links FOR ALL
  USING (public.owns_card(user_id)) WITH CHECK (public.owns_card(user_id));
DROP POLICY IF EXISTS "Owner manages link cards" ON public.link_cards;
CREATE POLICY "Owner manages link cards" ON public.link_cards FOR ALL
  USING (public.owns_card(user_id)) WITH CHECK (public.owns_card(user_id));
DROP POLICY IF EXISTS "Owner manages financial methods" ON public.financial_methods;
CREATE POLICY "Owner manages financial methods" ON public.financial_methods FOR ALL
  USING (public.owns_card(user_id)) WITH CHECK (public.owns_card(user_id));
DROP POLICY IF EXISTS "Owner can view own clicks" ON public.link_clicks;
CREATE POLICY "Owner can view own clicks" ON public.link_clicks FOR SELECT
  USING (public.owns_card(user_id));

-- 3. Nobody can give themselves Pro -----------------------------------------------------
-- Before this, anyone signed in could change these columns of their own profile. Approvals,
-- referrals and payments still work: they run as the database owner or the server.
CREATE OR REPLACE FUNCTION public.protect_profile_columns()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF current_user NOT IN ('anon', 'authenticated') THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.is_pro OR NEW.pro_until IS NOT NULL OR NEW.referral_code IS NOT NULL
       OR NEW.referred_by IS NOT NULL THEN
      RAISE EXCEPTION 'Not allowed' USING ERRCODE = '42501';
    END IF;
  ELSIF (NEW.id, NEW.owner_id, NEW.is_pro, NEW.pro_until, NEW.referral_code, NEW.referred_by)
      IS DISTINCT FROM
        (OLD.id, OLD.owner_id, OLD.is_pro, OLD.pro_until, OLD.referral_code, OLD.referred_by) THEN
    RAISE EXCEPTION 'Not allowed' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS b_protect_profile_columns ON public.profiles;
CREATE TRIGGER b_protect_profile_columns BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_profile_columns();

-- 4. Extra cards follow the Pro of the account ------------------------------------------
CREATE OR REPLACE FUNCTION public.copy_pro_to_cards()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE active boolean := NEW.is_pro OR COALESCE(NEW.pro_until > now(), false);
BEGIN
  UPDATE public.profiles
    SET is_pro = NEW.is_pro,
        pro_until = NEW.pro_until,
        branding_hidden = branding_hidden AND active,
        username = CASE WHEN active THEN username ELSE public.pad_username_unique(id, username) END
    WHERE owner_id = NEW.id AND id <> NEW.id;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS copy_pro_to_cards ON public.profiles;
CREATE TRIGGER copy_pro_to_cards AFTER UPDATE ON public.profiles
  FOR EACH ROW
  WHEN (NEW.id = NEW.owner_id
        AND (OLD.is_pro, OLD.pro_until) IS DISTINCT FROM (NEW.is_pro, NEW.pro_until))
  EXECUTE FUNCTION public.copy_pro_to_cards();

CREATE OR REPLACE FUNCTION public.create_card(_name text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE main public.profiles; new_id uuid;
BEGIN
  -- Locked, so two requests at the same time can't both pass the limit
  SELECT * INTO main FROM public.profiles WHERE id = auth.uid() AND owner_id = id FOR UPDATE;
  IF main.id IS NULL THEN RAISE EXCEPTION 'Sign in first'; END IF;
  IF NOT (main.is_pro OR COALESCE(main.pro_until > now(), false)) THEN
    RAISE EXCEPTION 'More cards are a Pro feature';
  END IF;
  IF (SELECT count(*) FROM public.profiles WHERE owner_id = main.id) >= 5 THEN
    RAISE EXCEPTION 'You can have up to 5 cards';
  END IF;
  INSERT INTO public.profiles (id, owner_id, display_name, avatar_url, is_pro, pro_until)
    VALUES (gen_random_uuid(), main.id, left(btrim(_name), 80), main.avatar_url, main.is_pro, main.pro_until)
    RETURNING id INTO new_id;
  RETURN new_id;
END $$;

CREATE OR REPLACE FUNCTION public.delete_card(_card_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  DELETE FROM public.profiles
    WHERE id = _card_id AND owner_id = auth.uid() AND id <> owner_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'This card can''t be deleted'; END IF;
END $$;

-- 5. Emails -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.account_settings (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  language text NOT NULL DEFAULT 'en' CHECK (language IN ('en', 'bn')),
  weekly_email boolean NOT NULL DEFAULT true
);
ALTER TABLE public.account_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Owner manages account settings" ON public.account_settings;
CREATE POLICY "Owner manages account settings" ON public.account_settings FOR ALL
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
REVOKE ALL ON public.account_settings FROM anon;
GRANT SELECT, INSERT, UPDATE ON public.account_settings TO authenticated;
GRANT ALL ON public.account_settings TO service_role;

-- Which weekly emails were sent, so nobody gets the same one twice
CREATE TABLE IF NOT EXISTS public.weekly_emails (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  week_end timestamptz NOT NULL,
  sent_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, week_end)
);
ALTER TABLE public.weekly_emails ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.weekly_emails FROM anon, authenticated;
GRANT ALL ON public.weekly_emails TO service_role;

-- Visits of one week for every card whose owner should still get an email about it
CREATE OR REPLACE FUNCTION public.weekly_card_totals(_week_end timestamptz)
RETURNS TABLE (
  owner_id uuid, card_id uuid, display_name text, username text, language text,
  views bigint, taps bigint, saves bigint, views_before bigint
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.owner_id, p.id, p.display_name, p.username, COALESCE(s.language, 'en'),
    count(*) FILTER (WHERE c.clicked_at >= _week_end - interval '7 days' AND c.link_type = 'profile_view'),
    count(*) FILTER (WHERE c.clicked_at >= _week_end - interval '7 days'
                       AND c.link_type NOT IN ('profile_view', 'contact_save')),
    count(*) FILTER (WHERE c.clicked_at >= _week_end - interval '7 days' AND c.link_type = 'contact_save'),
    count(*) FILTER (WHERE c.clicked_at < _week_end - interval '7 days' AND c.link_type = 'profile_view')
  FROM public.link_clicks c
  JOIN public.profiles p ON p.id = c.user_id
  LEFT JOIN public.account_settings s ON s.user_id = p.owner_id
  WHERE c.clicked_at >= _week_end - interval '14 days' AND c.clicked_at < _week_end
    AND COALESCE(s.weekly_email, true)
    AND NOT EXISTS (
      SELECT 1 FROM public.weekly_emails w WHERE w.user_id = p.owner_id AND w.week_end = _week_end
    )
  GROUP BY p.id, s.language
$$;

-- 6. Who may call the functions ---------------------------------------------------------
REVOKE ALL ON FUNCTION public.copy_pro_to_cards() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.clean_up_card() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.create_card(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_card(text) TO authenticated;
REVOKE ALL ON FUNCTION public.delete_card(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_card(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.weekly_card_totals(timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.weekly_card_totals(timestamptz) TO service_role;

COMMIT;

-- Make the API notice the changes right away
NOTIFY pgrst, 'reload schema';
