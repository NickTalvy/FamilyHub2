# Family Hub v2 — setup guide

This guide is written for someone who knows a little HTML and CSS, not for a professional developer. Take it one step at a time.

**Do not merge this work into `main` until you are ready.** The family iPad is still using Family Hub v1 at [https://nicktalvy.github.io/FamilyHub2/](https://nicktalvy.github.io/FamilyHub2/). v1 lives on the `main` branch. v2 lives on this pull request branch until you approve it.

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
- **Calendar** in Phase 1 is the same Google Calendar embed as v1. A custom calendar comes in Phase 2.
- **Garden** is left out of the menu until Phase 3.

---

## If something looks wrong

| What you see | What to try |
| --- | --- |
| Yellow **Demo mode** badge | `js/config.js` still has empty quotes. Paste the URL and publishable key. |
| Sign-in fails | Confirm the parent user in Supabase Authentication, and that the email matches what you ran in the SQL editor. |
| “This login is not linked to the family yet” | Re-run the seed SQL after the parent users exist, with the real parent emails edited in the SQL editor. |
| Star balance Save fails | Run `004_star_adjust.sql` once in the SQL editor. |
| Approvals fail on the iPad | Set the parent PIN in Settings. |
| iPad still shows the old dark v1 | Pages is still serving `main` with v1, which is expected until you merge. |
| Phone change does not appear on the iPad | Confirm both devices are signed in, and that `002_rls.sql` ran (that turns on live updates). |

---

## What Nick still needs to do

1. Review this pull request. Do not merge until you are happy.
2. In the SQL editor, run `004_star_adjust.sql` once.
3. In Authentication → URL configuration, add `http://localhost:8000` for the computer test, and keep the GitHub Pages URL for later.
4. Open `http://localhost:8000` on a computer, sign in as Nick or Sarah, set the parent PIN, and set each kid’s star balance from v1.
5. Upload a family photo and enter this month’s Rideout menu.
6. When you approve, merge to `main` so GitHub Pages updates the iPad.
7. Re-install the Home Screen app on the iPad, iPhone, and Android if the old icon is still v1.
