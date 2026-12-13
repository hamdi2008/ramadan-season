import { TEMPLATES, CUTBACKS, PREP_TASKS, MEASURE_SUGGESTIONS, WEEKDAYS } from './data.js?v=202612131529';
import {
  STAGES, season, seasonRange, seasonYearOf, monthRange,
  toISO, fromISO, addDays, daysBetween, mondayOf, formatDay, shortDay,
} from './hijri.js?v=202612131529';
import {
  freshState, defaultAreas, habitFrom, prepTasksFor, uid, dueOn, levelFor, isDone, markOf, weekCount, freqLabel, autoStart, setStatus, startStage, pauseHabit, migrate, BUILD_STAGES,
  habitStats, periodStats, sortedEntries, measureChange, formatValue,
} from './model.js?v=202612131529';
import { buildSample, SAMPLE_DATE } from './sample.js?v=202612131529';
import { buildMonthSample, MONTH_DATE } from './sample-month.js?v=202612131529';
import * as cloud from './cloud.js?v=202612131529';
import { track, trackOnce, isNew, NO_COUNT_KEY, OWNER_KEY } from './track.js?v=202612131529';

export const APP_NAME = 'Hilal Season';

// Everything is stored on this device only. Nothing is sent anywhere.
const KEY = 'ramadan-season:v2';
const MODE_KEY = 'ramadan-season:mode';
const THEME_KEY = 'ramadan-season:theme'; // a device preference, kept even in the sample journey
const theme = () => localStorage.getItem(THEME_KEY) || 'auto';

// ?date=YYYY-MM-DD pretends today is another day (for testing).
const params = new URLSearchParams(location.search);
// Which sample journey is open: 'sample' (a full season) or 'month' (one month in). False for your own data.
const SAMPLES = { sample: [buildSample, SAMPLE_DATE, 'Amina, on 26 Ramadan, in her second season.'], month: [buildMonthSample, MONTH_DATE, 'Bilal, one month in, on 2 Shaʿban.'] };
let demo = SAMPLES[localStorage.getItem(MODE_KEY)] ? localStorage.getItem(MODE_KEY) : false;

function today() {
  if (demo) return fromISO(SAMPLES[demo][1]);
  if (params.get('date')) return fromISO(params.get('date'));
  return addDays(new Date(), 0);
}
const todayIso = () => toISO(today());

// The sample journey is rebuilt every time and never saved.
function load() {
  if (demo) return migrate(SAMPLES[demo][0]());
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const s = JSON.parse(raw);
      if (s && s.v === 2) return migrate({ ...freshState(today()), ...s, settings: { offset: 0, ...s.settings } });
    }
  } catch (e) { /* fall through */ }
  return freshState(today());
}

let state = load();
// ---------- saving ----------
// Always saved on this device first. When signed in, a copy goes to the account a few seconds later.
const ACCOUNT_KEY = 'ramadan-season:account';
const LAST_EMAIL_KEY = 'ramadan-season:last-email';
let account = JSON.parse(localStorage.getItem(ACCOUNT_KEY) || 'null'); // { email, syncedAt }
const storeAccount = () => (account ? localStorage.setItem(ACCOUNT_KEY, JSON.stringify(account)) : localStorage.removeItem(ACCOUNT_KEY));
let pushTimer = null;
const writeLocal = () => { if (!demo) localStorage.setItem(KEY, JSON.stringify(state)); };
const save = () => {
  if (demo) return;
  state.savedAt = new Date().toISOString();
  writeLocal();
  if (account && state.setupDone) { clearTimeout(pushTimer); pushTimer = setTimeout(pushNow, 2500); }
};
async function pushNow() {
  clearTimeout(pushTimer); pushTimer = null;
  if (!account || demo || !state.setupDone) return;
  try {
    await cloud.push(state);
    account.syncedAt = new Date().toISOString(); account.error = null;
  } catch (e) { account.error = cloud.cloudError(e); }
  storeAccount();
  if (ui.sub === 'settings' && !ui.edit) rerender();
}
// Leaving the app saves now; coming back picks up changes made on another device.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden' && pushTimer) pushNow();
  if (document.visibilityState === 'visible' && !pushTimer && !ui.edit && !ui.signin) syncOnOpen();
});

// Take a season from the account in place of what's on this device.
function adopt(remote) {
  state = migrate({ ...freshState(today()), ...remote.data, settings: { offset: 0, ...remote.data.settings } });
  autoStart(state, today());
  writeLocal();
  account.syncedAt = new Date().toISOString(); storeAccount();
}

// On opening the app: the newer of the two wins, so a phone and a laptop stay in step.
// The app's owner is never counted: checked once per device after signing in.
function markOwner() {
  if (!account || localStorage.getItem(OWNER_KEY)) return;
  cloud.isAdmin().then((yes) => {
    localStorage.setItem(OWNER_KEY, yes ? 'yes' : 'no');
    if (yes) localStorage.setItem(NO_COUNT_KEY, '1');
  }).catch(() => {});
}

async function syncOnOpen() {
  if (!account || demo) return;
  markOwner();
  try {
    const remote = await cloud.pull();
    if (remote?.data && (!state.setupDone || (remote.data.savedAt || '') > (state.savedAt || ''))) {
      adopt(remote); rerender();
    } else if (state.setupDone && (state.savedAt || '') > (account.syncedAt || '')) {
      await pushNow();
    }
  } catch (e) {
    // The session is gone (for example the browser cleared it). Remember the email so signing back in is quick.
    if (/signed-out/.test(String(e?.message))) { localStorage.setItem(LAST_EMAIL_KEY, account.email); account = null; storeAccount(); rerender(); }
  }
}
if (autoStart(state, today())) save();

const ui = {
  tab: 'today', sub: null, shift: 0, recap: 'week', rshift: 0,
  step: 0, s: null, edit: null, draft: null, armed: null, mMenu: null, planEdit: false, intentEdit: false, pause: null,
  signin: null, // { step: 'email' | 'sending' | 'code' | 'checking', email, error, from: 'welcome' | 'settings' }
  conflict: null, // a saved season that differs from the one on this device
  notice: null,
};
const off = () => Number(state.settings.offset) || 0;

// ---------- helpers ----------

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const pct = (n) => (n == null ? '—' : `${n}%`);

// A percentage needs about a week of days to mean anything: ticking a new habit once is
// "100%". Until then, show plain counts like "2 of 3".
const EARLY_DAYS = 7;
function trackedDays(from, to) {
  const starts = state.habits.flatMap((h) => (h.periods || []).map((p) => p.from)).sort();
  if (!starts.length) return 0;
  const a = from > fromISO(starts[0]) ? from : fromISO(starts[0]);
  const now = today();
  const b = to < now ? to : now;
  return b < a ? 0 : daysBetween(a, b) + 1;
}
const isEarly = (from, to) => trackedDays(from, to) < EARLY_DAYS;
// "4 of 5" early on, "80%" once there's enough to go on.
const keptLabel = (st, early) => (!st.due ? '—' : early ? `${st.done} of ${st.due}` : `${st.pct}%`);
const areaName = (id) => state.areas.find((a) => a.id === id)?.name || 'Other';
const findBy = (list, id) => list.find((x) => x.id === id);
const round2 = (n) => Math.round(n * 100) / 100;
const goodChange = (m, diff) => (m.direction === 'down' ? diff < 0 : diff > 0);
const pressed = (b) => `aria-pressed="${b ? 'true' : 'false'}"`;

const toggleIn = (set, v) => (set.has(v) ? set.delete(v) : set.add(v));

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
const bar = (v) => `<div class="bar"><span style="width:${Math.max(0, Math.min(100, v || 0))}%"></span></div>`;

function dueText(iso) {
  const d = daysBetween(today(), fromISO(iso));
  if (d < 0) return '<span class="overdue">Overdue</span>';
  if (d === 0) return 'Today';
  if (d === 1) return 'Tomorrow';
  return esc(shortDay(fromISO(iso)));
}

function applyTheme() {
  const t = theme();
  const night = t === 'night' || (t === 'auto' && window.matchMedia?.('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = night ? 'night' : 'light';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', night ? '#1C1826' : '#F7F1E8');
}

// ---------- shared pieces ----------

// On Today, each month can be tapped to see what's planned for it.
const STAGE_OF_SEG = { rajab: 'rajab', shaban: 'shaban', ramadan: 'ramadan', shawwal: 'keep' };
function seasonBar(date, dark = false, tap = false) {
  const r = season(date, off()).range;
  const segs = [['rajab', 'Rajab', r.rajab, r.shaban], ['shaban', 'Shaʿban', r.shaban, r.ramadan],
    ['ramadan', 'Ramadan', r.ramadan, r.shawwal], ['shawwal', 'Shawwal', r.shawwal, addDays(r.end, 1)]];
  return `<div class="season ${dark ? 'on-dark' : ''}" aria-label="Where you are in the season">${segs.map(([k, l, a, b]) => {
    let cls = '';
    let style = '';
    if (date >= b) cls = 'past';
    else if (date >= a) {
      cls = 'now';
      style = ` style="--fill:${(((daysBetween(a, date) + 1) / daysBetween(a, b)) * 100).toFixed(1)}%"`;
    }
    const md = (d) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    const inner = `<div class="track"></div>${l}<span class="season-date">${md(a)} – ${md(addDays(b, -1))}</span>`;
    if (!tap) return `<div class="${k} ${cls}"${style}>${inner}</div>`;
    const st = STAGE_OF_SEG[k];
    return `<button class="${k} ${cls} ${ui.peek === st ? 'peeked' : ''}"${style} data-action="peek" data-k="${st}" ${pressed(ui.peek === st)} aria-label="See what’s planned for ${l}">${inner}</button>`;
  }).join('')}</div>`;
}

function seasonDayText(date) {
  const s = season(date, off());
  const r = s.range;
  if (date < r.rajab) return `${plural(s.daysToRajab, 'day')} to Rajab`;
  return `Day ${daysBetween(r.rajab, date) + 1} of ${daysBetween(r.rajab, r.end) + 1}`;
}

function headline(s) {
  if (s.phase === 'ramadan') return ['Ramadan · Day ' + s.ramadanDay, s.lastTen ? 'The last ten nights. Give them everything.' : 'Make each day count.'];
  if (s.phase === 'shawwal') return ['Keep what you built', 'Settle into a level you can keep all year.'];
  if (s.phase === 'rajab') return [`${plural(s.daysToRamadan, 'day')} until Ramadan`, 'Rajab. Plant the seeds: start small and steady.'];
  if (s.phase === 'shaban') return [`${plural(s.daysToRamadan, 'day')} until Ramadan`, 'Shaʿban. Water them: step it up, and get your life ready.'];
  if (s.daysToRajab >= 0 && s.daysToRajab <= 30) {
    return [s.daysToRajab <= 1 ? 'Rajab begins tomorrow' : `Rajab begins in ${s.daysToRajab} days`, `${plural(s.daysToRamadan, 'day')} until Ramadan. Start small, today.`];
  }
  return ['Keep going', `${plural(s.daysToRamadan, 'day')} until Ramadan. What you keep now is where next season starts.`];
}

function sampleBanner() {
  if (!demo) return '';
  return `<div class="sample"><div><b>Sample journey</b><br><span class="muted">${SAMPLES[demo][2]} Nothing here is saved.</span></div>
    <span class="row-actions"><button class="btn--text" data-action="go" data-sub="feedback">Feedback</button><button class="btn" data-action="exitSample">Exit</button></span></div>`;
}

function pageHead(title, sub) {
  return `<header class="page-head"><h1 class="display">${esc(title)}</h1>${sub ? `<p class="muted">${esc(sub)}</p>` : ''}</header>`;
}

// ---------- setup ----------

let STEPS = 5;
let STEP_NAMES = [];
function stepBar() {
  return `<div class="stepbar">${Array.from({ length: STEPS }, (_, i) => `<i class="${i <= ui.step ? 'on' : ''}"></i>`).join('')}</div>
    <p class="muted step-of">Step ${ui.step + 1} of ${STEPS}</p>`;
}
function setupFooter(label, action, { disabled = false, secondary = ['Back', 'setupBack'], gold = false } = {}) {
  return `<footer class="setup-foot">
    <button class="btn btn--primary ${gold ? 'btn--gold' : ''} wide" data-action="${action}" ${disabled ? 'disabled' : ''}>${label}</button>
    ${secondary ? `<button class="btn btn--text" data-action="${secondary[1]}">${secondary[0]}</button>` : ''}
  </footer>`;
}

// Setup choices are kept here until the person finishes. Nothing is chosen for them.
function newSetupDraft() {
  return {
    areas: defaultAreas().map((a) => ({ ...a, on: false })),
    focus: [], ideas: new Set(), extras: new Set(), month: buildMonths()[0],
    owed: 0, cuts: new Set(), cutOwn: [], preps: new Set(), prepOwn: [], meas: new Set(), measOwn: [], otherOwn: [],
  };
}
const chosenAreas = () => ui.s.areas.filter((a) => a.on);
const MONTH_NAMES = { rajab: 'Rajab', shaban: 'Shaʿban', ramadan: 'Ramadan', keep: 'Shawwal' };

// The four parts of a season a habit can belong to. "After Ramadan" runs from Shawwal until next Rajab.
const SEASON_MONTHS = [['rajab', 'Rajab'], ['shaban', 'Shaʿban'], ['ramadan', 'Ramadan'], ['keep', 'After Ramadan']];
const monthName = (k) => SEASON_MONTHS.find((x) => x[0] === k)[1];
const monthsOf = (h) => Object.fromEntries(SEASON_MONTHS.map(([k]) => [k, !!levelFor(h, k)]));

// A plain sentence for which months a habit is on.
function monthsSentence(m) {
  const builds = BUILD_STAGES.filter((k) => m[k]);
  if (!builds.length) return m.keep ? 'Starts after Ramadan, and keeps going through the year.' : 'Pick at least one month.';
  const first = builds[0], last = builds[builds.length - 1];
  if (builds.length === 1 && !m.keep) {
    return first === 'ramadan' ? 'Only in Ramadan. It rests after Eid and comes back next Ramadan.'
      : `Only in ${monthName(first)}. It rests the rest of the year and comes back next ${monthName(first)}.`;
  }
  const gaps = BUILD_STAGES.slice(BUILD_STAGES.indexOf(first) + 1, BUILD_STAGES.indexOf(last)).filter((k) => !m[k]);
  let out = first === 'rajab' ? 'From Rajab' : `Starts in ${monthName(first)}`;
  if (gaps.length) out += `, rests in ${gaps.map(monthName).join(' and ')}`;
  out += m.keep ? ', and keeps going after Ramadan.' : `, and stops after ${monthName(last)}. It comes back next ${monthName(first)}.`;
  return out;
}

// A new habit starts this month and keeps going after Ramadan.
function newHabitMonths() {
  const i = BUILD_STAGES.indexOf(season(today(), off()).stage);
  return Object.fromEntries(SEASON_MONTHS.map(([k]) => [k, k === 'keep' || i < 0 || BUILD_STAGES.indexOf(k) >= i]));
}

// The everyday (Gregorian) dates of each month in the coming or current season, for the month tiles.
function monthDates() {
  const t = today();
  const s = season(t, off());
  const after = t > s.range.ramadanEnd;
  const r = after ? seasonRange(s.sy + 1, off()) : s.range;
  const md = (d) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const span = (a, b) => `${md(a)} – ${md(b)}`;
  return {
    dates: { rajab: span(r.rajab, addDays(r.shaban, -1)), shaban: span(r.shaban, addDays(r.ramadan, -1)), ramadan: span(r.ramadan, r.ramadanEnd), keep: `From ${md(r.shawwal)}` },
    now: after ? 'keep' : t >= r.rajab ? s.stage : null,
  };
}

// A short label for lists: "Ramadan only", "from Shaʿban", "Rajab to Ramadan".
function monthsShort(h) {
  const m = monthsOf(h);
  const builds = BUILD_STAGES.filter((k) => m[k]);
  if (!builds.length) return m.keep ? 'after Ramadan' : '';
  const first = builds[0], last = builds[builds.length - 1];
  if (!m.keep) return builds.length === 1 ? `${monthName(first)} only` : `${monthName(first)} to ${monthName(last)}`;
  return first === 'rajab' ? '' : `from ${monthName(first)}`;
}
// The months someone can still build up in: from this month to Ramadan (all three between seasons).
function buildMonths() {
  const st = season(today(), off()).stage;
  const i = BUILD_STAGES.indexOf(st);
  return i < 0 ? BUILD_STAGES : BUILD_STAGES.slice(i);
}
const chosenKeys = () => new Set(chosenAreas().map((a) => a.key).filter(Boolean));

function viewSetup() {
  if (ui.signin?.from === 'welcome') {
    return `<main class="setup">
      <h1 class="setup-title">Welcome back</h1>
      <p class="muted">Sign in with the email you saved your season with. We’ll send you a code.</p>
      ${signinForms()}
      <footer class="setup-foot"><button class="btn btn--text" data-action="signinCancel">Back</button></footer></main>`;
  }
  if (!ui.s) ui.s = newSetupDraft();
  // One focus page for each life area the person chose.
  const steps = [setupWelcome, setupAreas, ...chosenAreas().map((a) => () => setupFocus(a)), setupExtras, setupIntention];
  STEPS = steps.length;
  // Names for the anonymous setup counts (never the person's own area names).
  STEP_NAMES = ['welcome', 'areas', ...chosenAreas().map((_, i) => `focus ${i + 1}`), 'extras', 'intention'];
  ui.step = Math.min(ui.step, steps.length - 1);
  return steps[ui.step]();
}

function setupWelcome() {
  const now = today();
  return `<main class="welcome">
    <p class="app-name"><span class="app-tile">${MARK}</span>${APP_NAME}</p>
    <div class="welcome-body">
      ${ui.notice ? `<p class="welcome-notice">${esc(ui.notice)}</p>` : ''}
      <h1 class="welcome-title">Ramadan shouldn’t end at Eid.</h1>
      <p class="welcome-line">Prepare in Rajab and Shaʿban, give Ramadan your best, and keep what you built. You choose what matters to you.</p>
      ${seasonBar(now, true)}
      <button class="btn btn--primary btn--paper wide" data-action="setupNext">Set up my season</button>
      <p class="welcome-samples">See a sample: <button class="btn--text on-dark" data-action="enterSample" data-k="month">One month in</button> · <button class="btn--text on-dark" data-action="enterSample" data-k="sample">A full season</button></p>
      ${isIOS() && !isInstalled() ? '<p class="welcome-tip">On iPhone? Add this to your home screen first (Share → Add to Home Screen) and set up there. Safari and the home-screen app keep separate copies.</p>' : ''}
      <p class="welcome-note">Private. No account needed. <button class="btn--text on-dark" data-action="signinStart" data-from="welcome">Already saved a season? Sign in</button></p>
    </div>
  </main>`;
}

function ownChips(list, action) {
  return list.length ? `<div class="chips own">${list.map((x) => `<button class="chip" aria-pressed="true" data-action="${action}" data-id="${x.id}" aria-label="Remove ${esc(x.text)}">${esc(x.text)} ×</button>`).join('')}</div>` : '';
}
function ownForm(form, placeholder, area = '') {
  return `<form class="add-line" data-form="${form}" ${area ? `data-area="${area}"` : ''}><input class="input" name="text" placeholder="${esc(placeholder)}" autocomplete="off"><button class="btn">Add</button></form>`;
}

function setupAreas() {
  const n = chosenAreas().length;
  return `<main class="setup">${stepBar()}
    <h1 class="setup-title">Which parts of your life do you want to work on?</h1>
    <p class="muted">Pick the ones that matter to you this Ramadan. You can add your own.</p>
    <div class="check-list">${ui.s.areas.map((a) => `<button class="check-row" data-action="sArea" data-id="${a.id}" ${pressed(a.on)}>
      <span><b>${esc(a.name)}</b></span><span class="box"></span></button>`).join('')}</div>
    ${ownForm('sArea', '+ Your own, e.g. Character')}
    <p class="muted note">${n ? `${n} chosen.` : 'Choose at least one.'}</p>
    ${setupFooter('Continue', 'setupNext', { disabled: n === 0 })}</main>`;
}

function setupFocus(area) {
  const months = buildMonths();
  if (!months.includes(ui.s.month)) ui.s.month = months[0];
  const m = ui.s.month;
  const mine = ui.s.focus.filter((x) => x.areaId === area.id);
  const ideas = TEMPLATES.filter((t) => t.area === area.key && !mine.some((x) => x.tpl === t.id));
  const open = ui.s.ideas.has(area.id);
  const inMonth = mine.filter((x) => x.from === m).length;
  const note = inMonth <= 2 ? 'A few done well beats many dropped.' : `That’s plenty for ${MONTH_NAMES[m]}. You can add more later.`;
  const groups = months.map((k, i) => [k, mine.filter((x) => x.from === k), i]).filter(([, xs]) => xs.length);
  return `<main class="setup">${stepBar()}
    <div class="label group">${esc(area.name)}</div>
    <h1 class="setup-title">What do you want to focus on?</h1>
    <p class="muted">${months.length > 1 ? `Build up month by month. Start with a few in ${MONTH_NAMES[months[0]]}, then add more as Ramadan gets closer. Everything carries on into the next month.` : 'Write it in your own words.'}</p>
    ${months.length > 1 ? `<div class="seg month-seg">${months.map((k) => {
      const n = mine.filter((x) => x.from === k).length;
      return `<button data-action="sMonth" data-k="${k}" ${pressed(m === k)}>${MONTH_NAMES[k]}${n ? ` · ${n}` : ''}</button>`;
    }).join('')}</div>` : ''}
    <form class="add-line" data-form="sFocus" data-area="${area.id}"><input class="input" name="text" placeholder="Add for ${MONTH_NAMES[m]}" autocomplete="off" aria-label="What do you want to focus on in ${esc(area.name)}, from ${MONTH_NAMES[m]}"><button class="btn">Add</button></form>
    ${groups.length ? `<div class="focus-plan">${groups.map(([k, xs, i]) => `<div class="small-label">${i === 0 ? `From ${MONTH_NAMES[k]}` : `Add in ${MONTH_NAMES[k]}`}</div>
      <div class="focus-list">${xs.map((x) => `<div class="row"><b>${esc(x.text)}</b>
      <button class="btn--text x" data-action="sFocusRemove" data-id="${x.id}" aria-label="Remove ${esc(x.text)}">×</button></div>`).join('')}</div>`).join('')}</div>
      ${inMonth ? `<p class="muted note">${note}</p>` : ''}` : ''}
    ${ideas.length ? `<button class="btn--text ideas-toggle" data-action="sIdeas" data-id="${area.id}" aria-expanded="${open}">${open ? 'Hide ideas' : 'Need ideas?'}</button>
      ${open ? `<p class="muted fine">Tap one to add it.</p><div class="chips">${ideas.map((t) => `<button class="chip" data-action="sIdea" data-id="${t.id}" data-area="${area.id}">+ ${esc(t.title)}</button>`).join('')}</div>` : ''}` : ''}
    ${setupFooter('Continue', 'setupNext', { disabled: !mine.length })}</main>`;
}

function suggestFor(list, keyOf) {
  const keys = chosenKeys();
  const mine = list.filter((x) => keys.has(keyOf(x)));
  return mine.length ? mine : list;
}

function setupExtras() {
  const x = ui.s.extras;
  const row = (k, title, sub) => `<button class="check-row" data-action="sExtra" data-k="${k}" ${pressed(x.has(k))}>
    <span><b>${title}</b><small>${sub}</small></span><span class="box"></span></button>`;
  const chips = (list, set, action, idOf, label) => `<div class="chips">${list.map((t) => `<button class="chip" data-action="${action}" data-id="${esc(idOf(t))}" ${pressed(set.has(idOf(t)))}>${esc(label(t))}</button>`).join('')}</div>`;
  return `<main class="setup">${stepBar()}
    <h1 class="setup-title">Anything else to get ready?</h1>
    <p class="muted">All optional. Pick only what helps. You can add these later too.</p>
    <div class="check-list">
      ${row('fasts', 'Make up missed fasts', 'Count down the fasts you owe before Ramadan.')}
      ${x.has('fasts') ? `<div class="extra-panel"><div class="inline-stepper"><span>Fasts I owe</span>
        <button class="round sm" data-action="sOwed" data-d="-1" aria-label="One less">−</button><output>${ui.s.owed}</output>
        <button class="round sm" data-action="sOwed" data-d="1" aria-label="One more">+</button></div></div>` : ''}
      ${row('cut', 'Cut back on something', 'Ease off step by step, so Ramadan isn’t a shock.')}
      ${x.has('cut') ? `<div class="extra-panel">${chips(CUTBACKS, ui.s.cuts, 'sCut', (t) => t.id, (t) => t.title)}
        ${ownChips(ui.s.cutOwn, 'sCutRemove')}${ownForm('sCut', '+ Something else')}</div>` : ''}
      ${row('prep', 'A getting-ready list', 'A few things to sort out before Ramadan.')}
      ${x.has('prep') ? `<div class="extra-panel">${chips(suggestFor(PREP_TASKS, (t) => t.area), ui.s.preps, 'sPrep', (t) => t.id, (t) => t.text)}
        ${ownChips(ui.s.prepOwn, 'sPrepRemove')}${ownForm('sPrep', '+ Something else')}</div>` : ''}
      ${row('measure', 'Track a number', 'Like pages memorized or charity given, to see it move.')}
      ${x.has('measure') ? `<div class="extra-panel">${chips(suggestFor(MEASURE_SUGGESTIONS, (t) => t.area), ui.s.meas, 'sMeas', (t) => t.name, (t) => t.name)}
        ${ownChips(ui.s.measOwn, 'sMeasRemove')}${ownForm('sMeas', '+ Something else')}</div>` : ''}
      ${row('other', 'Something else', 'Write your own. It goes on your getting-ready list.')}
      ${x.has('other') ? `<div class="extra-panel">${ownChips(ui.s.otherOwn, 'sOtherRemove')}${ownForm('sOther', 'Type it here, then tap Add')}</div>` : ''}
    </div>
    ${setupFooter('Continue', 'setupNext', { secondary: x.size ? ['Back', 'setupBack'] : ['Skip for now', 'setupNext'] })}</main>`;
}

function setupIntention() {
  return `<main class="setup dark">${stepBar()}
    <h1 class="setup-title">Your intention</h1>
    <p class="soft">Why does this Ramadan matter to you? You’ll see this when it gets hard.</p>
    <textarea class="intention" data-bind="intention" rows="6" placeholder="This Ramadan, I want to…">${esc(state.intention)}</textarea>
    ${setupFooter('Begin my season', 'finishSetup', { gold: true })}</main>`;
}

// ---------- today ----------

function periodSwitch(label, canNext) {
  return `<div class="date-nav">
      <button class="arrow" data-action="shift" data-d="-1" aria-label="Previous">←</button>
      <span>${esc(label)}${ui.shift !== 0 ? ' <button class="btn--text now-link" data-action="shiftReset">Now</button>' : ''}</span>
      <button class="arrow" data-action="shift" data-d="1" ${canNext ? '' : 'disabled'} aria-label="Next">→</button>
    </div>`;
}

function viewToday() {
  const now = today();
  const s = season(now, off());
  const [title, sub] = headline(s);
  return `<header class="today-head">
      <div class="meta"><span>${esc(s.hijriText)}</span><span>${esc(seasonDayText(now))}</span></div>
      <h1 class="display">${esc(title)}</h1>
      <p class="muted sub">${esc(sub)}</p>
      ${seasonBar(now, false, true)}
      ${ui.peek ? '' : '<p class="muted fine bar-hint">Tap a month to see what you’ve planned for it.</p>'}
    </header>
    ${ui.peek ? peekView(ui.peek) : dashDay(journeyCard(s))}`;
}

// ---------- journey cards ----------
// Today shows at most one of these at a time, at the moment it makes sense.

const isInstalled = () => window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let installPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installPrompt = e; if (state.setupDone) rerender(); });
window.addEventListener('appinstalled', () => { state.seen.home = 'done'; save(); rerender(); });

