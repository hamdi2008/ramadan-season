import { TEMPLATES, CUTBACKS, STARTING, MEASURE_SUGGESTIONS, WEEKDAYS } from './data.js';
import {
  STAGES, season, seasonRange, seasonYearOf, monthRange, stageOf, hijri,
  toISO, fromISO, addDays, daysBetween, mondayOf, formatDay, shortDay,
} from './hijri.js';
import {
  freshState, habitFrom, uid, dueOn, levelFor, isDone, markOf, weekCount, freqLabel, autoStart, setStatus,
  habitStats, periodStats, sortedEntries, measureChange, formatValue,
} from './model.js';
import { buildSample, SAMPLE_DATE } from './sample.js';

// Everything is stored on this device only. Nothing is sent anywhere.
const KEY = 'ramadan-season:v2';
const DEMO_KEY = 'ramadan-season:sample';
const MODE_KEY = 'ramadan-season:mode';

// ?date=YYYY-MM-DD pretends today is another day (for testing).
const params = new URLSearchParams(location.search);
let demo = localStorage.getItem(MODE_KEY) === 'sample';

function today() {
  if (demo) return fromISO(SAMPLE_DATE);
  if (params.get('date')) return fromISO(params.get('date'));
  return addDays(new Date(), 0);
}
const todayIso = () => toISO(today());

function load() {
  try {
    const raw = localStorage.getItem(demo ? DEMO_KEY : KEY);
    if (raw) {
      const s = JSON.parse(raw);
      if (s && s.v === 2) return { ...freshState(today()), ...s };
    }
  } catch (e) { /* fall through */ }
  if (demo) {
    const s = buildSample();
    localStorage.setItem(DEMO_KEY, JSON.stringify(s));
    return s;
  }
  return freshState(today());
}

let state = load();
const save = () => localStorage.setItem(demo ? DEMO_KEY : KEY, JSON.stringify(state));
if (autoStart(state, today())) save();

const ui = {
  tab: 'today', period: 'today', shift: 0, recap: 'week', rshift: 0,
  step: 0, pick: new Set(), cut: new Set(), edit: null, draft: null, armed: null, mEdit: null,
};
const off = () => Number(state.settings.offset) || 0;

