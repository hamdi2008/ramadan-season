# Handoff: Istiqāma (working name "Ramadan Season")

## Overview
A private, installable mobile-first web app that helps Muslims prepare in Rajab and Shaʿban, give Ramadan their best, and keep their habits after Eid. No account, no sharing, no streaks or badges. Data lives on the device (backup/restore by file).

Navigation: bottom tab bar with 5 tabs: **Today · Prepare · Measure · Recaps · Settings**. A first-run setup flow (6 steps) comes before.

## About the design files
The HTML files here are **design references**: prototypes that show the intended look and behaviour. They are not production code to copy. Rebuild the screens in the app's stack (plain HTML, CSS and JavaScript per the brief) using the patterns below. `istiqama.css` *is* written to be used directly. It holds the tokens and core component styles.

- `Ramadan Season (design reference).html`: open in any browser, offline. A pannable canvas of every screen, labelled 1a–3d.
- `source/Ramadan Season.dc.html`: editable source of the same canvas (needs `support.js` next to it).
- `istiqama.css`: tokens (light + night) and component classes. Use this.
- `COMPONENTS.md`: markup snippets for the three shared controls.

## Fidelity
**High fidelity.** Final colours, type, spacing, copy and interaction states. Match it closely. Phone width 375px is the main target. On wider screens, centre the content column at `max-width: 480px`.

## Design tokens
Colours (light):
| token | hex | use |
|---|---|---|
| --paper | #f6f2ea | app background |
| --surface | #fffdf9 | cards, inputs, control tracks |
| --line | #e4ddcf | hairlines, borders, empty tracks |
| --quiet | #ebe5d9 | segmented-switch track; "Not today" selected |
| --ink | #16233b | text, rules, Full state, primary buttons |
| --muted | #5f6675 | secondary text |
| --faint | #c9c2b4 | disabled arrows, drag handles, last-year bars use #d6cfc1 |
| --small | #dfe3ea | "Small" selected |
| --small-mark | #8b93a3 | small portion in bars/strips |
| --gold | #d9a441 | **"now" only**: current stage, today, focus, active tab, Ramadan level |
| --gold-soft | #f4e7cc | urgent fasts card, sample banner |
| --overdue | #a5482f | overdue tasks, destructive actions |

Night theme (`[data-theme="night"]`): paper #0f1a2e, surface #172540, line #26344f, ink #ece6d9, muted #9aa3b5, small #33425f. Gold is unchanged. The Full state inverts to a light fill with dark text.

