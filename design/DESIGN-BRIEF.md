# Design brief: Ramadan Season (working name)

## The product in one line
Ramadan shouldn't end at Eid. A private app that helps Muslims **prepare in Rajab and Shaʿban, give Ramadan their best, and keep what they built**, so next Ramadan starts higher than this one.

## Who it's for
Everyday Muslims who do well in Ramadan and lose it by Eid. Also beginners and returning Muslims (gentler starting levels), and busy people (a "small version" of every habit for hard days). Used daily on a phone, usually twice: a few seconds in the morning, a minute or two at night.

## The feeling we want
- Calm, warm, sincere. A quiet companion, not a game. **No streaks, badges, leaderboards or guilt.** Missing a day is normal; small days count.
- Private: worship is between a person and Allah. Nothing is shared.
- Ramadan night: deep night blue and warm gold, on a soft paper-like background. Respectful, not kitsch (avoid lanterns-and-mosques clip art).
- Readable for long use: generous spacing, large tap targets, works one-handed.

## Platform and constraints
- Mobile-first web app (installable to the home screen). Phone width 375px is the main target; must also look fine on desktop.
- Built with plain HTML, CSS and JavaScript. Designs should translate to CSS easily: system fonts or one web font, simple shapes, no heavy illustration.
- Light mode now. Dark mode would be a nice extra for Ramadan nights (suhoor, taraweeh), not required.
- Hijri month names use these spellings: Rajab, Shaʿban, Ramadan, Shawwal.
- Deadline: the app is submitted on Sunday 13 December. Design needs to be decided by Friday so it can be built and the demo recorded.

## The core idea the design must make obvious
1. **A season, not a month:** Rajab → Shaʿban → Ramadan → Shawwal. The person should always see where they are in the season and how many days until Ramadan.
2. **Habits that grow:** each habit has a level for each stage, e.g. Quran: 2 pages (Rajab) → 5 pages (Shaʿban) → 1 juz (Ramadan) → 4 pages (Shawwal and after).
3. **Morning focus, night reflection:** open it and know what to do today; at night, check off and reflect. Last night's "one thing to do differently tomorrow" appears the next morning.
4. **Looking back:** recaps that write themselves, and this season next to last season.

## Navigation (bottom tab bar, 5 tabs)
Today · Prepare · Measure · Recaps · Settings

## Screens

### 1. Welcome and setup (first run, 6 short steps)
- Welcome: "Ramadan shouldn't end at Eid." Buttons: **Start preparing**, **See a sample journey**. Note: private, no account.
- Where are you starting from? 3 choices: new or coming back / want to stay consistent / ready for more.
- What do you want to build? Habit suggestions grouped by life area, as selectable cards showing "Rajab level → Ramadan level".
- Anything to cut back on? (social media, caffeine, phone in bed…), optional.
- Do you owe any fasts? A big − number + stepper.
- Your intention: one text box. Button: **Begin my season**.

### 2. Today (the dashboard, most important screen)
- **Season header:** Hijri date, season title, big line ("60 days until Ramadan" / "Ramadan · Day 26" / "Keep what you built"), a short line under it, and a 4-segment progress bar (Rajab, Shaʿban, Ramadan, Shawwal) showing the current stage.
- **Period switcher:** Today / Week / Month / Season, with ← → to move through time.
- **Note from last night** (quote style).
- **Today's focus:** one starred habit, its level for today, and "Hard day? 1 page still counts."
- **Make-up fasts card** (before Ramadan only): "6 left · 61 days until Ramadan · About one every 10 days." Button: I made up a fast this day. Turns urgent near Ramadan.
- **A card per life area:** the area's main measurement (e.g. "Quran memorized 34 pages ↑ 13 since Rajab"), its habits, and tasks due soon. Each habit: name, today's level, optional niyyah line, and three choices: **Full / Small / Not today** (for cut-back habits: Kept to it / Partly / Not today). Weekly habits show "1 of 3 this week".
- **Today's progress:** bar and percentage.
- **Night reflection:** What worked? What got in the way? One thing to do differently tomorrow.
- In Ramadan: a "My Ramadan day" card (suhoor, sleep, work, iftar, Quran time, nights).

### 3. Today → Week
Grid per area: habits as rows, 7 days as columns, tap a square to mark it (full / small / not today / clear). Days a habit isn't scheduled show a dot. Tasks due this week.

### 4. Today → Month (Hijri month) and Season
- Month: each habit with a % and a strip of small day cells.
- Season: day X of 119, the four stage dates, and a table "How each habit grew": habits × Rajab / Shaʿban / Ramadan / Shawwal, each cell a coloured % pill.

### 5. Prepare
Get-ready checklist (suggested tasks plus your own, each with an area and due date; overdue in red), make-up fasts tracker, intention, "Make peace" list (people to reconcile with), dua list, "My Ramadan day" plan.

### 6. Measure
Cards grouped by area: name, current value (big), change since start ("↑ 22 pages since Dec 21"), sparkline, record a new value (number + date), history, edit/pause/delete. Suggestions to add: Quran memorized, charity given, weight, sleep, screen time.

### 7. Recaps (written automatically)
Tabs: Week / Month / Ten nights / Season / Years, with ← →.
- Summary: Completed, Missed, Consistency %, one sentence ("You kept 89% of your habits in these ten days. Masha'Allah, protect it."), strongest and needs-care habit.
- Consistency per habit (bar with full and small parts), measurement changes, "What you learned" (what worked / what got in the way, from nightly reflections), Memories (+ add).
- **Years:** table of seasons × Prepared / Ramadan / Shawwal / Rest of year, and "Lessons you wrote after last Ramadan". This is the emotional heart of the product: *last year 81% in Ramadan → 19% the rest of the year; this year 78% prepared instead of 40%.*

### 8. Settings
Habits grouped by status (Active, Ready later, Paused, Stopped) with + Add habit; life areas (rename, reorder, add, delete); season title and a line to remember; moon sighting (one day earlier / Umm al-Qura / one day later); backup and restore; sample journey; erase.

### 9. Habit editor
Build / Cut back toggle, name, area, how often (every day / certain days with weekday buttons / times a week), four stage levels in a 2×2 grid, small version, niyyah, when to start (today / ready later / first day of Ramadan / after Eid / a date), status buttons (pause, stop, resume), save, delete.

## Current design (to improve, not to keep)
Screenshots in `design/screens/`. Current tokens:
- Background #f6f2ea, cards #ffffff with #e6dfd2 borders, text #1b2433, muted #6a7180
- Night #16233b, gold #d9a441, green #3e7c5a for done, light green #9cc8ad for small, red #b4533c for overdue
- Headings: a serif (Iowan Old Style / Palatino / Georgia); body: system sans-serif
- Rounded cards (16px), pill buttons

## What we'd like from the design
1. A visual direction: colours, type, spacing, card and button styles, as a few named tokens we can drop into CSS.
2. The **Today** screen designed first (top and area cards), then **Recaps → Years**, then the **Welcome**.
3. The Full / Small / Not today control, the season progress bar, and the week grid: these appear everywhere and need to feel great.
4. An app icon and a name, if one comes out of the design work.