// A card is hidden when it was acted on ('done') or snoozed until a later date.
const hidden = (key) => { const v = state.seen?.[key]; return v === 'done' || (v && v > todayIso()); };
const daysUsed = () => (state.createdAt ? daysBetween(fromISO(state.createdAt), today()) : 0);

function cardHtml({ label, title, body, buttons }) {
  return `<div class="card card--journey"><div class="label">${label}</div>
    <div class="jc-title">${title}</div>${body ? `<div class="jc-body">${body}</div>` : ''}
    <div class="row-actions">${buttons.map(([text, action, attrs = '', primary = false]) => `<button class="btn ${primary ? 'btn--primary' : ''}" data-action="${action}" ${attrs}>${text}</button>`).join('')}</div></div>`;
}

function monthCard(s) {
  if (!['rajab', 'shaban', 'ramadan', 'shawwal'].includes(s.phase)) return '';
  const start = s.range[s.phase];
  const key = `month:${toISO(start)}`;
  if (daysBetween(start, today()) > 6 || hidden(key)) return '';
  const got = (text = 'Got it') => [text, 'seen', `data-key="${key}"`, true];
  if (s.phase === 'rajab') {
    return cardHtml({ label: 'A new month', title: 'Rajab has begun', body: '<p>Plant the seeds. Start small and keep it steady. Ramadan is two months away.</p>', buttons: [got()] });
  }
  if (s.phase === 'shaban') {
    const ups = state.habits.filter((h) => (h.status || 'active') === 'active' && levelFor(h, 'shaban') && levelFor(h, 'shaban') !== levelFor(h, 'rajab')).slice(0, 4);
    return cardHtml({
      label: 'A new month', title: 'Shaʿban has begun',
      body: `<p>Time to step up, and to get your life ready for Ramadan.</p>${ups.length ? `<ul class="jc-list">${ups.map((h) => `<li><b>${esc(h.title)}</b> <span class="muted">${esc(levelFor(h, 'rajab') || 'Rest')} → ${esc(levelFor(h, 'shaban'))}</span></li>`).join('')}</ul>` : ''}`,
      buttons: [got()],
    });
  }
  if (s.phase === 'ramadan') {
    return cardHtml({ label: 'Ramadan Mubarak', title: 'This is what you prepared for', body: '<p>Your habits are at their Ramadan level now. Small days still count.</p>', buttons: [got('Bismillah')] });
  }
  return cardHtml({
    label: 'Eid Mubarak', title: 'Choose what to keep',
    body: '<p>A small habit kept all year beats a big one dropped. Pick one or two to carry on, and pause the rest.</p>',
    buttons: [['Choose what to keep', 'go', `data-sub="settings" data-key="${key}"`, true], ['See my season', 'go', `data-sub="recaps" data-recap="season" data-key="${key}"`]],
  });
}

function weekCard() {
  const dow = today().getDay();
  if (![0, 1, 2].includes(dow)) return '';
  const shift = dow === 0 ? 0 : -1; // Sunday looks at this week, Monday and Tuesday at last week
  const start = addDays(mondayOf(today()), shift * 7);
  const key = `week:${toISO(start)}`;
  if (hidden(key) || (state.createdAt && state.createdAt > toISO(addDays(start, 4)))) return '';
  const st = periodStats(state, start, addDays(start, 6), today());
  if (!st.due) return '';
  const best = [...st.rows].sort((a, b) => b.pct - a.pct)[0];
  return cardHtml({
    label: shift === 0 ? 'End of the week' : 'Last week',
    title: 'Look back on your week',
    body: `<p>${st.done ? `You kept ${st.pct}% of your habits.${best && st.rows.length > 1 ? ` Strongest: ${esc(best.h.title)}.` : ''}` : 'This week didn’t go to plan, and that’s okay.'} Take a minute to see what worked and what to change.</p>`,
    buttons: [['Look back', 'go', `data-sub="recaps" data-recap="week" data-rshift="${shift}" data-key="${key}"`, true], ['Not now', 'seen', `data-key="${key}"`]],
  });
}

function homeCard() {
  if (demo || isInstalled() || hidden('home')) return '';
  if (!installPrompt && !/iphone|ipad|ipod|android/i.test(navigator.userAgent) && !isIOS()) return '';
  let how;
  if (installPrompt) how = '<p>It opens like an app, and your phone keeps your season safe.</p>';
  else if (isIOS()) {
    how = `<p>It opens like an app, with its own icon.</p><ol class="jc-list"><li>Tap <b>Share</b> <span class="muted">(the square with an arrow)</span></li><li>Tap <b>Add to Home Screen</b></li>
      <li>Open it from your home screen and ${account ? `sign in with <b>${esc(account.email)}</b>` : 'sign in'}</li></ol>
      <p class="muted">On iPhone, the home-screen app keeps its own copy, separate from Safari. ${account ? 'Signing in there brings your season across.' : 'Save your season first (My season → Settings → Your data), then sign in inside the new app to bring it across.'}</p>`;
  }
  else how = '<p>It opens like an app, and your phone keeps your season safe.</p><ol class="jc-list"><li>Open your browser’s menu <span class="muted">(⋮)</span></li><li>Tap <b>Add to Home screen</b> or <b>Install app</b></li></ol>';
  return cardHtml({
    label: 'Keep it on your phone', title: 'Add Hilal Season to your home screen', body: how,
    buttons: installPrompt
      ? [['Add to home screen', 'install', '', true], ['Later', 'snooze', 'data-key="home" data-days="3"']]
      : [['I’ve done it', 'seen', 'data-key="home"', true], ['Later', 'snooze', 'data-key="home" data-days="3"']],
  });
}

function signInCard(s) {
  if (demo || account || hidden('signin') || (daysUsed() < 14 && s.phase !== 'shawwal')) return '';
  return cardHtml({
    label: 'Keep your seasons safe', title: 'Save your season for next Ramadan',
    body: '<p>Right now your season is only on this device. Save it, and it will be here next year, even on a new phone.</p>',
    buttons: [['Save my season', 'go', 'data-sub="settings" data-scroll="your-data" data-key="signin" data-days="30"', true], ['Later', 'snooze', 'data-key="signin" data-days="30"']],
  });
}

// Ramadan is close: the last two weeks of Shaʿban, or Ramadan itself.
const nearRamadan = (s) => s.phase === 'ramadan' || (s.phase === 'shaban' && s.daysToRamadan <= 14);

// Written once, seen every day.
function intentionBlock() {
  if (ui.intentEdit) {
    return `<div class="card intention-card editing"><div class="label">My intention</div>
      <textarea class="intention-input" data-bind="intention" rows="3" placeholder="This Ramadan, I want to…" aria-label="My intention">${esc(state.intention)}</textarea>
      <div class="row-actions"><button class="btn btn--primary" data-action="intentDone">Done</button></div></div>`;
  }
  if (!state.intention?.trim()) return '';
  return `<div class="intention-card"><div class="label">My intention</div>
    <p class="intention-text">${esc(state.intention)}</p>
    <button class="btn--text muted fine" data-action="intentEdit">Edit</button></div>`;
}

// No intention yet: ask gently, and more often as Ramadan gets close.
function intentCard(s) {
  if (state.intention?.trim() || hidden('intent') || s.phase === 'shawwal') return '';
  const near = nearRamadan(s);
  return cardHtml({
    label: near ? (s.phase === 'ramadan' ? 'Ramadan' : 'Ramadan is close') : 'Your intention',
    title: 'Why does this Ramadan matter to you?',
    body: '<p>Write your intention once. You’ll see it here every day, especially when it gets hard.</p>',
    buttons: [['Write my intention', 'intentEdit', '', true], ['Later', 'snooze', `data-key="intent" data-days="${near ? 1 : 7}"`]],
  });
}

function journeyCard(s) {
  const near = nearRamadan(s);
  return monthCard(s) || (near && intentCard(s)) || weekCard() || homeCard() || intentCard(s) || signInCard(s) || feedbackCard();
}

// "Every day" adds nothing under a habit's name, so it isn't shown.
const plainLevel = (l) => ['every day', 'do it'].includes(l.toLowerCase());

// One tick per habit: you did it, or you didn't. Old "small" marks still count as done.
function habitBlock(h, day, iso, stage) {
  const done = isDone(markOf(state, iso, h.id));
  const weekly = h.freq?.type === 'weekly' ? `<span class="muted count">${weekCount(state, h, day)} of ${h.freq.times} this week</span>` : '';
  const small = h.kind !== 'drop' && h.small && h.small !== levelFor(h, stage) ? ` · hard day: ${esc(h.small)}` : '';
  return `<button class="habit habit-check" data-action="mark" data-id="${h.id}" data-date="${iso}" data-v="full" ${pressed(done)} aria-label="${esc(h.title)}: ${done ? 'done' : 'not done'}">
    <span class="check" aria-hidden="true"></span>
    <span class="habit-text">
      <span class="habit-name">${h.id === state.focusId ? '<i class="dot"></i>' : ''}${esc(h.title)}</span>
      ${plainLevel(levelFor(h, stage)) && !small ? '' : `<span class="muted lvl">${h.kind === 'drop' ? 'Keep to: ' : ''}${esc(levelFor(h, stage))}${small}</span>`}
      ${h.niyyah ? `<span class="niyyah">${esc(h.niyyah)}</span>` : ''}
    </span>${weekly}</button>`;
}

function taskRow(t, showArea = false) {
  return `<div class="row task ${t.done ? 'done' : ''}">
    <button class="taskcheck" data-action="taskToggle" data-id="${t.id}" ${pressed(t.done)} aria-label="Done"><span class="box"></span>
      <span class="task-text">${esc(t.text)}${showArea && t.areaId ? `<small>${esc(areaName(t.areaId))}</small>` : ''}</span></button>
    <span class="due">${t.done ? 'Done' : dueText(t.due)}</span>
    ${showArea ? `<button class="btn--text x" data-action="taskRemove" data-id="${t.id}" aria-label="Remove">×</button>` : ''}
  </div>`;
}

function measureRow(m, from, label) {
  const e = sortedEntries(m);
  const last = e[e.length - 1];
  const ch = measureChange(m, from, today());
  return `<div class="row measure-row"><span class="muted">${esc(m.name)}</span>
    <span><b>${esc(formatValue(last.value, m.unit))}</b>${ch && ch.diff ? ` <small class="${goodChange(m, ch.diff) ? '' : 'muted'}">${ch.diff > 0 ? '↑' : '↓'} ${esc(formatValue(Math.abs(round2(ch.diff)), m.unit === '$' ? '$' : ''))} ${label}</small>` : ''}</span></div>`;
}

function dashDay(journey = '') {
  const day = addDays(today(), ui.shift);
  const iso = toISO(day);
  const s = season(day, off());
  const due = state.habits.filter((h) => dueOn(h, day, off()));
  const score = due.filter((h) => isDone(markOf(state, iso, h.id))).length;
  const progress = due.length ? Math.round((score / due.length) * 100) : 0;
  const focus = due.find((h) => h.id === state.focusId) || due[0];

  let note = null;
  for (let i = 1; i <= 3 && !note; i++) {
    const t = state.log[toISO(addDays(day, -i))]?.reflection?.tomorrow;
    if (t && t.trim()) note = t;
  }

  const sections = state.areas.map((a) => {
    const habits = due.filter((h) => h.areaId === a.id);
    const m = state.measures.find((x) => x.areaId === a.id && x.status !== 'paused' && x.entries.length);
    if (!habits.length && !m) return '';
    const done = habits.filter((h) => isDone(markOf(state, iso, h.id))).length;
    return `<section class="section area-card">
      <div class="section-head"><span class="area-badge" aria-hidden="true">${esc([...a.name.trim()][0] || '·')}</span><h2 class="h2">${esc(a.name)}</h2>${habits.length ? `<span class="area-count">${done} of ${habits.length}</span>` : ''}</div>
      ${m ? measureRow(m, s.range.rajab, 'since Rajab') : ''}
      ${habits.map((h) => habitBlock(h, day, iso, s.stage)).join('')}
    </section>`;
  }).join('');

  const r = state.log[iso]?.reflection || {};
  const ramadanish = s.phase === 'ramadan' || s.phase === 'shawwal';
  // The evening questions are for Ramadan unless the person wants them every day.
  const showReflect = ramadanish || state.settings.reflect === 'always';
  return `<div class="day-cols"><div class="day-main">${periodSwitch(ui.shift === 0 ? `Today · ${formatDay(day, { weekday: 'short', day: 'numeric', month: 'short' })}` : formatDay(day), ui.shift < 0)}
    ${note && ui.shift === 0 ? `<div><div class="label">From last night</div><p class="quote">“${esc(note)}”</p></div>` : ''}
    ${focus ? `<div class="card card--focus"><div class="label gold"><i class="dot"></i>Today’s focus</div>
      <button class="focus-tick" data-action="mark" data-id="${focus.id}" data-date="${iso}" data-v="full" ${pressed(isDone(markOf(state, iso, focus.id)))} aria-label="${esc(focus.title)}: ${isDone(markOf(state, iso, focus.id)) ? 'done' : 'not done'}"></button>
      <div class="focus-title">${esc(focus.title)}</div>${plainLevel(levelFor(focus, s.stage)) ? '' : `<div class="focus-level">${esc(levelFor(focus, s.stage))}</div>`}
      ${focus.small && focus.small !== levelFor(focus, s.stage) ? `<div class="focus-soft">Hard day: ${esc(focus.small)} still counts.</div>` : ''}</div>` : ''}
    ${due.length ? `<div class="day-progress"><div class="section-head"><span class="prog-count">${score === due.length ? `All ${due.length} done` : `${score} of ${due.length} done`}</span><span class="prog-line">${score === due.length ? 'All done. Rest well.' : score ? 'Keep going, gently.' : 'A small start is enough.'}</span></div>${bar(progress)}</div>` : ''}
    ${sections || `<p class="muted">${state.habits.some((h) => h.status === 'paused') ? 'Nothing else today. Rest well.' : 'Nothing scheduled for this day. Add habits in Settings.'}</p>`}
    ${ui.shift === 0 ? comingUp(s) : ''}
    ${ui.shift === 0 ? journey : ''}
    ${ui.shift === 0 ? pausePanel() : ''}
    </div><aside class="day-side">
    ${ui.shift === 0 ? intentionBlock() : ''}
    ${ui.shift === 0 ? `<div class="verse-day"><div class="label">Verse of the day</div>${verseCard(TODAY_VERSES, false)}</div>` : ''}
    ${fastsCard(s, iso)}
    ${s.phase === 'ramadan' ? ramadanDayBlock() : ''}
    ${readyBlock(s, iso)}
    ${duaBlock(s)}
    ${showReflect ? `<section class="tonight">
      <h2 class="h2">${ui.shift < 0 ? 'Looking back' : 'Tonight'}</h2>
      <label>What worked?<textarea class="reflect" data-bind="log.${iso}.reflection.worked" rows="1" placeholder="A sentence is enough">${esc(r.worked)}</textarea></label>
      <label>What got in the way?<textarea class="reflect" data-bind="log.${iso}.reflection.blocked" rows="1" placeholder="No judgement">${esc(r.blocked)}</textarea></label>
      <label>One thing to do differently tomorrow<textarea class="reflect" data-bind="log.${iso}.reflection.tomorrow" rows="1" placeholder="You’ll see this tomorrow morning">${esc(r.tomorrow)}</textarea></label>
    </section>` : ''}</aside></div>`;
}