Type:
- Serif: Newsreader (Google Fonts, 400/500/400 italic), fallback Iowan Old Style, Palatino, Georgia.
- Sans: system UI stack.
- Display 40/1.05 serif, letter-spacing −.01em (screen titles, season line). Setup titles 32/1.1. Welcome 46/1.05.
- H2 24 serif (area/section headings). Focus habit 30 serif.
- Quote 21/1.35 serif italic (last night's note). Lessons/what-you-learned 18–19 italic.
- Big numbers: serif 32–44 (stats), 96 (fasts stepper).
- Habit name 16/600 sans. Body 15. Secondary 13–14 muted. Label 11/600 uppercase, letter-spacing .08em, muted.

Spacing: 4 / 8 / 12 / 20 / 28 / 36. Screen side padding 20. Section gap 28–36.
Radius: card 16, control 12, inner segment 9, chip 22 (pill), phone-sized cells 8–9.
Shadows: only on selected segments: `0 1px 2px rgba(22,35,59,.12)`. Cards are flat with a 1px border.
Tap targets: ≥ 44px everywhere. Primary button 52px.

## Visual rules
1. **No boxes around life areas.** A section starts with a 1px ink rule, then a serif heading, then hairline-separated rows. Cards are kept for: Today's focus (solid ink card), make-up fasts, measurements, My Ramadan day grid.
2. Done = ink. Full is solid, Small is half (grid) or tint (control). No green.
3. Gold appears only where something is "now". Never decorative.
4. Red only for overdue and Erase/Delete.
5. No icons are needed. The tab bar is text with a 2px gold line above the active tab.

## Shared components (see COMPONENTS.md for markup)
**Full / Small / Not today (`.mark`)**: track 1px --line border, radius 12, padding 3, gap 3, --surface. Three equal buttons, 40px tall, radius 9, 14px/500. Selected: Full = ink bg + paper text; Small = --small bg + ink; Not today = --quiet bg + muted text; all 600 weight. Tapping the selected option clears it. Cut-back habits: "Kept to it / Partly / Not today".

**Season bar (`.season`)**: 4 segments, flex 30/29/30/30 (real month lengths), gap 4, track 6px radius 3. Past stages are solid ink. The current stage is gold up to (day ÷ length), the rest --line. Future stages are --line. Labels 12px below, gap 8: current stage label ink 600, others muted.

**Week grid**: 7 equal columns, gap 6. Day header: letter 11 muted + date 14; today 700 with a 2px gold underline. Cells are square (aspect-ratio 1), radius 9:
- open: --surface, 1px --line
- full: ink fill
- small: 1px ink border, bottom half ink (`linear-gradient(to top, ink 50%, surface 50%)`)
- not today: --surface + "–" muted
- not scheduled: no box, "·" muted, not tappable
- future: 35% opacity, not tappable
Tap cycles open → full → small → not → open.

**Segmented switch (`.seg`)**: --quiet track, radius 12, padding 3, gap 2. Buttons 38px. Selected = --surface + shadow + 600.

**Buttons**: primary = ink bg, paper text, 52px, radius 12, 16/600. Secondary = 1px ink border, transparent, 44px, 14/600. Text = no border. Gold primary only on the final setup step ("Begin my season"). Chips: 44px pill, --surface + --line; selected ink/paper.

## Screens
Labels match the canvas.

**1d Welcome**: full ink background. Top: app name 13 muted. Bottom-anchored: serif 46 "Ramadan shouldn’t end at Eid.", line 16 at 80% paper, season bar (on dark: past = paper, Ramadan = gold, Shawwal 30% paper), primary paper button "Start preparing", text button "See a sample journey", note 13 "Private. No account. Stays on this phone."

**2a Setup steps 2–6**: each step is a full screen. Top: 6-segment step bar (4px) + "Step N of 6". Serif 32 title, 14 muted subline. Primary "Continue" at the bottom, secondary text below (Back / Skip / "I don’t owe any").
- 2 Starting point: 3 radio rows (card rows, 1px border, ink when selected; 20px ring with 10px dot). Copy in the design.
- 3 Build: grouped by area (11px label), checkbox rows: name 15/600 + "Rajab → Ramadan level" 13 muted + 22px square check. The list scrolls and the button stays fixed.
- 4 Cut back: chips, multi-select. Optional.
- 5 Owe fasts: 64px round − / + buttons, serif 96 number.
- 6 Intention: ink background, serif italic 20 textarea, gold "Begin my season".

**1b Today** (most important), top to bottom:
1. Meta row 13 muted: Hijri date left, "Day N of 119" right.
2. Display line (stage-dependent): Rajab/Shaʿban "N days until Ramadan"; Ramadan "Ramadan · Day N"; Shawwal "Keep what you built". Subline 15 muted.
3. Season bar.
4. Period switcher Today/Week/Month/Season + ← date → row (44px arrows; next arrow --faint when at today).
5. "From last night" label + serif italic quote.
6. Today's focus: ink card, gold dot + gold label, serif 30 habit, level 16, "Hard day? 1 page still counts." at 72% paper.
7. Make-up fasts card (before Ramadan only), see 3c.
8. My Ramadan day (Ramadan only): 3×2 grid with 1px gaps, label 12 muted + value 15/600.
9. Area sections: heading serif 24 + "x of y" done count; measurement row (label muted / value 17/600 + delta 13); habit rows (name, gold dot if focus, level, optional niyyah serif italic 15, weekly count "1 of 2 this week" right-aligned, `.mark` control); task rows (18px checkbox, due date right, red if overdue).
10. Today's progress: label + serif 24 %, 6px bar.
11. "Tonight" serif 24 + three reflection fields with underline only: What worked? / What got in the way? / One thing to do differently tomorrow. The last answer becomes the next morning's "From last night".
- **Week**: day header + per area, per habit: name + summary, then the 7-cell row. Then "Due this week".
- **Month**: per habit: name + serif %, then a 30-column strip (16px tall, radius 2; ink full, #8b93a3 small, --line missed, empty future).
- **Season**: "How each habit grew": habit × 4 stages; cells 30px radius 8 with % text, bg = ink at opacity .12 + pct×.88 (white text above ~55%), "—" for future stages.

**2b Prepare**: Display "Prepare" + "N days until Ramadan". Sections: Get ready (checklist: title + "Area · due date", overdue red, done = filled check + strikethrough muted, "+ Add a task"); Make-up fasts (10-cell row of 28px boxes, filled = made up, helper line, secondary button); Intention (serif italic + Edit); Make peace (name 600 + note muted, status right; "Only you see this"); Dua list (numbered rows, "See all"); My Ramadan day (grid + Edit).

**2c Measure**: sections per area. Measurement card: label muted + "···" menu; serif 40 value with unit at 20; delta 13/600; 9-bar mini chart (110×44, past bars #c9c2b4, latest ink); record row (value input, date input 76px, "Record" ink button); "History · N entries". Paused measurements are shown at 60% opacity. Suggestion chips at the end.

**1c Recaps → Years**: underline tabs (Week · Month · Ten nights · Season · Years; active ink 600 with a 2px underline). Serif 26 summary sentence. Grouped bar chart, 150px tall: per stage, last year #d6cfc1 vs this year ink (Ramadan this year in gold), stages still ahead as a dashed outline. Legend. Numeric table. "Lessons you wrote after last Ramadan" as italic serif quotes with hairlines.

**2d Recaps → Ten nights** (also the template for Week and Month): ← period → row; serif 26 sentence; 3 stats (serif 32 + label); Strongest / Needs care; per-habit split bars (8px, ink full + #8b93a3 small) with %; measurement changes; What you learned (worked / got in the way, italic quotes); Memories + Add.

**3d Recaps → Season**: sentence; 4-column stage stats with "last: N%"; habit growth table (as Today → Season); "Since Rajab" measurement deltas.

**2e Settings**: Habits (Active list → editor, then Ready later / Paused / Stopped counts, "+ Add habit"); Life areas (≡ handle, Rename, + Add); Season (title, line to remember, moon sighting `.seg`: 1 day earlier / Umm al-Qura / 1 day later); Your data (Back up / Restore secondary buttons, sample journey row, "Erase everything" red).

**2f Habit editor**: header row Cancel / "Edit habit" / Save. Build | Cut back `.seg`; Name input (17/600); Area chips; How often `.seg` (Every day / Certain days / Times a week) → weekday buttons (7 × 44px chips) or a −/N/+ stepper; Levels 2×2 grid (Rajab, Shaʿban, Ramadan with gold border + dot, Shawwal and after); Small version; Niyyah (serif italic input); When to start (radio list: Today / Ready later / First day of Ramadan / After Eid / On a date); Pause / Stop secondary; Save primary; "Delete habit" red text.

**3a Sample journey banner**: shown at the top of every screen in sample mode. --gold-soft bg, bottom border #e6d3a8, "Sample journey" 13/600 + "Amina, on 26 Ramadan. Nothing here is saved." 12 muted, secondary "Exit" button.

**3b Night mode**: same layouts with the night tokens. The focus card becomes surface + border instead of solid ink.

**3c Make-up fasts card states**:
- calm (normal card): "N make-up fasts left" + "D days until Ramadan · about one every X days"
- urgent (when days ÷ fasts < 2; --gold-soft bg, gold border, primary button)
- done (check circle, "All N fasts made up", shown once then hidden)
Hidden from Ramadan onward.

## Interactions & behaviour
- Today marks: one value per habit per day: `full | small | not | null`. Today's progress = (full + 0.5·small) ÷ scheduled habits.
- Weekly "times a week" habits: count full/small in the current week.
- Period switcher changes the body and the period title; ← → move by period.
- Season position: day-of-season over 119 (30+29+30+30). Moon setting shifts stage start dates ±1 day.
- Stage-dependent levels: each habit stores 4 levels; Today shows the current stage's level.
- No animations are required. If you add any, keep them ≤150ms ease-out on state fills only.

## State (suggested)
```
season: { year, startDates[4], moonOffset, title, line }
areas: [{ id, name, order }]
habits: [{ id, areaId, type: build|cut, name, levels[4], small, niyyah, focus,
          freq: daily|days|times, days[], timesPerWeek, start, status: active|later|paused|stopped }]
marks: { [habitId]: { [isoDate]: full|small|not } }
reflections: { [isoDate]: { worked, inTheWay, tomorrow } }
measurements: [{ id, areaId, name, unit, entries: [{date, value}], paused }]
tasks: [{ id, areaId, title, due, done }]
fasts: { owed, madeUp: [isoDate] }
makePeace, duas, memories, ramadanDay, intention
```
Persist in localStorage/IndexedDB. Back up as JSON download, restore by file input.

## Assets
None. No images or icons. One web font: Newsreader (Google Fonts). App icon: an ink rounded square (radius ≈ 25%) holding a 4-segment season bar (paper, paper, gold, 30% paper). Build it in CSS or export it from the 1a card.

## Files
- `README.md`: this document
- `istiqama.css`: tokens + components, ready to use
- `COMPONENTS.md`: markup snippets
- `Ramadan Season (design reference).html`: offline reference of every screen
- `source/`: editable design source
