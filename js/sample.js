// A made-up sample journey ("Amina") so judges and new visitors can see a full season in a minute.
// Two seasons of data: last year (1447), where most habits faded after Eid, and this year (1448),
// viewed on 26 Ramadan. Nothing here belongs to a real person.
import { TEMPLATES, CUTBACKS } from './data.js?v=202612120952';
import { freshState, defaultAreas, habitFrom, prepTasksFor, dueOn, uid } from './model.js?v=202612120952';
import { toISO, fromISO, addDays, stageOf, hijri } from './hijri.js?v=202612120952';

export const SAMPLE_DATE = '2027-03-05'; // 26 Ramadan 1448

function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const WORKED = [
  'Reading right after Fajr, before touching my phone',
  'Sleeping before 11 made Fajr easy',
  'Phone charging in the kitchen, not the bedroom',
  'Taraweeh at the masjid with my sister',
  'Two short reading sessions instead of one long one',
  'Preparing suhoor the night before',
  'Reading on the bus to work',
];
const BLOCKED = [
  'Stayed up too late',
  'Long day at work, no energy',
  'Lost an hour to my phone after iftar',
  'Skipped suhoor and crashed in the afternoon',
  'Guests at iftar, no quiet time',
  'Busy weekend, no routine',
];
const TOMORROW = [
  'Read Quran right after Fajr, before touching my phone',
  'Lights out by 11',
  'Leave my phone outside the bedroom',
  'Read 5 pages before work',
  'Make dua before iftar instead of scrolling',
];

// How likely Amina was to keep her habits in each stage, last year and this year.
function chance(date, sy) {
  const stage = stageOf(date, 0);
  const m = hijri(date, 0).m;
  if (sy === 1447) {
    if (m === 9) return 0.85;
    if (m === 10) return 0.4;
    if (m === 7 || m === 6) return 0.35;
    if (m === 8) return 0.45;
    return 0.12; // the long fade after Eid
  }
  if (m < 6 || m > 10) return 0.12; // still fading, before this year's Rajab
  return { rajab: 0.72, shaban: 0.82, ramadan: 0.9, keep: 0.6 }[stage];
}

