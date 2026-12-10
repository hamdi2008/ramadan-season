# Istiqāma: build handoff

Link `istiqama.css`. Toggle night mode with `<html data-theme="night">`.

## Rules
- Paper background, ink text. Done states use ink: full = solid, small = half.
- Gold only marks "now": current season stage, today in grids, today's focus, the active tab.
- Red (`--overdue`) only for overdue tasks and destructive actions.
- No cards around life areas: an ink rule (`.section`) and hairline rows. Cards are kept for focus, make-up fasts and measurements.
- Serif (`.display`, `.h2`, `.quote`) for headlines, notes and reflections. Sans for everything else.
- Every tap target is 44px or more.

## Full / Small / Not today
```html
<div class="mark" role="group" aria-label="Read Quran">
  <button data-v="full" aria-pressed="false">Full</button>
  <button data-v="small" aria-pressed="true">Small</button>
  <button data-v="not" aria-pressed="false">Not today</button>
</div>
```
Cut-back habits use the labels Kept to it / Partly / Not today. Tapping the selected option clears it.

## Season bar
```html
<div class="season">
  <div class="rajab past"><div class="track"></div>Rajab</div>
  <div class="shaban past"><div class="track"></div>Shaʿban</div>
  <div class="ramadan now" style="--fill:87%"><div class="track"></div>Ramadan</div>
  <div class="shawwal"><div class="track"></div>Shawwal</div>
</div>
```
`--fill` = day in stage ÷ stage length.

## Week grid
```html
<div class="week">
  <div class="day"><small>M</small>1</div> … <div class="day today"><small>F</small>5</div> …
</div>
<div class="week">
  <button class="cell" data-state="full"></button>
  <button class="cell" data-state="small"></button>
  <button class="cell" data-state="not"></button>
  <button class="cell"></button>                       <!-- open -->
  <span class="cell" data-state="off"></span>           <!-- not scheduled -->
  <button class="cell" data-future></button>
</div>
```
Tap cycles: open → full → small → not → open.

## Screens
All designs are in `Ramadan Season.dc.html`:
- 1a system · 1b Today · 1c Recaps → Years · 1d Welcome
- 2a Setup 2–6 · 2b Prepare · 2c Measure · 2d Recaps → Ten nights · 2e Settings · 2f Habit editor
- 3a Sample banner · 3b Night mode · 3c Make-up fasts states · 3d Recaps → Season

Week and Month recaps use the 2d layout with header "This week · 1–7 Ramadan" / "Ramadan 1448".
