// A second sample journey ("Bilal"): someone who set up on 1 Rajab 1448 and has used the app
// for one month, viewed on 2 Shaʿban. It shows what a new user's recaps, measurements and
// getting-ready list look like after a month. Rebuilt every time, never saved. Not a real person.
import { TEMPLATES, CUTBACKS, PREP_TASKS } from './data.js?v=202612120947';
import { freshState, defaultAreas, makeArea, habitFrom, prepTasksFor, uid } from './model.js?v=202612120947';
import { toISO, fromISO, addDays } from './hijri.js?v=202612120947';

export const MONTH_START = '2026-12-10'; // 1 Rajab 1448
export const MONTH_DATE = '2027-01-10'; // 2 Shaʿban 1448

function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const every = { rajab: 'Every day', shaban: 'Every day', ramadan: 'Every day', keep: 'Every day' };

// [area key, title, how often he kept it, template id or own habit details]
const HABITS = [
  ['ibadah', 'Pray every salah on time', 0.9, { niyyah: 'To meet Allah having guarded my prayer' }],
  ['ibadah', 'Read Quran', 0.8, 'quran'],
  ['ibadah', 'Morning & evening adhkar', 0.7, 'adhkar'],
  ['ibadah', 'Night prayer', 0.45, 'qiyam'],
  ['ibadah', 'Memorize Surah al-Mulk', 0.6, { levels: { rajab: '2 ayat a day', shaban: '3 ayat a day', ramadan: 'Review what I have', keep: 'Review weekly' }, small: 'Review 1 ayah' }],
  ['health', 'Walk 30 minutes', 0.35, { levels: { rajab: '20 minutes', shaban: '30 minutes', ramadan: '20 minutes after taraweeh', keep: '30 minutes' }, small: '10 minutes' }],
  ['health', 'Sleep earlier', 0.38, 'sleep'],
  ['health', 'Drink water', 0.72, 'water'],
  ['family', 'Call or visit family', 0.75, 'parents'],
  ['family', 'Dinner together, phones away', 0.6, {}],
  ['work', 'Focused work or study', 0.78, 'focus'],
  ['work', 'Learn Arabic for 15 minutes', 0.42, { freq: { type: 'days', days: [1, 2, 3, 4, 5] }, small: '5 minutes' }],
  ['money', 'Give sadaqah every Friday', 0.95, { freq: { type: 'days', days: [5] } }],
  ['money', 'Write down what I spend', 0.52, {}],
  ['community', 'Pray at the masjid', 0.7, 'masjid'],
  ['community', 'Check on a neighbour', 0.8, { freq: { type: 'weekly', times: 1 } }],
  ['character', 'Be patient, no complaining', 0.5, {}],
  ['character', 'Smile and greet first', 0.65, {}],
];
const CUTS = [['scroll', 0.5], ['caffeine', 0.6]];

// [day of the month, what worked, what got in the way, tomorrow]
const NOTES = [
  [0, 'Started with Fajr on time and the Quran right after', 'Stayed up too late on my phone', 'Phone charges outside the bedroom'],
  [1, 'Reading after Fajr is the easiest time', 'Work meeting ran over Asr', 'Pray Asr before the meeting starts'],
  [2, 'Walking after Maghrib with my brother', '', ''],
  [4, 'Made sadaqah automatic every Friday', 'Forgot water all afternoon', 'Keep a bottle on my desk'],
  [6, 'Dinner without phones, the kids talked so much', 'Skipped night prayer, too tired', 'Two rakʿah only, right before witr'],
  [8, '', 'Long work week, everything slipped after Isha', 'Do the small version on busy days'],
  [10, 'Two rakʿah before witr actually works', 'Complained about traffic twice', ''],
  [13, 'Called my aunt for the first time in months', 'Coffee crept back to three cups', 'One coffee, before noon'],
  [15, '', 'Missed walking all week', 'Ten minutes counts'],
  [17, 'Finished memorizing the first page of al-Mulk', 'Late night scrolling again', 'Phone in the kitchen at 10'],
  [19, 'Ten-minute walks after lunch', '', ''],
  [21, 'Neighbour needed help with groceries, glad I checked', 'Sleep is still the weakest', 'In bed by 11 tomorrow'],
  [23, 'Back on track with Quran every morning', 'Skipped Arabic three days', 'Arabic in the lunch break'],
  [25, 'Screen time is finally down', '', ''],
  [27, 'Prayed Jumuʿah early and stayed for dhikr', 'Impatient with the kids in the morning', 'Wake 15 minutes earlier'],
  [29, 'A full month, alhamdulillah', 'Sleep', 'Shaʿban: protect the night'],
];

