# Ramadan Season (working name)

Ramadan shouldn't end at Eid. This app helps you **prepare in Rajab and Shaʿban, give Ramadan your best, and keep what you built** — so next Ramadan starts higher than this one.

Built for the BuildGood Ramadan Global Buildathon (7–13 December 2026), Productivity track.

## What it does

- **A season, not a month.** Rajab → Shaʿban → Ramadan → Shawwal, with a countdown and the Hijri date.
- **Your life areas.** Ibadah (worship), health, family, work, money, community — rename, reorder, add or delete any of them.
- **Habits that grow.** Quran might be 2 pages a day in Rajab, 5 in Shaʿban, a juz in Ramadan, then 4 you can keep. Daily, on certain days (like Mondays and Thursdays), or a number of times a week. Every habit has a *small version* for hard days and an optional niyyah. Leave a stage empty to rest a habit then (taraweeh only in Ramadan).
- **Cut back gradually.** Social media, caffeine, phone in bed — a smaller limit each stage.
- **Start, pause, stop.** Keep a habit ready for later, start it on 1 Ramadan, pause or stop it — its history is never lost.
- **Dashboard.** Today, Week, Hijri month and Season views. Morning: today's focus and last night's note to yourself. Night: what worked, what got in the way, one thing to do differently tomorrow.
- **Prepare.** A get-ready checklist (suggestions you can edit), make-up fasts paced to finish before Ramadan, people to make peace with, a dua list, your intention and a plan for your Ramadan day.
- **Measure.** Numbers that matter to you, like Quran memorized or charity given, with charts.
- **Recaps that write themselves.** Week, month, each ten nights of Ramadan, the season, and year over year: did you prepare, did you give Ramadan your best, and did you keep it?
- **Sample journey.** Made-up data for two seasons, so anyone can see the whole idea in a minute.

## Private by design

No account and no server. Everything is stored in the browser on your own device. You can save a backup file from Settings.

## Run it locally

```bash
node serve.mjs
```

Then open http://localhost:5173. Add `?date=2027-02-20` to the address to see the app as it would look on another day.

## Tools used

Plain HTML, CSS and JavaScript, no frameworks. Hijri dates come from the browser's built-in Umm al-Qura calendar. Built with Claude Code.

## Publishing an update

Always publish with:

```sh
sh scripts/deploy.sh "What changed"
```

GitHub Pages lets browsers keep files for up to 10 minutes. The script stamps one new version on every JS and CSS link, so returning visitors download a matching set instead of mixing an old file with a new one (which would leave a blank page). It also checks the code, pushes, waits for GitHub Pages, and confirms the live site shows the new version.

Two habits that keep updates safe:
- Keep changes backward compatible across one update: add new exports and fields rather than renaming or removing them in the same release.
- If the app ever fails to start, it shows a "Reload" button that fetches a fresh copy of the page.