// ---------- fiqh of Ramadan ----------
// What the classical books say, through Qaf. Passages are Arabic, quoted exactly as printed,
// with the book, author and page, and a link to read them in full. Only set topics are asked.

const FIQH_TOPICS = [['intention', 'Intention for the fast'], ['suhoor', 'Suhoor'], ['iftar', 'Breaking the fast'], ['breaks', 'What breaks the fast'],
  ['forgot', 'Eating by mistake'], ['travel', 'Travelling'], ['ill', 'Illness and old age'], ['period', 'Periods and after childbirth'],
  ['makeup', 'Making up missed fasts'], ['taraweeh', 'Taraweeh'], ['itikaf', 'Iʿtikaf'], ['qadr', 'Laylat al-Qadr'], ['fitr', 'Zakat al-Fitr']];
const PAUSE_FIQH = { period: 'period', unwell: 'ill', travel: 'travel' };
const fiqhFound = {};
const fiqhEnglish = {};

function fetchFiqhEn(topic) {
  if (remote.pending.has(`fiqhEn:${topic}`)) return;
  remote.pending.add(`fiqhEn:${topic}`);
  cloud.seasonApi({ kind: 'fiqhEn', topic })
    .then((j) => { fiqhEnglish[topic] = j; })
    .catch(() => { fiqhEnglish[topic] = 'error'; remote.pending.delete(`fiqhEn:${topic}`); })
    .finally(() => { if (ui.sub === 'fiqh') rerender(); });
}

// The verses and hadith on a topic, in published English, with the Arabic of each verse.
function fiqhEnBlock(topic) {
  const en = fiqhEnglish[topic];
  if (en === undefined) { fetchFiqhEn(topic); return '<p class="muted">Loading…</p>'; }
  if (en === 'error') return '<p class="muted">The English can’t load right now.</p>';
  const verses = en.verses.map((v) => `<figure class="verse">
      <p class="verse-ar" lang="ar" dir="rtl">${esc(v.arabic)}</p>
      <blockquote class="verse-en">${esc(v.english)}</blockquote>
      <figcaption>${esc(SURAHS[v.key.split(':')[0]] || 'Surah')} ${esc(v.key)} · ${esc(v.translation)} · <a href="${esc(v.link)}" target="_blank" rel="noopener">Quran.com ↗</a></figcaption>
    </figure>`).join('');
  const hadith = en.hadith.map((h) => `<div class="hadith fiqh-hadith"><p>${esc(h.text)}</p>
      <small class="muted">${esc(h.source)}${h.grade ? ` · ${esc(h.grade)}` : ''} · <a href="${esc(/^https:\/\/sunnah\.com\//.test(h.link) ? h.link : 'https://sunnah.com')}" target="_blank" rel="noopener">Sunnah.com ↗</a></small></div>`).join('');
  return `${verses}${hadith ? `<div class="hadith-list">${hadith}</div>` : ''}
    <p class="muted small credit">Quran translation and hadith from Quran Foundation (Saheeh International, Sunnah.com English).</p>`;
}

function fetchFiqh(topic, from) {
  const id = `${topic}:${from}`;
  if (remote.pending.has(`fiqh:${id}`)) return;
  remote.pending.add(`fiqh:${id}`);
  cloud.seasonApi({ kind: 'fiqh', topic, from })
    .then((j) => { fiqhFound[id] = j.items || []; })
    .catch(() => { fiqhFound[id] = 'error'; remote.pending.delete(`fiqh:${id}`); })
    .finally(() => { if (ui.sub === 'fiqh') rerender(); });
}

function viewFiqh() {
  const f = ui.fiqh || (ui.fiqh = { topic: 'breaks', from: 'fiqh' });
  const id = `${f.topic}:${f.from}`;
  const items = fiqhFound[id];
  if (items === undefined) fetchFiqh(f.topic, f.from);
  const label = FIQH_TOPICS.find(([k]) => k === f.topic)?.[1] || '';
  return `${pageHead('Fiqh of Ramadan', 'What the classical books say about fasting and Ramadan.')}
    <div class="fiqh-layout"><nav class="fiqh-side" aria-label="Topics">
      <div class="chips fiqh-topics">${FIQH_TOPICS.map(([k, l], i) => `<button class="chip" data-action="fiqhTopic" data-k="${k}" ${pressed(f.topic === k)}><span class="fiqh-num">${i + 1}</span>${l}</button>`).join('')}</div>
    </nav><div class="fiqh-main">
    <div class="card fiqh-note"><p>For each topic: the verses and hadith in English, then what the classical scholars wrote, in Arabic as printed.
      A passage can be one scholar’s view among several. For your own situation, ask a scholar you trust.</p></div>
    <section class="section fiqh-en"><div class="label fiqh-count">Topic ${FIQH_TOPICS.findIndex(([k]) => k === f.topic) + 1} of ${FIQH_TOPICS.length}</div><h2 class="h2">${esc(label)}</h2>
      <div class="label">In the Quran and Sunnah</div>
      ${fiqhEnBlock(f.topic)}
    </section>
    <section class="section passages">
      <div class="label">What the scholars wrote <span class="muted">· Arabic</span></div>
      <p class="muted small">The classical books explain the rulings in detail. These are in Arabic as printed; each links to the full page.</p>
      <div class="seg fiqh-from">${[['fiqh', 'Books of fiqh'], ['hadith', 'Hadith books']].map(([k, l]) => `<button data-action="fiqhFrom" data-k="${k}" ${pressed(f.from === k)}>${l}</button>`).join('')}</div>
      ${items === undefined ? '<p class="muted">Searching the books…</p>'
        : items === 'error' ? '<p class="overdue">These can’t load right now. Check your connection and try again.</p><button class="btn" data-action="fiqhRetry">Try again</button>'
        : !items.length ? '<p class="muted">Nothing found for this one.</p>'
        : items.map((x) => `<article class="passage">
          <p class="passage-ar" lang="ar" dir="rtl">${esc(x.text)}</p>
          <a class="passage-cite" href="${esc(/^https:\/\//.test(x.url) ? x.url : 'https://qaf.ai')}" target="_blank" rel="noopener">${esc(x.title)} ↗</a>
          ${x.cut ? `<small class="muted">Shortened here. Tap the source to read it all.</small>` : ''}
        </article>`).join('')}
      <p class="muted small credit">From the Qaf library of classical Islamic books (qaf.ai). Quran verses and hadith inside passages are quoted as the book quotes them.</p>
    </section>
    ${(() => {
      const i = FIQH_TOPICS.findIndex(([k]) => k === f.topic);
      const prev = FIQH_TOPICS[i - 1];
      const next = FIQH_TOPICS[i + 1];
      return `<div class="fiqh-pager">${prev ? `<button class="btn" data-action="fiqhTopic" data-k="${prev[0]}" data-top="1"><small>Previous</small>${esc(prev[1])}</button>` : '<span></span>'}
        ${next ? `<button class="btn next" data-action="fiqhTopic" data-k="${next[0]}" data-top="1"><small>Next</small>${esc(next[1])}</button>` : '<span></span>'}</div>`;
    })()}
    </div></div>`;
}

// ---------- looking ahead ----------
// Tapping a month on the season bar shows what's planned for it, without changing anything.

const STAGE_ORDER = ['rajab', 'shaban', 'ramadan', 'keep'];
const STAGE_NAME = { rajab: 'Rajab', shaban: 'Shaʿban', ramadan: 'Ramadan', keep: 'Shawwal' };
const planned = () => state.habits.filter((h) => h.status !== 'stopped');

// Habits not on today's list because they rest this month or start later, by the month they start.
function comingUp(s) {
  const later = STAGE_ORDER.slice(STAGE_ORDER.indexOf(s.stage) + 1);
  const groups = {};
  for (const h of planned()) {
    let k = null;
    if (h.status === 'ready' && h.startOn && h.startOn > todayIso()) k = season(fromISO(h.startOn), off()).stage;
    else if (!levelFor(h, s.stage)) k = later.find((x) => levelFor(h, x));
    if (k && k !== s.stage) (groups[k] = groups[k] || []).push(h.title);
  }
  const rows = STAGE_ORDER.filter((k) => groups[k]).map((k) => `<button class="coming-row" data-action="peek" data-k="${k}">
    <span><span class="muted">Starts in ${STAGE_NAME[k]}:</span> ${esc(groups[k].join(', '))}</span><span class="muted">›</span></button>`);
  return rows.length ? `<div class="coming-up"><div class="label">Coming up</div>${rows.join('')}</div>` : '';
}

function peekView(k) {
  const now = today();
  const s = season(now, off());
  const r = s.range;
  const spans = { rajab: [r.rajab, r.shaban], shaban: [r.shaban, r.ramadan], ramadan: [r.ramadan, r.shawwal], keep: [r.shawwal, addDays(r.end, 1)] };
  const [a, b] = spans[k];
  const md = (d) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const cur = s.stage;
  const isPast = STAGE_ORDER.indexOf(k) < STAGE_ORDER.indexOf(cur);
  const ahead = STAGE_ORDER.indexOf(k) > STAGE_ORDER.indexOf(cur);
  const list = planned();
  const on = list.filter((h) => levelFor(h, k));
  const resting = list.filter((h) => !levelFor(h, k));
  const levelText = (h) => {
    const now = levelFor(h, cur);
    const then = levelFor(h, k);
    const show = (l) => (plainLevel(l) ? 'Every day' : l);
    if (ahead && !now) return `<span class="tag">New this month</span> ${esc(show(then))}`;
    if (ahead && now !== then) return `<span class="muted">${esc(show(now))} →</span> <b>${esc(show(then))}</b>`;
    return esc(show(then));
  };
  const sections = state.areas.map((ar) => {
    const hs = on.filter((h) => h.areaId === ar.id);
    if (!hs.length) return '';
    return `<section class="section"><h2 class="h2">${esc(ar.name)}</h2>
      ${hs.map((h) => `<div class="row peek-row"><span><b>${esc(h.title)}</b><br><small class="peek-level">${levelText(h)}</small></span>
        <small class="muted">${h.status === 'paused' ? 'Paused' : h.freq?.type && h.freq.type !== 'daily' ? esc(freqLabel(h.freq)) : ''}</small></div>`).join('')}
    </section>`;
  }).join('');
  return `<div class="peek">
    <div class="peek-head">
      <div><div class="label">${isPast ? 'What you planned for' : k === cur ? 'This month' : 'Planned for'}</div>
        <h2 class="peek-title">${STAGE_NAME[k]}</h2><div class="muted peek-dates">${md(a)} – ${md(addDays(b, -1))}</div></div>
      <button class="btn" data-action="peekClose">← Today</button>
    </div>
    ${sections || `<p class="muted">Nothing planned for ${STAGE_NAME[k]} yet.</p>`}
    ${resting.length ? `<p class="muted fine peek-rest">Resting in ${STAGE_NAME[k]}: ${esc(resting.map((h) => h.title).join(', '))}</p>` : ''}
    <div class="row-actions"><button class="btn--text" data-action="go" data-sub="settings">Change habits or months</button></div>
  </div>`;
}

// ---------- breaks ----------
// For a period, illness, travel or anything else. Paused days never count as missed.

const PAUSE_WHY = [['period', 'Period'], ['unwell', 'Unwell'], ['travel', 'Travelling'], ['other', 'Something else']];
const whyText = (k) => PAUSE_WHY.find(([v]) => v === k)?.[1] || '';

function pausePanel() {
  const paused = state.habits.filter((h) => h.status === 'paused');
  const list = paused.length ? `<section class="section on-break"><div class="section-head"><h2 class="h2">On a break</h2>
      ${paused.length > 1 ? '<button class="btn--text" data-action="resumeAll">Resume all</button>' : ''}</div>
      ${paused.map((h) => `<div class="row"><span><b>${esc(h.title)}</b><br><small class="muted">${[whyText(h.pauseWhy), h.resumeOn ? `back ${esc(shortDay(fromISO(h.resumeOn)))}` : 'until you resume'].filter(Boolean).join(' · ')}</small></span>
        <button class="btn" data-action="resume" data-id="${h.id}">Resume</button></div>`).join('')}</section>` : '';
  const p = ui.pause;
  if (!p) {
    const any = state.habits.some((h) => (h.status || 'active') === 'active');
    return `${list}${any ? '<button class="btn--text muted pause-link" data-action="pauseOpen">Taking a break? Pause habits</button>' : ''}`;
  }
  const active = state.habits.filter((h) => (h.status || 'active') === 'active');
  return `${list}<section class="card pause-card"><div class="jc-title">Pause habits</div>
    <p class="muted">For your period, illness, travel or anything else. Paused days don’t count as missed, and your history is kept.</p>
    <div class="small-label">Why <span class="muted">(only you see this)</span></div>
    <div class="chips">${PAUSE_WHY.map(([k, l]) => `<button class="chip" data-action="pauseWhy" data-k="${k}" ${pressed(p.why === k)}>${l}</button>`).join('')}</div>
    ${PAUSE_FIQH[p.why] ? `<button class="btn--text fiqh-link" data-action="fiqhOpen" data-k="${PAUSE_FIQH[p.why]}">What the scholars say about fasting ${{ period: 'during a period', ill: 'when ill', travel: 'while travelling' }[PAUSE_FIQH[p.why]]} ›</button>` : ''}
    <div class="small-label">Which habits</div>
    <div class="check-list">${active.map((h) => `<button class="check-row compact" data-action="pausePick" data-id="${h.id}" ${pressed(p.ids.has(h.id))}><span><b>${esc(h.title)}</b><small>${esc(areaName(h.areaId))}${startStage(h) !== season(today(), off()).stage && BUILD_STAGES.indexOf(startStage(h)) > BUILD_STAGES.indexOf(season(today(), off()).stage) ? ` · starts in ${MONTH_NAMES[startStage(h)]}` : ''}</small></span><span class="box"></span></button>`).join('')}</div>
    <div class="small-label">For how long</div>
    <div class="seg">${[['today', 'Just today'], ['open', 'Until I resume']].map(([k, l]) => `<button data-action="pauseUntil" data-k="${k}" ${pressed(p.until === k)}>${l}</button>`).join('')}</div>
    <div class="row-actions"><button class="btn btn--primary" data-action="pauseSave" ${p.ids.size ? '' : 'disabled'}>Pause ${p.ids.size ? plural(p.ids.size, 'habit') : ''}</button>
      <button class="btn" data-action="pauseCancel">Cancel</button></div></section>`;
}

// ---------- the side of Today ----------

function readyBlock(s, iso) {
  const before = s.phase !== 'ramadan' && s.phase !== 'shawwal';
  const horizon = toISO(addDays(fromISO(iso), 7));
  const open = state.tasks.filter((t) => !t.done).sort((a, b) => (a.due < b.due ? -1 : 1));
  const doneToday = state.tasks.filter((t) => t.done && t.doneAt === iso);
  const show = [...doneToday, ...(before ? open : open.filter((t) => t.due <= horizon))].slice(0, 6);
  const done = state.tasks.length - open.length;
  if (!before && !show.length) return '';
  if (!state.tasks.length) {
    return `<section class="section"><div class="section-head"><h2 class="h2">Getting ready</h2></div>
      <button class="row link-row" data-action="go" data-sub="prepare"><span>What do you need to sort out before Ramadan?<br><small class="muted">Add a few things: food, work, gifts, a Quran plan.</small></span><span class="muted">›</span></button></section>`;
  }
  return `<section class="section"><div class="section-head"><h2 class="h2">${before ? 'Getting ready' : 'To do'}</h2>
      <button class="btn--text muted" data-action="go" data-sub="prepare">${done} of ${state.tasks.length} done →</button></div>
    ${show.map((t) => taskRow(t)).join('') || '<p class="muted">All done. Alhamdulillah.</p>'}</section>`;
}

function duaBlock(s) {
  if (!state.duas.length || s.phase === 'shawwal') return '';
  return `<section class="section"><div class="section-head"><h2 class="h2">My duas</h2>
      <button class="btn--text muted" data-action="go" data-sub="prepare">${plural(state.duas.length, 'dua')} →</button></div>
    ${state.duas.slice(0, 3).map((d) => `<div class="row dua-row">${esc(d.text)}</div>`).join('')}</section>`;
}

function ramadanDayBlock() {
  const grid = ramadanDayGrid();
  return `<section class="section"><div class="section-head"><h2 class="h2">My Ramadan day</h2>
      <button class="btn--text muted" data-action="go" data-sub="prepare">${grid ? 'Edit' : 'Plan it'} →</button></div>
    ${grid || '<p class="muted">Plan when you’ll eat, sleep, work and pray, so each day has a shape.</p>'}</section>`;
}

function fastsCard(s, iso) {
  const { owed, made } = state.fasts;
  const left = Math.max(0, owed - made.length);
  if (!owed || s.phase === 'ramadan' || s.phase === 'shawwal') return '';
  if (left === 0) {
    const last = [...made].sort().pop();
    if (!last || daysBetween(fromISO(last), today()) > 2) return '';
    return `<div class="card fasts done"><span class="tick">✓</span><div><b>All ${owed} fasts made up</b><br><span class="muted">You start Ramadan owing nothing.</span></div></div>`;
  }
  const days = Math.max(0, s.daysToRamadan);
  // In Shaʿban, or when time is running short, this turns red.
  const urgent = s.phase === 'shaban' || (days > 0 && days / left < 2);
  const logged = made.includes(iso);
  const button = logged
    ? `<button class="btn wide" data-action="fastUndo" data-date="${iso}">Fasted this day ✓ · Undo</button>`
    : `<button class="btn ${urgent ? 'btn--alert' : ''} wide" data-action="fastLog" data-date="${iso}">I made up a fast this day</button>`;
  if (urgent) {
    return `<div class="card card--urgent fasts"><div class="label">Before Ramadan</div><div class="fast-top"><span class="fast-num">${left}</span><div><b>${plural(left, 'fast')} to make up, ${plural(days, 'day')} left</b>
      <p>${days <= left ? 'Fast every day you can from now.' : days / left < 2 ? 'Fast every other day from now to finish before Ramadan.' : `Make them up before Ramadan starts: about one every ${Math.max(1, Math.floor(days / left))} days.`}</p></div></div>${button}</div>`;
  }
  return `<div class="card fasts"><div class="label">Make-up fasts</div><div class="fast-top"><span class="fast-num">${left}</span><div><b>${left === 1 ? 'fast' : 'fasts'} to make up</b>
    <p class="muted">${plural(days, 'day')} until Ramadan · about one every ${Math.max(1, Math.floor(days / left))} days</p></div></div>${button}</div>`;
}