export function buildMonthSample() {
  const rand = rng(1448);
  const start = fromISO(MONTH_START);
  const today = fromISO(MONTH_DATE);
  const day = (n) => addDays(start, n);
  const s = freshState(today);

  s.areas = [...defaultAreas(), makeArea('character', 'Character')];
  const areaId = (key) => s.areas.find((a) => a.key === key).id;
  const periods = [{ from: MONTH_START, to: null }];

  const odds = new Map();
  s.habits = HABITS.map(([key, title, p, how]) => {
    let h;
    if (typeof how === 'string') h = habitFrom(TEMPLATES.find((t) => t.id === how), s.areas, { from: MONTH_START });
    else {
      h = { id: uid(), tpl: null, kind: 'build', title, freq: { type: 'daily' }, levels: { ...every }, small: '', niyyah: '', status: 'active', startOn: null, periods, ...how };
    }
    h.areaId = areaId(key);
    odds.set(h.id, p);
    return h;
  });
  for (const [id, p] of CUTS) {
    const h = habitFrom(CUTBACKS.find((t) => t.id === id), s.areas, { from: MONTH_START });
    odds.set(h.id, p);
    s.habits.push(h);
  }
  s.focusId = s.habits[0].id;

  // A strong first week, a dip in the middle, then recovering.
  const mood = [1.05, 0.85, 0.75, 0.95, 1];
  for (let n = 0; n <= 31; n++) {
    const d = day(n);
    const habits = {};
    for (const h of s.habits) {
      const f = h.freq || { type: 'daily' };
      if (f.type === 'days' && !f.days.includes(d.getDay())) continue;
      let p = odds.get(h.id) * mood[Math.floor(n / 7)];
      if (f.type === 'weekly') p *= (f.times / 7) * 1.4;
      if (n === 31) p *= 0.5; // today is still in progress
      if (rand() < p) habits[h.id] = 'full';
    }
    s.log[toISO(d)] = { habits };
  }
  for (const [n, worked, blocked, tomorrow] of NOTES) s.log[toISO(day(n))].reflection = { worked, blocked, tomorrow };

  const readings = (name, unit, key, direction, values) => ({
    id: uid(), name, unit, direction, areaId: areaId(key), status: 'active',
    entries: values.map((value, i) => ({ id: uid(), date: toISO(day(Math.min(28, i * 7))), value })),
  });
  s.measures = [
    readings('Quran memorized', 'pages', 'ibadah', 'up', [4, 6, 7, 9, 11]),
    readings('Charity given', '$', 'money', 'up', [0, 20, 40, 65, 90]),
    readings('Weight', 'kg', 'health', 'down', [82.4, 82.0, 81.7, 81.9, 81.2]),
    readings('Screen time', 'min/day', 'health', 'down', [215, 190, 200, 165, 140]),
  ];

  const prep = PREP_TASKS.filter((t) => ['p-fiqh', 'p-duas', 'p-mend', 'p-zakat', 'p-work', 'p-meals', 'p-eid'].includes(t.id));
  const own = (text) => ({ id: uid(), areaId: null, text, suggested: false, done: false, doneAt: null, due: toISO(addDays(today, 28)) });
  s.tasks = [...prepTasksFor(s.areas, today, 0, prep), own('Book time off for the last ten nights'), own('Buy dates for iftar'), own('Clean out the spare room for guests')];
  const done = { 'fiqh of fasting': 6, 'dua list': 3, 'make peace': 12, 'Book time off': 20 };
  for (const t of s.tasks) {
    for (const [k, n] of Object.entries(done)) if (t.text.includes(k)) Object.assign(t, { done: true, doneAt: toISO(day(n)) });
  }
  s.fasts = { owed: 5, made: [toISO(day(4)), toISO(day(11)), toISO(day(25))] };

  s.intention = 'This Ramadan I want to come closer to the Quran, be gentler at home, and keep at least one habit all year.';
  s.duas = ['Ya Allah, let me reach Ramadan and accept it from me', 'Guidance and health for my parents', 'Barakah in my work and family',
    'Make the Quran the spring of my heart'].map((text) => ({ id: uid(), text }));
  s.mend = [{ id: uid(), name: 'My cousin', note: 'Since the argument at the wedding', done: true }, { id: uid(), name: 'An old colleague', note: '', done: false }];
  s.memories = [
    { id: uid(), date: toISO(day(6)), text: 'First family dinner with no phones. Everyone stayed at the table for an hour.' },
    { id: uid(), date: toISO(day(17)), text: 'Recited the first page of al-Mulk to my mother.' },
  ];
  s.plan = { suhoor: 'Wake 45 minutes before Fajr', sleep: 'Nap after Dhuhr', work: '9 to 3, remote in the last ten', iftar: 'Dates, water, a light meal',
    quran: '1 juz after Fajr and Asr', night: 'Taraweeh at the masjid' };
  s.seen = { home: 'done', [`month:${MONTH_START}`]: 'done' };
  s.setupDone = true;
  s.createdAt = MONTH_START;
  return s;
}
