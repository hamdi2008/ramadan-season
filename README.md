# Hilal Season

Ramadan shouldn't end at Eid. Hilal Season helps you **prepare in Rajab and Shaʿban, give Ramadan your best, and keep what you built**, so next Ramadan starts higher than this one.

**Live:** https://hamdi2008.github.io/ramadan-season/

Built for the BuildGood Ramadan Global Buildathon (December 2026).

## Try it

No account is needed. On the welcome screen, tap **See a sample**:
- **One month in**: Bilal on 2 Shaʿban.
- **A full season**: Amina on 26 Ramadan, in her second season.

Nothing you tap in a sample is saved. Or tap **Set up my season** to make your own in about a minute.

## What it does

- **A season, not a month.** Rajab (plant), Shaʿban (grow), Ramadan (give), Shawwal (keep), with the Hijri date and a countdown. Tap a month on the season bar to see what you've planned for it.
- **Your life areas.** Ibadah, health, family, work, money, community: rename, reorder, add or delete any of them.
- **Habits that grow.** Quran might be 2 pages a day in Rajab, 5 in Shaʿban, a juz in Ramadan, then 4 you can keep. Each habit has a hard-day version and an optional niyyah. A habit can rest in some months, like taraweeh only in Ramadan.
- **Today.** Today's focus, progress, last night's note to yourself, the verse of the day, and what's coming up next month.
- **Taking a break.** Pause habits for a period, illness or travel without them counting as missed, with a link to the fiqh of that situation.
- **My season.** This week, this month, how each habit grew, recaps that write themselves, a get-ready checklist, make-up fasts, measurements and settings.
- **Fiqh of Ramadan.** 13 topics. Each has the verses and sahih hadith in English (Quran Foundation, Sunnah.com English), then passages from the classical books of fiqh and hadith commentary in Arabic, quoted exactly with book, author, volume and page (Qaf).
- **Give and serve.** A private log of gifts you've made, real causes from LaunchGood (including Zakat-verified ones), and volunteering hours.
- **Light and night mode**, on phone and laptop, installable on the home screen.

## Private by design

Your season is stored in the browser on your own device. Signing in (email and a 6-digit code) is optional and only keeps your season in step across devices. Verses, causes and fiqh are fetched through our own small server function, so those services never see who you are. See the privacy page in the app.

## How it's built

- Plain HTML, CSS and JavaScript, with no framework and no build step.
- Hijri dates come from the browser's built-in Umm al-Qura calendar.
- Optional sign-in and sync, plus one Edge Function (`supabase/functions/season-api`) that talks to:
  - **Quran Foundation API**: verses (Saheeh International) and hadith in English.
  - **LaunchGood API**: live causes.
  - **Qaf API**: classical Arabic books of fiqh and hadith.
- Keys live only in Supabase secrets, never in this repo.

## Credits

- **Claude Code** wrote and tested the app with me, from the first habit screen to the API integrations.
- **Claude Design** created the Hilal Season brand, the four-seed mark and the full redesign (colours, type, every screen, light and night).

## Run it locally

```bash
node serve.mjs
```

Then open http://localhost:5173. Add `?date=2027-02-20` to the address to see the app as it would look on another day.

## Publishing an update

```sh
sh scripts/deploy.sh "What changed"
```

The script stamps one new version on every JS and CSS link, so returning visitors download a matching set. It also checks the code, pushes, waits for GitHub Pages, and confirms the live site shows the new version.
