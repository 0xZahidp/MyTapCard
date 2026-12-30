# Manual steps

Everything here is on the branch `feat/analytics-scheduling-signature`. Nothing is live yet.

**Do the steps in this order. Run the SQL (step 1) before you deploy (step 5).**
The SQL only adds columns, so the site that is live now keeps working after you run it.

## 1. Run the SQL in Supabase

1. Open your project on [supabase.com](https://supabase.com/dashboard) → **SQL Editor** → **New query**.
2. Paste all of this and press **Run**:

```sql
-- Job title and company on the public card
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS job_title text,
  ADD COLUMN IF NOT EXISTS company text;

-- Optional start / end time for each link (empty = always visible)
ALTER TABLE public.links
  ADD COLUMN IF NOT EXISTS starts_at timestamptz,
  ADD COLUMN IF NOT EXISTS ends_at timestamptz;

-- Where a visit came from (empty = normal link)
ALTER TABLE public.link_clicks
  ADD COLUMN IF NOT EXISTS source text;

ALTER TABLE public.link_clicks
  DROP CONSTRAINT IF EXISTS link_clicks_source_check;
ALTER TABLE public.link_clicks
  ADD CONSTRAINT link_clicks_source_check
  CHECK (source IS NULL OR source IN ('qr', 'nfc', 'email'));

-- Keeps the totals fast
CREATE INDEX IF NOT EXISTS idx_link_clicks_user_type
  ON public.link_clicks (user_id, link_type);

-- Make the API notice the new columns right away
NOTIFY pgrst, 'reload schema';
```

It is safe to run twice. The same SQL is saved in
`supabase/migrations/20261231000000_card_details_schedule_and_source.sql`.

3. Check it worked. This should return 5 rows:

```sql
SELECT table_name, column_name
FROM information_schema.columns
WHERE table_schema = 'public'
  AND (table_name, column_name) IN (
    ('profiles', 'job_title'), ('profiles', 'company'),
    ('links', 'starts_at'), ('links', 'ends_at'),
    ('link_clicks', 'source')
  );
```

## 2. Fill in `.env.local`

The file is in the project folder on the PC where this was built. Git ignores it, so on another
PC you need to create it again. Get the values from Supabase → **Project Settings** → **API Keys**
and **Data API**.

| Name | Value |
| --- | --- |
| `VITE_SUPABASE_URL` and `SUPABASE_URL` | Your project URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` and `SUPABASE_PUBLISHABLE_KEY` | The publishable (anon) key |
| `SUPABASE_SERVICE_ROLE_KEY` | The secret (service role) key |
| `VITE_PUBLIC_BASE_URL` and `AUTH_URL` | `http://localhost:8080` on your PC |

Never share the secret key or put it in a name that starts with `VITE_`.

## 3. Try it on your PC

```powershell
npm.cmd ci
```

```powershell
npm.cmd run dev
```

Open <http://localhost:8080>. Stop the dev server (Ctrl+C) before you run `npm.cmd run build`:
on Windows the build can crash a dev server that is still running.

To sign in with Google or use email links on your PC, `http://localhost:8080/**` must be listed in
Supabase → **Authentication** → **URL Configuration** → **Redirect URLs**.

Check these with your real account:

- [ ] Sign up, sign in, Google sign-in and "Forgot password"
- [ ] Profile: add a job title and company, save, and see them on your card
- [ ] Save the contact on a phone: job title and company are included
- [ ] Links: schedule a link for later. It must not show on your card yet
- [ ] Share: scan the QR code, then look for the visit under Links → Analytics
- [ ] Email signature: copy it and paste it into Gmail

## 4. Get the code at home

The branch is already on GitHub. In your project folder at home (commit or stash your own changes
first):

```powershell
git fetch origin
```

```powershell
git switch feat/analytics-scheduling-signature
```

Then do steps 2 and 3 there.

## 5. Deploy

Open a pull request on GitHub and merge it into `main` once step 1 is done and you are happy with
the result. If Vercel is connected to the repository, it deploys `main` by itself. No new
environment variables are needed.

## 6. After it is live

- **QR codes:** download them again from Share. Old printed codes still work, but count as
  "Normal link".
- **NFC tags:** rewrite them with the NFC link from Share. Old tags still work too.
- **Old domain:** `mytapcard.online` expires on January 21, 2027. Codes and tags that use it stop
  working then, so replace those first.

## Good to know

- Link scheduling, email signatures and the QR/NFC report are Pro features.
- If someone's Pro ends, links they already scheduled keep their schedule. They can remove it.
- Your own visits to your card count as views. The in-app preview does not.
- Scheduled and hidden links are left out by the app, not by the database. Don't use them for
  secrets.
- Profile photos are WebP files. Older Outlook versions for Windows don't show those in a
  signature.

## Found on the way, not changed

1. **Security, fix soon:** text from a user's bio or name goes into a script tag on their public
   card without escaping. A bio with `</script>` in it could run code for visitors.
2. **Privacy:** the storage bucket with payment receipts (`payment-proofs`) is public. Anyone with
   a file's link can open it.
3. The business card studio and the README print `mytapcard.space/@username`, but that address shows
   "Profile not found". Only `mytapcard.space/username` works.
4. The generated route list mentioned a trial reminder job (`/api/cron/trial-reminders`), but its
   file was never in the repository. If you have it at home, add it as
   `src/routes/api.cron.trial-reminders.ts`.
5. `npm ci` reports 29 known vulnerabilities in packages (2 critical, 11 high).
