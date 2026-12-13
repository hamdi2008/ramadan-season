// Data model and the maths behind the dashboard and recaps.
import { DEFAULT_AREAS, PREP_TASKS } from './data.js?v=202612131500';
import { toISO, fromISO, addDays, mondayOf, seasonRange, seasonYearOf, stageOf } from './hijri.js?v=202612131500';

export const uid = () => Math.random().toString(36).slice(2, 9);

export const makeArea = (key, name) => ({ id: uid(), key, name });
export const defaultAreas = () => DEFAULT_AREAS.map((a) => makeArea(a.key, a.name));

// A new person starts with nothing chosen: setup asks for everything.
export function freshState() {
  return {
    v: 2,
    setupDone: false,
    seen: {}, // journey cards the person has dismissed or acted on
    createdAt: null,
    season: { title: '', note: '' },
    areas: [],
    habits: [],
    focusId: null,
    log: {},
    tasks: [],
    measures: [],
    memories: [],
    fasts: { owed: 0, made: [] },
    intention: '',
    mend: [],
    duas: [],
    plan: { suhoor: '', sleep: '', work: '', iftar: '', quran: '', night: '' },
    give: freshGive(),
    serve: { items: [] },
    settings: { offset: 0 },
  };
}

export function prepTasksFor(areas, todayDate, offset, list = PREP_TASKS) {
  const r = seasonRange(seasonYearOf(todayDate, offset), offset);
  const areaId = (key) => areas.find((a) => a.key === key)?.id || areas[0]?.id;
  return list.map((t) => ({
    id: uid(), areaId: areaId(t.area), text: t.text, suggested: true, done: false, doneAt: null,
    due: toISO(addDays(t.when === 'rajab' ? r.shaban : r.ramadan, -1)),
  }));
}

export function habitFrom(t, areas, { gentle = false, status = 'active', from = null } = {}) {
  const areaId = areas.find((a) => a.key === t.area)?.id || areas[0]?.id;
  return {
    id: uid(), tpl: t.id || null, areaId, kind: t.kind || 'build', title: t.title,
    freq: JSON.parse(JSON.stringify(t.freq || { type: 'daily' })),
    levels: { ...((gentle && t.gentle) || t.levels) }, small: t.small || '', niyyah: '',
    status, startOn: null, periods: status === 'active' && from ? [{ from, to: null }] : [],
  };
}

// ---------- habits ----------

export const isActiveOn = (h, iso) => (h.periods || []).some((p) => p.from <= iso && (!p.to || iso <= p.to));
export const levelFor = (h, stage) => (h.levels?.[stage] ?? '').trim();

// Is this habit on the list for this day? Weekly habits show every day until the week's goal is met.
export function dueOn(h, date, offset) {
  const iso = toISO(date);
  if (!isActiveOn(h, iso)) return false;
  if (!levelFor(h, stageOf(date, offset))) return false;
  if (h.freq?.type === 'days') return (h.freq.days || []).includes(date.getDay());
  return true;
}

export const isDone = (v) => v === 'full' || v === 'small';
export const markOf = (state, iso, id) => state.log[iso]?.habits?.[id] || null;

export function weekCount(state, h, date) {
  const mon = mondayOf(date);
  let n = 0;
  for (let i = 0; i < 7; i++) if (isDone(markOf(state, toISO(addDays(mon, i)), h.id))) n++;
  return n;
}

export function freqLabel(f) {
  if (!f || f.type === 'daily') return 'Every day';
  if (f.type === 'weekly') return `${f.times}× a week`;
  const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const d = [...(f.days || [])].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
  if (d.length === 5 && !d.includes(0) && !d.includes(6)) return 'Weekdays';
  return d.map((x) => names[x]).join(', ') || 'No days chosen';
}

// Start habits that were waiting for a date that has now arrived, and end breaks that were set to end.
export function autoStart(state, todayDate) {
  const iso = toISO(todayDate);
  let changed = false;
  for (const h of state.habits) {
    if (h.status === 'ready' && h.startOn && h.startOn <= iso) {
      h.periods.push({ from: h.startOn, to: null });
      h.status = 'active';
      h.startOn = null;
      changed = true;
    }
    if (h.status === 'paused' && h.resumeOn && h.resumeOn <= iso) {
      h.periods.push({ from: h.resumeOn, to: null });
      h.status = 'active';
      h.resumeOn = null;
      h.pauseWhy = '';
      changed = true;
    }
  }
  return changed;
}