function ramadanDayGrid(editable = false) {
  const p = state.plan;
  const cells = [['suhoor', 'Suhoor'], ['sleep', 'Sleep'], ['work', 'Work'], ['iftar', 'Iftar'], ['quran', 'Quran'], ['night', 'Nights']];
  if (!editable && !cells.some(([k]) => p[k]?.trim())) return '';
  return `<div class="day-grid">${cells.map(([k, l]) => `<div><span class="muted">${l}</span>${editable
    ? `<input data-bind="plan.${k}" value="${esc(p[k])}" placeholder="—" aria-label="${l}">` : `<b>${esc(p[k] || '—')}</b>`}</div>`).join('')}</div>`;
}

function weekCells(h, days, tIso) {
  return `<div class="week">${days.map((d) => {
    const iso = toISO(d);
    if (!dueOn(h, d, off())) return '<span class="cell" data-state="off"></span>';
    const v = markOf(state, iso, h.id);
    if (iso > tIso) return '<span class="cell" data-future></span>';
    return `<button class="cell" data-action="cell" data-id="${h.id}" data-date="${iso}" ${v ? `data-state="${v}"` : ''} aria-label="${esc(h.title)}, ${esc(formatDay(d))}: ${v || 'open'}"></button>`;
  }).join('')}</div>`;
}

function dashWeek() {
  const mon = addDays(mondayOf(today()), ui.shift * 7);
  const days = Array.from({ length: 7 }, (_, i) => addDays(mon, i));
  const tIso = todayIso();
  const header = `<div class="week week-head">${days.map((d) => `<div class="day ${toISO(d) === tIso ? 'today' : ''}"><small>${WEEKDAYS[d.getDay()][0]}</small>${d.getDate()}</div>`).join('')}</div>`;
  const sections = state.areas.map((a) => {
    const habits = state.habits.filter((h) => h.areaId === a.id && days.some((d) => dueOn(h, d, off())));
    if (!habits.length) return '';
    return `<section class="section"><h2 class="h2">${esc(a.name)}</h2>
      ${habits.map((h) => {
        const st = habitStats(state, h, days[0], days[6], today());
        return `<div class="week-habit"><div class="section-head"><b>${esc(h.title)}</b><span class="muted">${st.due ? `${st.done} of ${st.due}` : ''}</span></div>${weekCells(h, days, tIso)}</div>`;
      }).join('')}</section>`;
  }).join('');
  const tasks = state.tasks.filter((t) => t.due >= toISO(days[0]) && t.due <= toISO(days[6]));
  return `${periodSwitch(`${shortDay(days[0])} – ${shortDay(days[6])}`, true)}
    ${header}
    ${sections || '<p class="muted">Nothing scheduled this week.</p>'}
    <p class="muted fine">Tap a square to tick it, or tap again to untick.</p>
    ${tasks.length ? `<section class="section"><h2 class="h2">Due this week</h2>${tasks.map((t) => taskRow(t)).join('')}</section>` : ''}`;
}

function shiftedMonth(shift) {
  let r = monthRange(today(), off());
  for (let i = 0; i < Math.abs(shift); i++) r = monthRange(addDays(shift < 0 ? r.start : r.end, shift < 0 ? -1 : 1), off());
  return r;
}

function dashMonth() {
  const r = shiftedMonth(ui.shift);
  const tIso = todayIso();
  const days = [];
  for (let d = r.start; d <= r.end; d = addDays(d, 1)) days.push(d);
  const rows = state.habits.filter((h) => days.some((d) => dueOn(h, d, off()))).map((h) => {
    const hs = habitStats(state, h, r.start, r.end, today());
    return `<div class="month-habit"><div class="section-head"><b>${esc(h.title)}</b><span class="pct">${hs.due && hs.due < EARLY_DAYS ? `${hs.done} of ${hs.due}` : pct(hs.pct)}</span></div>
      <div class="strip">${days.map((d) => {
        const iso = toISO(d);
        if (!dueOn(h, d, off())) return '<i class="off"></i>';
        return `<i class="${iso > tIso ? 'future' : markOf(state, iso, h.id) || 'missed'}"></i>`;
      }).join('')}</div></div>`;
  }).join('');
  const tasks = state.tasks.filter((t) => t.due >= toISO(r.start) && t.due <= toISO(r.end));
  return `${periodSwitch(r.label, true)}
    <section class="section"><div class="section-head"><h2 class="h2">${esc(r.label.split(' ')[0])}</h2><span class="muted">${(() => { const st = periodStats(state, r.start, r.end, today()); return isEarly(r.start, r.end) ? `${keptLabel(st, true)} done` : `${pct(st.pct)} consistent`; })()}</span></div>
      ${rows || '<p class="muted">No habits this month.</p>'}</section>
    ${tasks.length ? `<section class="section"><h2 class="h2">Due this month</h2>${tasks.map((t) => taskRow(t)).join('')}</section>` : ''}`;
}

function growthTable(sy) {
  const r = seasonRange(sy, off());
  const spans = [[r.rajab, addDays(r.shaban, -1)], [r.shaban, addDays(r.ramadan, -1)], [r.ramadan, r.ramadanEnd], [r.shawwal, r.end]];
  const now = today();
  const rows = state.habits.map((h) => {
    const cells = spans.map(([a, b]) => (a > now ? null : habitStats(state, h, a, b, now)));
    if (!cells.some((c) => c && c.due)) return '';
    return `<tr><th>${esc(h.title)}</th>${cells.map((c) => {
      if (!c || !c.due) return '<td><span class="muted">—</span></td>';
      if (c.due < EARLY_DAYS) return `<td><span class="heat early" title="Percentages start after a week">${c.done}/${c.due}</span></td>`;
      const p = c.pct / 100;
      return `<td><span class="heat ${p > 0.55 ? 'light' : ''}" style="--a:${(0.12 + p * 0.88).toFixed(2)}">${c.pct}%</span></td>`;
    }).join('')}</tr>`;
  }).join('');
  return `<p class="muted fine">For a habit’s first week this shows days done (like 3/4), then a percentage.</p><table class="growth"><thead><tr><th></th>${STAGES.map((s) => `<th>${s.label}</th>`).join('')}</tr></thead>
    <tbody>${rows || '<tr><td colspan="5" class="muted">No habits tracked in this season yet.</td></tr>'}</tbody></table>`;
}

function dashSeason() {
  const sy = seasonYearOf(today(), off()) + ui.shift;
  const r = seasonRange(sy, off());
  const open = state.tasks.filter((t) => !t.done).sort((a, b) => (a.due < b.due ? -1 : 1));
  return `${periodSwitch(`Ramadan ${sy} season`, true)}
    <p class="muted">Rajab ${shortDay(r.rajab)} · Shaʿban ${shortDay(r.shaban)} · Ramadan ${shortDay(r.ramadan)} · Shawwal ${shortDay(r.shawwal)}</p>
    <section class="section"><h2 class="h2">How each habit grew</h2>${growthTable(sy)}</section>
    ${ui.shift === 0 && open.length ? `<section class="section"><div class="section-head"><h2 class="h2">Getting ready</h2><span class="muted">${state.tasks.length - open.length} of ${state.tasks.length}</span></div>
      ${open.slice(0, 5).map((t) => taskRow(t)).join('')}</section>` : ''}`;
}

// ---------- prepare ----------

function viewPrepare() {
  const s = season(today(), off());
  const { owed, made } = state.fasts;
  const sorted = [...state.tasks].sort((a, b) => (a.done - b.done) || (a.due < b.due ? -1 : 1));
  const left = Math.max(0, owed - made.length);
  const sub = s.phase === 'ramadan' || s.phase === 'shawwal' ? 'Your preparation, kept for next year.' : `${plural(s.daysToRamadan, 'day')} until Ramadan.`;
  return `${pageHead(s.phase === 'ramadan' || s.phase === 'shawwal' ? 'Ramadan plans' : 'Getting ready', sub)}
    <section class="section"><div class="section-head"><h2 class="h2">Get ready</h2><span class="muted">${state.tasks.filter((t) => t.done).length} of ${state.tasks.length}</span></div>
      ${sorted.map((t) => taskRow(t, true)).join('')}
      <details class="add-more"><summary>+ Add a task</summary>
        <form class="stack" data-form="task">
          <input class="input" name="text" placeholder="Something to sort out" autocomplete="off">
          <div class="two"><select class="input" name="area" aria-label="Area">${areaOptions(state.areas[0]?.id)}</select>
            <select class="input" name="due" aria-label="Due"><option value="week">This week</option><option value="month">This month</option>
              <option value="before" selected>Before Ramadan</option></select></div>
          <label class="muted small-label">Or a date<input class="input" name="date" type="date"></label>
          <button class="btn">Add task</button>
        </form></details>
    </section>

    <section class="section"><div class="section-head"><h2 class="h2">Make-up fasts</h2><span class="muted">${made.length} of ${owed}</span></div>
      ${owed ? `<div class="fast-cells">${Array.from({ length: owed }, (_, i) => `<i class="${i < made.length ? 'on' : ''}"></i>`).join('')}</div>
        <p class="muted">${left ? `${left} left. ${s.daysToRamadan > 0 && s.phase !== 'ramadan' ? `About one every ${Math.max(1, Math.floor(s.daysToRamadan / left))} days finishes them before Ramadan.` : ''}` : 'All made up. Alhamdulillah.'}</p>` : '<p class="muted">You don’t owe any fasts.</p>'}
      <div class="inline-stepper"><span>Fasts I owe</span>
        <button class="round sm" data-action="owed" data-d="-1" aria-label="One less">−</button><output>${owed}</output>
        <button class="round sm" data-action="owed" data-d="1" aria-label="One more">+</button></div>
      ${made.length ? `<details class="add-more"><summary>Fasts made up</summary>${[...made].sort().reverse().map((d) => `<div class="row"><span>${esc(formatDay(fromISO(d)))}</span>
        <button class="btn--text muted" data-action="fastUndo" data-date="${d}">Remove</button></div>`).join('')}</details>` : ''}
      ${left && s.phase !== 'ramadan' && s.phase !== 'shawwal' ? `<button class="btn" data-action="fastLog" data-date="${todayIso()}" ${made.includes(todayIso()) ? 'disabled' : ''}>${made.includes(todayIso()) ? 'Logged for today ✓' : 'I made up a fast today'}</button>` : ''}
    </section>

    <section class="section"><h2 class="h2">Intention</h2>
      <textarea class="reflect serif-italic" data-bind="intention" rows="3" placeholder="This Ramadan, I want to…">${esc(state.intention)}</textarea></section>

    <section class="section"><div class="section-head"><h2 class="h2">Make peace</h2><span class="muted">Only you see this</span></div>
      ${state.mend.map((m) => `<div class="row"><span><b>${esc(m.name)}</b>${m.note ? `<br><span class="muted">${esc(m.note)}</span>` : ''}</span>
        <span class="row-actions"><button class="btn--text ${m.done ? '' : 'muted'}" data-action="mendToggle" data-id="${m.id}">${m.done ? 'Reached out ✓' : 'Not yet'}</button>
        <button class="btn--text x" data-action="mendRemove" data-id="${m.id}" aria-label="Remove">×</button></span></div>`).join('')}
      <form class="add-line" data-form="mend"><input class="input" name="text" placeholder="+ A name" autocomplete="off"><button class="btn">Add</button></form></section>

    <section class="section"><h2 class="h2">Dua list</h2>
      ${state.duas.map((d, i) => `<div class="row"><span><span class="muted num">${i + 1}</span>${esc(d.text)}</span>
        <button class="btn--text x" data-action="duaRemove" data-id="${d.id}" aria-label="Remove">×</button></div>`).join('')}
      <form class="add-line" data-form="dua"><input class="input" name="text" placeholder="+ Ya Allah…" autocomplete="off"><button class="btn">Add</button></form></section>

    <section class="section"><div class="section-head"><h2 class="h2">My Ramadan day</h2>
      <button class="btn--text" data-action="planEdit">${ui.planEdit ? 'Done' : 'Edit'}</button></div>
      <p class="muted">The shape of your days. It shows on Today during Ramadan.</p>
      ${ramadanDayGrid(true).replace(/<input /g, ui.planEdit ? '<input ' : '<input readonly ')}</section>`;
}

// ---------- measure ----------

function miniBars(m) {
  const e = sortedEntries(m).slice(-9);
  if (e.length < 2) return '';
  const vals = e.map((x) => x.value);
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  return `<div class="mini-bars" aria-hidden="true">${e.map((x, i) => `<i class="${i === e.length - 1 ? 'last' : ''}" style="height:${(20 + ((x.value - min) / Math.max(1e-9, max - min)) * 80).toFixed(0)}%"></i>`).join('')}</div>`;
}

function measureCard(m) {
  const i = state.measures.indexOf(m);
  const e = sortedEntries(m);
  const last = e[e.length - 1];
  const first = e[0];
  const diff = last && first ? round2(last.value - first.value) : 0;
  const menu = ui.mMenu === m.id;
  const valueParts = last ? formatValue(last.value, m.unit) : '';
  const [num, ...unit] = valueParts.startsWith('$') ? [valueParts, ''] : valueParts.split(' ');
  return `<div class="card measure ${m.status === 'paused' ? 'paused' : ''}">
    <div class="section-head"><span class="muted">${esc(m.name)}</span><button class="btn--text menu" data-action="mMenu" data-id="${m.id}" aria-label="Options">···</button></div>
    ${menu ? `<div class="menu-panel">
      <div class="two"><label class="small-label">Name<input class="input" data-bind="measures.${i}.name" value="${esc(m.name)}"></label>
      <label class="small-label">Unit<input class="input" data-bind="measures.${i}.unit" value="${esc(m.unit)}"></label></div>
      <div class="two"><label class="small-label">Area<select class="input" data-bind="measures.${i}.areaId">${areaOptions(m.areaId)}</select></label>
      <label class="small-label">Better when it goes<select class="input" data-bind="measures.${i}.direction"><option value="up" ${m.direction !== 'down' ? 'selected' : ''}>Up</option><option value="down" ${m.direction === 'down' ? 'selected' : ''}>Down</option></select></label></div>
      <div class="row-actions"><button class="btn" data-action="mPause" data-id="${m.id}">${m.status === 'paused' ? 'Resume' : 'Pause'}</button>
      <button class="btn btn--danger" data-action="mDelete" data-id="${m.id}">${ui.armed === `m${m.id}` ? 'Tap again to delete' : 'Delete'}</button></div></div>` : ''}
    <div class="measure-main"><div>
      ${last ? `<div class="m-value">${esc(num)}<span>${esc(unit.join(' '))}</span></div>
      ${diff ? `<div class="m-delta ${goodChange(m, diff) ? '' : 'muted'}">${diff > 0 ? '↑' : '↓'} ${esc(formatValue(Math.abs(diff), m.unit))} since ${esc(shortDay(fromISO(first.date)))}</div>` : ''}`
      : '<p class="muted">No readings yet. Record your starting point.</p>'}
    </div>${miniBars(m)}</div>
    ${m.status === 'paused' ? '<p class="muted">Paused. History kept.</p>' : `<form class="record" data-form="reading" data-id="${m.id}">
      <input class="input" name="value" type="number" step="any" inputmode="decimal" placeholder="New value" required aria-label="New value">
      <input class="input date" name="date" type="date" value="${todayIso()}" aria-label="Date">
      <button class="btn btn--primary">Record</button></form>`}
    ${e.length ? `<details class="add-more"><summary>History · ${plural(e.length, 'entry').replace('entrys', 'entries')}</summary>${[...e].reverse().map((x) => `<div class="row"><span>${esc(formatDay(fromISO(x.date)))}</span>
      <span>${esc(formatValue(x.value, m.unit))} <button class="btn--text x" data-action="readingRemove" data-id="${m.id}" data-entry="${x.id}" aria-label="Remove">×</button></span></div>`).join('')}</details>` : ''}
  </div>`;
}

function viewMeasure() {
  const groups = state.areas.map((a) => {
    const ms = state.measures.filter((m) => m.areaId === a.id);
    if (!ms.length) return '';
    return `<section class="section"><h2 class="h2">${esc(a.name)}</h2><div class="stack">${ms.map(measureCard).join('')}</div></section>`;
  }).join('');
  const have = new Set(state.measures.map((m) => m.name));
  const sugg = MEASURE_SUGGESTIONS.filter((x) => !have.has(x.name));
  return `${pageHead('Measurements', 'The numbers you want to move, and how they’ve moved.')}
    ${groups || '<p class="muted">Nothing measured yet. Add something that matters to you, like how much Quran you’ve memorized.</p>'}
    <section class="section"><h2 class="h2">Add a measurement</h2>
      ${sugg.length ? `<div class="chips">${sugg.map((x) => `<button class="chip" data-action="mSuggest" data-name="${esc(x.name)}">+ ${esc(x.name)}</button>`).join('')}</div>` : ''}
      <form class="stack" data-form="measure">
        <input class="input" name="text" placeholder="Or name your own, e.g. Surahs memorized" autocomplete="off">
        <div class="two"><input class="input" name="unit" placeholder="Unit, e.g. pages" autocomplete="off">
          <select class="input" name="area" aria-label="Area">${areaOptions(state.areas[0]?.id)}</select></div>
        <select class="input" name="direction" aria-label="Better when it goes"><option value="up">Better going up</option><option value="down">Better going down</option></select>
        <button class="btn">Add measurement</button>
      </form></section>`;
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
  return { start, end, label: `${['First ten days', 'Middle ten days', 'Last ten nights'][k]} · ${sy}` };
}

function recapRange(kind, shift) {
  const now = today();
  if (kind === 'week') {
    const start = addDays(mondayOf(now), shift * 7);
    return { start, end: addDays(start, 6), label: `${shortDay(start)} – ${shortDay(addDays(start, 6))}`, noun: 'this week' };
  }
  if (kind === 'month') {
    const r = shiftedMonth(shift);
    return { ...r, noun: `in ${r.label.split(' ')[0]}` };
  }
  if (kind === 'ten') return { ...tenRange(shift), noun: 'in these ten days' };
  const sy = seasonYearOf(now, off()) + shift;
  const r = seasonRange(sy, off());
  return { start: r.rajab, end: r.end, sy, label: `Ramadan ${sy} season`, noun: 'this season' };
}

function viewRecaps() {
  const kinds = [['week', 'Week'], ['month', 'Month'], ['ten', 'Ten nights'], ['season', 'Season'], ['years', 'Years']];
  const tabs = `<div class="underline-tabs">${kinds.map(([k, l]) => `<button data-action="recap" data-k="${k}" ${pressed(ui.recap === k)}>${l}</button>`).join('')}</div>`;
  let body;
  if (ui.recap === 'years') body = yearsRecap();
  else {
    const r = recapRange(ui.recap, ui.rshift);
    const canNext = recapRange(ui.recap, ui.rshift + 1).start <= today();
    body = `<div class="date-nav"><button class="arrow" data-action="rshift" data-d="-1" aria-label="Previous">←</button>
      <span>${esc(r.label)}</span><button class="arrow" data-action="rshift" data-d="1" ${canNext ? '' : 'disabled'} aria-label="Next">→</button></div>
      ${ui.recap === 'season' ? seasonRecap(r) : recapBody(r)}`;
  }
  return `${pageHead('Recaps', 'Written for you from your check-ins, measurements and reflections.')}${tabs}${body}`;
}

function summarySentence(st, noun, early = false) {
  if (st.due === 0) return 'Nothing was tracked in this period.';
  if (early) return `You’ve done ${st.done} of ${st.due} ${noun} so far. Percentages start after your first week.`;
  if (st.pct >= 80) return `You kept ${st.pct}% of your habits ${noun}. Masha’Allah. Protect it.`;
  if (st.pct >= 50) return `You kept ${st.pct}% of your habits ${noun}. Steady. Small days count.`;
  return `You kept ${st.pct}% of your habits ${noun}. See what got in the way, and make tomorrow smaller.`;
}

