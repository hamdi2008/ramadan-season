// Starter content. Everything here is only a suggestion: people can rename, change or delete all of it.
// levels: what a habit looks like in each stage of the season.
//   rajab / shaban: preparing · ramadan: the month itself · keep: Shawwal and the rest of the year.
//   An empty level means the habit takes a break in that stage.

export const DEFAULT_AREAS = [
  { key: 'deen', name: 'Deen' },
  { key: 'health', name: 'Health' },
  { key: 'family', name: 'Family' },
  { key: 'work', name: 'Work & study' },
  { key: 'money', name: 'Money' },
  { key: 'community', name: 'Community' },
];

const DAILY = { type: 'daily' };

export const TEMPLATES = [
  { id: 'quran', area: 'deen', title: 'Read Quran', freq: DAILY,
    levels: { rajab: '2 pages', shaban: '5 pages', ramadan: '1 juz (20 pages)', keep: '4 pages' },
    gentle: { rajab: '1 page', shaban: '2 pages', ramadan: '5 pages', keep: '2 pages' },
    small: '1 page' },
  { id: 'salah', area: 'deen', title: 'Pray on time', freq: DAILY,
    levels: { rajab: 'Fajr and one more on time', shaban: '4 of 5 on time', ramadan: 'All 5 on time', keep: 'All 5 on time' },
    small: 'Fajr on time' },
  { id: 'qiyam', area: 'deen', title: 'Night prayer', freq: DAILY,
    levels: { rajab: '2 rakʿah + witr', shaban: '4 rakʿah + witr', ramadan: 'Taraweeh + witr', keep: '2 rakʿah + witr' },
    gentle: { rajab: 'Witr', shaban: '2 rakʿah + witr', ramadan: 'Taraweeh, even part of it', keep: 'Witr' },
    small: 'Witr before sleep' },
  { id: 'adhkar', area: 'deen', title: 'Morning & evening adhkar', freq: DAILY,
    levels: { rajab: 'Morning adhkar', shaban: 'Morning + evening', ramadan: 'Morning + evening', keep: 'Morning + evening' },
    small: '3 minutes of dhikr' },
  { id: 'sunnahfast', area: 'deen', title: 'Fast Mondays & Thursdays', freq: { type: 'days', days: [1, 4] },
    levels: { rajab: 'Sunnah fast', shaban: 'Sunnah fast', ramadan: '', keep: 'Sunnah fast' },
    small: '' },
  { id: 'dua', area: 'deen', title: 'Make dua', freq: DAILY,
    levels: { rajab: '5 quiet minutes', shaban: '5 minutes from your dua list', ramadan: '10 minutes before iftar', keep: '5 minutes' },
    small: 'One sincere dua' },
  { id: 'sadaqah', area: 'deen', title: 'Give charity', freq: DAILY,
    levels: { rajab: 'Something small', shaban: 'Something small', ramadan: 'Something every day', keep: 'Something small' },
    small: 'A kind word or a smile' },

  { id: 'sleep', area: 'health', title: 'Sleep earlier', freq: DAILY,
    levels: { rajab: 'Lights out by 11:30', shaban: 'Lights out by 11:00', ramadan: 'Rest soon after taraweeh', keep: 'Lights out by 11:00' },
    small: '15 minutes earlier than last night' },
  { id: 'move', area: 'health', title: 'Move your body', freq: DAILY,
    levels: { rajab: '15 minute walk', shaban: '20 minute walk', ramadan: 'Light walk after iftar', keep: '20 minute walk' },
    small: '5 minutes of stretching' },
  { id: 'water', area: 'health', title: 'Drink water', freq: DAILY,
    levels: { rajab: '6 glasses', shaban: '8 glasses', ramadan: '8 glasses between iftar and suhoor', keep: '8 glasses' },
    small: '2 extra glasses' },

  { id: 'parents', area: 'family', title: 'Call or visit family', freq: { type: 'weekly', times: 3 },
    levels: { rajab: 'A short call', shaban: 'A short call', ramadan: 'Iftar or a call', keep: 'A short call' },
    small: 'A kind message' },
  { id: 'familytime', area: 'family', title: 'Time with family, phones away', freq: DAILY,
    levels: { rajab: '15 minutes', shaban: '20 minutes', ramadan: 'Iftar together', keep: '20 minutes' },
    small: '5 minutes of real attention' },

  { id: 'focus', area: 'work', title: 'Focused work or study', freq: { type: 'days', days: [1, 2, 3, 4, 5] },
    levels: { rajab: '1 hour, phone away', shaban: '1 hour, phone away', ramadan: '1 hour before Dhuhr', keep: '1 hour, phone away' },
    small: '25 minutes' },
  { id: 'learn', area: 'work', title: 'Learn about the deen', freq: { type: 'weekly', times: 3 },
    levels: { rajab: '10 minutes on the fiqh of fasting', shaban: '10 minutes of tafsir', ramadan: '15 minutes of tafsir', keep: '10 minutes' },
    small: 'One short lesson' },

  { id: 'save', area: 'money', title: 'Set aside money for giving', freq: { type: 'weekly', times: 1 },
    levels: { rajab: 'A small amount', shaban: 'A small amount', ramadan: 'Give what you saved', keep: 'A small amount' },
    small: 'Any amount' },

  { id: 'masjid', area: 'community', title: 'Pray at the masjid', freq: { type: 'weekly', times: 2 },
    levels: { rajab: 'One prayer', shaban: 'One prayer', ramadan: 'Isha and taraweeh', keep: 'One prayer' },
    small: 'Greet a neighbour' },
];