// The month a habit begins in: the first of Rajab, Shaʿban or Ramadan that has a level.
export const BUILD_STAGES = ['rajab', 'shaban', 'ramadan'];
export const startStage = (h) => BUILD_STAGES.find((k) => levelFor(h, k)) || 'rajab';

// A break: today and onwards don't count, until the person resumes (or until resumeOn, if set).
export function pauseHabit(h, todayIso, why = '', resumeOn = null) {
  setStatus(h, 'paused', todayIso);
  h.pauseWhy = why;
  h.resumeOn = resumeOn;
}

// Old saves called the worship area "Deen". Ibadah is the part of the deen this app tracks.
// Charity: a goal, a private log of what was given, and causes saved from LaunchGood.
export function freshGive() {
  return { goal: '', currency: 'USD', log: [], saved: [] };
}

export function migrate(s) {
  s.give = { ...freshGive(), ...s.give };
  s.serve = { items: [], ...s.serve };
  for (const a of s.areas || []) {
    if (a.key === 'deen') { a.key = 'ibadah'; if (a.name === 'Deen') a.name = 'Ibadah'; }
  }
  return s;
}

export function setStatus(h, status, todayIso) {
  const open = h.periods.find((p) => !p.to);
  if (status === 'active') {
    if (!open) h.periods.push({ from: todayIso, to: null });
    h.startOn = null;
    h.resumeOn = null;
    h.pauseWhy = '';
  } else if (open) {
    open.to = toISO(addDays(fromISO(todayIso), -1));
    if (open.to < open.from) h.periods = h.periods.filter((p) => p !== open);
  }
  h.status = status;
}

// ---------- stats ----------

// Consistency for each habit between two dates (inclusive), never counting the future.
export function habitStats(state, h, from, to, todayDate) {
  const offset = state.settings.offset;
  const last = to > todayDate ? todayDate : to;
  let due = 0;
  let full = 0;
  let small = 0;
  if (h.freq?.type === 'weekly') {
    const weeks = new Map();
    for (let d = from; d <= last; d = addDays(d, 1)) {
      if (!dueOn(h, d, offset)) continue;
      const k = toISO(mondayOf(d));
      const w = weeks.get(k) || { days: 0, f: 0, s: 0 };
      w.days++;
      const v = markOf(state, toISO(d), h.id);
      if (v === 'full') w.f++;
      else if (v === 'small') w.s++;
      weeks.set(k, w);
    }
    for (const w of weeks.values()) {
      const expected = Math.min(w.days, Math.max(1, Math.round((h.freq.times * w.days) / 7)));
      due += expected;
      full += Math.min(w.f, expected);
      small += Math.min(w.s, expected - Math.min(w.f, expected));
    }
  } else {
    for (let d = from; d <= last; d = addDays(d, 1)) {
      if (!dueOn(h, d, offset)) continue;
      due++;
      const v = markOf(state, toISO(d), h.id);
      if (v === 'full') full++;
      else if (v === 'small') small++;
    }
  }
  const done = full + small;
  return { due, full, small, done, missed: due - done, pct: due ? Math.round((done / due) * 100) : null };
}

export function periodStats(state, from, to, todayDate) {
  const rows = state.habits
    .map((h) => ({ h, ...habitStats(state, h, from, to, todayDate) }))
    .filter((r) => r.due > 0);
  const due = rows.reduce((a, r) => a + r.due, 0);
  const done = rows.reduce((a, r) => a + r.done, 0);
  return { rows, due, done, missed: due - done, pct: due ? Math.round((done / due) * 100) : null };
}

// ---------- measurements ----------

export function sortedEntries(m) {
  return [...(m.entries || [])].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

// Value at the start and end of a range: the last reading on or before each date.
export function measureChange(m, from, to) {
  const e = sortedEntries(m);
  const fIso = toISO(from);
  const tIso = toISO(to);
  const before = e.filter((x) => x.date <= fIso).pop() || e.find((x) => x.date >= fIso && x.date <= tIso);
  const end = e.filter((x) => x.date <= tIso).pop();
  if (!before || !end) return null;
  return { start: before.value, end: end.value, diff: end.value - before.value, count: e.filter((x) => x.date >= fIso && x.date <= tIso).length };
}

export function formatValue(v, unit) {
  const n = Number.isInteger(v) ? v.toLocaleString() : v.toLocaleString(undefined, { maximumFractionDigits: 2 });
  if (unit === '$' || unit === '£' || unit === '€') return `${unit}${n}`;
  return unit ? `${n} ${unit}` : n;
}
