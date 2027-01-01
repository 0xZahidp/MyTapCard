# Manual steps

What is left is for the **emails**, **more than one card** and a **security fix**. It takes about
fifteen minutes. Until you do it, no email is sent, nobody can add a second card, and everything else
works as before.

- [ ] **Run the two SQL parts (step 1). Do this one soon:** the second part closes a hole that lets
      any signed-in user give themselves Pro for free
- [ ] Add `CRON_SECRET` in Vercel and check the email settings (step 2)
- [ ] Deploy `main` again and check the two email jobs (step 3)

## 1. Run the SQL in Supabase

### Part 1: Pro ending emails

Open your project on [supabase.com](https://supabase.com/dashboard) → **SQL Editor** → **New query**,
paste all of this and press **Run**. It is safe to run twice.

```sql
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
```

It is saved in `supabase/migrations/20270101000000_pro_reminders.sql`.

To see who will get an email on the first run:

```sql
SELECT username, is_pro, pro_until FROM public.profiles
WHERE pro_until > now() AND pro_until <= now() + interval '3 days'
ORDER BY pro_until;
```

### Part 2: more cards, weekly email and the security fix

1. Open [the SQL file on GitHub](https://github.com/0xZahidp/MyTapCard/blob/main/supabase/migrations/20270101010000_cards_and_weekly_email.sql)
   and use the **Copy raw file** button. If the link doesn't open, the branch isn't merged into
   `main` yet. On your PC it is
   `supabase/migrations/20270101010000_cards_and_weekly_email.sql`.
2. In Supabase: **SQL Editor** → **New query**, paste **all** of it and press **Run**. It is safe to
   run twice.

Then check if someone already gave themselves Pro. This lists everyone who has Pro without an approved
request or a completed payment:

```sql
SELECT p.username, p.display_name, p.is_pro, p.pro_until, p.created_at
FROM public.profiles p
WHERE p.owner_id = p.id
  AND (p.is_pro OR p.pro_until > now() + interval '45 days')
  AND NOT EXISTS (SELECT 1 FROM public.pro_requests r WHERE r.user_id = p.id AND r.status = 'approved')
  AND NOT EXISTS (SELECT 1 FROM public.payments m WHERE m.user_id = p.id AND m.status = 'completed')
ORDER BY p.pro_until DESC NULLS FIRST;
```

People you gave Pro yourself on the Admin page are in this list too. You can take Pro away on the same
page.

## 2. Settings in Vercel

Open your project on [vercel.com](https://vercel.com/dashboard) → **Settings** →
**Environment Variables**, for **Production**:

| Name | Value |
| --- | --- |
| `CRON_SECRET` | New. A long random password, see below. Without it the job refuses to run |
| `RESEND_API_KEY` or `BREVO_API_KEY` | Check that at least one is there. It sends the emails |
| `EMAIL_FROM` | Optional. Without it: `MyTapCard <noreply@mytapcard.space>` |
| `VITE_PUBLIC_BASE_URL` | Check that it says `https://mytapcard.space`. The links in the emails use it |

This makes a random password and copies it, so you can paste it in Vercel:

```powershell
[guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N') | Set-Clipboard
```

Also check that `mytapcard.space` is a **verified** domain in Resend or Brevo. Otherwise they refuse
to send.

## 3. Deploy and check

1. **Deployments** → newest one for `main` → **Redeploy**. New settings only work after that.
2. **Settings** → **Cron Jobs** should list two jobs: `/api/cron/pro-reminders` runs every day
   around 10 in the morning in Dhaka, and `/api/cron/weekly-summary` on Sunday, Monday and Tuesday
   around 9.
3. Press **Run** there to try one right away. **This sends real emails**: the first one to everyone in
   the list from step 1, the second one to everyone whose card had visitors last week. Then look at
   **Logs**. A good run says something like
   `[pro-reminders] {"sent":2,"skipped":0,"failed":0,"left":0}`.

How the weekly email works:

- It counts Sunday to Saturday: views, link taps and saved contacts, for all cards of one person in
  one email. Nobody gets an email about a week without visitors.
- Everyone gets it at most once a week. Monday and Tuesday are only for people Sunday didn't reach.
- People turn it off with the link in the email or in **Settings**. That page also has the language.
- Email services limit how many emails a free plan can send each day. Check yours in Resend or Brevo
  before you have about a hundred active cards.

How the Pro ending email works:

- One email, three days before Pro or a trial ends, with a button to the Subscription page.
- Someone who extends gets a new one only when the new date comes close.
- Nobody who is waiting for your approval gets one. Nor does anyone without a confirmed email.
- If sending fails, it tries again the next day.

Something badly wrong after a deployment? Open the previous one and choose **Instant Rollback**.

## 4. Check the site

- [ ] Tap **বাংলা** in the menu and go through the pages once: you know better than I do what sounds
      natural. The words are in `src/lib/dashboard-bn.ts` (signed-in pages), `src/lib/text.ts`
      (card and sign-in) and `src/lib/email.server.ts` (emails)
- [ ] With Pro: tap your photo or name at the top, choose **New card**, give it a username and open it
- [ ] Send your card link to yourself on WhatsApp. The preview should show your photo, name and job
      title. WhatsApp and Facebook remember old previews for a while. For Facebook, press **Scrape
      Again** in the [Sharing Debugger](https://developers.facebook.com/tools/debug/)
- [ ] Sign up, sign in, Google sign-in and "Forgot password" (packages were updated)
- [ ] Links: delete a group, then tap **Undo**

## 5. Get the code at home

Only needed if you want to work on the code. Commit or stash your own changes first. Run `npm ci`
again, because the packages changed.

```powershell
git switch main
```

```powershell
git pull
```

```powershell
npm.cmd ci
```

## 6. Run it on your PC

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

## 7. Optional: the last bank logos

25 of the 36 banks have a logo. The others show their short name in a small box: Bangladesh Krishi,
BASIC, IFIC, Mercantile, National, NRBC, Pubali, Rupali, Sammilito, Shahjalal and Uttara. Their
websites block automatic visits or have a problem with their security certificate, so these have to
be saved by hand:

1. Save the logo from the bank's own website or its Wikipedia page (SVG or PNG).
2. Put the file in `public/bank-logos/`, for example `pubali.svg`.
3. In `src/lib/payment-methods.ts`, find the bank and add the file name:
   `{ name: "Pubali Bank", short: "PUBALI", logo: "pubali.svg" }`.

The logos belong to the banks. They are only there to show which bank an account is with.

## Good to know

- **Language:** everything is in English and Bangla, except the home page and the Admin page. Those
  are in English. People see the language of their phone first, and the switch remembers their choice.
  The emails use the same language. The printed business card (PDF) stays in English.
- **More than one card:** up to 5 for each account, with Pro. When Pro ends, the extra cards are hidden
  but not deleted, and they come back with Pro. The Admin page shows one row for each person.
- **Supabase CLI:** not needed. Don't run `supabase db push` on the live database: it was set up by
  pasting SQL, so the CLI doesn't know what already ran and could run old files again.
- On the card, only text from MyTapCard is translated. What people type themselves stays as it is.
- **Don't run** the old file `20261129000000_international_payments.sql` again: it makes payment
  receipts public. If you ever do, run `20261231010000_private_payment_receipts.sql` after it.
- **Old printed codes and NFC tags** with `mytapcard.online` need replacing before January 21, 2027.
  The notice about it on the dashboard disappears by itself after that day.
- Link scheduling, email signatures and the QR/NFC report are Pro features.
- If someone's Pro ends, links they already scheduled keep their schedule. They can remove it.
- Your own visits to your card count as views. The in-app preview does not.
- Scheduled and hidden links are left out by the app, not by the database. Don't use them for
  secrets.
- Profile photos are WebP files. Older Outlook versions for Windows don't show those in a
  signature.
