import { AREAS, TEMPLATES, CUTBACKS, STARTING, PREP_TASKS } from './data.js';
import { season, PHASES, toISO, fromISO, addDays, daysBetween, formatDay } from './hijri.js';

// Everything is stored on this device only. Nothing is sent anywhere.
const KEY = 'ramadan-season:v1';

// ?date=YYYY-MM-DD pretends today is another day (for testing and demos).
const params = new URLSearchParams(location.search);
const today = () => (params.get('date') ? fromISO(params.get('date')) : new Date());

const ui = { tab: 'today', step: 0, dayOffset: 0, pick: new Set(), cut: new Set(), eraseArmed: false };

function fresh() {
  return {
    v: 1,
    setupDone: false,
    createdAt: null,
    starting: null,
    habits: [],
    focusId: null,
    log: {},
    fasts: { owed: 0, made: [] },
    intention: '',
    mend: [],
    duas: [],
    prep: PREP_TASKS.map((t) => ({ ...t, done: false })),
    plan: { suhoor: '', sleep: '', work: '', iftar: '', quran: '', night: '' },
    settings: { offset: 0 },
  };
}

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...fresh(), ...JSON.parse(raw) };
  } catch (e) { /* fall through to a fresh start */ }
  return fresh();
}

let state = load();
const save = () => localStorage.setItem(KEY, JSON.stringify(state));

// ---------- helpers ----------

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 9);
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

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

function habitFrom(t, gentle) {
  return {
    id: uid(), tpl: t.id, area: t.area, kind: t.kind || 'build', title: t.title,
    levels: { ...((gentle && t.gentle) || t.levels) }, small: t.small || '', niyyah: '',
  };
}

const levelFor = (h, s) => h.levels[s.target] || h.levels.keep || '';
const viewDate = () => addDays(today(), ui.dayOffset);
const entryFor = (iso) => state.log[iso] || {};

function markLabels(h) {
  return h.kind === 'drop'
    ? [['full', 'Kept to it'], ['small', 'Partly'], ['none', 'Not today']]
    : [['full', 'Full'], ['small', 'Small'], ['none', 'Not today']];
}

// ---------- shared pieces ----------

function seasonBar(s) {
  const idx = PHASES.findIndex((p) => p.key === s.phase);
  return `<div class="season-bar" aria-label="Season progress">
    ${PHASES.map((p, i) => `<div class="seg ${i < idx ? 'past' : ''} ${i === idx ? 'now' : ''}">
      <span>${p.label}</span></div>`).join('')}
  </div>`;
}

