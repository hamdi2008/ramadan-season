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

export const PHASES = [
  { key: 'rajab', label: 'Rajab', month: 7, tagline: 'Plant the seeds' },
  { key: 'shaban', label: 'Shaʿban', month: 8, tagline: 'Water them' },
  { key: 'ramadan', label: 'Ramadan', month: 9, tagline: 'The harvest' },
  { key: 'shawwal', label: 'Shawwal', month: 10, tagline: 'Keep what you built' },
];

export function toISO(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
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

export function hijri(date, offset = 0) {
  const parts = fmt.formatToParts(addDays(date, -offset));
  const get = (t) => Number(parts.find((p) => p.type === t).value);
  return { y: get('year'), m: get('month'), d: get('day') };
}

// First day of the given Hijri month: the current one if we're in it, otherwise the next.
function startOf(month, from, offset) {
  const h = hijri(from, offset);
  if (h.m === month) return addDays(from, -(h.d - 1));
  for (let i = 1; i < 400; i++) {
    const d = addDays(from, i);
    const x = hijri(d, offset);
    if (x.m === month && x.d === 1) return d;
  }
  return null;
}

export function formatDay(d) {
  return d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
}

// Where `date` sits in the Ramadan season (Rajab → Shawwal).
export function season(date, offset = 0) {
  const h = hijri(date, offset);
  const hijriText = `${h.d} ${MONTHS[h.m - 1]} ${h.y}`;
  const ramadanStart = h.m <= 9 ? startOf(9, date, offset) : startOf(9, addDays(date, 60), offset);
  const daysToRamadan = daysBetween(date, ramadanStart);
  const rajabStart = h.m === 7 ? startOf(7, date, offset)
    : h.m < 7 || h.m > 10 ? startOf(7, date, offset)
    : addDays(ramadanStart, -59); // approximate only; used for display
  const daysToRajab = daysBetween(date, rajabStart);

  let phase = 'between';
  if (h.m === 7) phase = 'rajab';
  else if (h.m === 8) phase = 'shaban';
  else if (h.m === 9) phase = 'ramadan';
  else if (h.m === 10) phase = 'shawwal';

  // Which habit level applies today.
  let target = 'keep';
  if (phase === 'rajab' || phase === 'shaban' || phase === 'ramadan') target = phase;
  else if (phase === 'between' && daysToRajab >= 0 && daysToRajab <= 30) target = 'rajab';

  const phaseStart = phase === 'between' ? null : addDays(date, -(h.d - 1));

  return {
    h, hijriText, phase, target, phaseStart,
    ramadanStart, daysToRamadan, rajabStart, daysToRajab,
    ramadanDay: phase === 'ramadan' ? h.d : null,
    lastTen: phase === 'ramadan' && h.d >= 21,
  };
}