function learnedBlock(fIso, tIso) {
  const notes = Object.entries(state.log).filter(([d, e]) => d >= fIso && d <= tIso && e.reflection).sort(([a], [b]) => (a < b ? 1 : -1));
  const worked = uniqueBy(notes.filter(([, e]) => e.reflection.worked?.trim()), ([, e]) => e.reflection.worked).slice(0, 5);
  const blocked = uniqueBy(notes.filter(([, e]) => e.reflection.blocked?.trim()), ([, e]) => e.reflection.blocked).slice(0, 5);
  const q = (list, key) => list.map(([d, e]) => `<div class="row lesson"><span class="serif-italic">“${esc(e.reflection[key])}”</span><small class="muted">${esc(shortDay(fromISO(d)))}</small></div>`).join('');
  return `<section class="section"><h2 class="h2">What you learned</h2>
    ${worked.length || blocked.length
      ? `${worked.length ? `<div class="label sub-label">What worked</div>${q(worked, 'worked')}` : ''}
         ${blocked.length ? `<div class="label sub-label">What got in the way</div>${q(blocked, 'blocked')}` : ''}`
      : '<p class="muted">Your nightly reflections from this period will appear here.</p>'}</section>`;
}

function memoriesBlock(fIso, tIso, start) {
  const mems = state.memories.filter((m) => m.date >= fIso && m.date <= tIso).sort((a, b) => (a.date < b.date ? -1 : 1));
  const memDate = tIso < todayIso() ? tIso : todayIso();
  return `<section class="section"><h2 class="h2">Memories</h2>
    ${mems.map((m) => `<div class="row"><span>${esc(m.text)}<br><small class="muted">${esc(formatDay(fromISO(m.date)))}</small></span>
      <button class="btn--text x" data-action="memRemove" data-id="${m.id}" aria-label="Remove">×</button></div>`).join('')}
    ${start <= today() ? `<form class="add-line" data-form="memory" data-date="${memDate}"><input class="input" name="text" placeholder="+ Add a memory" autocomplete="off"><button class="btn">Add</button></form>` : ''}
  </section>`;
}

function recapBody(r) {
  const now = today();
  const st = periodStats(state, r.start, r.end, now);
  const fIso = toISO(r.start);
  const tIso = toISO(r.end);
  const early = isEarly(r.start, r.end);
  const ranked = [...st.rows].filter((x) => x.due >= EARLY_DAYS).sort((a, b) => b.pct - a.pct);
  const measures = state.measures.map((m) => ({ m, ch: measureChange(m, r.start, r.end) })).filter((x) => x.ch && x.ch.count);
  return `<p class="sentence">${esc(summarySentence(st, r.noun, early))}</p>
    <div class="stats3"><div><strong>${st.done}</strong><span class="label">Completed</span></div>
      <div><strong class="muted">${st.missed}</strong><span class="label">Missed</span></div>
      <div><strong>${early ? '—' : pct(st.pct)}</strong><span class="label">Consistency</span></div></div>
    ${ranked.length > 1 ? `<div class="two-notes"><div><span class="label">Strongest</span><b>${esc(ranked[0].h.title)}</b> <span class="muted">${ranked[0].pct}%</span></div>
      <div><span class="label">Needs care</span><b>${esc(ranked[ranked.length - 1].h.title)}</b> <span class="muted">${ranked[ranked.length - 1].pct}%</span></div></div>` : ''}
    ${st.rows.length ? `<section class="section"><h2 class="h2">Consistency</h2>${st.rows.map((x) => `<div class="split-row">
      <div class="section-head"><b>${esc(x.h.title)}</b><span class="muted">${x.due < EARLY_DAYS ? `${x.done} of ${x.due}` : pct(x.pct)}</span></div>
      <div class="bar--split"><span class="full" style="width:${(x.full / x.due) * 100}%"></span><span class="small" style="width:${(x.small / x.due) * 100}%"></span></div></div>`).join('')}</section>` : ''}
    ${measures.length ? `<section class="section"><h2 class="h2">Measurements</h2>${measures.map(({ m, ch }) => `<div class="row"><span>${esc(m.name)}<br><small class="muted">${esc(formatValue(ch.start, m.unit))} → ${esc(formatValue(ch.end, m.unit))}</small></span>
      <b>${ch.diff === 0 ? 'No change' : `${ch.diff > 0 ? '↑' : '↓'} ${esc(formatValue(Math.abs(round2(ch.diff)), m.unit))}`}</b></div>`).join('')}</section>` : ''}
    ${learnedBlock(fIso, tIso)}
    ${memoriesBlock(fIso, tIso, r.start)}`;
}

function stageSpans(sy) {
  const r = seasonRange(sy, off());
  return [['Rajab', r.rajab, addDays(r.shaban, -1)], ['Shaʿban', r.shaban, addDays(r.ramadan, -1)],
    ['Ramadan', r.ramadan, r.ramadanEnd], ['Shawwal', r.shawwal, r.end]];
}

function seasonRecap(r) {
  const now = today();
  const st = periodStats(state, r.start, r.end, now);
  const cur = stageSpans(r.sy);
  const prev = stageSpans(r.sy - 1);
  const stat = (a, b) => (a > now ? null : periodStats(state, a, b, now).pct);
  const measures = state.measures.map((m) => ({ m, ch: measureChange(m, r.start, r.end < now ? r.end : now) })).filter((x) => x.ch);
  const { owed, made } = state.fasts;
  return `<p class="sentence">${esc(summarySentence(st, r.noun))}</p>
    <div class="stages4">${cur.map(([l, a, b], i) => {
      const v = stat(a, b);
      const p = stat(prev[i][1], prev[i][2]);
      return `<div><span class="label">${l}</span><strong>${pct(v)}</strong><small class="muted">${p == null ? '' : `last: ${p}%`}</small></div>`;
    }).join('')}</div>
    <section class="section"><h2 class="h2">How each habit grew</h2>${growthTable(r.sy)}</section>
    <section class="section"><div class="label sub-label">Since Rajab</div>
      ${measures.map(({ m, ch }) => `<div class="row"><span>${esc(m.name)}</span><b>${ch.diff === 0 ? 'No change' : `${ch.diff > 0 ? '↑' : '↓'} ${esc(formatValue(Math.abs(round2(ch.diff)), m.unit))}`}</b></div>`).join('')}
      ${owed ? `<div class="row"><span>Make-up fasts</span><b>${Math.min(made.length, owed)} of ${owed} done</b></div>` : ''}
    </section>
    ${learnedBlock(toISO(r.start), toISO(r.end))}`;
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
  const cols = [['prep', 'Prepared'], ['ramadan', 'Ramadan'], ['shawwal', 'Shawwal'], ['after', 'Rest of year']];
  let sentence = 'This is your first season. Next year it will sit here next to this one, so you can see how far you’ve come.';
  if (a && b && a.prep != null && b.prep != null) {
    sentence = a.prep > b.prep
      ? `This season you prepared ${a.prep}% of the way, up from ${b.prep}% last year.`
      : `This season you prepared ${a.prep}% of the way. Last year it was ${b.prep}%.`;
    if (b.after != null) sentence += ` Last year, ${b.after}% lasted after Shawwal. This is the number to beat.`;
  }
  const chart = a && b ? `<div class="pair-chart">${cols.map(([k, l]) => `<div class="pair">
      <div class="bars"><i class="last" style="height:${b[k] ?? 0}%"><em>${b[k] ?? ''}</em></i>
        ${a[k] == null ? `<i class="ahead" style="height:${Math.max(8, b[k] ?? 0)}%"></i>` : `<i class="this ${k === 'ramadan' ? 'gold' : ''}" style="height:${a[k]}%"><em>${a[k]}</em></i>`}</div>
      <span>${l}</span></div>`).join('')}</div>
    <div class="legend"><span><i class="last"></i>${b.sy}</span><span><i class="this"></i>${a.sy}</span><span><i class="ahead"></i>Still ahead</span></div>` : '';

  const lastR = b ? seasonRange(b.sy, off()) : null;
  const lessons = lastR ? uniqueBy(Object.entries(state.log)
    .filter(([d, e]) => d >= toISO(lastR.shawwal) && d <= toISO(lastR.end) && e.reflection?.blocked?.trim())
    .sort(([x], [y]) => (x < y ? 1 : -1)), ([, e]) => e.reflection.blocked).slice(0, 4) : [];

  return `<p class="sentence">${esc(sentence)}</p>
    ${chart}
    <table class="years-table"><thead><tr><th></th>${cols.map(([, l]) => `<th>${l}</th>`).join('')}</tr></thead>
      <tbody>${seasons.map((x) => `<tr><th>${x.sy}</th>${cols.map(([k]) => `<td>${pct(x[k])}</td>`).join('')}</tr>`).join('')}</tbody></table>
    ${lessons.length ? `<section class="section"><h2 class="h2">Lessons you wrote after last Ramadan</h2>
      ${lessons.map(([d, e]) => `<div class="row lesson"><span class="serif-italic">“${esc(e.reflection.blocked)}”${e.reflection.tomorrow ? `<br><span class="muted">→ ${esc(e.reflection.tomorrow)}</span>` : ''}</span><small class="muted">${esc(shortDay(fromISO(d)))}</small></div>`).join('')}</section>` : ''}`;
}

// ---------- settings ----------

function viewSettings() {
  if (ui.edit) return habitEditor();
  const groups = [['active', 'Active'], ['ready', 'Ready later'], ['paused', 'Paused'], ['stopped', 'Stopped']];
  const since = (h) => (monthsShort(h) ? ` · ${monthsShort(h)}` : '')
    + (h.status === 'paused' ? (h.resumeOn ? ` · back ${shortDay(fromISO(h.resumeOn))}` : '') : h.periods[0] ? ` · since ${shortDay(fromISO(h.periods[0].from))}` : h.startOn ? ` · starts ${shortDay(fromISO(h.startOn))}` : '');
  const t = theme();
  const night = document.documentElement.dataset.theme === 'night';
  return `${pageHead('Settings', 'Your season, display and data. Everything here stays on this device.')}
    <div class="settings-groups"><section class="section group"><h2 class="group-title">Your intention</h2><div class="group-card pad">
      <textarea class="input intention-input" data-bind="intention" rows="3" placeholder="This Ramadan, I want to…" aria-label="My intention">${esc(state.intention)}</textarea>
      <p class="muted fine">You’ll see it on Today, every day.</p>
    </div></section>

    <section class="section group"><h2 class="group-title">Display</h2><div class="group-card">
      <button class="row switch-row" data-action="setTheme" data-v="${night ? 'light' : 'night'}" role="switch" aria-checked="${night}">
        <span><b>Night mode</b><br><small class="muted">${t === 'auto' ? 'Following your phone' : night ? 'On' : 'Off'}</small></span><span class="switch" aria-hidden="true"></span></button>
      <button class="row switch-row" data-action="setTheme" data-v="${t === 'auto' ? (night ? 'night' : 'light') : 'auto'}" role="switch" aria-checked="${t === 'auto'}">
        <span><b>Match my phone</b><br><small class="muted">Switch to night when your phone does</small></span><span class="switch" aria-hidden="true"></span></button>
    </div></section>

    <section class="section group"><h2 class="group-title">Your season</h2><div class="group-card pad">
      <label class="small-label">Title<input class="input" data-bind="season.title" value="${esc(state.season.title)}" placeholder="Ramadan ${seasonYearOf(today(), off())}"></label>
      <label class="small-label">A line to remember<input class="input" data-bind="season.note" value="${esc(state.season.note)}" placeholder="Start small, keep what I build."></label>
      <div class="small-label">Moon sighting</div>
      <div class="seg">${[[-1, '1 day earlier'], [0, 'Umm al-Qura'], [1, '1 day later']].map(([v, l]) => `<button data-action="setOffset" data-v="${v}" ${pressed(off() === v)}>${l}</button>`).join('')}</div>
      <div class="small-label">Evening reflection</div>
      <div class="seg">${[['ramadan', 'From Ramadan'], ['always', 'Every day']].map(([v, l]) => `<button data-action="setReflect" data-v="${v}" ${pressed((state.settings.reflect || 'ramadan') === v)}>${l}</button>`).join('')}</div>
      <p class="muted fine">Three short questions at the end of Today: what worked, what got in the way, and what to do differently tomorrow.</p>
    </div></section>

    <section class="section group"><h2 class="group-title">Life areas</h2><div class="group-card">
      ${state.areas.map((a, i) => {
        const used = state.habits.some((h) => h.areaId === a.id) || state.measures.some((m) => m.areaId === a.id) || state.tasks.some((x) => x.areaId === a.id);
        return `<div class="row area-row"><input class="input bare" data-bind="areas.${i}.name" value="${esc(a.name)}" aria-label="Area name">
          <span class="row-actions"><button class="btn--text muted" data-action="areaMove" data-id="${a.id}" data-d="-1" ${i === 0 ? 'disabled' : ''} aria-label="Move up">↑</button>
          <button class="btn--text muted" data-action="areaMove" data-id="${a.id}" data-d="1" ${i === state.areas.length - 1 ? 'disabled' : ''} aria-label="Move down">↓</button>
          <button class="btn--text btn--danger" data-action="areaDelete" data-id="${a.id}" ${used || state.areas.length === 1 ? 'disabled title="Move or delete what’s in it first"' : ''}>${ui.armed === `a${a.id}` ? 'Sure?' : 'Delete'}</button></span></div>`;
      }).join('')}
      <form class="add-line" data-form="area"><input class="input" name="text" placeholder="+ New area, e.g. Character" autocomplete="off"><button class="btn">Add</button></form>
    </div></section>

    <section class="section group"><div class="section-head"><h2 class="group-title">Habits</h2><button class="btn" data-action="habitNew">+ Add habit</button></div><div class="group-card">
      ${groups.map(([k, label]) => {
        const hs = state.habits.filter((h) => (h.status || 'active') === k);
        if (!hs.length) return '';
        return `<div class="label sub-label">${label} · ${hs.length}</div>${hs.map((h) => `<button class="row link-row" data-action="habitEdit" data-id="${h.id}">
          <span><b>${esc(h.title)}</b><br><small class="muted">${esc(areaName(h.areaId))} · ${h.kind === 'drop' ? 'Cutting back · ' : ''}${esc(freqLabel(h.freq))}${esc(since(h))}</small></span><span class="muted">›</span></button>`).join('')}`;
      }).join('')}
      <p class="muted fine">Pausing or stopping a habit keeps its history.</p>
    </div></section>

    <section class="section group" id="your-data"><h2 class="group-title">Your data</h2><div class="group-card pad">
      ${demo ? '<p class="muted">The sample journey isn’t saved anywhere.</p>' : accountBlock()}
      <p class="fine"><a href="privacy.html" class="muted">How your data is handled</a></p>
      <div class="small-label">Backup file</div>
      <div class="row-actions"><button class="btn" data-action="export">Back up</button>
        <label class="btn file-btn">Restore<input type="file" accept="application/json" data-change="import" hidden></label></div>
      ${demo ? '<button class="row link-row" data-action="exitSample"><span><b>Exit the sample journey</b><br><small class="muted">Back to your own season.</small></span><span class="muted">›</span></button>'
        : `<button class="row link-row" data-action="enterSample" data-k="month"><span><b>Sample: one month in</b><br><small class="muted">What a season looks like after a month of use.</small></span><span class="muted">›</span></button>
      <button class="row link-row" data-action="enterSample" data-k="sample"><span><b>Sample: a full season</b><br><small class="muted">Two seasons of made-up data, up to the last ten nights.</small></span><span class="muted">›</span></button>`}
      ${demo ? '<p class="muted fine">The sample journey isn’t saved. Exit it to get back to your own season.</p>' : ui.armed === 'erase'
        ? `<div class="erase-confirm"><b>Erase everything?</b><p>This deletes all your data on this device and starts setup again. It can’t be undone, so back up first if you want to keep it.</p>
          <div class="row-actions"><button class="btn btn--danger-fill" data-action="erase">Yes, erase everything</button><button class="btn" data-action="eraseCancel">Cancel</button></div></div>`
        : '<button class="btn btn--danger-line erase" data-action="erase">Erase everything and start again</button>'}
    </div></section></div>`;
}

function habitEditor() {
  const d = ui.draft;
  const isNew = ui.edit === 'new';
  const f = d.freq;
  const status = d.status || 'active';
  const statusActions = {
    active: [['paused', 'Pause'], ['stopped', 'Stop']], paused: [['active', 'Resume'], ['stopped', 'Stop']],
    stopped: [['active', 'Start again']], ready: [['active', 'Start now']],
  }[status];
  const stages = [['rajab', 'Rajab'], ['shaban', 'Shaʿban'], ['ramadan', 'Ramadan'], ['keep', 'Shawwal and after']];
  const starts = [['now', 'Today'], ['ready', 'Ready later'], ['date', 'On a date']];
  const md = monthDates();
  return `<header class="editor-head"><button class="btn--text" data-action="editCancel">Cancel</button>
      <b>${isNew ? 'New habit' : 'Edit habit'}</b>
      <button class="btn--text strong" data-action="editSave" ${d.title.trim() ? '' : 'disabled'}>Save</button></header>
    <div class="seg">${[['build', 'Build'], ['drop', 'Cut back']].map(([k, l]) => `<button data-action="draftKind" data-k="${k}" ${pressed(d.kind === k)}>${l}</button>`).join('')}</div>
    <input class="input name-input" data-draft="title" value="${esc(d.title)}" placeholder="${d.kind === 'drop' ? 'e.g. Social media' : 'e.g. Read Quran'}" aria-label="Name">
    <div><div class="small-label">Area</div><div class="chips">${state.areas.map((a) => `<button class="chip" data-action="draftArea" data-id="${a.id}" ${pressed(d.areaId === a.id)}>${esc(a.name)}</button>`).join('')}</div></div>
    <div><div class="small-label">How often</div>
      <div class="seg">${[['daily', 'Every day'], ['days', 'Certain days'], ['weekly', 'Times a week']].map(([k, l]) => `<button data-action="draftFreq" data-k="${k}" ${pressed(f.type === k)}>${l}</button>`).join('')}</div>
      ${f.type === 'days' ? `<div class="weekdays">${[1, 2, 3, 4, 5, 6, 0].map((n) => `<button class="chip" data-action="draftDay" data-n="${n}" ${pressed((f.days || []).includes(n))}>${WEEKDAYS[n].slice(0, 2)}</button>`).join('')}</div>` : ''}
      ${f.type === 'weekly' ? `<div class="inline-stepper"><span>Times a week</span><button class="round sm" data-action="draftTimes" data-d="-1" aria-label="Fewer">−</button><output>${f.times || 1}</output><button class="round sm" data-action="draftTimes" data-d="1" aria-label="More">+</button></div>` : ''}
    </div>
    <div><div class="small-label">Which months</div>
      <p class="muted fine month-hint">Tap a month to turn it on or off.</p>
      <div class="month-tiles">${SEASON_MONTHS.map(([k, l]) => `<button class="month-tile" data-action="draftMonth" data-k="${k}" role="switch" aria-checked="${!!d.months[k]}" aria-label="${l}: ${d.months[k] ? 'on' : 'resting'}">
        <span class="mt-top"><span class="mt-box" aria-hidden="true"></span>${md.now === k ? '<span class="mt-now">Now</span>' : ''}</span><b>${l}</b><span class="mt-date">${md.dates[k]}</span><small>${d.months[k] ? 'On' : 'Rests'}</small></button>`).join('')}</div>
      <p class="fine month-summary">${esc(monthsSentence(d.months))}</p></div>
    <div><div class="small-label">${d.kind === 'drop' ? 'Your limit' : 'How much'}</div>
      <div class="seg">${(d.kind === 'drop' ? [[false, 'Same every month'], [true, 'Tighter each month']] : [[false, 'Same every month'], [true, 'Grows each month']])
        .map(([g, l]) => `<button data-action="draftGrow" data-g="${g ? 1 : 0}" ${pressed(!!d.grow === g)}>${l}</button>`).join('')}</div>
      ${d.grow
        ? `<div class="levels grow-levels">${SEASON_MONTHS.filter(([k]) => d.months[k]).map(([k, l]) => `<label class="level ${k === 'ramadan' ? 'gold' : ''}"><span>${k === 'ramadan' ? '<i class="dot"></i>' : ''}${l}</span><input data-draft="levels.${k}" value="${esc(d.levels[k])}" placeholder="${d.kind === 'drop' ? 'e.g. 30 min' : 'e.g. 2 pages'}"></label>`).join('')}</div>
          <p class="muted fine">${d.kind === 'drop' ? 'Cut back a little more each month.' : 'Start small and step it up towards Ramadan.'}</p>`
        : `<input class="input" data-draft="same" value="${esc(d.same)}" placeholder="${d.kind === 'drop' ? 'e.g. 30 minutes a day' : 'e.g. 2 pages (optional)'}" aria-label="${d.kind === 'drop' ? 'Your limit' : 'How much'}">
          <p class="muted fine">${d.kind === 'drop' ? 'The most you’ll allow yourself each day.' : 'Optional. Leave it empty to just tick it each day.'}</p>`}</div>
    ${d.kind === 'drop' ? '' : `<label class="small-label">Small version, for hard days<input class="input" data-draft="small" value="${esc(d.small)}" placeholder="e.g. 1 page"></label>`}
    <label class="small-label">Niyyah<input class="input serif-italic" data-draft="niyyah" value="${esc(d.niyyah)}" placeholder="To be closer to the words of Allah"></label>
    <button class="check-row" data-action="draftFocus" ${pressed(d.focus)}><span><b>Today’s focus</b><small>Show it first, in the focus card</small></span><span class="box"></span></button>
    ${isNew ? `<div><div class="small-label">When to start</div><div class="radio-list">${starts.map(([k, l]) => `<button class="radio-row compact" data-action="draftStart" data-k="${k}" ${pressed(d.start === k)}><span class="ring"></span><span><b>${l}</b></span></button>`).join('')}</div>
      ${d.start === 'date' ? `<input class="input" type="date" data-draft="startDate" value="${esc(d.startDate || '')}" aria-label="Start date">` : ''}</div>`
    : `<div><div class="small-label">Status: ${{ active: 'Active', ready: 'Ready later', paused: 'Paused', stopped: 'Stopped' }[status]}</div>
      <p class="muted fine">${d.periods?.length ? `Tracked since ${esc(formatDay(fromISO(d.periods[0].from)))}. ` : ''}${d.startOn ? `Starts ${esc(formatDay(fromISO(d.startOn)))}. ` : ''}History is always kept.</p>
      <div class="row-actions">${statusActions.map(([k, l]) => `<button class="btn" data-action="habitStatus" data-s="${k}">${l}</button>`).join('')}</div></div>`}
    <button class="btn btn--primary wide" data-action="editSave" ${d.title.trim() ? '' : 'disabled'}>${isNew ? 'Add habit' : 'Save'}</button>
    ${isNew ? '' : `<button class="btn--text btn--danger erase" data-action="habitDelete">${ui.armed === 'habit' ? 'Tap again: this deletes its history too' : 'Delete habit'}</button>`}`;
}

