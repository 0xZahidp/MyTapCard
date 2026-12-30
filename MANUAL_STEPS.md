# Manual steps

The code is merged into `main`. If Vercel is connected to the repository, it is deployed by itself.

**Do this first when you get home: run both SQL blocks in step 1.** It takes about five minutes and
you only need the Supabase website, not the code.

- [ ] First SQL: new columns
- [ ] Second SQL: private payment receipts
- [ ] Both checks give the result described
- [ ] Vercel shows the latest `main` deployment as **Ready** (step 2)

Until you run the SQL, the site keeps working, but:

- **Anyone can still open payment receipts.** The second SQL fixes this.
- Job title and company can't be saved. The rest of the profile can.
- Link schedules can't be saved.
- Visits from QR codes, NFC tags and email signatures count as "Normal link".

## 1. Run the SQL in Supabase

### First SQL: new columns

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

### Second SQL: make payment receipts private

Run this as its own query, also in **SQL Editor**. It deletes nothing and is safe to run twice.

```sql
-- Payment receipts: only the person who uploaded one, and admins, can open it.
-- Before this, anyone could list and open every receipt.
-- Deletes nothing. Safe to run more than once.

-- 1. Turn off public links for the bucket
UPDATE storage.buckets SET public = false WHERE id = 'payment-proofs';

-- 2. Replace the "everyone can read" rule
DROP POLICY IF EXISTS "Payment proofs are publicly readable" ON storage.objects;
DROP POLICY IF EXISTS "Payment proofs: owner and admins can read" ON storage.objects;
CREATE POLICY "Payment proofs: owner and admins can read"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'payment-proofs'
    AND (
      auth.uid()::text = (storage.foldername(name))[1]
      OR public.has_role(auth.uid(), 'admin')
    )
  );
```

It is saved in `supabase/migrations/20261231010000_private_payment_receipts.sql`.

Check it worked. `public` must be `false`, and the only `SELECT` rule for receipts must be
"Payment proofs: owner and admins can read":

```sql
SELECT id, public FROM storage.buckets WHERE id = 'payment-proofs';
```

```sql
SELECT policyname, cmd, qual FROM pg_policies
WHERE schemaname = 'storage' AND tablename = 'objects' AND cmd IN ('SELECT', 'ALL');
```

- Don't run the old file `20261129000000_international_payments.sql` again: it makes the receipts
  public. If you ever do, run the SQL above again afterwards.

## 2. Check the site

1. Open your project on [vercel.com](https://vercel.com/dashboard) → **Deployments**. The newest one
   for `main` should say **Ready**. No new environment variables are needed.
2. If something is badly wrong, open the previous deployment there and choose **Instant Rollback**.
   The SQL can stay: the old version works with it, except that the admin page shows broken receipt
   pictures.

After the SQL, check these on the live site with your real account:

- [ ] Sign up, sign in, Google sign-in and "Forgot password"
- [ ] Profile: add a job title and company, save, and see them on your card
- [ ] Save the contact on a phone: job title and company are included
- [ ] Links: paste an Instagram link and add it, drag a link to a new place on your phone, then
      reload and check the order stayed
- [ ] Links: schedule a link for later. It must not show on your card yet
- [ ] Share: scan the QR code, then look for the visit under Links → Analytics
- [ ] Email signature: copy it and paste it into Gmail
- [ ] Admin: a payment with a receipt still shows its picture
- [ ] Open `/@yourusername`: it goes to your card
- [ ] Admin → Payments: every method that is on has your real number
- [ ] Financial: bank accounts added earlier as "Bank / IBAN" now open as "Another country". For an
      account in Bangladesh, tap **Bangladesh** and choose the bank to get its logo

## 3. Get the code at home

Only needed if you want to work on the code. In your project folder (commit or stash your own
changes first):

```powershell
git switch main
```

```powershell
git pull
```

```powershell
npm.cmd ci
```

## 4. Run it on your PC

Git ignores `.env.local`, so each PC needs its own in the project folder. Get the values from
Supabase → **Project Settings** → **API Keys** and **Data API**.

| Name | Value |
| --- | --- |
| `VITE_SUPABASE_URL` and `SUPABASE_URL` | Your project URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` and `SUPABASE_PUBLISHABLE_KEY` | The publishable (anon) key |
| `SUPABASE_SERVICE_ROLE_KEY` | The secret (service role) key |
| `VITE_PUBLIC_BASE_URL` and `AUTH_URL` | `http://localhost:8080` on your PC |

Never share the secret key or put it in a name that starts with `VITE_`.

```powershell
npm.cmd run dev
```

Open <http://localhost:8080>. Stop the dev server (Ctrl+C) before you run `npm.cmd run build`:
on Windows the build can crash a dev server that is still running.

To sign in with Google or use email links on your PC, `http://localhost:8080/**` must be listed in
Supabase → **Authentication** → **URL Configuration** → **Redirect URLs**.

## 5. After it is live

- **QR codes:** download them again from Share. Old printed codes still work, but count as
  "Normal link".
- **NFC tags:** rewrite them with the NFC link from Share. Old tags still work too.
- **Old domain:** `mytapcard.online` expires on January 21, 2027. Codes and tags that use it stop
  working then, so replace those first.

## 6. Optional: more bank logos

No SQL needed. Banks without a logo show their short name in a small box, so nothing looks broken.

These have a logo: AB Bank, Al-Arafah, Bank Asia, Dutch-Bangla, Eastern Bank, Mutual Trust and
Sonali. To add another one:

1. Save the logo from the bank's own website or its Wikipedia page (SVG or PNG).
2. Put the file in `public/bank-logos/`, for example `brac.svg`.
3. In `src/lib/payment-methods.ts`, find the bank and add the file name:
   `{ name: "BRAC Bank", short: "BRAC", logo: "brac.svg" }`.

The logos belong to the banks. They are only there to show which bank an account is with.

## Good to know

- Link scheduling, email signatures and the QR/NFC report are Pro features.
- If someone's Pro ends, links they already scheduled keep their schedule. They can remove it.
- Your own visits to your card count as views. The in-app preview does not.
- Scheduled and hidden links are left out by the app, not by the database. Don't use them for
  secrets.
- Profile photos are WebP files. Older Outlook versions for Windows don't show those in a
  signature.

## Found on the way, not changed

1. The generated route list mentioned a trial reminder job (`/api/cron/trial-reminders`), but its
   file was never in the repository. If you have it at home, add it as
   `src/routes/api.cron.trial-reminders.ts`.
2. `npm ci` reports 29 known vulnerabilities in packages (2 critical, 11 high).