// Habits to drop. The level is the limit for that stage.
export const CUTBACKS = [
  { id: 'scroll', area: 'health', kind: 'drop', title: 'Social media', freq: DAILY,
    levels: { rajab: 'Under 60 minutes', shaban: 'Under 30 minutes', ramadan: 'Under 10 minutes', keep: 'Under 20 minutes' } },
  { id: 'phonebed', area: 'health', kind: 'drop', title: 'Phone in bed', freq: DAILY,
    levels: { rajab: 'Phone away by midnight', shaban: 'Phone away by 11:00', ramadan: 'Phone away after taraweeh', keep: 'Phone away by 11:00' } },
  { id: 'caffeine', area: 'health', kind: 'drop', title: 'Caffeine', freq: DAILY,
    levels: { rajab: '3 cups at most', shaban: '2 cups at most', ramadan: '1 cup, after iftar', keep: '1 to 2 cups' } },
  { id: 'tongue', area: 'deen', kind: 'drop', title: 'Backbiting and complaining', freq: DAILY,
    levels: { rajab: 'Notice it and stop', shaban: 'Notice it and stop', ramadan: 'None today', keep: 'None today' } },
  { id: 'snacks', area: 'health', kind: 'drop', title: 'Junk food and sugar', freq: DAILY,
    levels: { rajab: 'Once a day at most', shaban: 'A few times a week', ramadan: 'Not at iftar', keep: 'A few times a week' } },
];

export const STARTING = [
  { id: 'new', title: 'I’m new, or coming back', sub: 'Start gently with the basics.',
    picks: ['salah', 'quran', 'dua'], gentle: true },
  { id: 'steady', title: 'I want to stay consistent', sub: 'I do well in Ramadan, then lose it by Eid.',
    picks: ['quran', 'adhkar', 'qiyam'] },
  { id: 'more', title: 'I’m ready for more', sub: 'I want this Ramadan to be my best one.',
    picks: ['quran', 'qiyam', 'sadaqah'] },
];

// One-off preparation tasks. `when`: 'rajab' is due by the end of Rajab, 'shaban' by the day before Ramadan.
export const PREP_TASKS = [
  { id: 'p-fiqh', when: 'rajab', area: 'deen', text: 'Learn the basics of the fiqh of fasting' },
  { id: 'p-tafsir', when: 'rajab', area: 'deen', text: 'Choose a tafsir or Quran class to follow in Ramadan' },
  { id: 'p-duas', when: 'rajab', area: 'deen', text: 'Start your dua list' },
  { id: 'p-mend', when: 'rajab', area: 'family', text: 'Write down who you need to make peace with' },
  { id: 'p-goals', when: 'rajab', area: 'family', text: 'Tell your family your Ramadan goals' },
  { id: 'p-zakat', when: 'shaban', area: 'money', text: 'Work out your zakat and plan your giving' },
  { id: 'p-work', when: 'shaban', area: 'work', text: 'Plan your work in Ramadan: hours, time off, the last ten nights' },
  { id: 'p-meals', when: 'shaban', area: 'family', text: 'Plan suhoor and iftar meals and stock the kitchen' },
  { id: 'p-sleep', when: 'shaban', area: 'health', text: 'Write your Ramadan day: sleep, suhoor, iftar, prayer' },
  { id: 'p-eid', when: 'shaban', area: 'family', text: 'Finish Eid shopping before Ramadan so the last ten are free' },
];

export const MEASURE_SUGGESTIONS = [
  { name: 'Quran memorized', unit: 'pages', area: 'deen', direction: 'up' },
  { name: 'Quran completions', unit: 'khatms', area: 'deen', direction: 'up' },
  { name: 'Charity given', unit: '$', area: 'money', direction: 'up' },
  { name: 'Weight', unit: 'kg', area: 'health', direction: 'down' },
  { name: 'Average sleep', unit: 'hours', area: 'health', direction: 'up' },
  { name: 'Screen time', unit: 'min/day', area: 'health', direction: 'down' },
];

export const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
