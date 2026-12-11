// Anonymous usage counts, so we can see how many people visit, where they come from,
// and where setup gets hard. Never sends names, habits, notes, intentions or emails.
// Each device gets a random id (not linked to an account). Skipped when the browser
// asks not to be tracked, on local test copies, and on a device marked "don't count".

const EVENTS_URL = 'https://uqtdqcoqlfxpovypduao.supabase.co/rest/v1/events';
const KEY = 'sb_publishable_-4zCQzoOu0Bt1Czb-an8UQ_fB9MypJJ';
const ANON_KEY = 'ramadan-season:anon';
const ONCE_KEY = 'ramadan-season:once';
export const NO_COUNT_KEY = 'ramadan-season:no-count';

export const OWNER_KEY = 'ramadan-season:owner-checked';

// Open the app with ?count=off on any device to stop counting it (and ?count=on to undo).
{
  const c = new URLSearchParams(location.search).get('count');
  if (c === 'off') localStorage.setItem(NO_COUNT_KEY, '1');
  if (c === 'on') localStorage.removeItem(NO_COUNT_KEY);
}

const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
const optedOut = () => navigator.globalPrivacyControl === true || navigator.doNotTrack === '1'
  || localStorage.getItem(NO_COUNT_KEY) === '1' || (local && !localStorage.getItem('ramadan-season:track-test'));

function anonId() {
  let id = localStorage.getItem(ANON_KEY);
  if (!id) {
    id = (crypto.randomUUID?.() || `${Date.now()}-${Math.random()}`).replace(/[^a-z0-9]/gi, '').slice(0, 24);
    localStorage.setItem(ANON_KEY, id);
  }
  return id;
}

export const isNew = () => !localStorage.getItem(ANON_KEY);

function device() {
  const phone = /iphone|ipad|ipod|android|mobile/i.test(navigator.userAgent);
  const app = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  return `${phone ? 'phone' : 'computer'} · ${app ? 'app' : 'browser'}`;
}

// Where this visit came from: ?ref= or ?utm_source= first, then the referring site.
function source() {
  const q = new URLSearchParams(location.search);
  const tag = q.get('ref') || q.get('utm_source');
  if (tag) return tag.toLowerCase().slice(0, 60);
  let host = '';
  try { host = document.referrer ? new URL(document.referrer).hostname.replace(/^www\./, '') : ''; } catch { /* ignore */ }
  if (!host || host === location.hostname) return 'direct';
  if (/^(t\.co|x\.com|twitter\.com)$/.test(host)) return 'twitter';
  if (/whatsapp/.test(host)) return 'whatsapp';
  if (/facebook|fb\.|instagram|l\.instagram/.test(host)) return host.includes('insta') ? 'instagram' : 'facebook';
  if (/linkedin|lnkd/.test(host)) return 'linkedin';
  if (/google\./.test(host)) return 'google';
  if (/launchgood/.test(host)) return 'launchgood';
  return host.slice(0, 60);
}

export function track(name, detail = null) {
  if (optedOut()) return;
  try {
    fetch(EVENTS_URL, {
      method: 'POST',
      keepalive: true,
      headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({ anon: anonId(), name, detail: detail == null ? null : String(detail).slice(0, 60), source: name === 'visit' ? source() : null, device: device() }),
    }).catch(() => {});
  } catch { /* counting must never break the app */ }
}

// Only once per device per key (for example once a day).
export function trackOnce(key, name, detail) {
  const seen = JSON.parse(localStorage.getItem(ONCE_KEY) || '{}');
  if (seen[key]) return;
  if (optedOut()) return;
  seen[key] = 1;
  // Keep the list short: when a daily key is added, drop the other days' keys.
  const day = key.match(/\d{4}-\d\d-\d\d$/)?.[0];
  if (day) for (const k of Object.keys(seen)) if (/\d{4}-\d\d-\d\d$/.test(k) && !k.endsWith(day)) delete seen[k];
  localStorage.setItem(ONCE_KEY, JSON.stringify(seen));
  track(name, detail);
}
