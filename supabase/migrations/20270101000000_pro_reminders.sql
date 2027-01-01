-- Remembers which "your Pro ends soon" emails were sent, so nobody gets the same one twice.
-- Only the server can read or change it. Safe to run more than once.
CREATE TABLE IF NOT EXISTS public.pro_reminders (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  pro_until timestamptz NOT NULL,
  sent_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, pro_until)
);

ALTER TABLE public.pro_reminders ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.pro_reminders FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.pro_reminders TO service_role;

-- Make the API notice the new table right away
NOTIFY pgrst, 'reload schema';