export function buildSample() {
  const rand = rng(1447);
  const today = fromISO(SAMPLE_DATE);
  const s = freshState(today);
  s.areas = defaultAreas();
  const tpl = (id) => [...TEMPLATES, ...CUTBACKS].find((t) => t.id === id);
  const lastRajab = '2025-12-21';
  const thisRajab = '2026-12-10';

  const quran = habitFrom(tpl('quran'), s.areas, { from: lastRajab });
  const qiyam = habitFrom(tpl('qiyam'), s.areas, { from: lastRajab });
  qiyam.periods = [{ from: lastRajab, to: '2026-05-10' }, { from: thisRajab, to: null }];
  const adhkar = habitFrom(tpl('adhkar'), s.areas, { from: lastRajab });
  const fast = habitFrom(tpl('sunnahfast'), s.areas, { from: thisRajab });
  const family = habitFrom(tpl('parents'), s.areas, { from: lastRajab });
  const scroll = habitFrom(tpl('scroll'), s.areas, { from: thisRajab });
  const caffeine = habitFrom(tpl('caffeine'), s.areas, { status: 'stopped' });
  caffeine.periods = [{ from: lastRajab, to: '2026-03-25' }];
  const tajweed = habitFrom({ title: 'Learn tajweed', area: 'ibadah', freq: { type: 'weekly', times: 2 },
    levels: { rajab: '', shaban: '', ramadan: '', keep: 'One lesson' }, small: '10 minutes of practice' },
  s.areas, { status: 'ready' });
  tajweed.startOn = '2027-03-15';
  quran.niyyah = 'To be among the people of the Quran';
  s.habits = [quran, qiyam, adhkar, fast, family, scroll, caffeine, tajweed];
  s.focusId = quran.id;

  // Check-ins and reflections, day by day.
  for (let d = fromISO(lastRajab); d <= today; d = addDays(d, 1)) {
    const iso = toISO(d);
    const sy = iso < '2026-06-16' ? 1447 : 1448;
    const p = chance(d, sy);
    const marks = {};
    for (const h of s.habits) {
      if (!dueOn(h, d, 0)) continue;
      const weekly = h.freq.type === 'weekly' ? (h.freq.times / 7) * 1.1 : 1;
      if (iso === SAMPLE_DATE && rand() < 0.5) continue; // today isn't finished yet
      const r = rand();
      if (r < p * weekly) marks[h.id] = 'full';
      else if (h.freq.type !== 'weekly' && r < p * weekly + 0.15) marks[h.id] = 'not';
    }
    const entry = { habits: marks };
    const reflectRate = sy === 1448 ? 0.45 : hijri(d, 0).m === 9 ? 0.3 : 0.08;
    if (iso !== SAMPLE_DATE && rand() < reflectRate) {
      entry.reflection = {
        worked: WORKED[Math.floor(rand() * WORKED.length)],
        blocked: rand() < 0.7 ? BLOCKED[Math.floor(rand() * BLOCKED.length)] : '',
        tomorrow: TOMORROW[Math.floor(rand() * TOMORROW.length)],
      };
    }
    s.log[iso] = entry;
  }

  // Last year's lessons, written in Shawwal.
  s.log['2026-03-28'] = { ...s.log['2026-03-28'], reflection: {
    worked: 'Reading a juz a day felt possible in Ramadan with a set time after Fajr',
    blocked: 'After Eid I tried to keep a juz a day, failed, then stopped completely',
    tomorrow: 'Next year, choose a small amount I can actually keep after Ramadan',
  } };
  s.log['2026-04-10'] = { ...s.log['2026-04-10'], reflection: {
    worked: 'Calling my parents on the drive home',
    blocked: 'No plan for after Ramadan, so everything faded',
    tomorrow: 'Start preparing in Rajab, not the week before',
  } };
  s.log['2027-03-04'] = { ...s.log['2027-03-04'], reflection: {
    worked: 'Sleeping after taraweeh and waking for tahajjud',
    blocked: 'Work deadline this week',
    tomorrow: 'Make my whole dua list tonight, it may be Laylat al-Qadr',
  } };

  // Measurements.
  const m = (name, unit, area, direction, points) => ({
    id: uid(), name, unit, direction, status: 'active',
    areaId: s.areas.find((a) => a.key === area).id,
    entries: points.map(([date, value]) => ({ id: uid(), date, value })),
  });
  s.measures = [
    m('Quran memorized', 'pages', 'ibadah', 'up', [['2025-12-21', 12], ['2026-01-20', 13], ['2026-02-18', 14], ['2026-03-19', 20],
      ['2026-05-01', 20], ['2026-08-01', 21], ['2026-12-10', 21], ['2027-01-08', 24], ['2027-02-07', 28], ['2027-02-20', 31], ['2027-03-04', 34]]),
    m('Charity given', '$', 'money', 'up', [['2025-12-21', 0], ['2026-02-18', 60], ['2026-03-19', 410], ['2026-06-01', 450],
      ['2026-12-10', 450], ['2027-01-08', 520], ['2027-02-07', 640], ['2027-02-20', 900], ['2027-03-04', 1250]]),
    m('Weight', 'kg', 'health', 'down', [['2025-12-21', 78], ['2026-02-18', 77.4], ['2026-03-19', 75.9], ['2026-06-01', 77.8],
      ['2026-12-10', 78.2], ['2027-01-08', 77.1], ['2027-02-07', 76.3], ['2027-03-04', 74.6]]),
  ];

  s.memories = [
    { id: uid(), date: '2026-03-06', text: 'Finished my first khatm in years.' },
    { id: uid(), date: '2026-03-16', text: 'Prayed the 27th night at the masjid with the whole family.' },
    { id: uid(), date: '2027-01-02', text: 'Called my aunt after two years apart. We both cried.' },
    { id: uid(), date: '2027-02-20', text: 'Helped serve iftar to 40 people at the masjid.' },
  ];

  s.tasks = prepTasksFor(s.areas, today, 0).map((t, i) => ({ ...t, done: i !== 4, doneAt: i !== 4 ? toISO(addDays(fromISO(thisRajab), i * 5 + 2)) : null }));
  s.fasts = { owed: 6, made: ['2026-12-14', '2026-12-24', '2027-01-04', '2027-01-14', '2027-01-25', '2027-02-01'] };
  s.intention = 'Last year everything was gone by Eid. This year I want to keep at least a little of it, every day.';
  s.mend = [{ id: uid(), name: 'My aunt', done: true }, { id: uid(), name: 'An old friend from work', done: false }];
  s.duas = [{ id: uid(), text: 'Ya Allah, make me steadfast after Ramadan' },
    { id: uid(), text: 'Ya Allah, heal my father' }, { id: uid(), text: 'Ya Allah, guide my children' }];
  s.plan = { suhoor: 'Wake at 4:45, eat, pray Fajr', sleep: 'Nap after Dhuhr, sleep after taraweeh', work: 'Start at 8, leave at 4. Off for the last ten',
    iftar: 'Simple meals, cooked on the weekend', quran: 'After Fajr and after Asr', night: 'Taraweeh at the masjid' };
  s.season = { title: 'Ramadan 1448', note: 'Start small, keep what I build.' };
  s.setupDone = true;
  s.createdAt = lastRajab;
  return s;
}
