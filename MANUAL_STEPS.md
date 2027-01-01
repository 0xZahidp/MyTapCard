# Manual steps

Nothing here is urgent. The site is live, all SQL has run and `CRON_SECRET` works (January 1, 2027).
What is left takes about ten minutes:

- [ ] Send the first reminder emails and look at the result (step 1)
- [ ] Check who has Pro (step 2)
- [ ] Look through the site (step 3)

## 1. Send the first emails

1. Check that `mytapcard.space` is a **verified** domain in Resend or Brevo. Otherwise they refuse to
   send.
2. Open your project on [vercel.com](https://vercel.com/dashboard) → **Settings** → **Cron Jobs**.
3. Press **Run** next to `/api/cron/pro-reminders`. **This sends real emails** to everyone whose Pro or
   trial ends within three days.
4. Open **Logs** and find the line that starts with `[pro-reminders]`. A good run looks like
   `[pro-reminders] {"sent":2,"skipped":0,"failed":0,"left":0}`.

| In the log        | What it means                                                                                                                                                      |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `skipped` above 0 | Those people never confirmed their email address                                                                                                                   |
| `failed` above 0  | The email service refused. Look for `RESEND_API_KEY` or `BREVO_API_KEY` in **Settings** → **Environment Variables**, and check the domain. Redeploy after a change |

If you skip this, the jobs still run by themselves: reminders every day around 10 in the morning in
Dhaka, the weekly summary on Sunday, Monday and Tuesday around 9.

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

## 2. Check who has Pro

Until January 1, 2027 a signed-in user could give themselves Pro. That is closed now. This lists
everyone who has Pro without an approved request or a completed payment. Paste it in Supabase →
**SQL Editor**. It only reads:

```sql
SELECT p.username, p.display_name, p.is_pro, p.pro_until, p.created_at
FROM public.profiles p
WHERE p.owner_id = p.id
  AND (p.is_pro OR p.pro_until > now() + interval '45 days')
  AND NOT EXISTS (SELECT 1 FROM public.pro_requests r WHERE r.user_id = p.id AND r.status = 'approved')
  AND NOT EXISTS (SELECT 1 FROM public.payments m WHERE m.user_id = p.id AND m.status = 'completed')
ORDER BY p.pro_until DESC NULLS FIRST;
```

People you gave Pro yourself on the Admin page are in this list too. If you don't recognise someone,
take Pro away on the same page.

## 3. Check the site

- [ ] Tap **বাংলা** in the menu and go through the pages once: you know better than I do what sounds
      natural. The words are in `src/lib/home-bn.ts` (home page), `src/lib/dashboard-bn.ts`
      (signed-in pages), `src/lib/text.ts` (card and sign-in) and `src/lib/email.server.ts` (emails)
- [ ] Sign up with a second email address and follow the guide: name and link, photo, WhatsApp number,
      share. Then open the card on your phone and tap WhatsApp
- [ ] On an Android phone with NFC, in Chrome: open **Share**, scroll down, tap **Write to a tag** and hold
      an empty tag against the phone. Then tap the tag: your card should open. This was only tested with
      a pretend tag
- [ ] On your phone: **Settings** → **Install the app**. Open it from the home screen. On Android, hold
      the icon and choose **Show my QR code**
- [ ] With Pro: tap your photo or name at the top, choose **New card**, give it a username and open it
- [ ] Send your card link to yourself on WhatsApp. The preview should show your photo, name and job
      title. WhatsApp and Facebook remember old previews for a while. For Facebook, press **Scrape
      Again** in the [Sharing Debugger](https://developers.facebook.com/tools/debug/)
- [ ] Sign up, sign in, Google sign-in and "Forgot password" (packages were updated)
- [ ] Links: delete a group, then tap **Undo**
- [ ] With a test account only: **Settings** → **Your data**, download the file, then delete the account

## 4. Get the code at home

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

## 5. Run it on your PC

Git ignores `.env.local`, so each PC needs its own in the project folder. Get the values from
Supabase → **Project Settings** → **API Keys** and **Data API**.

| Name                                                           | Value                              |
| -------------------------------------------------------------- | ---------------------------------- |
| `VITE_SUPABASE_URL` and `SUPABASE_URL`                         | Your project URL                   |
| `VITE_SUPABASE_PUBLISHABLE_KEY` and `SUPABASE_PUBLISHABLE_KEY` | The publishable (anon) key         |
| `SUPABASE_SERVICE_ROLE_KEY`                                    | The secret (service role) key      |
| `VITE_PUBLIC_BASE_URL` and `AUTH_URL`                          | `http://localhost:8080` on your PC |

Never share the secret key or put it in a name that starts with `VITE_`.

```powershell
npm.cmd run dev
```

Open <http://localhost:8080>. Stop the dev server (Ctrl+C) before you run `npm.cmd run build`:
on Windows the build can crash a dev server that is still running.

To sign in with Google or use email links on your PC, `http://localhost:8080/**` must be listed in
Supabase → **Authentication** → **URL Configuration** → **Redirect URLs**.

## 6. Optional: the last bank logos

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

- **Language:** everything is in English and Bangla, except the Admin page. That one is in English. People see the language of their phone first, and the switch remembers their choice.
  The emails use the same language. The printed business card (PDF) stays in English.
- **More than one card:** up to 5 for each account, with Pro. When Pro ends, the extra cards are hidden
  but not deleted, and they come back with Pro. The Admin page shows one row for each person.
- **Deleting an account** (Settings → Your data) removes it for good: cards, links, photos, visits, Pro
  requests and also the payment records. Save what you need for your bookkeeping somewhere else. Admin
  accounts can't be deleted there.
- **Automatic checks:** GitHub checks types, code style, the build and package security after every push
  and every Monday. See the **Actions** tab of the repository. They don't stop Vercel from deploying.
- **Supabase CLI:** don't run `supabase db push` on the live database. Its list of files that ran stops
  at December 2, 2026 and doesn't match this project, so it could run old files again. Run single files.
- **Made outside this project:** the live database has `card_leads`, `card_campaigns`, `extra_cards` and
  `card_names`, from a file called `pro_workspace` that isn't in this repository. Keep `card_names`: it
  reserves usernames. The app doesn't use the other three, and they were empty on January 1, 2027.
- **`CRON_SECRET`:** if you ever change it, redeploy. The "turn off" links in weekly emails that were
  already sent stop working then, but the switch in Settings still works.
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