// ---------- helpers ----------

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const pct = (n) => (n == null ? '—' : `${n}%`);
const areaName = (id) => state.areas.find((a) => a.id === id)?.name || 'Other';
const findBy = (list, id) => list.find((x) => x.id === id);
function uniqueBy(list, keyFn) {
  const seen = new Set();
  return list.filter((x) => {
    const k = keyFn(x).trim().toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

function setPath(obj, path, value) {
  const parts = path.split('.');
  let o = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    const k = parts[i];
    if (o[k] == null || typeof o[k] !== 'object') o[k] = {};
    o = o[k];
  }
  o[parts[parts.length - 1]] = value;
}

function areaOptions(selected) {
  return state.areas.map((a) => `<option value="${a.id}" ${a.id === selected ? 'selected' : ''}>${esc(a.name)}</option>`).join('');
}

function bar(value, cls = '') {
  return `<div class="progress ${cls}"><div style="width:${Math.max(0, Math.min(100, value || 0))}%"></div></div>`;
}

function markLabels(h) {
  return h.kind === 'drop'
    ? [['full', 'Kept to it'], ['small', 'Partly'], ['none', 'Not today']]
    : [['full', 'Full'], ['small', 'Small'], ['none', 'Not today']];
}

function dueText(iso) {
  const d = daysBetween(today(), fromISO(iso));
  if (d < 0) return `<span class="overdue">Overdue · ${esc(shortDay(fromISO(iso)))}</span>`;
  if (d === 0) return 'Due today';
  if (d === 1) return 'Due tomorrow';
  return `Due ${esc(shortDay(fromISO(iso)))}`;
}

// ---------- season header ----------

function seasonBar(s) {
  const idx = { rajab: 0, shaban: 1, ramadan: 2, shawwal: 3 }[s.phase] ?? (s.h.m > 10 ? 4 : -1);
  return `<div class="season-bar" aria-label="Season progress">
    ${STAGES.map((p, i) => `<div class="seg ${i < idx ? 'past' : ''} ${i === idx ? 'now' : ''}"><span>${p.label}</span></div>`).join('')}
  </div>`;
}

function hero(s) {
  let title;
  let sub;
  const r = s.daysToRamadan;
  if (s.phase === 'ramadan') {
    title = `Ramadan · Day ${s.ramadanDay}`;
    sub = s.lastTen ? 'The last ten nights. Give them everything.' : 'Make each day count.';
  } else if (s.phase === 'shawwal') {
    title = 'Keep what you built';
    sub = `Shawwal · Day ${s.h.d}. Settle into a level you can keep all year.`;
  } else if (s.phase === 'rajab' || s.phase === 'shaban') {
    title = `${plural(r, 'day')} until Ramadan`;
    sub = s.phase === 'rajab' ? 'Rajab · plant the seeds. Start small and steady.' : 'Shaʿban · water them. Step it up, and get your life ready.';
  } else if (s.daysToRajab >= 0 && s.daysToRajab <= 30) {
    title = s.daysToRajab <= 1 ? 'Rajab begins tomorrow' : `Rajab begins in ${s.daysToRajab} days`;
    sub = `${plural(r, 'day')} until Ramadan. Start small, today.`;
  } else {
    title = 'Keep going';
    sub = `${plural(r, 'day')} until Ramadan. What you keep now is where next season starts.`;
  }
  const title2 = state.season.title || `Ramadan ${s.sy}`;
  return `<header class="hero">
    <div class="hero-top"><span class="hijri">${esc(s.hijriText)}</span><span class="season-name">${esc(title2)} ☾</span></div>
    <h1>${esc(title)}</h1>
    <p>${esc(sub)}</p>
    ${state.season.note ? `<p class="season-note">“${esc(state.season.note)}”</p>` : ''}
    ${seasonBar(s)}
  </header>`;
}

function demoBanner() {
  if (!demo) return '';
  return `<div class="demo-banner"><span><b>Sample journey.</b> Amina, on 26 Ramadan. Explore freely, it isn’t real.</span>
    <button class="btn sm" data-action="exitSample">Exit</button></div>`;
}

// ---------- setup ----------

function viewSetup() {
  const steps = [setupWelcome, setupStarting, setupHabits, setupCut, setupFasts, setupIntention];
  const dots = ui.step > 0
    ? `<div class="dots">${steps.slice(1).map((_, i) => `<span class="${i + 1 <= ui.step ? 'on' : ''}"></span>`).join('')}</div>`
    : '';
  return `<main class="setup">${dots}${steps[ui.step]()}</main>`;
}

function setupNav(nextLabel = 'Continue', nextAction = 'setupNext', disabled = false) {
  return `<div class="setup-nav">
    <button class="btn ghost" data-action="setupBack">Back</button>
    <button class="btn primary" data-action="${nextAction}" ${disabled ? 'disabled' : ''}>${nextLabel}</button>
  </div>`;
}

function setupWelcome() {
  const s = season(today(), off());
  return `<div class="welcome">
    <div class="moon big" aria-hidden="true">☾</div>
    <h1>Ramadan shouldn’t end at Eid.</h1>
    <p class="lead">Prepare in Rajab and Shaʿban, give Ramadan your best, and keep what you built.</p>
    <p class="muted">${plural(s.daysToRamadan, 'day')} until Ramadan.</p>
    <button class="btn primary wide" data-action="setupNext">Start preparing</button>
    <button class="btn ghost wide" data-action="enterSample">See a sample journey</button>
    <p class="fine">Private by design: everything stays on this device. No account needed.</p>
  </div>`;
}

function setupStarting() {
  return `<h2>Where are you starting from?</h2>
    <p class="muted">There’s no wrong answer. This only sets your first suggestions.</p>
    <div class="choices">
      ${STARTING.map((o) => `<button class="choice ${state.starting === o.id ? 'on' : ''}" data-action="setStart" data-id="${o.id}">
        <strong>${esc(o.title)}</strong><span>${esc(o.sub)}</span></button>`).join('')}
    </div>
    ${setupNav('Continue', 'setupNext', !state.starting)}`;
}

function setupHabits() {
  const gentle = STARTING.find((o) => o.id === state.starting)?.gentle;
  const n = ui.pick.size;
  const note = n === 0 ? 'Choose at least one.'
    : n <= 3 ? `${n} chosen. A few done well beats many dropped.`
    : n <= 5 ? `${n} chosen. That’s plenty to begin with.`
    : `${n} chosen. That’s a lot. Consider starting with fewer, you can add more any time.`;
  return `<h2>What do you want to build?</h2>
    <p class="muted">Each habit grows through the season. You can change everything later, and add your own.</p>
    ${state.areas.map((a) => {
      const items = TEMPLATES.filter((t) => t.area === a.key);
      if (!items.length) return '';
      return `<h3 class="area-title">${esc(a.name)}</h3><div class="chips">
        ${items.map((t) => {
          const lv = (gentle && t.gentle) || t.levels;
          return `<button class="chip ${ui.pick.has(t.id) ? 'on' : ''}" data-action="togglePick" data-id="${t.id}" aria-pressed="${ui.pick.has(t.id)}">
            <strong>${esc(t.title)}</strong>
            <span>${esc(lv.rajab)} → ${esc(lv.ramadan || 'rest')}</span></button>`;
        }).join('')}</div>`;
    }).join('')}
    <p class="note ${n > 5 ? 'warn' : ''}">${note}</p>
    ${setupNav('Continue', 'setupNext', n === 0)}`;
}

function setupCut() {
  return `<h2>Anything to cut back on?</h2>
    <p class="muted">Ease off step by step, so Ramadan isn’t a shock. Optional.</p>
    <div class="chips">
      ${CUTBACKS.map((t) => `<button class="chip ${ui.cut.has(t.id) ? 'on' : ''}" data-action="toggleCut" data-id="${t.id}" aria-pressed="${ui.cut.has(t.id)}">
        <strong>${esc(t.title)}</strong><span>${esc(t.levels.rajab)} → ${esc(t.levels.ramadan)}</span></button>`).join('')}
    </div>
    ${setupNav(ui.cut.size ? 'Continue' : 'Skip for now')}`;
}

function setupFasts() {
  return `<h2>Do you owe any fasts?</h2>
    <p class="muted">Missed fasts from a past Ramadan should be made up before the next one. We’ll pace them for you. Enter 0 if none.</p>
    <div class="stepper">
      <button class="btn round" data-action="owed" data-d="-1" aria-label="One less">−</button>
      <output>${state.fasts.owed}</output>
      <button class="btn round" data-action="owed" data-d="1" aria-label="One more">+</button>
    </div>
    ${setupNav()}`;
}

function setupIntention() {
  return `<h2>Your intention</h2>
    <p class="muted">Why does this Ramadan matter to you? You’ll see this when it gets hard. Optional.</p>
    <textarea data-bind="intention" rows="5" placeholder="This Ramadan, I want to…">${esc(state.intention)}</textarea>
    ${setupNav('Begin my season', 'finishSetup')}`;
}

// ---------- dashboard ----------

function periodTabs(label, canNext = true) {
  const tabs = [['today', 'Today'], ['week', 'Week'], ['month', 'Month'], ['season', 'Season']];
  return `<div class="period">
    <div class="seg-tabs" role="tablist">${tabs.map(([k, l]) => `<button role="tab" class="${ui.period === k ? 'on' : ''}" data-action="period" data-p="${k}">${l}</button>`).join('')}</div>
    <div class="period-nav">
      <button class="btn ghost sm arrow" data-action="shift" data-d="-1" aria-label="Previous">←</button>
      <span>${esc(label)}</span>
      <button class="btn ghost sm arrow" data-action="shift" data-d="1" ${canNext ? '' : 'disabled'} aria-label="Next">→</button>
      ${ui.shift !== 0 ? '<button class="link" data-action="shiftReset">Back to now</button>' : ''}
    </div>
  </div>`;
}

function viewToday() {
  const s = season(today(), off());
  const views = { today: dashDay, week: dashWeek, month: dashMonth, season: dashSeason };
  return `${demoBanner()}${hero(s)}<main class="page">${views[ui.period]()}</main>`;
}

function dashDay() {
  const day = addDays(today(), ui.shift);
  const iso = toISO(day);
  const s = season(day, off());
  const stage = s.stage;
  const label = ui.shift === 0 ? `Today · ${formatDay(day)}` : formatDay(day);
  const due = state.habits.filter((h) => dueOn(h, day, off()));
  const doneN = due.filter((h) => isDone(markOf(state, iso, h.id))).length;
  const focus = due.find((h) => h.id === state.focusId) || due[0];

  let note = null;
  for (let i = 1; i <= 3 && !note; i++) {
    const t = state.log[toISO(addDays(day, -i))]?.reflection?.tomorrow;
    if (t && t.trim()) note = { text: t, ago: i };
  }

  const horizon = toISO(addDays(day, 7));
  const cards = state.areas.map((a) => {
    const habits = due.filter((h) => h.areaId === a.id);
    const tasks = state.tasks.filter((t) => t.areaId === a.id && ((!t.done && t.due <= horizon) || (t.done && t.doneAt === iso)));
    const m = state.measures.find((x) => x.areaId === a.id && x.status !== 'paused' && x.entries.length);
    if (!habits.length && !tasks.length && !m) return '';
    const hDone = habits.filter((h) => isDone(markOf(state, iso, h.id))).length;
    return `<section class="card area-card">
      <div class="card-head"><h3>${esc(a.name)}</h3><span class="muted">${habits.length ? `${hDone} of ${habits.length}` : ''}</span></div>
      ${m ? measureHeadline(m, s) : ''}
      ${habits.length ? `<ul class="habits">${habits.map((h) => habitRow(h, day, iso, stage)).join('')}</ul>` : ''}
      ${tasks.length ? `<ul class="list tasks">${tasks.map(taskRow).join('')}</ul>` : ''}
      ${habits.length ? bar(habits.length ? (hDone / habits.length) * 100 : 0, 'thin') : ''}
    </section>`;
  }).join('');

  return `${periodTabs(label, ui.shift < 0)}
    ${note && ui.shift === 0 ? `<section class="card note-card"><div class="label">${note.ago === 1 ? 'Your note from last night' : 'Your last note to yourself'}</div>
      <p>“${esc(note.text)}”</p></section>` : ''}
    ${focus ? `<section class="card focus-card"><div class="label">Today’s focus · ${esc(areaName(focus.areaId))}</div>
      <h2>${esc(focus.title)}</h2><p class="target">${esc(levelFor(focus, stage))}</p>
      ${focus.small ? `<p class="small-note">Hard day? ${esc(focus.small)} still counts.</p>` : ''}</section>` : ''}
    ${fastsCard(s, iso)}
    ${s.phase === 'ramadan' ? planCard() : ''}
    ${cards || `<section class="card"><p class="muted">Nothing scheduled for this day. Add habits in Settings.</p></section>`}
    ${nextPrepCard(s, horizon)}
    ${due.length ? `<section class="card"><div class="card-head"><h3>Today’s progress</h3><span class="muted">${doneN} of ${due.length}</span></div>
      ${bar((doneN / due.length) * 100)}<p class="big-pct">${Math.round((doneN / due.length) * 100)}%</p></section>` : ''}
    ${reflectCard(iso)}`;
}

function habitRow(h, day, iso, stage) {
  const v = markOf(state, iso, h.id);
  const weekly = h.freq?.type === 'weekly' ? ` · ${weekCount(state, h, day)} of ${h.freq.times} this week` : '';
  return `<li class="habit ${h.kind}">
    <div class="habit-text">
      <button class="star ${h.id === state.focusId ? 'on' : ''}" data-action="focus" data-id="${h.id}" aria-label="Make this today’s focus">★</button>
      <div><strong>${esc(h.title)}</strong>
      <span class="target">${h.kind === 'drop' ? 'Limit: ' : ''}${esc(levelFor(h, stage))}${weekly}</span>
      ${h.niyyah ? `<span class="niyyah">${esc(h.niyyah)}</span>` : ''}</div>
    </div>
    <div class="marks" role="group" aria-label="${esc(h.title)}">
      ${markLabels(h).map(([val, label]) => `<button class="mark ${val} ${v === val ? 'on' : ''}" data-action="mark" data-id="${h.id}" data-date="${iso}" data-v="${val}" aria-pressed="${v === val}">${label}</button>`).join('')}
    </div>
  </li>`;
}

function taskRow(t) {
  return `<li class="${t.done ? 'done' : ''}">
    <button class="check ${t.done ? 'on' : ''}" data-action="taskToggle" data-id="${t.id}" aria-label="Done">${t.done ? '✓' : ''}</button>
    <span>${esc(t.text)}<small>${t.done ? 'Done' : dueText(t.due)}</small></span></li>`;
}

function measureHeadline(m, s) {
  const e = sortedEntries(m);
  const last = e[e.length - 1];
  const ch = measureChange(m, s.range.rajab, today());
  return `<div class="headline"><span class="muted">${esc(m.name)}</span>
    <strong>${esc(formatValue(last.value, m.unit))}</strong>
    ${ch && ch.diff ? `<span class="change ${goodChange(m, ch.diff) ? 'good' : ''}">${ch.diff > 0 ? '↑' : '↓'} ${esc(formatValue(Math.abs(round2(ch.diff)), m.unit))} since Rajab</span>` : ''}
  </div>`;
}
const round2 = (n) => Math.round(n * 100) / 100;
const goodChange = (m, diff) => (m.direction === 'down' ? diff < 0 : diff > 0);

function fastsCard(s, iso) {
  const { owed, made } = state.fasts;
  const left = Math.max(0, owed - made.length);
  if (!owed || s.phase === 'ramadan' || s.phase === 'shawwal') return '';
  if (left === 0) {
    return `<section class="card ok-card"><div class="label">Make-up fasts</div><p><strong>All ${owed} made up.</strong> Alhamdulillah.</p></section>`;
  }
  const days = Math.max(0, s.daysToRamadan);
  const perWeek = days > 0 ? left / (days / 7) : left;
  const pace = days <= 0 ? 'Ramadan is here.'
    : perWeek <= 1 ? `About one every ${Math.max(1, Math.floor(days / left))} days keeps you on track.`
    : `About ${Math.ceil(perWeek)} a week keeps you on track.`;
  const urgent = days <= 30 || perWeek > 2;
  const logged = made.includes(iso);
  return `<section class="card fasts-card ${urgent ? 'urgent' : ''}">
    <div class="label">Make-up fasts</div>
    <p class="big-num">${left} <span>left · ${plural(days, 'day')} until Ramadan</span></p>
    <p>${pace}${urgent ? ' Don’t leave these to the last week.' : ' Mondays and Thursdays are good days.'}</p>
    ${logged ? `<button class="btn ghost sm" data-action="fastUndo" data-date="${iso}">Fasted this day ✓ · Undo</button>`
      : `<button class="btn primary sm" data-action="fastLog" data-date="${iso}">I made up a fast this day</button>`}
  </section>`;
}

function nextPrepCard(s, horizon) {
  if (s.phase === 'ramadan' || s.phase === 'shawwal') return '';
  const open = state.tasks.filter((t) => !t.done).sort((a, b) => (a.due < b.due ? -1 : 1));
  const next = open.find((t) => t.due > horizon);
  if (!next || open.some((t) => t.due <= horizon)) return '';
  const doneN = state.tasks.filter((t) => t.done).length;
  return `<section class="card prep-card">
    <div class="label">One step to get ready · ${esc(areaName(next.areaId))}</div>
    <p class="prep-text">${esc(next.text)}</p>
    <div class="row"><button class="btn primary sm" data-action="taskToggle" data-id="${next.id}">Done</button>
      <button class="btn ghost sm" data-action="tab" data-tab="prepare">${doneN} of ${state.tasks.length} done · See all</button></div>
  </section>`;
}

function planCard() {
  const p = state.plan;
  const rows = [['Suhoor', p.suhoor], ['Sleep', p.sleep], ['Work', p.work], ['Iftar', p.iftar], ['Quran', p.quran], ['Nights', p.night]]
    .filter(([, v]) => v && v.trim());
  if (!rows.length) return '';
  return `<section class="card"><div class="label">My Ramadan day</div>
    <dl class="plan">${rows.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl></section>`;
}

function reflectCard(iso) {
  const r = state.log[iso]?.reflection || {};
  const evening = ui.shift < 0 || new Date().getHours() >= 17;
  return `<section class="card reflect ${evening ? 'evening' : ''}">
    <div class="label">${ui.shift < 0 ? 'Looking back on this day' : 'Tonight'}</div>
    <h3>How did today go?</h3>
    <label>What worked?<textarea data-bind="log.${iso}.reflection.worked" rows="2" placeholder="e.g. Reading right after Fajr">${esc(r.worked)}</textarea></label>
    <label>What got in the way?<textarea data-bind="log.${iso}.reflection.blocked" rows="2" placeholder="e.g. Stayed up too late">${esc(r.blocked)}</textarea></label>
    <label>One thing to do differently tomorrow<textarea data-bind="log.${iso}.reflection.tomorrow" rows="2" placeholder="You’ll see this tomorrow morning">${esc(r.tomorrow)}</textarea></label>
    <p class="fine">Saved as you type, only on this device. Skip any question you like.</p>
  </section>`;
}

function weekDays() {
  const mon = addDays(mondayOf(today()), ui.shift * 7);
  return Array.from({ length: 7 }, (_, i) => addDays(mon, i));
}

function dashWeek() {
  const days = weekDays();
  const from = days[0];
  const to = days[6];
  const label = `${shortDay(from)} – ${shortDay(to)}`;
  const tIso = todayIso();
  const st = periodStats(state, from, to, today());
  const cards = state.areas.map((a) => {
    const habits = state.habits.filter((h) => h.areaId === a.id && days.some((d) => dueOn(h, d, off())));
    const tasks = state.tasks.filter((t) => t.areaId === a.id && t.due >= toISO(from) && t.due <= toISO(to));
    if (!habits.length && !tasks.length) return '';
    return `<section class="card area-card">
      <div class="card-head"><h3>${esc(a.name)}</h3></div>
      ${habits.length ? `<div class="grid-head"><span></span>${days.map((d) => `<span class="${toISO(d) === tIso ? 'is-today' : ''}">${WEEKDAYS[d.getDay()][0]}<br>${d.getDate()}</span>`).join('')}</div>
      ${habits.map((h) => `<div class="grid-row"><span class="grid-title">${esc(h.title)}<small>${esc(freqLabel(h.freq))}</small></span>
        ${days.map((d) => {
          const iso = toISO(d);
          if (!dueOn(h, d, off())) return '<span class="cell off">·</span>';
          const v = markOf(state, iso, h.id);
          return `<button class="cell ${v || ''}" data-action="cell" data-id="${h.id}" data-date="${iso}" ${iso > tIso ? 'disabled' : ''} aria-label="${esc(h.title)}, ${esc(formatDay(d))}: ${v || 'not marked'}"></button>`;
        }).join('')}</div>`).join('')}` : ''}
      ${tasks.length ? `<ul class="list tasks">${tasks.map(taskRow).join('')}</ul>` : ''}
    </section>`;
  }).join('');
  return `${periodTabs(label)}
    <section class="card"><div class="card-head"><h3>This week</h3><span class="muted">${st.done} of ${st.due} so far</span></div>
      ${bar(st.pct)}<p class="fine">Tap a square to mark it: full, small, not today, or clear. Small days count.</p></section>
    ${cards || '<section class="card"><p class="muted">Nothing scheduled this week.</p></section>'}
    <div class="legend"><span class="cell full"></span>Full <span class="cell small"></span>Small <span class="cell none"></span>Not today <span class="cell"></span>Open</div>`;
}

function shiftedMonth() {
  let r = monthRange(today(), off());
  for (let i = 0; i < Math.abs(ui.shift); i++) r = monthRange(addDays(ui.shift < 0 ? r.start : r.end, ui.shift < 0 ? -1 : 1), off());
  return r;
}

function dashMonth() {
  const r = shiftedMonth();
  const tIso = todayIso();
  const st = periodStats(state, r.start, r.end, today());
  const days = [];
  for (let d = r.start; d <= r.end; d = addDays(d, 1)) days.push(d);
  const rows = state.habits.filter((h) => days.some((d) => dueOn(h, d, off()))).map((h) => {
    const hs = habitStats(state, h, r.start, r.end, today());
    return `<li><div class="row-between"><strong>${esc(h.title)}</strong><span class="muted">${pct(hs.pct)}</span></div>
      <div class="strip">${days.map((d) => {
        const iso = toISO(d);
        if (!dueOn(h, d, off())) return '<i class="off"></i>';
        return `<i class="${iso > tIso ? 'future' : markOf(state, iso, h.id) || 'empty'}"></i>`;
      }).join('')}</div></li>`;
  }).join('');
  const tasks = state.tasks.filter((t) => t.due >= toISO(r.start) && t.due <= toISO(r.end));
  return `${periodTabs(`${r.label} · ${shortDay(r.start)} – ${shortDay(r.end)}`)}
    <section class="card"><div class="card-head"><h3>${esc(r.label.split(' ')[0])}</h3><span class="muted">${pct(st.pct)} consistent</span></div>
      ${bar(st.pct)}<ul class="stats month-rows">${rows || '<li class="muted">No habits this month.</li>'}</ul></section>
    ${tasks.length ? `<section class="card"><h3>To do this month</h3><ul class="list tasks">${tasks.map(taskRow).join('')}</ul></section>` : ''}`;
}

function stageTable(sy) {
  const r = seasonRange(sy, off());
  const spans = [[r.rajab, addDays(r.shaban, -1)], [r.shaban, addDays(r.ramadan, -1)], [r.ramadan, r.ramadanEnd], [r.shawwal, r.end]];
  const now = today();
  const rows = state.habits.map((h) => {
    const cells = spans.map(([a, b]) => (a > now ? null : habitStats(state, h, a, b, now)));
    if (!cells.some((c) => c && c.due)) return '';
    return `<tr><th>${esc(h.title)}</th>${cells.map((c) => `<td>${c && c.due ? `<span class="pill p${Math.round((c.pct || 0) / 25)}">${c.pct}%</span>` : '<span class="muted">—</span>'}</td>`).join('')}</tr>`;
  }).join('');
  return `<table class="stage-table"><thead><tr><th></th>${STAGES.map((s) => `<th>${s.label}</th>`).join('')}</tr></thead>
    <tbody>${rows || '<tr><td colspan="5" class="muted">No habits tracked in this season yet.</td></tr>'}</tbody></table>`;
}

function dashSeason() {
  const sy = seasonYearOf(today(), off()) + ui.shift;
  const r = seasonRange(sy, off());
  const now = today();
  const total = daysBetween(r.rajab, r.end) + 1;
  const passed = Math.max(0, Math.min(total, daysBetween(r.rajab, now) + 1));
  const open = state.tasks.filter((t) => !t.done).sort((a, b) => (a.due < b.due ? -1 : 1));
  const doneT = state.tasks.length - open.length;
  return `${periodTabs(`Ramadan ${sy} season · ${shortDay(r.rajab)} – ${shortDay(r.end)}`)}
    <section class="card"><div class="card-head"><h3>The season</h3><span class="muted">Day ${passed} of ${total}</span></div>
      ${bar((passed / total) * 100)}
      <p class="muted">Rajab ${shortDay(r.rajab)} · Shaʿban ${shortDay(r.shaban)} · Ramadan ${shortDay(r.ramadan)} · Shawwal ${shortDay(r.shawwal)}</p></section>
    <section class="card"><h3>How each habit grew</h3><p class="muted">Consistency in each stage. Small days count.</p>${stageTable(sy)}</section>
    ${ui.shift === 0 ? `<section class="card"><div class="card-head"><h3>Getting ready</h3><span class="muted">${doneT} of ${state.tasks.length} done</span></div>
      ${bar(state.tasks.length ? (doneT / state.tasks.length) * 100 : 0)}
      ${open.length ? `<ul class="list tasks">${open.slice(0, 6).map(taskRow).join('')}</ul>` : '<p>Everything on your checklist is done.</p>'}
      <button class="btn ghost sm" data-action="tab" data-tab="prepare">Open Prepare</button></section>` : ''}`;
}

// ---------- prepare ----------

function viewPrepare() {
  const s = season(today(), off());
  const { owed, made } = state.fasts;
  const left = Math.max(0, owed - made.length);
  const sorted = [...state.tasks].sort((a, b) => (a.due < b.due ? -1 : 1));
  const open = sorted.filter((t) => !t.done);
  const done = sorted.filter((t) => t.done);
  const tRow = (t) => `<li class="${t.done ? 'done' : ''}">
    <button class="check ${t.done ? 'on' : ''}" data-action="taskToggle" data-id="${t.id}" aria-label="Done">${t.done ? '✓' : ''}</button>
    <span>${esc(t.text)}<small>${esc(areaName(t.areaId))} · ${t.done ? 'Done' : dueText(t.due)}</small></span>
    <button class="link" data-action="taskRemove" data-id="${t.id}">Remove</button></li>`;

  return `${demoBanner()}<header class="page-head"><h1>Prepare</h1>
      <p class="muted">${s.phase === 'ramadan' || s.phase === 'shawwal' ? 'Your preparation, kept for next year.' : `${plural(s.daysToRamadan, 'day')} to get ready.`}</p></header>
    <main class="page">
      <section class="card">
        <div class="card-head"><h3>Get ready checklist</h3><span class="muted">${done.length} of ${state.tasks.length}</span></div>
        <p class="muted">One-off things to sort out before Ramadan. Our suggestions are a starting point: remove any, add your own.</p>
        <ul class="list">${open.map(tRow).join('')}</ul>
        ${done.length ? `<details class="done-list"><summary>${done.length} done</summary><ul class="list">${done.map(tRow).join('')}</ul></details>` : ''}
        <form class="add-task" data-form="task">
          <input name="text" placeholder="Something to sort out" autocomplete="off">
          <div class="row">
            <select name="area" aria-label="Area">${areaOptions(state.areas[0]?.id)}</select>
            <select name="due" aria-label="Due">
              <option value="week">This week</option><option value="month">This month</option>
              <option value="before" selected>Before Ramadan</option><option value="date">On a date…</option>
            </select>
            <input name="date" type="date" aria-label="Date (if you chose a date)">
          </div>
          <button class="btn sm primary">Add to checklist</button>
        </form>
      </section>

      <section class="card">
        <div class="card-head"><h3>Make-up fasts</h3><span class="muted">${made.length} of ${owed} done</span></div>
        <div class="stepper inline"><span>Fasts I owe</span>
          <button class="btn round sm" data-action="owed" data-d="-1" aria-label="One less">−</button>
          <output>${owed}</output>
          <button class="btn round sm" data-action="owed" data-d="1" aria-label="One more">+</button></div>
        ${owed ? `${bar((made.length / owed) * 100)}<p class="muted">${left ? `${left} left.` : 'All made up. Alhamdulillah.'}</p>` : ''}
        ${made.length ? `<ul class="dates">${[...made].sort().reverse().map((d) => `<li>${esc(formatDay(fromISO(d)))}
          <button class="link" data-action="fastUndo" data-date="${d}">Remove</button></li>`).join('')}</ul>` : ''}
      </section>

      <section class="card"><h3>Intention</h3>
        <textarea data-bind="intention" rows="3" placeholder="This Ramadan, I want to…">${esc(state.intention)}</textarea></section>

      <section class="card"><h3>Make peace</h3>
        <p class="muted">People you need to reconcile with or ask forgiveness from. Only you can see this.</p>
        <ul class="list">${state.mend.map((m) => `<li class="${m.done ? 'done' : ''}">
          <button class="check ${m.done ? 'on' : ''}" data-action="mendToggle" data-id="${m.id}" aria-label="Reached out">${m.done ? '✓' : ''}</button>
          <span>${esc(m.name)}</span><button class="link" data-action="mendRemove" data-id="${m.id}">Remove</button></li>`).join('')}</ul>
        <form class="add" data-form="mend"><input name="text" placeholder="A name" autocomplete="off"><button class="btn sm">Add</button></form></section>

      <section class="card"><h3>My dua list</h3>
        <p class="muted">Gather them now, so they’re ready for the last ten nights.</p>
        <ul class="list">${state.duas.map((d) => `<li><span>${esc(d.text)}</span><button class="link" data-action="duaRemove" data-id="${d.id}">Remove</button></li>`).join('')}</ul>
        <form class="add" data-form="dua"><input name="text" placeholder="Ya Allah…" autocomplete="off"><button class="btn sm">Add</button></form></section>

      <section class="card"><h3>My Ramadan day</h3>
        <p class="muted">Plan the shape of your days now. It shows on Today during Ramadan.</p>
        ${[['suhoor', 'Suhoor', 'Wake at 4:30, eat, pray Fajr'], ['sleep', 'Sleep', 'Nap after Dhuhr, sleep by 11'],
          ['work', 'Work or study', 'Start early, leave by 4. Time off for the last ten'],
          ['iftar', 'Iftar', 'Simple meals, cooked in batches on the weekend'],
          ['quran', 'Quran time', 'After Fajr and after Asr'], ['night', 'Nights', 'Taraweeh at the masjid']]
          .map(([k, label, ph]) => `<label>${label}<input data-bind="plan.${k}" value="${esc(state.plan[k])}" placeholder="${esc(ph)}"></label>`).join('')}
      </section>
    </main>`;
}

// ---------- measure ----------

function sparkline(m) {
  const e = sortedEntries(m);
  if (e.length < 2) return '';
  const W = 320;
  const H = 70;
  const vals = e.map((x) => x.value);
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const t0 = fromISO(e[0].date).getTime();
  const t1 = fromISO(e[e.length - 1].date).getTime();
  const x = (d) => 6 + ((fromISO(d).getTime() - t0) / Math.max(1, t1 - t0)) * (W - 12);
  const y = (v) => 6 + (1 - (v - min) / Math.max(1e-9, max - min)) * (H - 12);
  const pts = e.map((p) => `${x(p.date).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ');
  const lastP = e[e.length - 1];
  return `<svg class="spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${esc(m.name)} over time">
      <polyline points="${pts}" fill="none" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke"/>
      <circle cx="${x(lastP.date)}" cy="${y(lastP.value)}" r="3.5" fill="currentColor"/></svg>
    <div class="spark-labels"><span>${esc(shortDay(fromISO(e[0].date)))} · ${esc(formatValue(e[0].value, m.unit))}</span>
      <span>low ${esc(formatValue(min, m.unit))} · high ${esc(formatValue(max, m.unit))}</span></div>`;
}

function measureCard(m) {
  const i = state.measures.indexOf(m);
  const e = sortedEntries(m);
  const last = e[e.length - 1];
  const first = e[0];
  const diff = last && first ? round2(last.value - first.value) : 0;
  const editing = ui.mEdit === m.id;
  return `<section class="card measure ${m.status === 'paused' ? 'paused' : ''}">
    <div class="card-head"><h3>${esc(m.name)}</h3>
      <span class="row tiny-links"><button class="link" data-action="mEdit" data-id="${m.id}">${editing ? 'Done' : 'Edit'}</button>
      <button class="link" data-action="mPause" data-id="${m.id}">${m.status === 'paused' ? 'Resume' : 'Pause'}</button>
      <button class="link danger" data-action="mDelete" data-id="${m.id}">${ui.armed === `m${m.id}` ? 'Tap again to delete' : 'Delete'}</button></span></div>
    ${editing ? `<div class="levels"><label>Name<input data-bind="measures.${i}.name" value="${esc(m.name)}"></label>
      <label>Unit<input data-bind="measures.${i}.unit" value="${esc(m.unit)}"></label>
      <label>Area<select data-bind="measures.${i}.areaId">${areaOptions(m.areaId)}</select></label>
      <label>Better when it goes<select data-bind="measures.${i}.direction"><option value="up" ${m.direction !== 'down' ? 'selected' : ''}>Up</option><option value="down" ${m.direction === 'down' ? 'selected' : ''}>Down</option></select></label></div>` : ''}
    ${last ? `<div class="label">Current</div><p class="measure-value">${esc(formatValue(last.value, m.unit))}</p>
      ${diff ? `<p class="change ${goodChange(m, diff) ? 'good' : ''}">${diff > 0 ? '↑' : '↓'} ${esc(formatValue(Math.abs(diff), m.unit))} since ${esc(shortDay(fromISO(first.date)))}</p>` : ''}
      <p class="fine">Last reading ${esc(formatDay(fromISO(last.date)))}</p>` : '<p class="muted">No readings yet. Record your starting point.</p>'}
    <div class="spark-wrap">${sparkline(m)}</div>
    ${m.status === 'paused' ? '<p class="muted">Paused. Your history is kept.</p>' : `<form class="add record" data-form="reading" data-id="${m.id}">
      <input name="value" type="number" step="any" inputmode="decimal" placeholder="New value" required aria-label="New value">
      <input name="date" type="date" value="${todayIso()}" aria-label="Date">
      <button class="btn sm primary">Record</button></form>`}
    ${e.length ? `<details class="history"><summary>History (${e.length})</summary><ul class="dates">${[...e].reverse().map((x) => `<li>${esc(formatDay(fromISO(x.date)))} · ${esc(formatValue(x.value, m.unit))}
      <button class="link" data-action="readingRemove" data-id="${m.id}" data-entry="${x.id}">Remove</button></li>`).join('')}</ul></details>` : ''}
  </section>`;
}

function viewMeasure() {
  const groups = state.areas.map((a) => {
    const ms = state.measures.filter((m) => m.areaId === a.id);
    if (!ms.length) return '';
    return `<h3 class="area-title">${esc(a.name)}</h3>${ms.map(measureCard).join('')}`;
  }).join('');
  const have = new Set(state.measures.map((m) => m.name));
  const sugg = MEASURE_SUGGESTIONS.filter((x) => !have.has(x.name));
  return `${demoBanner()}<header class="page-head"><h1>Measure</h1>
      <p class="muted">The numbers you want to move, and how they’ve moved. Record them as often as you like.</p></header>
    <main class="page">
      ${groups || '<section class="card"><p class="muted">Nothing measured yet. Add something that matters to you, like how much Quran you’ve memorized.</p></section>'}
      <section class="card"><h3>Add a measurement</h3>
        ${sugg.length ? `<div class="chips">${sugg.map((x) => `<button class="chip" data-action="mSuggest" data-name="${esc(x.name)}"><strong>${esc(x.name)}</strong><span>${esc(x.unit)}</span></button>`).join('')}</div>` : ''}
        <form class="add-task" data-form="measure">
          <input name="text" placeholder="Or name your own, e.g. Surahs memorized" autocomplete="off">
          <div class="row"><input name="unit" placeholder="Unit, e.g. pages" autocomplete="off">
            <select name="area" aria-label="Area">${areaOptions(state.areas[0]?.id)}</select>
            <select name="direction" aria-label="Better when it goes"><option value="up">Better going up</option><option value="down">Better going down</option></select></div>
          <button class="btn sm primary">Add measurement</button>
        </form></section>
    </main>`;
}

// ---------- recaps ----------

function tenRange(shift) {
  const now = today();
  let sy = seasonYearOf(now, off());
  let r = seasonRange(sy, off());
  let k;
  if (now < r.ramadan) { sy -= 1; k = 2; } else k = Math.min(2, Math.floor(daysBetween(r.ramadan, now) / 10));
  const g = sy * 3 + k + shift;
  sy = Math.floor(g / 3);
  k = g - sy * 3;
  r = seasonRange(sy, off());
  const start = addDays(r.ramadan, k * 10);
  const end = k === 2 ? r.ramadanEnd : addDays(start, 9);
  return { start, end, label: `${['First ten days', 'Middle ten days', 'Last ten nights'][k]} · Ramadan ${sy}` };
}

function recapRange(kind, shift) {
  const now = today();
  if (kind === 'week') {
    const start = addDays(mondayOf(now), shift * 7);
    return { start, end: addDays(start, 6), label: `${shortDay(start)} – ${shortDay(addDays(start, 6))}`, noun: 'this week' };
  }
  if (kind === 'month') {
    let r = monthRange(now, off());
    for (let i = 0; i < Math.abs(shift); i++) r = monthRange(addDays(shift < 0 ? r.start : r.end, shift < 0 ? -1 : 1), off());
    return { ...r, noun: `in ${r.label.split(' ')[0]}` };
  }
  if (kind === 'ten') return { ...tenRange(shift), noun: 'in these ten days' };
  const sy = seasonYearOf(now, off()) + shift;
  const r = seasonRange(sy, off());
  return { start: r.rajab, end: r.end, sy, label: `Ramadan ${sy} season`, noun: 'this season' };
}

function viewRecaps() {
  const kinds = [['week', 'Week'], ['month', 'Month'], ['ten', 'Ten nights'], ['season', 'Season'], ['years', 'Years']];
  const tabs = `<div class="seg-tabs wrap">${kinds.map(([k, l]) => `<button class="${ui.recap === k ? 'on' : ''}" data-action="recap" data-k="${k}">${l}</button>`).join('')}</div>`;
  let body;
  if (ui.recap === 'years') body = yearsRecap();
  else {
    const r = recapRange(ui.recap, ui.rshift);
    const canNext = recapRange(ui.recap, ui.rshift + 1).start <= today();
    body = `<div class="period-nav"><button class="btn ghost sm arrow" data-action="rshift" data-d="-1" aria-label="Previous">←</button>
      <span>${esc(r.label)}</span><button class="btn ghost sm arrow" data-action="rshift" data-d="1" ${canNext ? '' : 'disabled'} aria-label="Next">→</button></div>
      ${recapBody(r)}`;
  }
  return `${demoBanner()}<header class="page-head"><h1>Recaps</h1>
      <p class="muted">Written for you from your check-ins, measurements, reflections and memories. Nothing to fill in.</p></header>
    <main class="page">${tabs}${body}</main>`;
}

function recapBody(r) {
  const now = today();
  const st = periodStats(state, r.start, r.end, now);
  const fIso = toISO(r.start);
  const tIso = toISO(r.end);
  const sentence = st.due === 0 ? 'Nothing was tracked in this period.'
    : st.pct >= 80 ? `You kept ${st.pct}% of your habits ${r.noun}. Masha’Allah, protect it.`
    : st.pct >= 50 ? `You kept ${st.pct}% of your habits ${r.noun}. Steady. Small days count.`
    : `You kept ${st.pct}% of your habits ${r.noun}. Look at what got in the way below, and make tomorrow smaller.`;
  const best = [...st.rows].filter((x) => x.due >= 3).sort((a, b) => b.pct - a.pct);
  const notes = Object.entries(state.log).filter(([d, e]) => d >= fIso && d <= tIso && e.reflection).sort(([a], [b]) => (a < b ? 1 : -1));
  const worked = uniqueBy(notes.filter(([, e]) => e.reflection.worked?.trim()), ([, e]) => e.reflection.worked).slice(0, 6);
  const blocked = uniqueBy(notes.filter(([, e]) => e.reflection.blocked?.trim()), ([, e]) => e.reflection.blocked).slice(0, 6);
  const measures = state.measures.map((m) => ({ m, ch: measureChange(m, r.start, r.end) })).filter((x) => x.ch && x.ch.count);
  const mems = state.memories.filter((m) => m.date >= fIso && m.date <= tIso).sort((a, b) => (a.date < b.date ? -1 : 1));
  const memDate = tIso < todayIso() ? tIso : todayIso();
  const tasksDone = state.tasks.filter((t) => t.done && t.doneAt >= fIso && t.doneAt <= tIso).length;

  return `<section class="card"><h3>Summary</h3>
      <div class="summary"><div><span class="label">Completed</span><strong>${st.done}</strong></div>
        <div><span class="label">Missed</span><strong class="muted">${st.missed}</strong></div>
        <div><span class="label">Consistency</span><strong>${pct(st.pct)}</strong></div>
        ${tasksDone ? `<div><span class="label">Prep done</span><strong>${tasksDone}</strong></div>` : ''}</div>
      <p>${esc(sentence)}</p>
      ${best.length > 1 ? `<p class="muted">Strongest: <b>${esc(best[0].h.title)}</b> (${best[0].pct}%). Needs care: <b>${esc(best[best.length - 1].h.title)}</b> (${best[best.length - 1].pct}%).</p>` : ''}
    </section>
    ${r.sy ? `<section class="card"><h3>Through the stages</h3>${stageTable(r.sy)}</section>` : ''}
    ${st.rows.length ? `<section class="card"><h3>Consistency</h3><ul class="stats">${st.rows.map((x) => `<li>
      <div class="row-between"><strong>${esc(x.h.title)}</strong><span class="muted">${pct(x.pct)}</span></div>
      <div class="bar"><div class="full" style="width:${(x.full / x.due) * 100}%"></div><div class="small" style="width:${(x.small / x.due) * 100}%"></div></div>
      <span class="muted">${x.done} of ${x.due}${x.small ? ` · ${x.small} small` : ''}</span></li>`).join('')}</ul></section>` : ''}
    ${measures.length ? `<section class="card"><h3>Measurements</h3><ul class="list">${measures.map(({ m, ch }) => `<li><span>${esc(m.name)}
      <small>${esc(formatValue(ch.start, m.unit))} → ${esc(formatValue(ch.end, m.unit))}</small></span>
      <b class="change ${goodChange(m, ch.diff) ? 'good' : ''}">${ch.diff === 0 ? 'No change' : `${ch.diff > 0 ? '↑' : '↓'} ${esc(formatValue(Math.abs(round2(ch.diff)), m.unit))}`}</b></li>`).join('')}</ul></section>` : ''}
    <section class="card"><h3>What you learned</h3>
      ${worked.length || blocked.length ? `
        ${worked.length ? `<div class="label">What worked</div><ul class="lessons">${worked.map(([d, e]) => `<li>${esc(e.reflection.worked)} <small>${esc(shortDay(fromISO(d)))}</small></li>`).join('')}</ul>` : ''}
        ${blocked.length ? `<div class="label">What got in the way</div><ul class="lessons warn">${blocked.map(([d, e]) => `<li>${esc(e.reflection.blocked)} <small>${esc(shortDay(fromISO(d)))}</small></li>`).join('')}</ul>` : ''}`
        : '<p class="muted">Your nightly reflections from this period will appear here.</p>'}
    </section>
    <section class="card"><h3>Memories</h3><p class="muted">Moments from this period you want to remember.</p>
      ${mems.length ? `<ul class="list">${mems.map((m) => `<li><span>${esc(m.text)}<small>${esc(formatDay(fromISO(m.date)))}</small></span>
        <button class="link" data-action="memRemove" data-id="${m.id}">Remove</button></li>`).join('')}</ul>` : ''}
      ${r.start <= now ? `<form class="add" data-form="memory" data-date="${memDate}"><input name="text" placeholder="+ Add a memory" autocomplete="off"><button class="btn sm">Add</button></form>` : ''}
    </section>`;
}

function yearsRecap() {
  const now = today();
  const cur = seasonYearOf(now, off());
  const first = state.createdAt ? seasonYearOf(fromISO(state.createdAt), off()) : cur;
  const seasons = [];
  for (let sy = cur; sy >= first; sy--) {
    const r = seasonRange(sy, off());
    const nextRajab = seasonRange(sy + 1, off()).rajab;
    const span = (a, b) => (a > now ? null : periodStats(state, a, b, now).pct);
    seasons.push({ sy, prep: span(r.rajab, addDays(r.ramadan, -1)), ramadan: span(r.ramadan, r.ramadanEnd),
      shawwal: span(r.shawwal, r.end), after: span(addDays(r.end, 1), addDays(nextRajab, -1)) });
  }
  const [a, b] = seasons;
  let compare = '';
  if (a && b) {
    const bits = [['prep', 'Preparation'], ['ramadan', 'Ramadan'], ['shawwal', 'Shawwal']]
      .filter(([k]) => a[k] != null && b[k] != null)
      .map(([k, l]) => `${l}: <b>${a[k]}%</b> this season, ${b[k]}% last season`);
    compare = bits.length ? `<ul class="lessons">${bits.map((x) => `<li>${x}</li>`).join('')}</ul>` : '';
  }
  const lastR = b ? seasonRange(b.sy, off()) : null;
  // What you wrote in last season's Shawwal: the moment habits started to slip.
  const lessons = lastR ? uniqueBy(Object.entries(state.log)
    .filter(([d, e]) => d >= toISO(lastR.shawwal) && d <= toISO(lastR.end) && e.reflection?.blocked?.trim())
    .sort(([x], [y]) => (x < y ? 1 : -1)), ([, e]) => e.reflection.blocked).slice(0, 4) : [];
  return `<section class="card"><h3>Season by season</h3>
      <p class="muted">Did you prepare, did you give Ramadan your best, and did you keep it? “Rest of year” is how much lasted after Shawwal.</p>
      <table class="stage-table years"><thead><tr><th></th><th>Prepared</th><th>Ramadan</th><th>Shawwal</th><th>Rest of year</th></tr></thead>
      <tbody>${seasons.map((x) => `<tr><th>${x.sy}</th>${['prep', 'ramadan', 'shawwal', 'after'].map((k) => `<td>${x[k] == null ? '<span class="muted">—</span>' : `<span class="pill p${Math.round(x[k] / 25)}">${x[k]}%</span>`}</td>`).join('')}</tr>`).join('')}</tbody></table>
      ${compare}
      ${seasons.length === 1 ? '<p class="muted">This is your first season. Next year, it will sit here next to this one, so you can see how far you’ve come.</p>' : ''}
    </section>
    ${lessons.length ? `<section class="card note-card"><div class="label">Lessons you wrote after last Ramadan</div>
      <ul class="lessons">${lessons.map(([d, e]) => `<li>${esc(e.reflection.blocked)}${e.reflection.tomorrow ? ` → <b>${esc(e.reflection.tomorrow)}</b>` : ''} <small>${esc(shortDay(fromISO(d)))}</small></li>`).join('')}</ul></section>` : ''}`;
}

// ---------- settings ----------

function viewSettings() {
  if (ui.edit) return habitEditor();
  const groups = [['active', 'Active', 'Showing on your dashboard and counting toward your history.'],
    ['ready', 'Ready later', 'Waiting until you’re ready. Nothing is tracked yet.'],
    ['paused', 'Paused', 'On hold. History kept.'], ['stopped', 'Stopped', 'No longer tracked. History kept.']];
  const since = (h) => (h.periods[0] ? ` · since ${shortDay(fromISO(h.periods[0].from))}` : h.startOn ? ` · starts ${shortDay(fromISO(h.startOn))}` : '');
  return `${demoBanner()}<header class="page-head"><h1>Settings</h1><p class="muted">Everything here saves on this device only.</p></header>
    <main class="page">
      <section class="card"><div class="card-head"><h3>Habits</h3><button class="btn sm primary" data-action="habitNew">+ Add habit</button></div>
        <p class="muted">Habits to build or cut back. Each one can grow from stage to stage, and you can pause or stop it without losing its history.</p>
        ${groups.map(([k, label, hint]) => {
          const hs = state.habits.filter((h) => (h.status || 'active') === k);
          if (!hs.length && k !== 'ready') return '';
          return `<div class="label group-label">${label} · ${hs.length}</div><p class="fine">${hint}</p>
            <ul class="list">${hs.map((h) => `<li><button class="habit-link" data-action="habitEdit" data-id="${h.id}">
              <strong>${esc(h.title)}</strong><small>${esc(areaName(h.areaId))} · ${h.kind === 'drop' ? 'Cutting back · ' : ''}${esc(freqLabel(h.freq))}${esc(since(h))}</small></button></li>`).join('')}</ul>`;
        }).join('')}
      </section>

      <section class="card"><h3>Life areas</h3>
        <p class="muted">Every habit, task and measurement belongs to an area. Rename, reorder, add or delete them.</p>
        <ul class="list">${state.areas.map((a, i) => {
          const used = state.habits.some((h) => h.areaId === a.id) || state.measures.some((m) => m.areaId === a.id) || state.tasks.some((t) => t.areaId === a.id);
          return `<li><input class="inline" data-bind="areas.${i}.name" value="${esc(a.name)}" aria-label="Area name">
            <button class="link" data-action="areaMove" data-id="${a.id}" data-d="-1" ${i === 0 ? 'disabled' : ''} aria-label="Move up">↑</button>
            <button class="link" data-action="areaMove" data-id="${a.id}" data-d="1" ${i === state.areas.length - 1 ? 'disabled' : ''} aria-label="Move down">↓</button>
            <button class="link danger" data-action="areaDelete" data-id="${a.id}" ${used || state.areas.length === 1 ? 'disabled title="Move or delete what’s in it first"' : ''}>${ui.armed === `a${a.id}` ? 'Sure?' : 'Delete'}</button></li>`;
        }).join('')}</ul>
        <form class="add" data-form="area"><input name="text" placeholder="New area, e.g. Character" autocomplete="off"><button class="btn sm">Add</button></form>
      </section>

      <section class="card"><h3>This season</h3>
        <label>Season title<input data-bind="season.title" value="${esc(state.season.title)}" placeholder="Ramadan ${seasonYearOf(today(), off())}"></label>
        <label>A line to remember<input data-bind="season.note" value="${esc(state.season.note)}" placeholder="e.g. Start small, keep what I build."></label>
      </section>

      <section class="card"><h3>Moon sighting</h3>
        <p class="muted">Dates follow the Umm al-Qura calendar. If your community starts the month on a different day, adjust it here.</p>
        <select data-bind="settings.offset" data-type="number" data-rerender>
          ${[[-1, 'One day earlier'], [0, 'Umm al-Qura'], [1, 'One day later']].map(([v, l]) => `<option value="${v}" ${off() === v ? 'selected' : ''}>${l}</option>`).join('')}
        </select></section>

      <section class="card"><h3>Your data</h3>
        <p class="muted">Saved only on this device. Save a backup so you never lose your season, and so next Ramadan can build on this one.</p>
        <div class="row"><button class="btn primary sm" data-action="export">Save a backup</button>
          <label class="btn ghost sm file">Restore a backup<input type="file" accept="application/json" data-change="import" hidden></label></div></section>

      <section class="card"><h3>Sample journey</h3>
        <p class="muted">See a full season, with last year next to this one, using made-up data.</p>
        ${demo ? '<button class="btn sm" data-action="exitSample">Exit the sample</button>' : '<button class="btn sm" data-action="enterSample">Open the sample journey</button>'}</section>

      <section class="card"><h3>${demo ? 'Reset the sample' : 'Start over'}</h3>
        <button class="btn danger sm" data-action="erase">${ui.armed === 'erase' ? 'Tap again to erase everything' : demo ? 'Reset the sample data' : 'Erase all my data'}</button></section>
    </main>`;
}

function habitEditor() {
  const d = ui.draft;
  const isNew = ui.edit === 'new';
  const stages = [['rajab', 'Rajab'], ['shaban', 'Shaʿban'], ['ramadan', 'Ramadan'], ['keep', 'Shawwal & after']];
  const f = d.freq;
  const status = d.status || 'active';
  const statusText = { active: 'Active', ready: 'Ready later', paused: 'Paused', stopped: 'Stopped' }[status];
  const statusActions = {
    active: [['paused', 'Pause'], ['stopped', 'Stop']], paused: [['active', 'Resume'], ['stopped', 'Stop']],
    stopped: [['active', 'Start again']], ready: [['active', 'Start now']],
  }[status];
  return `<header class="page-head"><button class="link" data-action="editCancel">← Back</button><h1>${isNew ? 'New habit' : 'Edit habit'}</h1></header>
    <main class="page"><section class="card editor">
      <div class="seg-tabs">${[['build', 'Build a habit'], ['drop', 'Cut back']].map(([k, l]) => `<button class="${d.kind === k ? 'on' : ''}" data-action="draftKind" data-k="${k}">${l}</button>`).join('')}</div>
      <label>Name<input data-draft="title" value="${esc(d.title)}" placeholder="${d.kind === 'drop' ? 'e.g. Social media' : 'e.g. Read Quran'}"></label>
      <label>Area<select data-draft="areaId">${areaOptions(d.areaId)}</select></label>
      <label>How often<select data-draft="freq.type" data-rerender>
        ${[['daily', 'Every day'], ['days', 'On certain days'], ['weekly', 'A number of times a week']].map(([k, l]) => `<option value="${k}" ${f.type === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      ${f.type === 'days' ? `<div class="weekdays">${[1, 2, 3, 4, 5, 6, 0].map((n) => `<button class="${(f.days || []).includes(n) ? 'on' : ''}" data-action="draftDay" data-n="${n}">${WEEKDAYS[n]}</button>`).join('')}</div>` : ''}
      ${f.type === 'weekly' ? `<label>Times a week<input type="number" min="1" max="7" data-draft="freq.times" data-type="number" value="${f.times || 1}"></label>` : ''}
      <h3 class="sub">How it grows through the season</h3>
      <p class="fine">${d.kind === 'drop' ? 'Your limit in each stage, getting smaller toward Ramadan.' : 'What “full” means in each stage.'} Leave a stage empty to rest the habit then, for example taraweeh only in Ramadan.</p>
      <div class="levels">${stages.map(([k, l]) => `<label>${l}<input data-draft="levels.${k}" value="${esc(d.levels[k])}"></label>`).join('')}</div>
      ${d.kind === 'drop' ? '' : `<label>Small version, for hard days<input data-draft="small" value="${esc(d.small)}" placeholder="e.g. 1 page"></label>`}
      <label>Niyyah (intention)<input data-draft="niyyah" value="${esc(d.niyyah)}" placeholder="e.g. To be closer to the words of Allah"></label>
      ${isNew ? `<h3 class="sub">When to start</h3>
        <select data-draft="start" data-rerender>
          ${[['now', 'Start today'], ['ready', 'Keep it ready for later'], ['ramadan', 'On the first day of Ramadan'], ['shawwal', 'After Eid (1 Shawwal)'], ['date', 'On a date…']].map(([k, l]) => `<option value="${k}" ${d.start === k ? 'selected' : ''}>${l}</option>`).join('')}
        </select>
        ${d.start === 'date' ? `<input type="date" data-draft="startDate" value="${esc(d.startDate || '')}" aria-label="Start date">` : ''}`
      : `<h3 class="sub">Status: ${statusText}</h3>
        <p class="fine">${d.periods?.length ? `Tracked since ${esc(formatDay(fromISO(d.periods[0].from)))}. ` : ''}${d.startOn ? `Starts ${esc(formatDay(fromISO(d.startOn)))}. ` : ''}Pausing or stopping keeps all your history.</p>
        <div class="row">${statusActions.map(([k, l]) => `<button class="btn sm" data-action="habitStatus" data-s="${k}">${l}</button>`).join('')}</div>`}
      <div class="row editor-actions"><button class="btn primary" data-action="editSave" ${d.title.trim() ? '' : 'disabled'}>${isNew ? 'Add habit' : 'Save'}</button>
        <button class="btn ghost" data-action="editCancel">Cancel</button></div>
      ${isNew ? '' : `<button class="link danger" data-action="habitDelete">${ui.armed === 'habit' ? 'Tap again: this deletes its history too' : 'Delete this habit and its history'}</button>`}
    </section></main>`;
}

// ---------- render ----------

const root = document.getElementById('app');

function nav() {
  const tabs = [['today', 'Today', '☀'], ['prepare', 'Prepare', '✎'], ['measure', 'Measure', '↗'], ['recaps', 'Recaps', '◔'], ['settings', 'Settings', '⚙']];
  return `<nav class="tabs">${tabs.map(([k, label, icon]) => `<button class="${ui.tab === k ? 'on' : ''}" data-action="tab" data-tab="${k}">
    <span aria-hidden="true">${icon}</span>${label}</button>`).join('')}</nav>`;
}

function render() {
  if (!state.setupDone) {
    root.innerHTML = viewSetup();
    return;
  }
  const views = { today: viewToday, prepare: viewPrepare, measure: viewMeasure, recaps: viewRecaps, settings: viewSettings };
  root.innerHTML = `<div class="shell">${views[ui.tab]()}</div>${nav()}`;
}

function rerender(scrollTop = false) {
  const y = window.scrollY;
  render();
  window.scrollTo(0, scrollTop ? 0 : y);
}

// ---------- actions ----------

function cycleMark(id, iso) {
  const order = [null, 'full', 'small', 'none'];
  const cur = markOf(state, iso, id);
  setPath(state, `log.${iso}.habits.${id}`, order[(order.indexOf(cur) + 1) % order.length]);
}

function switchMode(toSample) {
  demo = toSample;
  if (toSample) localStorage.setItem(MODE_KEY, 'sample');
  else localStorage.removeItem(MODE_KEY);
  state = load();
  autoStart(state, today());
  Object.assign(ui, { tab: 'today', period: 'today', shift: 0, recap: 'week', rshift: 0, step: 0, edit: null, draft: null, armed: null });
  rerender(true);
}

const actions = {
  tab(el) { Object.assign(ui, { tab: el.dataset.tab, shift: 0, edit: null, armed: null }); rerender(true); },
  period(el) { ui.period = el.dataset.p; ui.shift = 0; rerender(); },
  shift(el) { ui.shift += Number(el.dataset.d); if (ui.period === 'today') ui.shift = Math.min(0, ui.shift); rerender(); },
  shiftReset() { ui.shift = 0; rerender(); },
  recap(el) { ui.recap = el.dataset.k; ui.rshift = 0; rerender(); },
  rshift(el) { ui.rshift += Number(el.dataset.d); rerender(); },

  enterSample() { switchMode(true); },
  exitSample() { switchMode(false); },
  setupNext() { ui.step++; rerender(true); },
  setupBack() { ui.step = Math.max(0, ui.step - 1); rerender(true); },
  setStart(el) {
    state.starting = el.dataset.id;
    ui.pick = new Set(STARTING.find((o) => o.id === state.starting).picks);
    save(); ui.step++; rerender(true);
  },
  togglePick(el) { const id = el.dataset.id; ui.pick.has(id) ? ui.pick.delete(id) : ui.pick.add(id); rerender(); },
  toggleCut(el) { const id = el.dataset.id; ui.cut.has(id) ? ui.cut.delete(id) : ui.cut.add(id); rerender(); },
  finishSetup() {
    const gentle = STARTING.find((o) => o.id === state.starting)?.gentle;
    const from = todayIso();
    state.habits = [
      ...TEMPLATES.filter((t) => ui.pick.has(t.id)).map((t) => habitFrom(t, state.areas, { gentle, from })),
      ...CUTBACKS.filter((t) => ui.cut.has(t.id)).map((t) => habitFrom(t, state.areas, { from })),
    ];
    state.focusId = state.habits[0]?.id || null;
    state.setupDone = true;
    state.createdAt = from;
    save(); ui.tab = 'today'; rerender(true);
  },

  mark(el) {
    const { id, v, date } = el.dataset;
    setPath(state, `log.${date}.habits.${id}`, markOf(state, date, id) === v ? null : v);
    save(); rerender();
  },
  cell(el) { cycleMark(el.dataset.id, el.dataset.date); save(); rerender(); },
  focus(el) { state.focusId = el.dataset.id; save(); rerender(); },
  owed(el) { state.fasts.owed = Math.max(state.fasts.made.length, state.fasts.owed + Number(el.dataset.d)); save(); rerender(); },
  fastLog(el) { if (!state.fasts.made.includes(el.dataset.date)) state.fasts.made.push(el.dataset.date); save(); rerender(); },
  fastUndo(el) { state.fasts.made = state.fasts.made.filter((d) => d !== el.dataset.date); save(); rerender(); },
  taskToggle(el) {
    const t = findBy(state.tasks, el.dataset.id);
    if (t) { t.done = !t.done; t.doneAt = t.done ? todayIso() : null; }
    save(); rerender();
  },
  taskRemove(el) { state.tasks = state.tasks.filter((t) => t.id !== el.dataset.id); save(); rerender(); },
  mendToggle(el) { const m = findBy(state.mend, el.dataset.id); if (m) m.done = !m.done; save(); rerender(); },
  mendRemove(el) { state.mend = state.mend.filter((m) => m.id !== el.dataset.id); save(); rerender(); },
  duaRemove(el) { state.duas = state.duas.filter((d) => d.id !== el.dataset.id); save(); rerender(); },
  memRemove(el) { state.memories = state.memories.filter((m) => m.id !== el.dataset.id); save(); rerender(); },

  mEdit(el) { ui.mEdit = ui.mEdit === el.dataset.id ? null : el.dataset.id; rerender(); },
  mPause(el) { const m = findBy(state.measures, el.dataset.id); m.status = m.status === 'paused' ? 'active' : 'paused'; save(); rerender(); },
  mDelete(el) {
    const key = `m${el.dataset.id}`;
    if (ui.armed !== key) { ui.armed = key; rerender(); return; }
    state.measures = state.measures.filter((m) => m.id !== el.dataset.id); ui.armed = null; save(); rerender();
  },
  mSuggest(el) {
    const x = MEASURE_SUGGESTIONS.find((s) => s.name === el.dataset.name);
    const areaId = state.areas.find((a) => a.key === x.area)?.id || state.areas[0].id;
    state.measures.push({ id: uid(), name: x.name, unit: x.unit, direction: x.direction, areaId, status: 'active', entries: [] });
    save(); rerender();
  },
  readingRemove(el) {
    const m = findBy(state.measures, el.dataset.id);
    m.entries = m.entries.filter((x) => x.id !== el.dataset.entry); save(); rerender();
  },

  habitNew() {
    ui.edit = 'new';
    ui.draft = { title: '', kind: 'build', areaId: state.areas[0]?.id, freq: { type: 'daily', days: [1, 4], times: 3 },
      levels: { rajab: '', shaban: '', ramadan: '', keep: '' }, small: '', niyyah: '', start: 'now', startDate: '' };
    rerender(true);
  },
  habitEdit(el) {
    const h = findBy(state.habits, el.dataset.id);
    ui.edit = h.id;
    ui.draft = JSON.parse(JSON.stringify(h));
    ui.draft.freq = { days: [1, 4], times: 3, ...ui.draft.freq };
    rerender(true);
  },
  editCancel() { ui.edit = null; ui.draft = null; ui.armed = null; rerender(true); },
  draftKind(el) { ui.draft.kind = el.dataset.k; rerender(); },
  draftDay(el) {
    const n = Number(el.dataset.n);
    const days = new Set(ui.draft.freq.days || []);
    days.has(n) ? days.delete(n) : days.add(n);
    ui.draft.freq.days = [...days];
    rerender();
  },
  habitStatus(el) {
    const h = findBy(state.habits, ui.edit);
    setStatus(h, el.dataset.s, todayIso());
    ui.draft.status = h.status;
    ui.draft.periods = JSON.parse(JSON.stringify(h.periods));
    ui.draft.startOn = h.startOn;
    save(); rerender();
  },
  editSave() {
    const d = ui.draft;
    const fields = { title: d.title.trim(), kind: d.kind, areaId: d.areaId, freq: d.freq, levels: d.levels, small: d.small, niyyah: d.niyyah };
    if (d.freq.type === 'days' && !(d.freq.days || []).length) d.freq.type = 'daily';
    if (ui.edit === 'new') {
      const s = season(today(), off());
      const h = { id: uid(), tpl: null, ...fields, status: 'active', startOn: null, periods: [] };
      const nextRamadan = s.phase === 'ramadan' || s.phase === 'shawwal' ? seasonRange(s.sy + 1, off()).ramadan : s.range.ramadan;
      const nextShawwal = s.phase === 'shawwal' ? seasonRange(s.sy + 1, off()).shawwal : s.range.shawwal;
      if (d.start === 'now') h.periods.push({ from: todayIso(), to: null });
      else {
        h.status = 'ready';
        h.startOn = d.start === 'ramadan' ? toISO(nextRamadan) : d.start === 'shawwal' ? toISO(nextShawwal) : d.start === 'date' && d.startDate ? d.startDate : null;
      }
      if (!Object.values(h.levels).some((v) => v.trim())) h.levels = { rajab: 'Do it', shaban: 'Do it', ramadan: 'Do it', keep: 'Do it' };
      state.habits.push(h);
      autoStart(state, today());
    } else {
      Object.assign(findBy(state.habits, ui.edit), fields);
    }
    ui.edit = null; ui.draft = null; save(); rerender(true);
  },
  habitDelete() {
    if (ui.armed !== 'habit') { ui.armed = 'habit'; rerender(); return; }
    state.habits = state.habits.filter((h) => h.id !== ui.edit);
    if (state.focusId === ui.edit) state.focusId = state.habits[0]?.id || null;
    ui.edit = null; ui.draft = null; ui.armed = null; save(); rerender(true);
  },

  areaMove(el) {
    const i = state.areas.findIndex((a) => a.id === el.dataset.id);
    const j = i + Number(el.dataset.d);
    if (j < 0 || j >= state.areas.length) return;
    [state.areas[i], state.areas[j]] = [state.areas[j], state.areas[i]];
    save(); rerender();
  },
  areaDelete(el) {
    const key = `a${el.dataset.id}`;
    if (ui.armed !== key) { ui.armed = key; rerender(); return; }
    state.areas = state.areas.filter((a) => a.id !== el.dataset.id); ui.armed = null; save(); rerender();
  },

  export() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `ramadan-season-backup-${todayIso()}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  },
  erase() {
    if (ui.armed !== 'erase') { ui.armed = 'erase'; rerender(); return; }
    localStorage.removeItem(demo ? DEMO_KEY : KEY);
    state = load();
    Object.assign(ui, { tab: 'today', period: 'today', shift: 0, step: 0, pick: new Set(), cut: new Set(), armed: null });
    rerender(true);
  },
};

function dueFromChoice(choice, date) {
  const now = today();
  if (choice === 'date' && date) return date;
  if (choice === 'week') return toISO(addDays(mondayOf(now), 6));
  if (choice === 'month') return toISO(monthRange(now, off()).end);
  const s = season(now, off());
  const ram = s.phase === 'ramadan' || s.phase === 'shawwal' ? seasonRange(s.sy + 1, off()).ramadan : s.range.ramadan;
  return toISO(addDays(ram, -1));
}

const forms = {
  mend(fd) { state.mend.push({ id: uid(), name: fd.text, done: false }); },
  dua(fd) { state.duas.push({ id: uid(), text: fd.text }); },
  area(fd) { state.areas.push({ id: uid(), key: null, name: fd.text }); },
  task(fd) {
    state.tasks.push({ id: uid(), areaId: fd.area, text: fd.text, suggested: false, done: false, doneAt: null,
      due: dueFromChoice(fd.date ? 'date' : fd.due, fd.date) });
  },
  memory(fd, form) { state.memories.push({ id: uid(), date: form.dataset.date, text: fd.text }); },
  measure(fd) {
    state.measures.push({ id: uid(), name: fd.text, unit: (fd.unit || '').trim(), areaId: fd.area,
      direction: fd.direction || 'up', status: 'active', entries: [] });
  },
  reading(fd, form) {
    const v = parseFloat(fd.value);
    if (Number.isNaN(v)) return;
    findBy(state.measures, form.dataset.id).entries.push({ id: uid(), date: fd.date || todayIso(), value: v });
  },
};

root.addEventListener('click', (e) => {
  const el = e.target.closest('[data-action]');
  if (!el || el.disabled) return;
  if (el.closest('form') && el.tagName === 'BUTTON') e.preventDefault();
  if (ui.armed && !['erase', 'mDelete', 'areaDelete', 'habitDelete'].includes(el.dataset.action)) ui.armed = null;
  actions[el.dataset.action]?.(el, e);
});

function onField(e) {
  const el = e.target;
  const val = el.dataset.type === 'number' ? Number(el.value) : el.value;
  if (el.dataset.bind) { setPath(state, el.dataset.bind, val); save(); }
  else if (el.dataset.draft && ui.draft) {
    setPath(ui.draft, el.dataset.draft, val);
    const btn = root.querySelector('[data-action="editSave"]');
    if (btn) btn.disabled = !ui.draft.title.trim();
  } else return;
  if (e.type === 'change' && el.hasAttribute('data-rerender')) rerender();
}
root.addEventListener('input', onField);

root.addEventListener('submit', (e) => {
  e.preventDefault();
  const form = e.target;
  const fd = Object.fromEntries(new FormData(form).entries());
  if (fd.text !== undefined) fd.text = fd.text.trim();
  if (fd.text === '' ) return;
  forms[form.dataset.form]?.(fd, form);
  save(); rerender();
  root.querySelector(`[data-form="${form.dataset.form}"] input`)?.focus();
});

root.addEventListener('change', (e) => {
  const el = e.target;
  if (el.dataset.change === 'import' && el.files?.[0]) {
    el.files[0].text().then((txt) => {
      try {
        const data = JSON.parse(txt);
        if (!data || data.v !== 2 || !Array.isArray(data.habits)) throw new Error('bad');
        state = { ...freshState(today()), ...data };
        save(); ui.tab = 'today'; rerender(true);
      } catch {
        el.closest('.card').insertAdjacentHTML('beforeend', '<p class="note warn">That file isn’t a backup from this app.</p>');
      }
    });
    return;
  }
  onField(e);
});

render();
