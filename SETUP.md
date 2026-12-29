# Family Hub v2 — setup guide

This guide is written for someone who knows a little HTML and CSS, not for a professional developer. Take it one step at a time.

**Phase 1 is already live on `main`.** Phase 2 (the custom calendar) lives on this pull request until you approve it. Do not merge Phase 2 until you have run the new SQL and deployed the calendar function.

---

## What you are setting up

Family Hub v2 is a website. The iPad, iPhone, and Android phone all open the same site.

- The **look** of the site is the files in this GitHub project.
- The **family data** (chores, stars, tasks, menus, grocery list, photo) lives in a free **Supabase** project, not in the browser.
- Only people who sign in with a family email and password can see or change that data.

This branch already has the project URL and publishable key in `js/config.js`, so the site talks to the real family backend. If those two values are blank, the site runs in **Demo mode** with sample data and a yellow “Demo mode” badge.

---

## Part 1 — Create a free Supabase project

1. Open [https://supabase.com](https://supabase.com) and create a free account (GitHub login is fine).
2. Click **New project**.
3. Pick a name such as `family-hub`.
4. Create a database password and save it somewhere safe. You will not need it for day-to-day use.
5. Choose a region close to Florida if you can (East US is fine).
6. Wait until the project says it is ready. This can take a couple of minutes.

---

## Part 2 — Run the database setup (copy and paste)

In the Supabase project, open **SQL Editor** → **New query**.

You will run three files, in order. Each file is in this GitHub project under `supabase/migrations/`.

### 2a. Schema

1. Open `supabase/migrations/001_schema.sql`.
2. Copy **everything** in that file.
3. Paste it into the SQL editor.
4. Click **Run**. You should see Success.

### 2b. Security rules

1. Open `supabase/migrations/002_rls.sql`.
2. Copy everything, paste, **Run**.

These rules mean: if you are not signed in as a family member, you cannot read or write the family data.

### 2c. Create the parent logins (kid logins optional)

1. In Supabase, open **Authentication** → **Users**.
2. Click **Add user** → **Create new user**.
3. Create a login for **Nick** and a login for **Sarah**.
4. Kid logins for Charlotte and Collin are optional. The kitchen iPad is signed in as a parent, and the kids still show on Chores and the Star Bank without their own accounts.
5. For each login, enter an email and a password. Turn **Auto Confirm User** on so they can sign in right away.
6. Write the parent emails down. You will paste them into the SQL editor in the next step. Do not put real emails in the GitHub files.

### 2d. Seed the family, chores, and prizes

1. Open `supabase/migrations/003_seed.sql`.
2. Copy the whole file into the SQL editor.
3. **In the SQL editor only**, replace `nick@example.com` and `sarah@example.com` with the real parent emails. Keep the quote marks.
4. If a kid has no login, leave `charlotte@example.com` and `collin@example.com` as they are.
5. Click **Run**.
6. Do not save those real emails back into the GitHub file.

If you created the parent users *after* running this file, run the same edited SQL again. The last part links each parent row to the matching login. Kid rows with no matching login stay unlinked, which is fine.

### 2e. Star adjustments (needed on the live project)

If `001_schema.sql` already ran before star adjustments existed, also run `supabase/migrations/004_star_adjust.sql` once. That lets a parent set a kid’s starting star total in Settings and records it in history.

---

## Part 3 — Paste the Supabase URL and publishable key

This branch already has the live values. If you ever need to paste them again:

1. In Supabase, open **Project Settings** (gear) → **API**.
2. Copy the **Project URL**.
3. Copy the **publishable** key. Older dashboards called this the **anon** **public** key. A publishable key starts with `sb_publishable_`.
4. In this GitHub project, open `js/config.js`.
5. Paste the URL and key between the quotes.
6. Save the file and commit it to the v2 branch.

**Never paste the `service_role` or secret key** into this project, into GitHub, or into a text message. That key can bypass security. The website only needs the publishable key.

Also in Supabase: **Authentication** → **URL configuration**.

- Set **Site URL** to `https://nicktalvy.github.io/FamilyHub2/`
- Add that same address under **Redirect URLs**
- While testing on a computer before merge, also add `http://localhost:8000`

---

## Part 4 — Set the parent PIN

The PIN is a 4-digit code used on the kitchen iPad so a child cannot approve their own chores.

1. Open Family Hub and sign in as Nick or Sarah.
2. Open **Settings**.
3. Under **Parent PIN**, type 4 digits and tap **Save PIN**.
4. On the iPad, leave **Family iPad mode** turned **On**. Approvals will ask for the PIN.
5. On a parent’s phone, you can turn Family iPad mode **Off**. Then approving while signed in as a parent does not ask for the PIN.

The PIN is stored hashed in Supabase. The website never shows the saved PIN.

Until a PIN is saved, iPad approvals will fail. Set the PIN on first sign-in.

---

## Part 5 — Put the site on GitHub Pages

v1 must keep running on `main` until you approve v2.

### Preview the pull request without touching the iPad

GitHub Pages can serve only one branch. Leave Pages on `main` so the kitchen iPad keeps v1.

There is no good hosted preview for this pull request. GitHub Pages can serve only `main`, and the usual “open this GitHub file as a website” links either block the branch or show the page as plain text.

The simplest way that leaves v1 on the iPad:

1. On a computer, open the pull request on GitHub and download the branch ZIP, or clone the repo and switch to `cursor/family-hub-v2-phase1-9366`.
2. In that folder, start a tiny local server. On a Mac: open Terminal in the folder and run `python3 -m http.server 8000`.
3. In the computer browser, open `http://localhost:8000`.
4. In Supabase → Authentication → URL configuration, add `http://localhost:8000` to Redirect URLs.
5. Sign in as Nick or Sarah.

Do not do this test on the kitchen iPad Home Screen app, and do not change the GitHub Pages source until you are ready to merge.

### When you are ready to switch the iPad to v2

1. Merge the pull request into `main` (only after you approve it).
2. On GitHub, open the FamilyHub2 repository → **Settings** → **Pages**.
3. Set **Source** to **Deploy from a branch**.
4. Set **Branch** to `main` and folder to `/ (root)`.
5. Save. After a minute, [https://nicktalvy.github.io/FamilyHub2/](https://nicktalvy.github.io/FamilyHub2/) will serve v2.

If you ever need to test v2 on Pages *before* merging, you could point Pages at the v2 branch — but that would take v1 off the iPad. Prefer keeping Pages on `main` until you merge.

This project is plain HTML, CSS, and JavaScript. There is no build step. GitHub Pages can serve the files as they are.

---

## Part 6 — Install it on the iPad, iPhone, and Android

Open the GitHub Pages address in the browser first and sign in.

### iPad (kitchen display, iPadOS 17 Safari)

1. Open the site in **Safari** (not Chrome).
2. Tap the **Share** button.
3. Tap **Add to Home Screen**.
4. Name it Family Hub and tap **Add**.
5. Open it from the Home Screen icon. It should fill the screen with no Safari bars.
6. Turn the iPad to landscape.
7. Sign in as a parent, set the PIN, and leave Family iPad mode On.

### iPhone (Nick)

1. Open the site in **Safari**.
2. Tap **Share** → **Add to Home Screen**.
3. Open it from the icon and sign in.

### Android (Sarah)

1. Open the site in **Chrome**.
2. Tap the menu (three dots) → **Install app** or **Add to Home screen**.
3. Open it from the icon and sign in.

After install, a change made on a phone should show up on the iPad within a few seconds.

---

## Everyday notes

- **Chores reset each morning** by date. Yesterday’s checks do not carry over.
- A kid taps a chore → it waits for a parent. Stars are added only after approval.
- Prize redeem also waits for a parent.
- **History** on the Chores tab shows the date, chore or prize, who approved, and the status.
- **Star carryover from v1:** Settings → Star balances. Type each kid’s current total and tap Save. History records a parent adjustment.
- **School menu:** Meals → **Add menu**. Paste one school day per line:

  `2027-01-04 | Pancakes | Sausage, fruit cup | Chicken tenders | Mash, green beans`

- **Family photo:** Settings → choose a picture. It is stored in Supabase, not in the browser.
- **Night mode** and the **screensaver** are the moon and picture buttons at the bottom of the left bar (or the bottom bar on a phone). The screensaver also starts after a few idle minutes. Tap to wake.
- **Calendar** is the family’s own week and month view. It reads Google Calendar and cannot change it.
- **Garden** is left out of the menu until Phase 3.

---

## Phase 2 — custom family calendar

Phase 2 replaces the old Google Calendar box with a week and month view in Family Hub’s own style. The hub can read calendars. It cannot add or edit events.

The secret iCal addresses stay in Supabase. Kids never see them. A small Edge Function fetches the calendars, because a browser is not allowed to download those Google links directly.

### P2a. Run the new SQL

1. Open the Family Hub project in Supabase.
2. Open **SQL Editor** → **New query**.
3. If you have not already, run `supabase/migrations/005_calendar_feeds.sql`.
4. Then run `supabase/migrations/006_calendar_cache.sql`. This stores parsed calendar results for a few minutes so the free plan does not re-read years of history on every refresh.

### P2b. Deploy the calendar function (no CLI)

1. In Supabase, open **Edge Functions**.
2. Click **Deploy a new function** and choose the editor / “via editor” option.
3. Name the function exactly: `family-calendar`
4. Delete the sample code.
5. Open `supabase/functions/family-calendar/index.ts`, copy **all** of it, and paste it into the editor. If the function already exists, open it, replace the old code, and deploy again.
6. Deploy.
7. Leave JWT verification **on**. The hub only calls this function after a family member is signed in.

Supabase automatically gives the function the service role key. You do not paste that key anywhere.

### P2c. Find a Google secret iCal address

Do this on a computer, not the iPad.

1. Open [https://calendar.google.com](https://calendar.google.com) and sign in.
2. On the left, hover the calendar name (Nick, Sarah, or Family).
3. Click the three dots → **Settings and sharing**.
4. Scroll to **Integrate calendar**.
5. Copy **Secret address in iCal format**. It looks like a long `https://calendar.google.com/calendar/ical/.../basic.ics` link.
6. Treat that link like a password. Anyone who has it can read that calendar.

Repeat for Nick’s calendar, Sarah’s calendar, and the shared Family calendar.

### P2d. Paste the addresses into Family Hub

1. Open Family Hub and sign in as Nick or Sarah.
2. Open **Settings**.
3. Under **Google calendars**, set the label, pick Nick / Sarah / Family (or another person), and paste the secret address.
4. Tap **Save calendars**.
5. Open the **Calendar** tab. You should see the week view. Use **Month** to switch.

If one feed fails, the Calendar tab shows a short message and still draws the other calendars.

The hub refreshes calendars about every 12 minutes, and again when you come back to the app.

---

## Hub events that write to Google Calendar

Hub events are added on the Calendar tab. They are saved in Family Hub first, then written into the shared Google **Family** calendar. If Google is down, the hub event stays and shows **not synced**.

Nick never pastes the Google client secret into chat or into this GitHub project. Those values go only into Supabase secrets.

### G1. Google Cloud Console

Do this on a computer.

1. Open [https://console.cloud.google.com](https://console.cloud.google.com) and sign in as Nick.
2. Create a project, for example `Family Hub`.
3. Open **APIs & Services → Library**, search **Google Calendar API**, and click **Enable**.
4. Open **APIs & Services → OAuth consent screen**.
5. Choose **External**, then fill in the app name `Family Hub` and Nick’s email.
6. Add scopes:
   - `https://www.googleapis.com/auth/calendar.events`
   - `https://www.googleapis.com/auth/calendar.calendarlist.readonly`
7. Add Nick and Sarah as test users if the screen asks.
8. **Publish the app to In production.** If it stays in Testing, Google expires the refresh token after 7 days.
9. Google may show an **unverified app** warning because this is a private family app. Click **Advanced**, then **Go to Family Hub (unsafe)**. That warning is expected until Google verifies the app. Only Nick and Sarah should connect.
10. Open **APIs & Services → Credentials → Create credentials → OAuth client ID**.
11. Application type: **Web application**.
12. Authorized redirect URI, exactly:

    `https://skdfjagdvmjzyoftxhtm.supabase.co/functions/v1/family-events-oauth`

13. Create the client. Copy the **Client ID** and **Client secret**. Do not put them in GitHub or in chat.

### G2. Supabase secrets

1. In Supabase, open **Edge Functions → Secrets**.
2. Add `GOOGLE_CLIENT_ID` with the Client ID.
3. Add `GOOGLE_CLIENT_SECRET` with the Client secret.
4. Do not name them anything else. The functions look for those two names.

### G3. SQL

1. Open **SQL Editor**.
2. Run `supabase/migrations/007_hub_events.sql`.

### G4. Two Edge Functions

**family-events-sync** (JWT verification ON)

1. Deploy a new function named exactly `family-events-sync`.
2. Paste all of `supabase/functions/family-events-sync/index.ts`.
3. Leave **Verify JWT** on.
4. Deploy.

**family-events-oauth** (JWT verification OFF)

1. Deploy a new function named exactly `family-events-oauth`.
2. Paste all of `supabase/functions/family-events-oauth/index.ts`.
3. Turn **Verify JWT** off for this function only. Google’s redirect cannot send the Family Hub login.
4. Deploy.

### G5. Connect Google in Settings

1. Merge this pull request, then refresh Family Hub.
2. Sign in as Nick or Sarah.
3. Open **Settings → Write hub events to Google**.
4. Click **Connect Google**.
5. Choose the Google account that owns the Family calendar.
6. If you see the unverified-app warning, click **Advanced**, then continue.
7. After Google returns, Settings should say Connected.
8. Click **Choose calendar** and pick the calendar named **Family**.
9. Open **Calendar → Add**, save an event, and confirm it appears in Google Calendar.

If a save says **not synced**, use **Retry unsynced** in Settings.

### G6. Live hub-event fixes

After the hub-event refresh fix is merged:

1. Open **SQL Editor** and run `supabase/migrations/008_realtime_hub_events.sql`.
2. Open **Edge Functions → family-events-sync**.
3. Replace the code with the latest `supabase/functions/family-events-sync/index.ts`.
4. Leave **Verify JWT** on.
5. Deploy.
6. Refresh Family Hub on the iPad and phones.

If a leftover duplicate is still on the calendar, a parent can open **Calendar**, tap the Google copy, and choose **Delete from Google**. Hub events are also listed under the calendar so a duplicate hub event can be opened and deleted.

---

## Countdowns and live hub events

If you have not already, run `008_realtime_hub_events.sql` and redeploy `family-events-sync` as described above.

Then add multiple countdowns:

1. Open **SQL Editor**.
2. Run `supabase/migrations/009_countdowns.sql`.
3. Refresh Family Hub.
4. Open **Settings → Countdowns**. A parent can add, edit, or delete a countdown, pick an emoji, or paste one.
5. Today shows the next few upcoming countdowns, soonest first. Past ones hide themselves.

The SQL copies the countdown already saved on the household. If a household has none, it adds **New Year's 2027** on January 1, 2027 at midnight Eastern, with 🎆.

---

## Hub delete must also remove the Google event

1. Open **SQL Editor**.
2. Run `supabase/migrations/010_pending_delete.sql`.
3. Open **Edge Functions → family-events-sync**.
4. Replace the code with the latest `supabase/functions/family-events-sync/index.ts` from `main` after this pull request is merged. Until then, paste the file from this pull request.
5. Leave **Verify JWT** on.
6. Deploy.
7. Refresh Family Hub on the iPad and phones.
8. Delete a test hub event and confirm it also disappears from the Google Family calendar.

If Google is briefly unavailable, the hub keeps the event marked for deletion and retries the Google delete on the next sync.

---

## Hub events missing after the delete update

There is no new table change for this fix. `pending_delete` is a `sync_status` value, not a separate column.

1. Optional check, in **SQL Editor**:

```sql
select id, title, assignee, google_event_id, google_calendar_id, sync_status, sync_error, starts_at, start_date, created_at
from public.hub_events
order by created_at desc
limit 20;
```

2. Open **Edge Functions → family-events-sync**.
3. Paste `supabase/functions/family-events-sync/index.ts` from this pull request.
4. Leave **Verify JWT** on and deploy.
5. Merge this pull request so GitHub Pages serves the updated hub.
6. Hard-refresh Family Hub. A hub event should show on Calendar and Today. If Google sync fails, the event stays on the hub with **not synced**.

---

## If something looks wrong

| What you see | What to try |
| --- | --- |
| Yellow **Demo mode** badge | `js/config.js` still has empty quotes. Paste the URL and publishable key. |
| Sign-in fails | Confirm the parent user in Supabase Authentication, and that the email matches what you ran in the SQL editor. |
| “This login is not linked to the family yet” | Re-run the seed SQL after the parent users exist, with the real parent emails edited in the SQL editor. |
| Star balance Save fails | Run `004_star_adjust.sql` once in the SQL editor. |
| Approvals fail on the iPad | Set the parent PIN in Settings. |
| Calendar is empty after Phase 2 | Run `005_calendar_feeds.sql`, deploy `family-calendar`, then paste the secret iCal addresses in Settings. |
| Calendar says it could not refresh | Redeploy the latest `family-calendar` code, run `006_calendar_cache.sql`, and check the pasted link is the secret iCal address. |
| Phone change does not appear on the iPad | Confirm both devices are signed in, and that `002_rls.sql` ran (that turns on live updates). |
| A new hub event does not appear until refresh | Run `008_realtime_hub_events.sql` and redeploy `family-events-sync`. |
| Today still shows only one countdown | Run `009_countdowns.sql`, then refresh. |
| Hub delete leaves the event on Google Calendar | Run `010_pending_delete.sql` and redeploy `family-events-sync`. |
| Calendar shows Google events but no hub events | Hard-refresh. If a red message says hub events could not load, check the SQL above. Redeploy `family-events-sync` and merge the hub-events display fix. |

---

## What Nick still needs to do

1. Review this pull request. Do not merge until you are happy.
2. Follow the Google Calendar write section above: Cloud Console, secrets, `007_hub_events.sql`, and both Edge Functions.
3. After merge, connect Google in Settings and add a test event from the Calendar tab.
4. Refresh the iPad and phones.
