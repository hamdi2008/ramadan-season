// The owner's admin page: anonymous counts and feedback. The database only gives this
// data to accounts listed as admins, so the page itself can be public.
import * as cloud from './cloud.js?v=202612120947';
import { NO_COUNT_KEY, OWNER_KEY } from './track.js?v=202612120947';

const el = document.getElementById('admin');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const dayOf = (at) => new Date(at).toLocaleDateString('en-CA');
const pct = (n, d) => (d ? Math.round((n / d) * 100) : 0);
const RANGES = [['today', 'Today'], ['7', '7 days'], ['30', '30 days'], ['all', 'All time']];

let range = localStorage.getItem('ramadan-season:admin-range') || '7';
let signin = { email: '', sent: false, error: null, busy: false };
let data = null;
let clearArmed = false;

function since() {
  const d = new Date();
  if (range === 'all') return '2026-12-01T00:00:00Z';
  d.setHours(0, 0, 0, 0);
  if (range !== 'today') d.setDate(d.getDate() - Number(range) + 1);
  return d.toISOString();
}

async function start() {
  try {
    const email = await cloud.sessionEmail();
    if (!email) return showSignIn();
    if (!(await cloud.isAdmin())) {
      el.innerHTML = `<h1>Admin</h1><p class="muted">This page is only for the app’s owner. You’re signed in as ${esc(email)}.</p><p><a href="./">Back to Ramadan Season</a></p>`;
      return;
    }
    // The owner's devices aren't counted (the switch at the bottom can undo this).
    if (localStorage.getItem(OWNER_KEY) !== 'yes') { localStorage.setItem(OWNER_KEY, 'yes'); localStorage.setItem(NO_COUNT_KEY, '1'); }
    el.innerHTML = '<p class="muted">Loading…</p>';
    data = await cloud.adminData(since());
    show();
  } catch (e) {
    el.innerHTML = `<h1>Admin</h1><p class="err">${esc(cloud.cloudError(e))}</p><button class="btn" id="retry">Try again</button>`;
    document.getElementById('retry').onclick = start;
  }
}

function showSignIn() {
  el.innerHTML = `<h1>Admin</h1><p class="muted">Sign in with the owner’s email.</p>
    ${signin.sent
      ? `<p class="fine muted">Code sent to ${esc(signin.email)}.</p><form id="f"><input class="input" name="v" inputmode="numeric" autocomplete="one-time-code" placeholder="6-digit code" maxlength="10"><button class="btn primary" ${signin.busy ? 'disabled' : ''}>Sign in</button></form>`
      : `<form id="f"><input class="input" name="v" type="email" autocomplete="email" placeholder="Email" value="${esc(signin.email)}"><button class="btn primary" ${signin.busy ? 'disabled' : ''}>Send code</button></form>`}
    ${signin.error ? `<p class="err fine">${esc(signin.error)}</p>` : ''}`;
  document.getElementById('f').onsubmit = async (ev) => {
    ev.preventDefault();
    const v = ev.target.v.value.trim();
    if (!v) return;
    Object.assign(signin, { busy: true, error: null });
    try {
      if (!signin.sent) { signin.email = v; await cloud.sendCode(v); signin.sent = true; }
      else { await cloud.verifyCode(signin.email, v.replace(/\s/g, '')); signin.busy = false; return start(); }
    } catch (e) { signin.error = cloud.cloudError(e); }
    signin.busy = false;
    showSignIn();
  };
}

function bar(label, n, of, note = '') {
  return `<div class="row"><span>${label}${note ? ` <small>${note}</small>` : ''}</span><b>${n}${of != null ? ` <small>${pct(n, of)}%</small>` : ''}</b>
    <div class="track"><i style="width:${of ? Math.min(100, pct(n, of)) : 0}%"></i></div></div>`;
}

