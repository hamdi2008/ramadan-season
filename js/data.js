// Starter content. Every level is editable by the person; these are only suggestions.
// levels: what the habit looks like in each stage of the season.
//   rajab / shaban: preparing · ramadan: the month itself · keep: Shawwal and the rest of the year.

export const AREAS = [
  { key: 'deen', label: 'Deen' },
  { key: 'health', label: 'Health' },
  { key: 'family', label: 'Family' },
  { key: 'work', label: 'Work & study' },
  { key: 'money', label: 'Money' },
  { key: 'community', label: 'Community' },
];

export const TEMPLATES = [
  { id: 'quran', area: 'deen', title: 'Read Quran',
    levels: { rajab: '2 pages', shaban: '5 pages', ramadan: '1 juz (20 pages)', keep: '4 pages' },
    gentle: { rajab: '1 page', shaban: '2 pages', ramadan: '5 pages', keep: '2 pages' },
    small: '1 page' },
  { id: 'salah', area: 'deen', title: 'Pray on time',
    levels: { rajab: 'Fajr and one more on time', shaban: '4 of 5 on time', ramadan: 'All 5 on time', keep: 'All 5 on time' },
    small: 'Fajr on time' },
  { id: 'qiyam', area: 'deen', title: 'Night prayer',
    levels: { rajab: '2 rakʿah + witr', shaban: '4 rakʿah + witr', ramadan: 'Taraweeh + witr', keep: '2 rakʿah + witr' },
    gentle: { rajab: 'Witr', shaban: '2 rakʿah + witr', ramadan: 'Taraweeh, even part of it', keep: 'Witr' },
    small: 'Witr before sleep' },
  { id: 'adhkar', area: 'deen', title: 'Morning & evening adhkar',
    levels: { rajab: 'Morning adhkar', shaban: 'Morning + evening', ramadan: 'Morning + evening', keep: 'Morning + evening' },
    small: '3 minutes of dhikr' },
  { id: 'dua', area: 'deen', title: 'Make dua',
    levels: { rajab: '5 quiet minutes', shaban: '5 minutes from your dua list', ramadan: '10 minutes before iftar', keep: '5 minutes' },
    small: 'One sincere dua' },
  { id: 'sadaqah', area: 'deen', title: 'Give charity',
    levels: { rajab: 'Something small, often', shaban: 'Something small, often', ramadan: 'Something every day', keep: 'Something small, often' },
    small: 'A kind word or a smile' },

  { id: 'sleep', area: 'health', title: 'Sleep earlier',
    levels: { rajab: 'Lights out by 11:30', shaban: 'Lights out by 11:00', ramadan: 'Rest soon after taraweeh', keep: 'Lights out by 11:00' },
    small: '15 minutes earlier than last night' },
  { id: 'move', area: 'health', title: 'Move your body',
    levels: { rajab: '15 minute walk', shaban: '20 minute walk', ramadan: 'Light walk after iftar', keep: '20 minute walk' },
    small: '5 minutes of stretching' },
  { id: 'water', area: 'health', title: 'Drink water',
    levels: { rajab: '6 glasses', shaban: '8 glasses', ramadan: '8 glasses between iftar and suhoor', keep: '8 glasses' },
    small: '2 extra glasses' },

  { id: 'parents', area: 'family', title: 'Call or visit family',
    levels: { rajab: 'A short call', shaban: 'A short call', ramadan: 'Iftar or a call', keep: 'A short call' },
    small: 'A kind message' },
  { id: 'familytime', area: 'family', title: 'Time with family, phones away',
    levels: { rajab: '15 minutes', shaban: '20 minutes', ramadan: 'Iftar together', keep: '20 minutes' },
    small: '5 minutes of real attention' },

  { id: 'focus', area: 'work', title: 'Focused work or study',
    levels: { rajab: '1 hour, phone away', shaban: '1 hour, phone away', ramadan: '1 hour before Dhuhr', keep: '1 hour, phone away' },
    small: '25 minutes' },
  { id: 'learn', area: 'work', title: 'Learn about the deen',
    levels: { rajab: '10 minutes on the fiqh of fasting', shaban: '10 minutes of tafsir', ramadan: '15 minutes of tafsir', keep: '10 minutes' },
    small: 'One short lesson' },

  { id: 'save', area: 'money', title: 'Set aside money for giving',
    levels: { rajab: 'A small amount daily', shaban: 'A small amount daily', ramadan: 'Give what you saved', keep: 'A small amount daily' },
    small: 'Any amount' },

  { id: 'masjid', area: 'community', title: 'Pray at the masjid',
    levels: { rajab: 'One prayer when you can', shaban: 'One prayer when you can', ramadan: 'Isha and taraweeh', keep: 'One prayer when you can' },
    small: 'Greet a neighbour' },
];

// Habits to drop. The level is the limit for that stage.
export const CUTBACKS = [
  { id: 'scroll', area: 'cut', kind: 'drop', title: 'Social media',
    levels: { rajab: 'Under 60 minutes', shaban: 'Under 30 minutes', ramadan: 'Under 10 minutes', keep: 'Under 20 minutes' } },
  { id: 'phonebed', area: 'cut', kind: 'drop', title: 'Phone in bed',
    levels: { rajab: 'Phone away by midnight', shaban: 'Phone away by 11:00', ramadan: 'Phone away after taraweeh', keep: 'Phone away by 11:00' } },
  { id: 'caffeine', area: 'cut', kind: 'drop', title: 'Caffeine',
    levels: { rajab: '3 cups at most', shaban: '2 cups at most', ramadan: '1 cup, after iftar', keep: '1 to 2 cups' } },
  { id: 'tongue', area: 'cut', kind: 'drop', title: 'Backbiting and complaining',
    levels: { rajab: 'Notice it and stop', shaban: 'Notice it and stop', ramadan: 'None today', keep: 'None today' } },
  { id: 'snacks', area: 'cut', kind: 'drop', title: 'Junk food and sugar',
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

// One-off preparation tasks. `when` says which month they belong to.
export const PREP_TASKS = [
  { id: 'p-fiqh', when: 'rajab', area: 'Deen', text: 'Learn the basics of the fiqh of fasting' },
  { id: 'p-tafsir', when: 'rajab', area: 'Deen', text: 'Choose a tafsir or Quran class to follow in Ramadan' },
  { id: 'p-duas', when: 'rajab', area: 'Heart', text: 'Start your dua list' },
  { id: 'p-mend', when: 'rajab', area: 'Heart', text: 'Write down who you need to make peace with' },
  { id: 'p-goals', when: 'rajab', area: 'Family', text: 'Tell your family your Ramadan goals' },
  { id: 'p-zakat', when: 'shaban', area: 'Money', text: 'Work out your zakat and plan your giving' },
  { id: 'p-work', when: 'shaban', area: 'Work', text: 'Plan your work in Ramadan: hours, time off, the last ten nights' },
  { id: 'p-meals', when: 'shaban', area: 'Daily life', text: 'Plan suhoor and iftar meals and stock the kitchen' },
  { id: 'p-sleep', when: 'shaban', area: 'Daily life', text: 'Write your Ramadan day: sleep, suhoor, iftar, prayer' },
  { id: 'p-eid', when: 'shaban', area: 'Daily life', text: 'Finish Eid shopping before Ramadan so the last ten are free' },
];