// ---------- give and serve ----------
// Charity and volunteering. What you give and the hours you serve are private: kept with your
// season like everything else. Causes come from LaunchGood, and verses and hadith from
// Quran Foundation, through the app's own server function, which keeps their keys.

// Each verse here has hadith linked to it by Quran Foundation.
const GIVE_VERSES = ['2:261', '2:274', '3:92', '2:3', '57:7', '64:16', '76:8', '2:177', '2:272', '2:273', '63:10', '59:9', '47:38'];
const SERVE_VERSES = ['5:2', '99:7', '3:104', '4:114', '107:7', '76:8'];
// For Today: fasting, the Quran, remembrance and staying steady.
const TODAY_VERSES = ['2:183', '2:186', '13:28', '94:6', '29:69', '41:30', '11:112', '2:152', '39:53', '20:114', '3:200', '2:45', '33:41'];
const SURAHS = { 2: 'Al-Baqarah', 3: 'Āl ʿImrān', 4: 'An-Nisāʾ', 5: 'Al-Māʾidah', 11: 'Hūd', 13: 'Ar-Raʿd', 20: 'Ṭā Hā', 29: 'Al-ʿAnkabūt', 33: 'Al-Aḥzāb', 39: 'Az-Zumar', 41: 'Fuṣṣilat', 17: 'Al-Isrāʾ', 47: 'Muḥammad', 87: 'Al-Aʿlā', 94: 'Ash-Sharḥ', 97: 'Al-Qadr', 57: 'Al-Ḥadīd', 59: 'Al-Ḥashr', 63: 'Al-Munāfiqūn', 64: 'At-Taghābun', 76: 'Al-Insān', 99: 'Az-Zalzalah', 107: 'Al-Māʿūn' };
const CURRENCIES = ['USD', 'CAD', 'GBP', 'EUR', 'AUD', 'NZD', 'ZAR', 'AED', 'SAR', 'QAR', 'KWD', 'MYR', 'IDR', 'PKR', 'INR', 'BDT', 'TRY', 'EGP', 'NGN', 'KES'];
const CAUSE_CATS = [['', 'All'], ['food-water', 'Food and water'], ['mosque-community', 'Masjid and community'], ['orphans', 'Orphans'],
  ['education', 'Education'], ['health', 'Health'], ['refugee', 'Refugees'], ['emergency-relief', 'Emergencies'], ['women', 'Women']];
const CAUSE_SORTS = [['', 'Best match'], ['almost_funded', 'Close to their goal'], ['needs_love', 'Need support'], ['newest', 'Newest']];
const SERVE_IDEAS = ['Serve iftar at the masjid', 'Help at a food bank', 'Visit someone who is ill', 'Check on an elderly neighbour',
  'Teach children Quran', 'Clean the masjid', 'Pack Eid gifts for children', 'Help at a shelter or refugee centre'];

// Verses and hadith are kept on this device once fetched, so they show offline too.
const VERSE_KEY = 'ramadan-season:verses';
const remote = { verses: JSON.parse(localStorage.getItem(VERSE_KEY) || '{}'), hadith: {}, pending: new Set() };
const find = { q: '', cat: '', zakat: false, sort: 'almost_funded', near: null, items: [], more: false, next: 0, loading: false, error: null, started: false, nearNote: null };

function fetchRemote(kind, key) {
  const id = `${kind}:${key}`;
  if (remote.pending.has(id)) return;
  remote.pending.add(id);
  cloud.seasonApi({ kind, key })
    .then((j) => {
      if (kind === 'verse') {
        remote.verses[key] = j;
        localStorage.setItem(VERSE_KEY, JSON.stringify(remote.verses));
      } else remote.hadith[key] = j.items || [];
    })
    .catch(() => { if (kind === 'hadith') remote.hadith[key] = 'error'; })
    .finally(() => { if (ui.tab === 'give' || ui.tab === 'today') rerender(); });
}

const dayNumber = () => Math.floor(Date.parse(todayIso()) / 864e5);
function verseCard(list, withHadith = true) {
  const key = list[(dayNumber() + (ui.verseShift || 0)) % list.length];
  const v = remote.verses[key];
  if (!v) { fetchRemote('verse', key); return '<figure class="verse loading" aria-hidden="true"><p class="muted">…</p></figure>'; }
  const surah = SURAHS[key.split(':')[0]] || 'Surah';
  const h = remote.hadith[key];
  const open = ui.hadithOpen === key;
  return `<figure class="verse">
    <p class="verse-ar" lang="ar" dir="rtl">${esc(v.arabic)}</p>
    <blockquote class="verse-en">${esc(v.english)}</blockquote>
    <figcaption>${esc(surah)} ${esc(key)} · ${esc(v.translation)} · <a href="${esc(v.link)}" target="_blank" rel="noopener">Quran.com ↗</a></figcaption>
    <div class="row-actions verse-actions">
      ${withHadith ? `<button class="btn--text muted" data-action="hadith" data-key="${esc(key)}">${open ? 'Hide hadith' : 'Hadith on this verse'}</button>` : '<span></span>'}
      <button class="btn--text muted" data-action="verseNext">Another verse →</button>
    </div>
    ${open && withHadith ? `<div class="hadith-list">${h === undefined ? '<p class="muted">Loading…</p>'
      : h === 'error' || !h.length ? '<p class="muted">No hadith linked to this verse yet.</p>'
      : h.map((x) => `<div class="hadith"><p>${esc(x.text)}</p><small class="muted">${esc(x.source)}${x.grade ? ` · ${esc(x.grade)}` : ''}</small></div>`).join('')}
      <small class="muted">Hadith references from Quran Foundation.</small></div>` : ''}
  </figure>`;
}

function money(n, cur) {
  try { return new Intl.NumberFormat(undefined, { style: 'currency', currency: cur, maximumFractionDigits: n % 1 ? 2 : 0 }).format(n); } catch { return `${n} ${cur}`; }
}
// This season's gifts: from the start of Rajab to the end of Shawwal.
function seasonGifts() {
  const r = seasonRange(seasonYearOf(today(), off()), off());
  const from = toISO(r.rajab);
  const to = toISO(addDays(r.end, -1));
  return state.give.log.filter((g) => g.date >= from && g.date <= to).sort((a, b) => (a.date < b.date ? 1 : -1));
}

function giveTabs() {
  const tabs = [['give', 'Give'], ['find', 'Find a cause'], ['serve', 'Serve']];
  return `<div class="underline-tabs">${tabs.map(([k, l]) => `<button data-action="giveTab" data-k="${k}" ${pressed((ui.giveTab || 'give') === k)}>${l}</button>`).join('')}</div>`;
}

function viewGive() {
  const sub = ui.giveTab || 'give';
  const views = { give: giveMine, find: giveFind, serve: giveServe };
  return `${pageHead('Give and serve', 'Charity and volunteering, through the season.')}${giveTabs()}${views[sub]()}`;
}