function show() {
  const ev = data.events;
  const who = (name, test = () => true) => new Set(ev.filter((e) => e.name === name && test(e)).map((e) => e.anon));
  const visitors = who('visit');
  const fresh = who('visit', (e) => e.detail === 'new');
  const started = who('setup_start');
  const finished = who('setup_done');
  const ticked = who('tick');
  const today = dayOf(new Date());
  const activeToday = new Set(ev.filter((e) => (e.name === 'tick' || e.name === 'day') && dayOf(e.at) === today).map((e) => e.anon));

  // Where each device first came from.
  const firstSource = new Map();
  for (const e of ev) if (e.name === 'visit' && !firstSource.has(e.anon)) firstSource.set(e.anon, e.source || 'direct');
  const sources = new Map();
  for (const [anon, src] of firstSource) {
    const s = sources.get(src) || { v: 0, f: 0 };
    s.v++; if (finished.has(anon)) s.f++;
    sources.set(src, s);
  }
  const srcRows = [...sources].sort((a, b) => b[1].v - a[1].v);

  // Visitors per day.
  const perDay = new Map();
  for (const e of ev) if (e.name === 'visit') {
    const d = dayOf(e.at);
    if (!perDay.has(d)) perDay.set(d, new Set());
    perDay.get(d).add(e.anon);
  }
  const days = [];
  const first = new Date(ev.find((e) => e.name === 'visit')?.at || Date.now());
  const startDay = range === 'all' ? first : new Date(since());
  for (const d = new Date(startDay); dayOf(d) <= today; d.setDate(d.getDate() + 1)) days.push(dayOf(d));
  const counts = days.map((d) => perDay.get(d)?.size || 0);
  const max = Math.max(1, ...counts);

  // Setup steps: how far each device got.
  const steps = ['areas', 'focus 1', 'extras', 'intention'];
  const reached = Object.fromEntries(steps.map((s) => [s, who('setup_step', (e) => e.detail === s)]));
  const stuck = new Map();
  for (const a of started) {
    if (finished.has(a)) continue;
    const last = [...steps].reverse().find((s) => reached[s].has(a)) || 'welcome';
    stuck.set(last, (stuck.get(last) || 0) + 1);
  }
  const stepLabel = { welcome: 'First screen', areas: 'Choosing life areas', 'focus 1': 'Choosing habits', extras: 'Extras', intention: 'Intention' };

  // Coming back, among devices that finished setup or used the app on a later day.
  const dayEvents = ev.filter((e) => e.name === 'day');
  const users = new Set([...finished, ...dayEvents.map((e) => e.anon)]);
  const daysUsed = new Map();
  for (const e of dayEvents) daysUsed.set(e.anon, (daysUsed.get(e.anon) || 0) + 1);
  const later = new Set(dayEvents.filter((e) => Number(e.detail) >= 1).map((e) => e.anon));
  const three = [...daysUsed].filter(([, n]) => n >= 3).length;
  const week = new Set(dayEvents.filter((e) => Number(e.detail) >= 7).map((e) => e.anon));

  // Devices (latest seen for each).
  const dev = new Map();
  for (const e of ev) if (e.device) dev.set(e.anon, e.device);
  const devices = new Map();
  for (const d of dev.values()) devices.set(d, (devices.get(d) || 0) + 1);

  const samples = who('sample');
  const home = who('home_added');
  const signins = who('signin');
  const signupsIn = data.signups.filter((r) => range === 'all' || r.day >= dayOf(since())).reduce((n, r) => n + Number(r.n), 0);
  const signupsAll = data.signups.reduce((n, r) => n + Number(r.n), 0);
  const fbIn = data.feedback.filter((f) => f.created_at >= since());
  const noCount = localStorage.getItem(NO_COUNT_KEY) === '1';

  el.innerHTML = `
    <div class="top"><div><h1>Ramadan Season</h1><span class="muted fine">Anonymous counts · updated ${new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</span></div>
      <div class="seg">${RANGES.map(([k, l]) => `<button data-range="${k}" aria-pressed="${k === range}">${l}</button>`).join('')}</div></div>

    <div class="grid">
      <div class="metric"><b>${visitors.size}</b><span>Visitors</span></div>
      <div class="metric"><b>${fresh.size}</b><span>New visitors</span></div>
      <div class="metric"><b>${finished.size}</b><span>Set up a season</span></div>
      <div class="metric"><b>${activeToday.size}</b><span>Active today</span></div>
      <div class="metric"><b>${signupsIn}</b><span>New accounts · ${signupsAll} total</span></div>
      <div class="metric"><b>${fbIn.length}</b><span>Feedback</span></div>
    </div>

    <div class="box"><h2>Visitors each day</h2>
      <div class="bars">${counts.map((n, i) => `<div style="height:${(n / max) * 100}%" title="${days[i]}: ${n}"></div>`).join('')}</div>
      <div class="bars-x"><span>${days[0] || ''}</span><span>${days.length > 1 ? days[days.length - 1] : ''}</span></div></div>

    <div class="cols">
      <div class="box"><h2>Where they come from</h2>
        ${srcRows.length ? srcRows.map(([s, v]) => bar(esc(s), v.v, visitors.size, `${v.f} set up`)).join('') : '<p class="muted fine">No visits yet.</p>'}
        <p class="muted fine">Tip: share links ending in <code>?ref=x</code>, <code>?ref=whatsapp</code> or <code>?ref=launchgood</code> to tell them apart.</p></div>

      <div class="box"><h2>Setup</h2>
        ${bar('Visited', visitors.size, visitors.size)}
        ${bar('Opened a sample', samples.size, visitors.size)}
        ${bar('Started setup', started.size, visitors.size)}
        ${steps.map((s) => bar(stepLabel[s], [...reached[s]].filter((a) => started.has(a)).length, started.size)).join('')}
        ${bar('Finished setup', finished.size, started.size)}
        ${stuck.size ? `<p class="fine" style="margin-top:12px"><b>Stopped without finishing:</b> ${[...stuck].map(([s, n]) => `${esc(stepLabel[s] || s)} ${n}`).join(' · ')}</p>` : ''}</div>

      <div class="box"><h2>Coming back</h2>
        ${bar('Using the app', users.size, users.size)}
        ${bar('Ticked a habit', [...ticked].filter((a) => users.has(a)).length, users.size)}
        ${bar('Came back another day', later.size, users.size)}
        ${bar('Used it on 3+ days', three, users.size)}
        ${bar('Still using after a week', week.size, users.size)}
        <p class="muted fine">Counts each device once. Someone on a phone and a computer counts as two.</p></div>

      <div class="box"><h2>Devices and actions</h2>
        ${[...devices].sort((a, b) => b[1] - a[1]).map(([d, n]) => bar(esc(d), n, dev.size)).join('')}
        ${bar('Added to home screen', home.size, visitors.size)}
        ${bar('Signed in', signins.size, visitors.size)}</div>
    </div>

    <div class="box"><h2>Feedback</h2>
      ${fbIn.length ? fbIn.map((f) => `<div class="fb"><span class="tag ${f.kind === 'problem' ? 'problem' : ''}">${esc(f.kind)}</span>
        <span class="muted fine">${new Date(f.created_at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })} · ${esc(f.page)}</span>
        <p>${esc(f.message)}</p>
        <span class="muted fine">${f.contact ? `Reply to: ${esc(f.contact)} · ` : ''}${esc(String(f.device || '').split(' · ').slice(0, 3).join(' · '))}</span></div>`).join('')
      : '<p class="muted fine">No feedback in this period.</p>'}</div>

    <p class="fine muted">This device is ${noCount ? '<b>not counted</b>' : 'counted'} in the numbers. <button class="linkbtn" id="nocount">${noCount ? 'Count it again' : 'Don’t count my visits on this device'}</button>
      · <button class="linkbtn" id="refresh">Refresh</button>
      · ${clearArmed
        ? `<b>Delete every count and start from zero?</b> <button class="linkbtn err" id="clearYes">Yes, clear all counts</button> <button class="linkbtn" id="clearNo">Cancel</button>`
        : '<button class="linkbtn" id="clear">Clear all counts</button>'} · <button class="linkbtn" id="out">Sign out</button> <span class="fine">(also signs out the app on this device)</span> · <a href="./" class="muted">Open the app</a></p>`;

  el.querySelectorAll('[data-range]').forEach((b) => { b.onclick = () => { range = b.dataset.range; localStorage.setItem('ramadan-season:admin-range', range); start(); }; });
  document.getElementById('nocount').onclick = () => { if (noCount) localStorage.removeItem(NO_COUNT_KEY); else localStorage.setItem(NO_COUNT_KEY, '1'); show(); };
  document.getElementById('refresh').onclick = start;
  const on = (id, fn) => { const b = document.getElementById(id); if (b) b.onclick = fn; };
  on('clear', () => { clearArmed = true; show(); });
  on('clearNo', () => { clearArmed = false; show(); });
  on('clearYes', async () => {
    clearArmed = false;
    try { await cloud.clearEvents(); } catch (e) { alert(cloud.cloudError(e)); }
    start();
  });
  document.getElementById('out').onclick = async () => { await cloud.signOut(); signin = { email: '', sent: false, error: null, busy: false }; start(); };
}

start();