function hero(s) {
  let title;
  let sub;
  const r = s.daysToRamadan;
  if (s.phase === 'ramadan') {
    title = `Ramadan · Day ${s.ramadanDay}`;
    sub = s.lastTen ? 'The last ten nights. Give them everything.' : `${30 - s.ramadanDay} days left at most. Make each one count.`;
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
  return `<header class="hero">
    <div class="hero-top"><span class="hijri">${esc(s.hijriText)}</span><span class="moon" aria-hidden="true">☾</span></div>
    <h1>${esc(title)}</h1>
    <p>${esc(sub)}</p>
    ${seasonBar(s)}
  </header>`;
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
  const s = season(today(), state.settings.offset);
  return `<div class="welcome">
    <div class="moon big" aria-hidden="true">☾</div>
    <h1>Ramadan shouldn’t end at Eid.</h1>
    <p class="lead">Prepare in Rajab and Shaʿban, give Ramadan your best, and keep what you built.</p>
    <p class="muted">${plural(s.daysToRamadan, 'day')} until Ramadan.</p>
    <button class="btn primary wide" data-action="setupNext">Start preparing</button>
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
    : `${n} chosen. That’s a lot. Consider starting with fewer, you can add more later.`;
  return `<h2>What do you want to build?</h2>
    <p class="muted">Each habit grows through the season, starting small in Rajab.</p>
    ${AREAS.map((a) => {
      const items = TEMPLATES.filter((t) => t.area === a.key);
      return `<h3 class="area">${esc(a.label)}</h3><div class="chips">
        ${items.map((t) => {
          const lv = (gentle && t.gentle) || t.levels;
          return `<button class="chip ${ui.pick.has(t.id) ? 'on' : ''}" data-action="togglePick" data-id="${t.id}" aria-pressed="${ui.pick.has(t.id)}">
            <strong>${esc(t.title)}</strong>
            <span>${esc(lv.rajab)} → ${esc(lv.ramadan)}</span></button>`;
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

// ---------- today ----------

function viewToday() {
  const day = viewDate();
  const iso = toISO(day);
  const s = season(day, state.settings.offset);
  const entry = entryFor(iso);
  const marks = entry.habits || {};
  const focus = state.habits.find((h) => h.id === state.focusId) || state.habits[0];

  // Last night's note to self (looks back up to three days).
  let note = null;
  for (let i = 1; i <= 3 && !note; i++) {
    const t = entryFor(toISO(addDays(day, -i))).reflection?.tomorrow;
    if (t && t.trim()) note = { text: t, ago: i };
  }

  const dayNav = `<div class="daynav">
    <button class="btn ghost sm" data-action="day" data-d="-1" ${ui.dayOffset <= -6 ? 'disabled' : ''} aria-label="Previous day">‹</button>
    <span>${ui.dayOffset === 0 ? 'Today' : esc(formatDay(day))}</span>
    <button class="btn ghost sm" data-action="day" data-d="1" ${ui.dayOffset >= 0 ? 'disabled' : ''} aria-label="Next day">›</button>
  </div>`;

  const noteCard = note && ui.dayOffset === 0 ? `<section class="card note-card">
    <div class="label">${note.ago === 1 ? 'Your note from last night' : 'Your last note to yourself'}</div>
    <p>“${esc(note.text)}”</p></section>` : '';

  const focusCard = focus ? `<section class="card focus-card">
    <div class="label">Today’s focus</div>
    <h2>${esc(focus.title)}</h2>
    <p class="target">${esc(levelFor(focus, s))}</p>
    ${focus.small ? `<p class="small-note">Hard day? ${esc(focus.small)} still counts.</p>` : ''}
  </section>` : '';

  const done = state.habits.filter((h) => marks[h.id] === 'full' || marks[h.id] === 'small').length;

  const habitList = `<section class="card">
    <div class="card-head"><h3>Today’s habits</h3><span class="muted">${done} of ${state.habits.length}</span></div>
    <ul class="habits">
      ${state.habits.map((h) => `<li class="habit ${h.kind}">
        <div class="habit-text">
          <button class="star ${h.id === focus?.id ? 'on' : ''}" data-action="focus" data-id="${h.id}" aria-label="Make this today’s focus">★</button>
          <div><strong>${esc(h.title)}</strong>
          <span class="target">${h.kind === 'drop' ? 'Limit: ' : ''}${esc(levelFor(h, s))}</span>
          ${h.niyyah ? `<span class="niyyah">${esc(h.niyyah)}</span>` : ''}</div>
        </div>
        <div class="marks" role="group" aria-label="${esc(h.title)}">
          ${markLabels(h).map(([v, label]) => `<button class="mark ${v} ${marks[h.id] === v ? 'on' : ''}" data-action="mark" data-id="${h.id}" data-v="${v}" aria-pressed="${marks[h.id] === v}">${label}</button>`).join('')}
        </div>
      </li>`).join('')}
    </ul>
  </section>`;

  return `${hero(s)}
    <main class="page">
      ${dayNav}
      ${noteCard}
      ${focusCard}
      ${fastsCard(s, iso)}
      ${s.phase === 'ramadan' ? planCard() : ''}
      ${habitList}
      ${prepCard(s)}
      ${reflectCard(iso, entry)}
    </main>`;
}

function fastsCard(s, iso) {
  const { owed, made } = state.fasts;
  const left = Math.max(0, owed - made.length);
  if (!owed || s.phase === 'ramadan' || s.phase === 'shawwal') return '';
  if (left === 0) {
    return `<section class="card ok-card"><div class="label">Make-up fasts</div>
      <p><strong>All ${owed} made up.</strong> Alhamdulillah.</p></section>`;
  }
  const days = Math.max(0, s.daysToRamadan);
  const perWeek = days > 0 ? left / (days / 7) : left;
  const pace = days <= 0 ? 'Ramadan is here.'
    : perWeek <= 1 ? `About one every ${Math.max(1, Math.floor(days / left))} days keeps you on track.`
    : `About ${Math.ceil(perWeek)} a week keeps you on track.`;
  const urgent = days <= 30 || perWeek > 2;
  const loggedToday = made.includes(iso);
  return `<section class="card fasts-card ${urgent ? 'urgent' : ''}">
    <div class="label">Make-up fasts</div>
    <p class="big-num">${left} <span>left · ${plural(days, 'day')} until Ramadan</span></p>
    <p>${pace}${urgent ? ' Don’t leave these to the last week.' : ' Mondays and Thursdays are good days.'}</p>
    ${loggedToday
      ? `<button class="btn ghost sm" data-action="fastUndo" data-date="${iso}">Fasted this day ✓ · Undo</button>`
      : `<button class="btn primary sm" data-action="fastLog" data-date="${iso}">I made up a fast this day</button>`}
  </section>`;
}

function prepCard(s) {
  if (s.phase === 'ramadan' || s.phase === 'shawwal') return '';
  const cur = s.phase === 'shaban' ? 1 : 0;
  const rank = { rajab: 0, shaban: 1 };
  const next = state.prep.find((t) => !t.done && (rank[t.when] ?? 0) <= cur);
  const total = state.prep.length;
  const doneN = state.prep.filter((t) => t.done).length;
  if (!next) {
    return `<section class="card"><div class="label">Getting ready</div>
      <p>${doneN} of ${total} prep steps done. More open up in Shaʿban.</p>
      <button class="btn ghost sm" data-action="tab" data-tab="prepare">See everything</button></section>`;
  }
  return `<section class="card prep-card">
    <div class="label">One step to get ready · ${esc(next.area)}</div>
    <p class="prep-text">${esc(next.text)}</p>
    <div class="row">
      <button class="btn primary sm" data-action="prepToggle" data-id="${next.id}">Done</button>
      <button class="btn ghost sm" data-action="tab" data-tab="prepare">${doneN} of ${total} done · See all</button>
    </div>
  </section>`;
}

function planCard() {
  const p = state.plan;
  const rows = [['Suhoor', p.suhoor], ['Sleep', p.sleep], ['Work', p.work], ['Iftar', p.iftar], ['Quran', p.quran], ['Night', p.night]]
    .filter(([, v]) => v && v.trim());
  if (!rows.length) return '';
  return `<section class="card"><div class="label">My Ramadan day</div>
    <dl class="plan">${rows.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl></section>`;
}

function reflectCard(iso, entry) {
  const r = entry.reflection || {};
  const hour = new Date().getHours();
  const evening = ui.dayOffset < 0 || hour >= 17;
  return `<section class="card reflect ${evening ? 'evening' : ''}">
    <div class="label">${ui.dayOffset < 0 ? 'Looking back on this day' : 'Tonight'}</div>
    <h3>How did today go?</h3>
    <label>What worked?
      <textarea data-bind="log.${iso}.reflection.worked" rows="2" placeholder="e.g. Reading right after Fajr">${esc(r.worked)}</textarea></label>
    <label>What got in the way?
      <textarea data-bind="log.${iso}.reflection.blocked" rows="2" placeholder="e.g. Stayed up too late">${esc(r.blocked)}</textarea></label>
    <label>One thing to do differently tomorrow
      <textarea data-bind="log.${iso}.reflection.tomorrow" rows="2" placeholder="You’ll see this tomorrow morning">${esc(r.tomorrow)}</textarea></label>
    <p class="fine">Saved as you type, only on this device. Skip any question you like.</p>
  </section>`;
}

// ---------- prepare ----------

function viewPrepare() {
  const s = season(today(), state.settings.offset);
  const { owed, made } = state.fasts;
  const left = Math.max(0, owed - made.length);
  const rank = { rajab: 'Rajab', shaban: 'Shaʿban' };

  return `<header class="page-head"><h1>Prepare</h1>
      <p class="muted">${s.phase === 'ramadan' || s.phase === 'shawwal' ? 'Your preparation, kept for next year.' : `${plural(s.daysToRamadan, 'day')} to get ready.`}</p></header>
    <main class="page">
      <section class="card">
        <div class="card-head"><h3>Make-up fasts</h3><span class="muted">${made.length} of ${owed} done</span></div>
        <div class="stepper inline">
          <span>Fasts I owe</span>
          <button class="btn round sm" data-action="owed" data-d="-1" aria-label="One less">−</button>
          <output>${owed}</output>
          <button class="btn round sm" data-action="owed" data-d="1" aria-label="One more">+</button>
        </div>
        ${owed ? `<div class="progress"><div style="width:${Math.min(100, (made.length / owed) * 100)}%"></div></div>
          <p class="muted">${left ? `${left} left.` : 'All made up. Alhamdulillah.'}</p>` : ''}
        ${made.length ? `<ul class="dates">${[...made].sort().reverse().map((d) => `<li>${esc(formatDay(fromISO(d)))}
          <button class="link" data-action="fastUndo" data-date="${d}">Remove</button></li>`).join('')}</ul>` : ''}
      </section>

      <section class="card">
        <h3>Intention</h3>
        <textarea data-bind="intention" rows="3" placeholder="This Ramadan, I want to…">${esc(state.intention)}</textarea>
      </section>

      <section class="card">
        <h3>Make peace</h3>
        <p class="muted">People you need to reconcile with or ask forgiveness from. Only you can see this.</p>
        <ul class="list">${state.mend.map((m) => `<li class="${m.done ? 'done' : ''}">
          <button class="check ${m.done ? 'on' : ''}" data-action="mendToggle" data-id="${m.id}" aria-label="Reached out">${m.done ? '✓' : ''}</button>
          <span>${esc(m.name)}</span>
          <button class="link" data-action="mendRemove" data-id="${m.id}">Remove</button></li>`).join('')}</ul>
        <form class="add" data-form="mend"><input name="text" placeholder="A name" autocomplete="off"><button class="btn sm">Add</button></form>
      </section>

      <section class="card">
        <h3>My dua list</h3>
        <p class="muted">Gather them now, so they’re ready for the last ten nights.</p>
        <ul class="list">${state.duas.map((d) => `<li><span>${esc(d.text)}</span>
          <button class="link" data-action="duaRemove" data-id="${d.id}">Remove</button></li>`).join('')}</ul>
        <form class="add" data-form="dua"><input name="text" placeholder="Ya Allah…" autocomplete="off"><button class="btn sm">Add</button></form>
      </section>

      <section class="card">
        <h3>My Ramadan day</h3>
        <p class="muted">Plan the shape of your days now. It shows on Today during Ramadan.</p>
        ${[['suhoor', 'Suhoor', 'Wake at 4:30, eat, pray Fajr'], ['sleep', 'Sleep', 'Nap after Dhuhr, sleep by 11'],
          ['work', 'Work or study', 'Start early, leave by 4. Time off for the last ten'],
          ['iftar', 'Iftar', 'Simple meals, cooked in batches on the weekend'],
          ['quran', 'Quran time', 'After Fajr and after Asr'], ['night', 'Nights', 'Taraweeh at the masjid']]
          .map(([k, label, ph]) => `<label>${label}<input data-bind="plan.${k}" value="${esc(state.plan[k])}" placeholder="${esc(ph)}"></label>`).join('')}
      </section>

      <section class="card">
        <div class="card-head"><h3>Get ready checklist</h3><span class="muted">${state.prep.filter((t) => t.done).length} of ${state.prep.length}</span></div>
        <ul class="list">${state.prep.map((t) => `<li class="${t.done ? 'done' : ''}">
          <button class="check ${t.done ? 'on' : ''}" data-action="prepToggle" data-id="${t.id}" aria-label="Done">${t.done ? '✓' : ''}</button>
          <span>${esc(t.text)} <em>${esc(rank[t.when] || '')}</em></span>
          ${t.custom ? `<button class="link" data-action="prepRemove" data-id="${t.id}">Remove</button>` : ''}</li>`).join('')}</ul>
        <form class="add" data-form="prep"><input name="text" placeholder="Something else to sort out" autocomplete="off"><button class="btn sm">Add</button></form>
      </section>

      ${habitsEditor()}
    </main>`;
}

function habitsEditor() {
  const have = new Set(state.habits.map((h) => h.tpl));
  const more = [...TEMPLATES, ...CUTBACKS].filter((t) => !have.has(t.id));
  const stages = [['rajab', 'Rajab'], ['shaban', 'Shaʿban'], ['ramadan', 'Ramadan'], ['keep', 'After']];
  return `<section class="card">
    <h3>My habits</h3>
    <p class="muted">Tap a habit to change how it grows, its small version, or your niyyah.</p>
    ${state.habits.map((h, i) => `<details class="habit-edit">
      <summary><strong>${esc(h.title)}</strong> <span class="muted">${h.kind === 'drop' ? 'cutting back' : esc(h.levels.rajab + ' → ' + h.levels.ramadan)}</span></summary>
      <label>Name<input data-bind="habits.${i}.title" value="${esc(h.title)}"></label>
      <div class="levels">${stages.map(([k, label]) => `<label>${label}<input data-bind="habits.${i}.levels.${k}" value="${esc(h.levels[k])}"></label>`).join('')}</div>
      ${h.kind === 'drop' ? '' : `<label>Small version, for hard days<input data-bind="habits.${i}.small" value="${esc(h.small)}"></label>`}
      <label>Niyyah<input data-bind="habits.${i}.niyyah" value="${esc(h.niyyah)}" placeholder="e.g. To be closer to Allah's words"></label>
      <button class="link danger" data-action="habitRemove" data-id="${h.id}">Remove this habit</button>
    </details>`).join('')}
    ${more.length ? `<details class="add-habit"><summary>Add a habit</summary>
      <div class="chips">${more.map((t) => `<button class="chip" data-action="habitAdd" data-id="${t.id}"><strong>${esc(t.title)}</strong>
        <span>${t.kind === 'drop' ? 'Cut back' : esc(AREAS.find((a) => a.key === t.area)?.label)}</span></button>`).join('')}</div>
      <form class="add" data-form="habit"><input name="text" placeholder="Or write your own" autocomplete="off"><button class="btn sm">Add</button></form>
    </details>` : ''}
  </section>`;
}

// ---------- journey ----------

function viewJourney() {
  const now = today();
  const s = season(now, state.settings.offset);
  const start = state.createdAt ? fromISO(state.createdAt) : now;
  const from = s.phaseStart && s.phaseStart > start ? s.phaseStart : start;
  const days = Math.max(1, daysBetween(from, now) + 1);
  const phaseName = PHASES.find((p) => p.key === s.phase)?.label;

  const rows = state.habits.map((h) => {
    let full = 0;
    let small = 0;
    for (let i = 0; i < days; i++) {
      const v = entryFor(toISO(addDays(from, i))).habits?.[h.id];
      if (v === 'full') full++;
      else if (v === 'small') small++;
    }
    const pct = Math.round(((full + small) / days) * 100);
    return `<li><div class="row-between"><strong>${esc(h.title)}</strong><span class="muted">${pct}%</span></div>
      <div class="bar"><div class="full" style="width:${(full / days) * 100}%"></div><div class="small" style="width:${(small / days) * 100}%"></div></div>
      <span class="muted">${plural(full, 'full day')} · ${small} small · out of ${plural(days, 'day')}</span></li>`;
  }).join('');

  const notes = Object.entries(state.log)
    .filter(([, e]) => e.reflection && Object.values(e.reflection).some((v) => v && v.trim()))
    .sort(([a], [b]) => (a < b ? 1 : -1));

  return `<header class="page-head"><h1>Journey</h1>
      <p class="muted">Your private record. Next year, you start from here.</p></header>
    <main class="page">
      <section class="card">
        <h3>${phaseName ? `${phaseName} so far` : 'Since you started'}</h3>
        <p class="muted">Small days count. Consistency matters more than perfect days.</p>
        <ul class="stats">${rows}</ul>
      </section>
      <section class="card">
        <h3>What you learned</h3>
        ${notes.length ? `<ul class="notes">${notes.map(([d, e]) => `<li><div class="label">${esc(formatDay(fromISO(d)))}</div>
          ${e.reflection.worked ? `<p><b>Worked:</b> ${esc(e.reflection.worked)}</p>` : ''}
          ${e.reflection.blocked ? `<p><b>In the way:</b> ${esc(e.reflection.blocked)}</p>` : ''}
          ${e.reflection.tomorrow ? `<p><b>Next:</b> ${esc(e.reflection.tomorrow)}</p>` : ''}</li>`).join('')}</ul>`
          : '<p class="muted">Your nightly reflections will collect here.</p>'}
      </section>
    </main>`;
}

// ---------- settings ----------

function viewSettings() {
  return `<header class="page-head"><h1>Settings</h1></header>
    <main class="page">
      <section class="card">
        <h3>Moon sighting</h3>
        <p class="muted">Dates follow the Umm al-Qura calendar. If your community starts the month on a different day, adjust it here.</p>
        <select data-bind="settings.offset" data-type="number">
          ${[[-1, 'One day earlier'], [0, 'Umm al-Qura'], [1, 'One day later']].map(([v, l]) =>
            `<option value="${v}" ${Number(state.settings.offset) === v ? 'selected' : ''}>${l}</option>`).join('')}
        </select>
      </section>
      <section class="card">
        <h3>Your data</h3>
        <p class="muted">Everything is saved only on this device. Save a backup so you never lose your season, and so next Ramadan can build on this one.</p>
        <div class="row">
          <button class="btn primary sm" data-action="export">Save a backup</button>
          <label class="btn ghost sm file">Restore a backup<input type="file" accept="application/json" data-change="import" hidden></label>
        </div>
      </section>
      <section class="card">
        <h3>Start over</h3>
        <button class="btn danger sm" data-action="erase">${ui.eraseArmed ? 'Tap again to erase everything' : 'Erase all my data'}</button>
      </section>
    </main>`;
}

// ---------- render ----------

const root = document.getElementById('app');

function nav() {
  const tabs = [['today', 'Today', '☀'], ['prepare', 'Prepare', '✎'], ['journey', 'Journey', '◔'], ['settings', 'Settings', '⚙']];
  return `<nav class="tabs">${tabs.map(([k, label, icon]) => `<button class="${ui.tab === k ? 'on' : ''}" data-action="tab" data-tab="${k}">
    <span aria-hidden="true">${icon}</span>${label}</button>`).join('')}</nav>`;
}

function render() {
  if (!state.setupDone) {
    root.innerHTML = viewSetup();
    return;
  }
  const views = { today: viewToday, prepare: viewPrepare, journey: viewJourney, settings: viewSettings };
  root.innerHTML = `<div class="shell">${views[ui.tab]()}</div>${nav()}`;
}

// ---------- actions ----------

const findBy = (list, id) => list.find((x) => x.id === id);

const actions = {
  tab(el) { ui.tab = el.dataset.tab; ui.dayOffset = 0; ui.eraseArmed = false; render(); window.scrollTo(0, 0); },
  setupNext() { ui.step++; render(); window.scrollTo(0, 0); },
  setupBack() { ui.step = Math.max(0, ui.step - 1); render(); },
  setStart(el) {
    state.starting = el.dataset.id;
    ui.pick = new Set(STARTING.find((o) => o.id === state.starting).picks);
    save(); ui.step++; render(); window.scrollTo(0, 0);
  },
  togglePick(el) { const id = el.dataset.id; ui.pick.has(id) ? ui.pick.delete(id) : ui.pick.add(id); render(); },
  toggleCut(el) { const id = el.dataset.id; ui.cut.has(id) ? ui.cut.delete(id) : ui.cut.add(id); render(); },
  finishSetup() {
    const gentle = STARTING.find((o) => o.id === state.starting)?.gentle;
    state.habits = [
      ...TEMPLATES.filter((t) => ui.pick.has(t.id)).map((t) => habitFrom(t, gentle)),
      ...CUTBACKS.filter((t) => ui.cut.has(t.id)).map((t) => habitFrom(t)),
    ];
    state.focusId = state.habits[0]?.id || null;
    state.setupDone = true;
    state.createdAt = toISO(today());
    save(); ui.tab = 'today'; render(); window.scrollTo(0, 0);
  },
  mark(el) {
    const iso = toISO(viewDate());
    const { id, v } = el.dataset;
    const cur = state.log[iso]?.habits?.[id];
    setPath(state, `log.${iso}.habits.${id}`, cur === v ? null : v);
    save(); render();
  },
  day(el) { ui.dayOffset = Math.min(0, Math.max(-6, ui.dayOffset + Number(el.dataset.d))); render(); },
  focus(el) { state.focusId = el.dataset.id; save(); render(); },
  owed(el) { state.fasts.owed = Math.max(state.fasts.made.length, state.fasts.owed + Number(el.dataset.d)); save(); render(); },
  fastLog(el) {
    if (!state.fasts.made.includes(el.dataset.date)) state.fasts.made.push(el.dataset.date);
    save(); render();
  },
  fastUndo(el) { state.fasts.made = state.fasts.made.filter((d) => d !== el.dataset.date); save(); render(); },
  prepToggle(el) { const t = findBy(state.prep, el.dataset.id); if (t) t.done = !t.done; save(); render(); },
  prepRemove(el) { state.prep = state.prep.filter((t) => t.id !== el.dataset.id); save(); render(); },
  mendToggle(el) { const m = findBy(state.mend, el.dataset.id); if (m) m.done = !m.done; save(); render(); },
  mendRemove(el) { state.mend = state.mend.filter((m) => m.id !== el.dataset.id); save(); render(); },
  duaRemove(el) { state.duas = state.duas.filter((d) => d.id !== el.dataset.id); save(); render(); },
  habitRemove(el) {
    state.habits = state.habits.filter((h) => h.id !== el.dataset.id);
    if (state.focusId === el.dataset.id) state.focusId = state.habits[0]?.id || null;
    save(); render();
  },
  habitAdd(el) {
    const t = [...TEMPLATES, ...CUTBACKS].find((x) => x.id === el.dataset.id);
    if (t) state.habits.push(habitFrom(t));
    save(); render();
  },
  export() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `ramadan-season-backup-${toISO(new Date())}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  },
  erase() {
    if (!ui.eraseArmed) { ui.eraseArmed = true; render(); return; }
    localStorage.removeItem(KEY);
    state = fresh();
    Object.assign(ui, { tab: 'today', step: 0, dayOffset: 0, pick: new Set(), cut: new Set(), eraseArmed: false });
    render();
  },
};

const forms = {
  mend(text) { state.mend.push({ id: uid(), name: text, done: false }); },
  dua(text) { state.duas.push({ id: uid(), text }); },
  prep(text) { state.prep.push({ id: uid(), when: 'anytime', area: 'Mine', text, done: false, custom: true }); },
  habit(text) {
    state.habits.push({ id: uid(), tpl: null, area: 'custom', kind: 'build', title: text,
      levels: { rajab: 'A little', shaban: 'A bit more', ramadan: 'Your best', keep: 'What you can keep' }, small: '', niyyah: '' });
  },
};

root.addEventListener('click', (e) => {
  const el = e.target.closest('[data-action]');
  if (!el || el.disabled) return;
  actions[el.dataset.action]?.(el, e);
});

root.addEventListener('input', (e) => {
  const el = e.target;
  if (!el.dataset.bind) return;
  setPath(state, el.dataset.bind, el.dataset.type === 'number' ? Number(el.value) : el.value);
  save();
});

root.addEventListener('submit', (e) => {
  e.preventDefault();
  const text = new FormData(e.target).get('text')?.toString().trim();
  if (!text) return;
  forms[e.target.dataset.form]?.(text);
  save(); render();
  root.querySelector(`[data-form="${e.target.dataset.form}"] input`)?.focus();
});

root.addEventListener('change', (e) => {
  const el = e.target;
  if (el.dataset.change !== 'import' || !el.files?.[0]) return;
  el.files[0].text().then((txt) => {
    try {
      const data = JSON.parse(txt);
      if (!data || typeof data !== 'object' || !Array.isArray(data.habits)) throw new Error('bad');
      state = { ...fresh(), ...data };
      save(); ui.tab = 'today'; render();
    } catch {
      el.closest('.card').insertAdjacentHTML('beforeend', '<p class="note warn">That file isn’t a backup from this app.</p>');
    }
  });
});

render();
