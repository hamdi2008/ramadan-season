// Hijri dates from the browser's built-in Umm al-Qura calendar (no network needed).
// `offset` shifts the calendar by whole days so it can follow a local moon sighting:
// +1 means your community starts each month one day later than Umm al-Qura.

const fmt = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', {
  day: 'numeric', month: 'numeric', year: 'numeric',
});

export const MONTHS = [
  'Muharram', 'Safar', 'Rabiʿ al-Awwal', 'Rabiʿ al-Thani', 'Jumada al-Ula', 'Jumada al-Akhirah',
  'Rajab', 'Shaʿban', 'Ramadan', 'Shawwal', 'Dhu al-Qaʿdah', 'Dhu al-Hijjah',
];

// The four stages of a season. `key` is also the habit level used in that stage.
export const STAGES = [
  { key: 'rajab', label: 'Rajab', tagline: 'Plant the seeds' },
  { key: 'shaban', label: 'Shaʿban', tagline: 'Water them' },
  { key: 'ramadan', label: 'Ramadan', tagline: 'The harvest' },
  { key: 'keep', label: 'Shawwal', tagline: 'Keep what you built' },
];

// ---------- plain dates (local, at noon to dodge DST edges) ----------

export function toISO(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function fromISO(s) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
}
export function addDays(d, n) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12);
  x.setDate(x.getDate() + n);
  return x;
}
export function daysBetween(a, b) {
  return Math.round((fromISO(toISO(b)) - fromISO(toISO(a))) / 864e5);
}
export function mondayOf(d) {
  return addDays(d, -((d.getDay() + 6) % 7));
}
export function formatDay(d, opts = { weekday: 'long', day: 'numeric', month: 'long' }) {
  return d.toLocaleDateString(undefined, opts);
}
export const shortDay = (d) => formatDay(d, { day: 'numeric', month: 'short' });

// ---------- Hijri ----------

const memo = new Map();
export function hijri(date, offset = 0) {
  const key = `${toISO(date)}|${offset}`;
  if (memo.has(key)) return memo.get(key);
  const parts = fmt.formatToParts(addDays(date, -offset));
  const get = (t) => Number(parts.find((p) => p.type === t).value);
  const h = { y: get('year'), m: get('month'), d: get('day') };
  memo.set(key, h);
  return h;
}

// Gregorian date of a Hijri date. Estimates, then searches nearby for the exact day.
const EPOCH = new Date(2026, 5, 16, 12); // 1 Muharram 1448 (Umm al-Qura)
export function hijriToDate(hy, hm, hd, offset = 0) {
  const guess = addDays(EPOCH, Math.round((hy - 1448) * 354.367 + (hm - 1) * 29.5306 + (hd - 1)) + offset);
  for (let k = 0; k <= 20; k++) {
    for (const s of k ? [k, -k] : [0]) {
      const d = addDays(guess, s);
      const h = hijri(d, offset);
      if (h.y === hy && h.m === hm && h.d === hd) return d;
    }
  }
  return guess;
}

export function monthRange(date, offset = 0) {
  const h = hijri(date, offset);
  const start = addDays(date, -(h.d - 1));
  const next = h.m === 12 ? hijriToDate(h.y + 1, 1, 1, offset) : hijriToDate(h.y, h.m + 1, 1, offset);
  return { start, end: addDays(next, -1), hy: h.y, hm: h.m, label: `${MONTHS[h.m - 1]} ${h.y}` };
}

// Season `sy` runs from 1 Rajab to the last day of Shawwal of Hijri year `sy`.
export function seasonRange(sy, offset = 0) {
  const rajab = hijriToDate(sy, 7, 1, offset);
  const shaban = hijriToDate(sy, 8, 1, offset);
  const ramadan = hijriToDate(sy, 9, 1, offset);
  const shawwal = hijriToDate(sy, 10, 1, offset);
  const end = addDays(hijriToDate(sy, 11, 1, offset), -1);
  return { sy, rajab, shaban, ramadan, shawwal, ramadanEnd: addDays(shawwal, -1), end };
}

// Which season a date belongs to: during Rajab–Shawwal that year's; otherwise the next one.
export const seasonYearOf = (date, offset = 0) => {
  const h = hijri(date, offset);
  return h.m <= 10 ? h.y : h.y + 1;
};

// Which habit level applies on a date. The month before Rajab counts as Rajab (getting started).
export function stageOf(date, offset = 0) {
  const m = hijri(date, offset).m;
  if (m === 6 || m === 7) return 'rajab';
  if (m === 8) return 'shaban';
  if (m === 9) return 'ramadan';
  return 'keep';
}

// Everything the header needs to say where today sits in the season.
export function season(date, offset = 0) {
  const h = hijri(date, offset);
  const sy = seasonYearOf(date, offset);
  const r = seasonRange(sy, offset);
  let phase = 'between';
  if (h.m === 7) phase = 'rajab';
  else if (h.m === 8) phase = 'shaban';
  else if (h.m === 9) phase = 'ramadan';
  else if (h.m === 10) phase = 'shawwal';
  return {
    h, sy, range: r, phase,
    stage: stageOf(date, offset),
    hijriText: `${h.d} ${MONTHS[h.m - 1]} ${h.y}`,
    daysToRamadan: daysBetween(date, r.ramadan),
    daysToRajab: daysBetween(date, r.rajab),
    ramadanDay: phase === 'ramadan' ? h.d : null,
    lastTen: phase === 'ramadan' && h.d >= 21,
  };
}