function giveMine() {
  const g = state.give;
  const gifts = seasonGifts();
  const cur = g.currency || 'USD';
  const total = gifts.filter((x) => (x.currency || cur) === cur).reduce((n, x) => n + x.amount, 0);
  const goal = Number(g.goal) || 0;
  const s = season(today(), off());
  return `${verseCard(GIVE_VERSES)}
    <section class="section"><div class="section-head"><h2 class="h2">This season</h2><span class="muted">Only you see this</span></div>
      <p class="give-total"><b>${esc(money(total, cur))}</b> <span class="muted">given${goal ? ` of ${esc(money(goal, cur))}` : ''} · ${plural(gifts.length, 'gift')}</span></p>
      ${goal ? bar((total / goal) * 100) : ''}
      <div class="two give-goal">
        <label class="small-label">My goal this season<input class="input" type="number" min="0" step="any" inputmode="decimal" data-bind="give.goal" value="${esc(g.goal)}" placeholder="Optional"></label>
        <label class="small-label">Currency<select class="input" data-bind="give.currency">${CURRENCIES.map((c) => `<option ${c === cur ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
      </div>
    </section>

    <section class="section"><h2 class="h2">Log a gift</h2>
      <p class="muted small">This only records a gift you’ve already made. No money moves.</p>
      <form class="stack" data-form="gift">
        <div class="two"><input class="input" name="amount" type="number" min="0" step="any" inputmode="decimal" placeholder="Amount (${esc(cur)})" required aria-label="Amount">
          <input class="input" name="date" type="date" value="${todayIso()}" aria-label="Date"></div>
        <input class="input" name="to" placeholder="Where it went, like the masjid or a cause (optional)" autocomplete="off">
        <button class="btn btn--primary">Add</button>
      </form>
      ${gifts.map((x) => `<div class="row"><span><b>${esc(money(x.amount, x.currency || cur))}</b>${x.to ? ` <span class="muted">· ${esc(x.to)}</span>` : ''}<br><small class="muted">${esc(formatDay(fromISO(x.date)))}</small></span>
        <button class="btn--text x" data-action="giftRemove" data-id="${x.id}" aria-label="Remove">×</button></div>`).join('')}
    </section>

    ${g.saved.length ? `<section class="section"><div class="section-head"><h2 class="h2">Causes you saved</h2><span class="muted">${g.saved.length}</span></div>
      ${g.saved.map((c) => causeCard(c, true)).join('')}</section>` : ''}

    <section class="section"><div class="card give-next">
      <p><b>${s.phase === 'ramadan' ? 'Looking for somewhere to give tonight?' : 'Looking for somewhere to give?'}</b><br>
      <span class="muted">Search real causes on LaunchGood, including ones checked for Zakat.</span></p>
      <button class="btn" data-action="giveTab" data-k="find">Find a cause</button></div></section>`;
}

function causeCard(c, saved = false) {
  const url = /^https:\/\//.test(c.url || '') ? c.url : 'https://www.launchgood.com';
  const isSaved = state.give.saved.some((x) => x.id === c.id);
  const raised = c.raised ? money(c.raised.amountMinor / 100, c.raised.currency) : '';
  const goal = c.goal ? money(c.goal.amountMinor / 100, c.goal.currency) : '';
  return `<article class="cause">
    ${c.image ? `<img src="${esc(c.image)}" alt="" loading="lazy">` : ''}
    <div class="cause-body">
      <h3>${esc(c.name)}</h3>
      <p class="muted small">${esc([c.by, c.place].filter(Boolean).join(' · '))}</p>
      ${startedText(c.started) ? `<p class="muted small">${startedText(c.started)}</p>` : ''}
      ${c.percent != null ? `${bar(c.percent)}<p class="small"><b>${esc(raised)}</b> <span class="muted">raised${goal ? ` of ${esc(goal)}` : ''} · ${c.percent}%</span>${c.zakatVerified ? ' <span class="tag">Zakat-verified</span>' : ''}</p>`
        : c.zakatVerified ? '<p><span class="tag">Zakat-verified</span></p>' : ''}
      <div class="row-actions">
        <a class="btn btn--accent" href="${esc(url)}" target="_blank" rel="noopener">Give on LaunchGood ↗</a>
        <button class="btn--text ${isSaved ? '' : 'muted'}" data-action="causeSave" data-id="${esc(c.id)}">${isSaved ? (saved ? 'Remove' : 'Saved ✓') : 'Save'}</button>
      </div>
    </div>
  </article>`;
}

// "Started 3 Dec", with the year only when it isn't this year.
function startedText(iso) {
  const d = iso ? new Date(iso) : null;
  if (!d || Number.isNaN(d.getTime())) return '';
  // LaunchGood gives the day as midnight UTC, so read it in UTC to keep the same day everywhere.
  const opts = { day: 'numeric', month: 'short', timeZone: 'UTC', ...(d.getUTCFullYear() !== today().getFullYear() ? { year: 'numeric' } : {}) };
  return `Started ${d.toLocaleDateString(undefined, opts)}`;
}

function searchCauses(more = false) {
  const p = { kind: 'causes' };
  if (find.sort) p.sort = find.sort;
  if (find.q) p.q = find.q;
  if (find.cat) p.cat = find.cat;
  if (find.zakat) p.zakat = '1';
  if (find.near) p.near = find.near;
  if (more) p.offset = String(find.next);
  Object.assign(find, { loading: true, error: null, started: true });
  if (!more) find.items = [];
  cloud.seasonApi(p)
    .then((j) => { find.items = more ? [...find.items, ...j.items] : j.items; Object.assign(find, { more: j.more, next: j.next }); })
    .catch(() => { find.error = 'Causes can’t load right now. Check your connection and try again.'; })
    .finally(() => { find.loading = false; if (ui.tab === 'give') rerender(); });
}

function giveFind() {
  if (!find.started) searchCauses();
  return `<section class="section find">
      <form class="add-line" data-form="causeSearch"><input class="input" name="q" value="${esc(find.q)}" placeholder="Search, like iftar, water or a country" autocomplete="off" enterkeyhint="search"><button class="btn">Search</button></form>
      <div class="chips find-cats">${CAUSE_CATS.map(([k, l]) => `<button class="chip" data-action="causeCat" data-k="${k}" ${pressed(find.cat === k)}>${l}</button>`).join('')}</div>
      <div class="chips">
        <button class="chip" data-action="causeZakat" ${pressed(find.zakat)}>${find.zakat ? '✓ ' : ''}Zakat-verified only</button>
        <button class="chip" data-action="causeNear" ${pressed(!!find.near)}>${find.near ? '✓ Near me' : 'Near me'}</button>
      </div>
      ${find.nearNote ? `<p class="muted small">${esc(find.nearNote)}</p>` : ''}
      <div class="underline-tabs find-sort">${CAUSE_SORTS.filter(([k]) => k || find.q).map(([k, l]) => `<button data-action="causeSort" data-k="${k}" ${pressed(find.sort === k)}>${l}</button>`).join('')}</div>
    </section>
    <section class="section causes">
      ${find.items.map((c) => causeCard(c)).join('')}
      ${find.loading ? '<p class="muted">Loading causes…</p>' : ''}
      ${find.error ? `<p class="overdue">${esc(find.error)}</p><button class="btn" data-action="causeRetry">Try again</button>` : ''}
      ${!find.loading && !find.error && !find.items.length ? `<p class="muted">No open causes match that. Try fewer filters${find.near ? ' or turn off Near me' : ''}.</p>` : ''}
      ${find.more && !find.loading ? '<button class="btn" data-action="causeMore">Show more</button>' : ''}
      <p class="muted small credit">Causes from LaunchGood. You give on LaunchGood’s own page; this app never sees payments. Check a cause yourself before giving, especially for Zakat.</p>
    </section>`;
}

const MONTH_PICK = [['rajab', 'Rajab'], ['shaban', 'Shaʿban'], ['ramadan', 'Ramadan'], ['keep', 'After Ramadan']];
function nowMonth() {
  const s = season(today(), off());
  return s.phase === 'ramadan' ? 'ramadan' : s.phase === 'shawwal' ? 'keep' : (dueMonthOf() || 'rajab');
}
function dueMonthOf() {
  const r = seasonRange(seasonYearOf(today(), off()), off());
  const t = today();
  if (t >= r.shaban && t < r.ramadan) return 'shaban';
  if (t >= r.rajab && t < r.shaban) return 'rajab';
  return null;
}

function giveServe() {
  const items = state.serve.items;
  const hoursOf = (it) => it.hours.reduce((n, x) => n + x.h, 0);
  const total = items.reduce((n, it) => n + hoursOf(it), 0);
  const have = new Set(items.map((it) => it.text.toLowerCase()));
  const label = (k) => MONTH_PICK.find(([m]) => m === k)?.[1] || '';
  return `${verseCard(SERVE_VERSES)}
    <section class="section"><div class="section-head"><h2 class="h2">My volunteering</h2><span class="muted">${total ? `${round2(total)} hours` : 'Only you see this'}</span></div>
      ${items.length ? '' : '<p class="muted">Pick something to do this season, then log your hours as you go.</p>'}
      ${items.map((it) => `<div class="serve-item">
        <div class="section-head"><span><b>${esc(it.text)}</b><br><small class="muted">${esc(label(it.month))}${hoursOf(it) ? ` · ${round2(hoursOf(it))} hours so far` : ''}</small></span>
          <button class="btn--text x" data-action="serveRemove" data-id="${it.id}" aria-label="Remove">×</button></div>
        <form class="record" data-form="hours" data-id="${it.id}">
          <input class="input" name="h" type="number" min="0" step="0.25" inputmode="decimal" placeholder="Hours" required aria-label="Hours">
          <input class="input date" name="date" type="date" value="${todayIso()}" aria-label="Date">
          <button class="btn">Log</button></form>
        ${it.hours.length ? `<details class="add-more"><summary>${plural(it.hours.length, 'time')} logged</summary>${[...it.hours].sort((a, b) => (a.date < b.date ? 1 : -1)).map((x) => `<div class="row"><span>${esc(formatDay(fromISO(x.date)))}</span>
          <span>${round2(x.h)} h <button class="btn--text x" data-action="hoursRemove" data-id="${it.id}" data-entry="${x.id}" aria-label="Remove">×</button></span></div>`).join('')}</details>` : ''}
      </div>`).join('')}
    </section>

    <section class="section"><h2 class="h2">Add something</h2>
      <div class="chips">${SERVE_IDEAS.filter((t) => !have.has(t.toLowerCase())).map((t) => `<button class="chip" data-action="serveIdea" data-t="${esc(t)}">+ ${esc(t)}</button>`).join('')}</div>
      <form class="stack serve-own" data-form="serve">
        <input class="input" name="text" placeholder="Or your own, like help at my child’s school" autocomplete="off">
        <div class="two"><select class="input" name="month" aria-label="Month">${MONTH_PICK.map(([k, l]) => `<option value="${k}" ${k === nowMonth() ? 'selected' : ''}>${l}</option>`).join('')}</select>
          <button class="btn">Add</button></div>
      </form>
    </section>

    <section class="section"><div class="card give-next">
      <p><b>Local iftars and masjid projects</b><br><span class="muted">Causes near you on LaunchGood often need hands as well as money.</span></p>
      <button class="btn" data-action="findLocal">Find near me</button></div></section>`;
}

function useLocation() {
  if (!navigator.geolocation) { find.nearNote = 'This browser can’t share your location. Try searching a city instead.'; rerender(); return; }
  find.nearNote = 'Finding where you are…';
  rerender();
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      // Rounded to about 1 km before it leaves the phone, and never saved.
      const r = (n) => Math.round(n * 100) / 100;
      find.near = `${r(pos.coords.latitude)},${r(pos.coords.longitude)},50`;
      find.nearNote = 'Causes within about 50 km. Your location isn’t saved.';
      searchCauses();
    },
    () => { find.nearNote = 'Location is off, so try searching a city instead.'; find.near = null; rerender(); },
    { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 },
  );
}

// ---------- render ----------

const root = document.getElementById('app');

// The four-seed mark (plant, grow, give, keep) and the tab icons.
const SEEDS = (big = 'seed-big', small = 'seed') => `<circle class="${small}" cx="30" cy="84" r="6"/><circle class="${small}" cx="50" cy="76" r="9"/><circle class="${big}" cx="76" cy="62" r="14"/><circle class="${small}" cx="104" cy="62" r="11"/>`;
const MARK = `<svg viewBox="20 44 98 50" aria-hidden="true">${SEEDS()}</svg>`;
const ICONS = {
  today: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle class="tab-dot" cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>',
  season: `<svg viewBox="20 44 98 50" aria-hidden="true" fill="currentColor">${SEEDS('', '')}</svg>`,
  give: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>',
};

// Light/night switch: at the top of every page on a phone, at the right of the top bar on a laptop.
const SUN = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/></svg>';
const MOON = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>';
function themeToggle(where) {
  const night = document.documentElement.dataset.theme === 'night';
  return `<button class="theme-toggle ${where}" data-action="setTheme" data-v="${night ? 'light' : 'night'}" aria-label="${night ? 'Switch to light mode' : 'Switch to night mode'}" title="${night ? 'Light mode' : 'Night mode'}">${night ? SUN : MOON}</button>`;
}

function nav() {
  const tabs = [['today', 'Today', ICONS.today], ['season', 'My season', ICONS.season], ['give', 'Give', ICONS.give]];
  return `<nav class="tabs"><div class="brand">${MARK}${APP_NAME}</div>${tabs.map(([k, label, icon]) => `<button class="tab-${k}" data-action="tab" data-tab="${k}" ${ui.tab === k ? 'aria-current="page"' : ''}>${icon}<span>${label}</span></button>`).join('')}${themeToggle('tt-top')}</nav>`;
}

// ---------- my season ----------
// One place for everything that isn't today. Each part opens as its own page.

const SUBS = {
  week: () => dashWeek(), month: () => dashMonth(), grow: () => dashSeason(),
  recaps: viewRecaps, prepare: viewPrepare, measure: viewMeasure, settings: viewSettings, feedback: viewFeedback, fiqh: viewFiqh,
};
const SUB_TITLES = { week: 'This week', month: 'This month', grow: 'How it’s growing' };

function backLink() {
  return `<button class="btn--text back-link" data-action="tab" data-tab="season">← My season</button>`;
}

function hubRow(sub, title, note, extra = '') {
  return `<button class="row link-row" data-action="go" data-sub="${sub}" ${extra}><span><b>${esc(title)}</b>${note ? `<br><small class="muted">${note}</small>` : ''}</span><span class="muted">›</span></button>`;
}

function viewSeason() {
  if (ui.sub && !(ui.sub === 'settings' && ui.edit)) {
    const head = SUB_TITLES[ui.sub] ? pageHead(SUB_TITLES[ui.sub]) : '';
    return `${backLink()}${head}${SUBS[ui.sub]()}`;
  }
  if (ui.sub === 'settings') return viewSettings();
  const now = today();
  const s = season(now, off());
  const sy = seasonYearOf(now, off());
  const mon = mondayOf(now);
  const wk = periodStats(state, mon, addDays(mon, 6), now);
  const mo = monthRange(now, off());
  const mst = periodStats(state, mo.start, mo.end, now);
  const doneTasks = state.tasks.filter((t) => t.done).length;
  const left = Math.max(0, state.fasts.owed - state.fasts.made.length);
  const firstRecap = demo || daysUsed() >= 6;
  const readyNote = [state.tasks.length ? `${doneTasks} of ${state.tasks.length} tasks done` : 'Tasks, make-up fasts, duas',
    left ? `${plural(left, 'fast')} to make up` : ''].filter(Boolean).join(' · ');
  return `${pageHead('My season', state.season.title || `Ramadan ${sy}`)}
    ${seasonBar(now)}
    <div class="hub-groups"><div class="hub-col"><section class="section group g-back"><h2 class="group-title">Looking back</h2><div class="group-card">
      ${hubRow('week', 'This week', wk.due ? `${wk.done} of ${wk.due} done so far` : 'Your habits, day by day')}
      ${hubRow('month', 'This month', mst.done ? `${keptLabel(mst, isEarly(mo.start, mo.end))} ${isEarly(mo.start, mo.end) ? 'done' : 'kept'} in ${esc(mo.label.split(' ')[0])}` : esc(mo.label))}
      ${hubRow('grow', 'How it’s growing', 'Each habit through Rajab, Shaʿban, Ramadan and Shawwal')}
      ${firstRecap ? hubRow('recaps', 'Recaps', 'Your weeks, months and seasons, looked back on')
        : `<div class="row link-row off"><span><b>Recaps</b><br><small class="muted">Your first recap comes after your first week</small></span></div>`}
    </div></section>
    <section class="section group g-track"><h2 class="group-title">Tracking</h2><div class="group-card">
      ${hubRow('measure', 'Measurements', state.measures.length ? `${plural(state.measures.length, 'number')} you’re tracking` : 'Track a number, like pages memorized')}
    </div></section></div>
    <div class="hub-col"><section class="section group g-prep"><h2 class="group-title">Preparing</h2><div class="group-card">
      ${s.phase === 'ramadan' || s.phase === 'shawwal' ? hubRow('prepare', 'Ramadan plans', 'Intention, duas, your Ramadan day') : hubRow('prepare', 'Getting ready', readyNote)}
      ${hubRow('fiqh', 'Fiqh of Ramadan', 'Verses, hadith and the classical books on fasting')}
    </div></section>
    <section class="section group g-you"><h2 class="group-title">You</h2><div class="group-card">
      ${hubRow('settings', 'Settings', 'Habits, life areas, night mode, your data')}
      ${hubRow('feedback', 'Send feedback', 'An idea, a problem, or something you like')}
    </div></section></div></div>`;
}

function render() {
  applyTheme();
  if (!state.setupDone) {
    root.innerHTML = viewSetup();
    return;
  }
  const views = { today: viewToday, season: viewSeason, give: viewGive };
  root.innerHTML = `${sampleBanner()}<main class="screen screen--${ui.tab}${ui.sub ? '-sub' : ''}">${themeToggle('tt-phone')}${(views[ui.tab] || viewToday)()}</main>${nav()}`;
  root.querySelectorAll('textarea.reflect').forEach(autoGrow);
}

function autoGrow(t) { t.style.height = 'auto'; t.style.height = `${t.scrollHeight}px`; }

function rerender(scrollTop = false) {
  const y = window.scrollY;
  render();
  window.scrollTo(0, scrollTop ? 0 : y);
}

// ---------- actions ----------

function cycleMark(id, iso) {
  setPath(state, `log.${iso}.habits.${id}`, isDone(markOf(state, iso, id)) ? null : 'full');
}

function markSeen(key, days) {
  state.seen = state.seen || {};
  state.seen[key] = days ? toISO(addDays(today(), Number(days))) : 'done';
  save();
}

function switchMode(kind) {
  demo = SAMPLES[kind] ? kind : false;
  if (demo) localStorage.setItem(MODE_KEY, demo);
  else localStorage.removeItem(MODE_KEY);
  state = load();
  autoStart(state, today());
  Object.assign(ui, { tab: 'today', sub: null, shift: 0, recap: 'week', rshift: 0, step: 0, s: null, edit: null, draft: null, armed: null, mMenu: null, pause: null, intentEdit: false });
  rerender(true);
}

const actions = {
  tab(el) { Object.assign(ui, { tab: el.dataset.tab, sub: el.dataset.sub || null, shift: 0, peek: null, edit: null, armed: null, mMenu: null, pause: null, intentEdit: false }); rerender(true); },
  // Opens a page inside My season. From a journey card it also marks the card as seen.
  go(el) {
    const { sub, key, days, recap, rshift, scroll } = el.dataset;
    if (key) markSeen(key, days);
    Object.assign(ui, { tab: 'season', sub, shift: 0, peek: null, edit: null, armed: null, mMenu: null });
    if (recap) Object.assign(ui, { recap, rshift: Number(rshift) || 0 });
    rerender(true);
    if (scroll) document.getElementById(scroll)?.scrollIntoView({ block: 'start' });
  },
  seen(el) { markSeen(el.dataset.key); if (el.dataset.key === 'home') track('home_added'); rerender(); },
  snooze(el) { markSeen(el.dataset.key, el.dataset.days); rerender(); },
  async install() {
    if (!installPrompt) return;
    installPrompt.prompt();
    const { outcome } = await installPrompt.userChoice;
    installPrompt = null;
    if (outcome === 'accepted') { markSeen('home'); track('home_added'); }
    rerender();
  },
  shift(el) { ui.shift += Number(el.dataset.d); if (ui.tab === 'today') ui.shift = Math.min(0, ui.shift); rerender(); },
  shiftReset() { ui.shift = 0; rerender(); },
  recap(el) { ui.recap = el.dataset.k; ui.rshift = 0; rerender(); },
  rshift(el) { ui.rshift += Number(el.dataset.d); rerender(); },

  fiqhTopic(el) { ui.fiqh.topic = el.dataset.k; rerender(!!el.dataset.top); },
  fiqhFrom(el) { ui.fiqh.from = el.dataset.k; rerender(); },
  fiqhRetry() { delete fiqhFound[`${ui.fiqh.topic}:${ui.fiqh.from}`]; rerender(); },
  fiqhOpen(el) { ui.fiqh = { topic: el.dataset.k, from: 'fiqh' }; ui.pause = null; Object.assign(ui, { tab: 'season', sub: 'fiqh', peek: null }); rerender(true); },
  peek(el) {
    const k = el.dataset.k;
    // Tapping the month that's already open goes back to today.
    ui.peek = ui.peek === k ? null : k;
    ui.shift = 0;
    rerender(true);
  },
  peekClose() { ui.peek = null; rerender(true); },
  giveTab(el) { ui.giveTab = el.dataset.k; ui.hadithOpen = null; rerender(true); },
  hadith(el) {
    const k = el.dataset.key;
    ui.hadithOpen = ui.hadithOpen === k ? null : k;
    if (ui.hadithOpen && remote.hadith[k] === undefined) fetchRemote('hadith', k);
    rerender();
  },
  verseNext() { ui.verseShift = (ui.verseShift || 0) + 1; ui.hadithOpen = null; rerender(); },
  giftRemove(el) { state.give.log = state.give.log.filter((x) => x.id !== el.dataset.id); save(); rerender(); },
  causeSave(el) {
    const g = state.give;
    const id = el.dataset.id;
    if (g.saved.some((x) => x.id === id)) g.saved = g.saved.filter((x) => x.id !== id);
    else {
      const c = find.items.find((x) => x.id === id);
      if (c) g.saved.push({ id: c.id, url: c.url, name: c.name, image: c.image, by: c.by, place: c.place, zakatVerified: c.zakatVerified, started: c.started });
    }
    save(); rerender();
  },
  causeCat(el) { find.cat = el.dataset.k; searchCauses(); rerender(); },
  causeZakat() { find.zakat = !find.zakat; searchCauses(); rerender(); },
  causeSort(el) { find.sort = el.dataset.k; searchCauses(); rerender(); },
  causeNear() {
    if (find.near) { find.near = null; find.nearNote = null; searchCauses(); rerender(); return; }
    useLocation();
  },
  causeMore() { searchCauses(true); rerender(); },
  causeRetry() { searchCauses(); rerender(); },
  findLocal() { ui.giveTab = 'find'; Object.assign(find, { q: 'iftar', cat: '', sort: '', started: true }); rerender(true); useLocation(); },
  serveIdea(el) { state.serve.items.push({ id: uid(), text: el.dataset.t, month: nowMonth(), hours: [] }); save(); rerender(); },
  serveRemove(el) {
    const key = `s${el.dataset.id}`;
    if (ui.armed !== key) { ui.armed = key; el.textContent = 'Remove?'; el.classList.add('btn--danger'); return; }
    state.serve.items = state.serve.items.filter((x) => x.id !== el.dataset.id); ui.armed = null; save(); rerender();
  },
  hoursRemove(el) {
    const it = findBy(state.serve.items, el.dataset.id);
    it.hours = it.hours.filter((x) => x.id !== el.dataset.entry); save(); rerender();
  },
  intentEdit() { ui.intentEdit = true; rerender(); root.querySelector('.intention-input')?.focus(); },
  intentDone() { ui.intentEdit = false; save(); rerender(); },
  pauseOpen() { ui.pause = { why: '', ids: new Set(), until: 'open' }; rerender(); root.querySelector('.pause-card')?.scrollIntoView({ block: 'start', behavior: 'smooth' }); },
  pauseCancel() { ui.pause = null; rerender(); },
  pauseWhy(el) { ui.pause.why = ui.pause.why === el.dataset.k ? '' : el.dataset.k; rerender(); },
  pausePick(el) { toggleIn(ui.pause.ids, el.dataset.id); rerender(); },
  pauseUntil(el) { ui.pause.until = el.dataset.k; rerender(); },
  pauseSave() {
    const p = ui.pause;
    const back = p.until === 'today' ? toISO(addDays(today(), 1)) : null;
    state.habits.filter((h) => p.ids.has(h.id)).forEach((h) => pauseHabit(h, todayIso(), p.why, back));
    ui.pause = null; save(); rerender();
  },
  resume(el) { setStatus(findBy(state.habits, el.dataset.id), 'active', todayIso()); save(); rerender(); },
  resumeAll() { state.habits.filter((h) => h.status === 'paused').forEach((h) => setStatus(h, 'active', todayIso())); save(); rerender(); },
  signinStart(el) { ui.signin = { step: 'email', from: el.dataset.from || 'settings' }; rerender(true); root.querySelector('[data-form="signin"] input')?.focus(); },
  signinCancel() { ui.signin = null; rerender(true); },
  signinResend() {
    const { email, from } = ui.signin;
    forms.signin({ text: email }, null, from);
    rerender();
  },
  async signOut() {
    if (pushTimer) await pushNow();
    await cloud.signOut();
    localStorage.removeItem(LAST_EMAIL_KEY);
    account = null; storeAccount(); rerender();
  },
  async keepLocal() { ui.conflict = null; await pushNow(); rerender(); },
  keepRemote() { adopt(ui.conflict); ui.conflict = null; rerender(true); },
  async cloudDelete() {
    if (ui.armed !== 'cloudDelete') { ui.armed = 'cloudDelete'; rerender(); return; }
    ui.armed = null;
    try { await cloud.removeSaved(); await cloud.signOut(); account = null; storeAccount(); } catch (e) { account.error = cloud.cloudError(e); storeAccount(); }
    rerender();
  },
  feedbackKind(el) { ui.feedback.kind = el.dataset.k; rerender(); },
  feedbackAgain() { ui.feedback = null; rerender(true); },
  feedbackSend() {
    const f = ui.feedback;
    const message = f.message.trim();
    if (!message) { f.error = 'Write a few words first.'; rerender(); return; }
    Object.assign(f, { sending: true, error: null });
    rerender();
    const device = `${/iphone|ipad|android|mobile/i.test(navigator.userAgent) ? 'phone' : 'computer'} · ${isInstalled() ? 'home screen' : 'browser'} · ${window.innerWidth}px · ${navigator.userAgent}`.slice(0, 300);
    cloud.sendFeedback({ kind: f.kind, message: message.slice(0, 3000), contact: f.contact.trim().slice(0, 200) || null, page: demo ? `sample:${demo}` : ui.tab, device })
      .then(() => { track('feedback', f.kind); ui.feedback = { sent: true }; markSeen('feedback'); rerender(true); })
      .catch((e) => { Object.assign(f, { sending: false, error: cloud.cloudError(e) }); rerender(); });
  },
  enterSample(el) { track('sample', el.dataset.k || 'month'); switchMode(el.dataset.k || 'month'); },
  exitSample() { switchMode(false); },
  setupNext() {
    if (ui.step === 0) track('setup_start');
    ui.step++; ui.notice = null; rerender(true);
    if (STEP_NAMES[ui.step]) trackOnce(`step:${STEP_NAMES[ui.step]}`, 'setup_step', STEP_NAMES[ui.step]);
  },
  setupBack() { ui.step = Math.max(0, ui.step - 1); rerender(true); },
  sArea(el) { const a = findBy(ui.s.areas, el.dataset.id); a.on = !a.on; rerender(); },
  sFocusRemove(el) { ui.s.focus = ui.s.focus.filter((x) => x.id !== el.dataset.id); rerender(); },
  sMonth(el) { ui.s.month = el.dataset.k; rerender(); },
  sIdeas(el) { toggleIn(ui.s.ideas, el.dataset.id); rerender(); },
  sIdea(el) {
    const t = TEMPLATES.find((x) => x.id === el.dataset.id);
    ui.s.focus.push({ id: uid(), text: t.title, areaId: el.dataset.area, tpl: t.id, from: ui.s.month });
    rerender();
  },
  sOtherRemove(el) { ui.s.otherOwn = ui.s.otherOwn.filter((x) => x.id !== el.dataset.id); rerender(); },
  sExtra(el) { toggleIn(ui.s.extras, el.dataset.k); rerender(); },
  sOwed(el) { ui.s.owed = Math.max(0, Math.min(60, ui.s.owed + Number(el.dataset.d))); rerender(); },
  sCut(el) { toggleIn(ui.s.cuts, el.dataset.id); rerender(); },
  sPrep(el) { toggleIn(ui.s.preps, el.dataset.id); rerender(); },
  sMeas(el) { toggleIn(ui.s.meas, el.dataset.id); rerender(); },
  sCutRemove(el) { ui.s.cutOwn = ui.s.cutOwn.filter((x) => x.id !== el.dataset.id); rerender(); },
  sPrepRemove(el) { ui.s.prepOwn = ui.s.prepOwn.filter((x) => x.id !== el.dataset.id); rerender(); },
  sMeasRemove(el) { ui.s.measOwn = ui.s.measOwn.filter((x) => x.id !== el.dataset.id); rerender(); },
  finishSetup() {
    const d = ui.s;
    const from = todayIso();
    const areas = chosenAreas().map(({ id, key, name }) => ({ id, key, name }));
    const areaFor = (key) => areas.find((a) => a.key === key)?.id || areas[0].id;
    const habit = (title, areaId, kind, levels) => ({
      id: uid(), tpl: null, areaId, kind, title, freq: { type: 'daily' }, levels, small: '', niyyah: '',
      status: 'active', startOn: null, periods: [{ from, to: null }],
    });
    const cuts = d.extras.has('cut');
    state.areas = areas;
    state.habits = [
      ...d.focus.filter((x) => areas.some((a) => a.id === x.areaId)).map((x) => {
        const t = TEMPLATES.find((tp) => tp.id === x.tpl);
        const h = t ? { ...habitFrom(t, areas, { from }), areaId: x.areaId }
          : habit(x.text, x.areaId, 'build', { rajab: 'Every day', shaban: 'Every day', ramadan: 'Every day', keep: 'Every day' });
        // A habit added for a later month rests until then.
        return startIn(h, x.from || 'rajab');
      }),
      ...(cuts ? CUTBACKS.filter((t) => d.cuts.has(t.id)).map((t) => habitFrom(t, areas, { from })) : []),
      ...(cuts ? d.cutOwn.map((x) => habit(x.text, areas[0].id, 'drop', { rajab: 'Less than usual', shaban: 'Even less', ramadan: 'None', keep: 'Keep it low' })) : []),
    ];
    state.focusId = state.habits[0]?.id || null;
    state.fasts = { owed: d.extras.has('fasts') ? d.owed : 0, made: [] };
    const ownTask = (x) => ({ id: uid(), areaId: null, text: x.text, suggested: false, done: false, doneAt: null, due: dueFromChoice('before') });
    state.tasks = [
      ...(d.extras.has('prep') ? [...prepTasksFor(areas, today(), off(), PREP_TASKS.filter((t) => d.preps.has(t.id))), ...d.prepOwn.map(ownTask)] : []),
      ...(d.extras.has('other') ? d.otherOwn.map(ownTask) : []),
    ];
    state.measures = d.extras.has('measure') ? [
      ...MEASURE_SUGGESTIONS.filter((m) => d.meas.has(m.name)).map((m) => ({ id: uid(), name: m.name, unit: m.unit, direction: m.direction, areaId: areaFor(m.area), status: 'active', entries: [] })),
      ...d.measOwn.map((x) => ({ id: uid(), name: x.text, unit: '', direction: 'up', areaId: areas[0].id, status: 'active', entries: [] })),
    ] : [];
    state.setupDone = true;
    state.createdAt = from;
    ui.s = null;
    save(); ui.tab = 'today'; rerender(true);
    track('setup_done', `${state.habits.length} habits`);
    trackOnce(`day:${todayIso()}`, 'day', '0');
  },

  mark(el) {
    const { id, v, date } = el.dataset;
    const was = isDone(markOf(state, date, id));
    setPath(state, `log.${date}.habits.${id}`, was ? null : v);
    save(); rerender();
    if (!was && !demo) trackOnce(`tick:${todayIso()}`, 'tick');
  },
  cell(el) { cycleMark(el.dataset.id, el.dataset.date); save(); rerender(); },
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
  planEdit() { ui.planEdit = !ui.planEdit; rerender(); },

  mMenu(el) { ui.mMenu = ui.mMenu === el.dataset.id ? null : el.dataset.id; rerender(); },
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

  setOffset(el) { state.settings.offset = Number(el.dataset.v); save(); rerender(); },
  setReflect(el) { state.settings.reflect = el.dataset.v; save(); rerender(); },
  setTheme(el) { localStorage.setItem(THEME_KEY, el.dataset.v); rerender(); },

  habitNew() {
    ui.edit = 'new';
    ui.draft = { title: '', kind: 'build', areaId: state.areas[0]?.id, freq: { type: 'daily', days: [1, 4], times: 3 },
      levels: { rajab: '', shaban: '', ramadan: '', keep: '' }, small: '', niyyah: '', start: 'now', startDate: '', focus: false,
      months: newHabitMonths(), grow: false, same: '' };
    rerender(true);
  },
  habitEdit(el) {
    const h = findBy(state.habits, el.dataset.id);
    ui.edit = h.id;
    ui.draft = JSON.parse(JSON.stringify(h));
    ui.draft.freq = { days: [1, 4], times: 3, ...ui.draft.freq };
    ui.draft.focus = state.focusId === h.id;
    ui.draft.months = monthsOf(h);
    const used = SEASON_MONTHS.map(([k]) => levelFor(h, k)).filter(Boolean);
    ui.draft.grow = new Set(used).size > 1;
    ui.draft.same = used[0] && !plainLevel(used[0]) ? used[0] : '';
    rerender(true);
  },
  editCancel() { ui.edit = null; ui.draft = null; ui.armed = null; rerender(true); },
  draftKind(el) { ui.draft.kind = el.dataset.k; rerender(); },
  draftArea(el) { ui.draft.areaId = el.dataset.id; rerender(); },
  draftFreq(el) { ui.draft.freq.type = el.dataset.k; rerender(); },
  draftTimes(el) { ui.draft.freq.times = Math.max(1, Math.min(7, (ui.draft.freq.times || 1) + Number(el.dataset.d))); rerender(); },
  draftMonth(el) { const m = ui.draft.months; m[el.dataset.k] = !m[el.dataset.k]; rerender(); },
  draftGrow(el) {
    const d = ui.draft;
    d.grow = el.dataset.g === '1';
    if (d.grow) for (const [k] of SEASON_MONTHS) { if (d.months[k] && !d.levels[k].trim()) d.levels[k] = d.same; }
    else if (!d.same.trim()) d.same = SEASON_MONTHS.map(([k]) => d.months[k] && d.levels[k].trim()).find((v) => v && !plainLevel(v)) || '';
    rerender();
  },
  draftStart(el) { ui.draft.start = el.dataset.k; rerender(); },
  draftFocus() { ui.draft.focus = !ui.draft.focus; rerender(); },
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
    if (d.freq.type === 'days' && !(d.freq.days || []).length) d.freq.type = 'daily';
    // Months left off rest the habit; at least one month is always on.
    const months = SEASON_MONTHS.some(([k]) => d.months[k]) ? d.months : Object.fromEntries(SEASON_MONTHS.map(([k]) => [k, true]));
    const fallback = d.kind === 'drop' ? 'Less than usual' : 'Every day';
    for (const [k] of SEASON_MONTHS) {
      d.levels[k] = !months[k] ? '' : (d.grow ? d.levels[k].trim() || d.same.trim() : d.same.trim()) || fallback;
    }
    const fields = { title: d.title.trim(), kind: d.kind, areaId: d.areaId, freq: d.freq, levels: d.levels, small: d.small, niyyah: d.niyyah };
    let id = ui.edit;
    if (ui.edit === 'new') {
      const s = season(today(), off());
      const h = { id: uid(), tpl: null, ...fields, status: 'active', startOn: null, periods: [] };
      id = h.id;
      const nextRamadan = s.phase === 'ramadan' || s.phase === 'shawwal' ? seasonRange(s.sy + 1, off()).ramadan : s.range.ramadan;
      const nextShawwal = s.phase === 'shawwal' ? seasonRange(s.sy + 1, off()).shawwal : s.range.shawwal;
      if (d.start === 'now') h.periods.push({ from: todayIso(), to: null });
      else {
        h.status = 'ready';
        h.startOn = d.start === 'ramadan' ? toISO(nextRamadan) : d.start === 'shawwal' ? toISO(nextShawwal) : d.start === 'date' && d.startDate ? d.startDate : null;
      }
      state.habits.push(h);
      autoStart(state, today());
    } else {
      Object.assign(findBy(state.habits, ui.edit), fields);
    }
    if (d.focus) state.focusId = id;
    else if (state.focusId === id) state.focusId = null;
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
  eraseCancel() { ui.armed = null; rerender(); },
  erase() {
    if (ui.armed !== 'erase') { ui.armed = 'erase'; rerender(); root.querySelector('.erase-confirm')?.scrollIntoView({ block: 'center' }); return; }
    localStorage.removeItem(KEY);
    // Erasing this device also signs out, so the saved copy doesn't come straight back. It stays in the account.
    if (account) { cloud.signOut(); account = null; storeAccount(); }
    state = load();
    Object.assign(ui, { tab: 'today', sub: null, shift: 0, step: 0, s: null, armed: null });
    rerender(true);
  },
};

// ---------- feedback ----------

const FEEDBACK_KINDS = [['love', 'Something I like'], ['idea', 'An idea'], ['problem', 'Something’s wrong'], ['other', 'Other']];

function viewFeedback() {
  const f = ui.feedback || (ui.feedback = { kind: 'idea', message: '', contact: account?.email || '' });
  if (f.sent) {
    return `${pageHead('Thank you', 'JazakAllahu khayran. Every message is read, and it helps make Hilal Season better.')}
      <div class="row-actions"><button class="btn btn--primary" data-action="feedbackAgain">Send another</button>
      <button class="btn" data-action="tab" data-tab="today">Back to Today</button></div>`;
  }
  return `${pageHead('Send feedback', 'What’s working, what isn’t, and what you wish it did. A sentence is enough.')}
    <div class="chips">${FEEDBACK_KINDS.map(([k, l]) => `<button class="chip" data-action="feedbackKind" data-k="${k}" ${pressed(f.kind === k)}>${l}</button>`).join('')}</div>
    <textarea class="input feedback-input" data-fb="message" rows="6" placeholder="${f.kind === 'problem' ? 'What happened, and what did you expect?' : f.kind === 'love' ? 'What do you like about it?' : 'Tell us…'}" aria-label="Your feedback">${esc(f.message)}</textarea>
    <label class="small-label">Your email, if you’d like a reply <span class="muted">(optional)</span>
      <input class="input" type="email" data-fb="contact" value="${esc(f.contact)}" placeholder="you@example.com" autocomplete="email"></label>
    ${f.error ? `<p class="overdue fine">${esc(f.error)}</p>` : ''}
    <button class="btn btn--primary wide" data-action="feedbackSend" ${f.sending ? 'disabled' : ''}>${f.sending ? 'Sending…' : 'Send feedback'}</button>
    <p class="muted fine">Only your message, the email you add here, and the kind of device you’re on are sent. Your habits and notes are not.</p>`;
}

// A gentle ask after a few days of real use, once.
function feedbackCard() {
  if (demo || hidden('feedback') || daysUsed() < 3) return '';
  return cardHtml({
    label: 'Help shape it', title: 'How is Hilal Season working for you?',
    body: '<p>It’s new, and your feedback decides what changes next. A sentence is enough.</p>',
    buttons: [['Send feedback', 'go', 'data-sub="feedback" data-key="feedback"', true], ['Not now', 'snooze', 'data-key="feedback" data-days="7"']],
  });
}

// ---------- sign-in ----------

function signinForms() {
  const si = ui.signin || { step: 'email' };
  const err = si.error ? `<p class="overdue fine">${esc(si.error)}</p>` : '';
  if (si.step === 'code' || si.step === 'checking') {
    return `<p>We sent a code to <b>${esc(si.email)}</b>. It can take a minute to arrive.</p>
      <form class="add-line" data-form="verify"><input class="input" name="text" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]*" maxlength="10" placeholder="Code" aria-label="Code from the email">
        <button class="btn btn--primary" ${si.step === 'checking' ? 'disabled' : ''}>${si.step === 'checking' ? 'Checking…' : 'Sign in'}</button></form>
      ${err}<p class="fine"><button class="btn--text muted" data-action="signinResend">Send a new code</button> · <button class="btn--text muted" data-action="signinStart" data-from="${si.from || 'settings'}">Use a different email</button></p>`;
  }
  const last = si.email || localStorage.getItem(LAST_EMAIL_KEY) || '';
  return `${isIOS() && !isInstalled() ? '<p class="muted fine">On iPhone, sign in inside the app on your home screen. Safari keeps a separate copy.</p>' : ''}
    <form class="add-line" data-form="signin"><input class="input" name="text" type="email" autocomplete="email" placeholder="Your email" aria-label="Your email" value="${esc(last)}">
      <button class="btn btn--primary" ${si.step === 'sending' ? 'disabled' : ''}>${si.step === 'sending' ? 'Sending…' : 'Send code'}</button></form>
    ${err}<p class="muted fine">No password. We only use your email to sign you in. <a href="privacy.html">Privacy</a></p>`;
}

function seasonSummary(d) {
  const habits = (d.habits || []).length;
  const days = Object.keys(d.log || {}).length;
  return `${plural(habits, 'habit')} · ${plural(days, 'day')} tracked${d.createdAt ? ` · started ${esc(shortDay(fromISO(d.createdAt)))}` : ''}`;
}

function accountBlock() {
  if (ui.conflict) {
    return `<div class="card conflict"><div class="jc-title">You have two seasons</div>
      <p class="muted">Which one do you want to keep? The other is replaced.</p>
      <div class="row"><span><b>On this device</b><br><small class="muted">${seasonSummary(state)}</small></span><button class="btn" data-action="keepLocal">Keep this</button></div>
      <div class="row"><span><b>Saved in your account</b><br><small class="muted">${seasonSummary(ui.conflict.data)}</small></span><button class="btn" data-action="keepRemote">Keep this</button></div></div>`;
  }
  if (account) {
    const when = account.syncedAt ? new Date(account.syncedAt).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : null;
    return `<div class="row account-row"><span><b>Saved to your account</b><br><small class="muted">${esc(account.email)}${when ? ` · last saved ${esc(when)}` : ''}</small></span>
        <button class="btn" data-action="signOut">Sign out</button></div>
      ${account.error ? `<p class="overdue fine">${esc(account.error)} Your season is still safe on this device.</p>` : ''}
      <p class="muted fine">Sign in with this email on your other devices, a new phone, or next Ramadan, and your season is there.</p>
      ${ui.armed === 'cloudDelete'
        ? `<div class="erase-confirm"><b>Delete the saved copy?</b><p>This removes your season from your account. It stays on this device.</p>
          <div class="row-actions"><button class="btn btn--danger-fill" data-action="cloudDelete">Yes, delete it</button><button class="btn" data-action="eraseCancel">Cancel</button></div></div>`
        : '<button class="btn--text btn--danger fine" data-action="cloudDelete">Delete the saved copy</button>'}`;
  }
  const wasSignedIn = localStorage.getItem(LAST_EMAIL_KEY);
  return `<div class="save-season"><b>${wasSignedIn ? 'Sign in again' : 'Save your season'}</b>
      <p class="muted">${wasSignedIn ? 'You were signed out on this device. Sign in to keep your season saved and in step with your other devices.' : 'Right now it’s only on this device. Save it to keep it for next Ramadan, or to use it on your phone and computer.'}</p>
      ${signinForms()}</div>`;
}

// After a code is accepted: bring the two seasons together.
async function afterSignIn(email) {
  account = { email, syncedAt: null }; storeAccount();
  localStorage.removeItem(LAST_EMAIL_KEY);
  const from = ui.signin?.from;
  ui.signin = null;
  localStorage.removeItem(OWNER_KEY);
  markOwner();
  track('signin', from === 'welcome' ? 'from welcome' : 'from settings');
  let remote = null;
  try { remote = await cloud.pull(); } catch (e) { account.error = cloud.cloudError(e); storeAccount(); }
  if (remote?.data && !state.setupDone) {
    adopt(remote);
    Object.assign(ui, { tab: 'today', sub: null, step: 0, s: null });
  } else if (remote?.data && state.setupDone) {
    ui.conflict = remote;
  } else if (state.setupDone) {
    await pushNow();
  } else if (from === 'welcome') {
    ui.notice = 'There’s no saved season for this email yet. Set one up, and it will be saved as you go.';
  }
  rerender(true);
  if (ui.tab === 'season') document.getElementById('your-data')?.scrollIntoView({ block: 'start' });
}

// Rest a habit before the month it starts in. The month itself always gets a level.
function startIn(h, from) {
  const i = BUILD_STAGES.indexOf(from);
  if (i < 0) return h;
  BUILD_STAGES.forEach((k, j) => { if (j < i) h.levels[k] = ''; });
  if (!levelFor(h, from)) h.levels[from] = [...BUILD_STAGES.slice(i + 1), 'keep'].map((k) => levelFor(h, k)).find(Boolean) || 'Do it';
  return h;
}

function dueFromChoice(choice, date) {
  const now = today();
  if (date) return date;
  if (choice === 'week') return toISO(addDays(mondayOf(now), 6));
  if (choice === 'month') return toISO(monthRange(now, off()).end);
  const s = season(now, off());
  const ram = s.phase === 'ramadan' || s.phase === 'shawwal' ? seasonRange(s.sy + 1, off()).ramadan : s.range.ramadan;
  return toISO(addDays(ram, -1));
}

const own = (text) => ({ id: uid(), text });
const forms = {
  sArea(fd) { ui.s.areas.push({ ...own(''), key: null, name: fd.text, on: true }); },
  sFocus(fd, form) {
    // If they type the name of a suggestion, keep its growth levels.
    const t = TEMPLATES.find((x) => x.title.toLowerCase() === fd.text.toLowerCase());
    ui.s.focus.push({ ...own(fd.text), areaId: form.dataset.area, tpl: t?.id || null, from: ui.s.month });
  },
  sOther(fd) { ui.s.otherOwn.push(own(fd.text)); },
  sCut(fd) { ui.s.cutOwn.push(own(fd.text)); },
  sPrep(fd) { ui.s.prepOwn.push(own(fd.text)); },
  sMeas(fd) { ui.s.measOwn.push(own(fd.text)); },
  signin(fd, form, fromArg) {
    const from = fromArg || ui.signin?.from || 'settings';
    const email = fd.text.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { ui.signin = { step: 'email', email, from, error: 'That doesn’t look like an email address.' }; return; }
    ui.signin = { step: 'sending', email, from };
    cloud.sendCode(email)
      .then(() => { ui.signin = { step: 'code', email, from }; rerender(); root.querySelector('[data-form="verify"] input')?.focus(); })
      .catch((e) => { ui.signin = { step: 'email', email, from, error: cloud.cloudError(e) }; rerender(); });
  },
  verify(fd) {
    const si = ui.signin;
    const code = fd.text.replace(/\D/g, '');
    if (code.length < 6) { ui.signin = { ...si, error: 'Type the whole code from the email.' }; return; }
    ui.signin = { ...si, step: 'checking', error: null };
    cloud.verifyCode(si.email, code)
      .then(() => afterSignIn(si.email))
      .catch((e) => { ui.signin = { ...si, step: 'code', error: cloud.cloudError(e) }; rerender(); });
  },
  gift(fd) {
    const amount = parseFloat(fd.amount);
    if (!(amount > 0)) return;
    state.give.log.push({ id: uid(), date: fd.date || todayIso(), amount, currency: state.give.currency || 'USD', to: (fd.to || '').trim().slice(0, 120) });
  },
  // A search is sorted by best match; with no search words, causes close to their goal come first.
  causeSearch(fd) { find.q = (fd.q || '').trim().slice(0, 80); find.sort = find.q ? '' : 'almost_funded'; searchCauses(); },
  serve(fd) { state.serve.items.push({ id: uid(), text: fd.text.slice(0, 120), month: fd.month || nowMonth(), hours: [] }); },
  hours(fd, form) {
    const h = parseFloat(fd.h);
    if (!(h > 0)) return;
    findBy(state.serve.items, form.dataset.id).hours.push({ id: uid(), date: fd.date || todayIso(), h: Math.min(24, h) });
  },
  mend(fd) { state.mend.push({ id: uid(), name: fd.text, done: false }); },
  dua(fd) { state.duas.push({ id: uid(), text: fd.text }); },
  area(fd) { state.areas.push({ id: uid(), key: null, name: fd.text }); },
  task(fd) {
    state.tasks.push({ id: uid(), areaId: fd.area, text: fd.text, suggested: false, done: false, doneAt: null, due: dueFromChoice(fd.due, fd.date) });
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
  if (ui.armed && !['erase', 'mDelete', 'areaDelete', 'habitDelete', 'cloudDelete', 'serveRemove'].includes(el.dataset.action)) ui.armed = null;
  actions[el.dataset.action]?.(el, e);
});

function onField(e) {
  const el = e.target;
  if (el.readOnly) return;
  const val = el.dataset.type === 'number' ? Number(el.value) : el.value;
  if (el.dataset.fb && ui.feedback) ui.feedback[el.dataset.fb] = val;
  else if (el.dataset.bind) { setPath(state, el.dataset.bind, val); save(); }
  else if (el.dataset.draft && ui.draft) {
    setPath(ui.draft, el.dataset.draft, val);
    root.querySelectorAll('[data-action="editSave"]').forEach((b) => { b.disabled = !ui.draft.title.trim(); });
  }
  if (el.matches('textarea.reflect')) autoGrow(el);
}
root.addEventListener('input', onField);

root.addEventListener('submit', (e) => {
  e.preventDefault();
  const form = e.target;
  const fd = Object.fromEntries(new FormData(form).entries());
  if (fd.text !== undefined) fd.text = fd.text.trim();
  if (fd.text === '') return;
  forms[form.dataset.form]?.(fd, form);
  // Sign-in forms don't change the season, and they render themselves when the answer comes back.
  if (form.dataset.form === 'signin' || form.dataset.form === 'verify') { rerender(); return; }
  save(); rerender();
  root.querySelector(`[data-form="${form.dataset.form}"]${form.dataset.area ? `[data-area="${form.dataset.area}"]` : ''} input`)?.focus();
});

root.addEventListener('change', (e) => {
  const el = e.target;
  if (el.dataset.bind?.startsWith('give.')) { rerender(); return; }
  if (el.dataset.change !== 'import' || !el.files?.[0]) return;
  el.files[0].text().then((txt) => {
    try {
      const data = JSON.parse(txt);
      if (!data || data.v !== 2 || !Array.isArray(data.habits)) throw new Error('bad');
      if (demo) switchMode(false);
      state = migrate({ ...freshState(today()), ...data });
      save(); ui.tab = 'today'; rerender(true);
    } catch {
      el.closest('.section').insertAdjacentHTML('beforeend', '<p class="overdue">That file isn’t a backup from this app.</p>');
    }
  });
});

window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener?.('change', () => { if (theme() === 'auto') render(); });

render();
syncOnOpen();
// Anonymous counts: one visit per open, and one "day" per device per day of use.
{
  const fresh = isNew();
  track('visit', fresh ? 'new' : 'returning');
  if (state.setupDone && !demo && state.createdAt) {
    const days = Math.max(0, Math.round((Date.parse(todayIso()) - Date.parse(state.createdAt)) / 864e5));
    trackOnce(`day:${todayIso()}`, 'day', String(days));
  }
}
