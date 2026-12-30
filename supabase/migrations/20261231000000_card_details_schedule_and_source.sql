-- Job title + company, link scheduling, and QR / NFC / email visit tracking.
-- Only adds columns, so the site that is live now keeps working after this runs.
-- Safe to run more than once.

-- 1. Job title and company on the public card
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS job_title text,
  ADD COLUMN IF NOT EXISTS company text;

-- 2. Optional start / end time for each link (empty = always visible)
ALTER TABLE public.links
  ADD COLUMN IF NOT EXISTS starts_at timestamptz,
  ADD COLUMN IF NOT EXISTS ends_at timestamptz;

-- 3. Where a visit came from (empty = normal link, and everything recorded before this)
ALTER TABLE public.link_clicks
  ADD COLUMN IF NOT EXISTS source text;

ALTER TABLE public.link_clicks
  DROP CONSTRAINT IF EXISTS link_clicks_source_check;
ALTER TABLE public.link_clicks
  ADD CONSTRAINT link_clicks_source_check
  CHECK (source IS NULL OR source IN ('qr', 'nfc', 'email'));

-- 4. Keeps the view / tap / save totals fast
CREATE INDEX IF NOT EXISTS idx_link_clicks_user_type
  ON public.link_clicks (user_id, link_type);

-- 5. Make the API notice the new columns right away
NOTIFY pgrst, 'reload schema';
