// Optional sign-in, so a season can be kept for next year or moved to a new phone.
// The app works without it: everything is saved on the device first, and copied here when signed in.
// The publishable key is meant to be public. Row level security means each person can only
// read and change their own season (see design/USER-JOURNEY.md).

const SUPABASE_URL = 'https://uqtdqcoqlfxpovypduao.supabase.co';
const SUPABASE_KEY = 'sb_publishable_-4zCQzoOu0Bt1Czb-an8UQ_fB9MypJJ';

let client = null;

// Charity causes (LaunchGood) and verses and hadith (Quran Foundation), through our own server
// function, which holds those services' keys (supabase/functions/season-api). No sign-in needed.
export async function seasonApi(params) {
  const r = await fetch(`${SUPABASE_URL}/functions/v1/season-api?${new URLSearchParams(params)}`, { headers: { apikey: SUPABASE_KEY } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Not available right now');
  return j;
}

// Loaded only when someone signs in or is signed in, so the app stays light and works offline.
async function sb() {
  if (!client) {
    const { createClient } = await import('https://esm.sh/@supabase/supabase-js@2');
    client = createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'ramadan-season:auth' },
    });
  }
  return client;
}

// Emails a one-time code. A code (not a link) works inside an app added to the home screen.
export async function sendCode(email) {
  const c = await sb();
  const { error } = await c.auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
  if (error) throw error;
}

export async function verifyCode(email, token) {
  const c = await sb();
  const { data, error } = await c.auth.verifyOtp({ email, token, type: 'email' });
  if (error) throw error;
  return data.user;
}

async function userId() {
  const c = await sb();
  const { data } = await c.auth.getSession();
  return data.session?.user?.id || null;
}

// The saved season, or null if there isn't one yet.
export async function pull() {
  const id = await userId();
  if (!id) throw new Error('signed-out');
  const { data, error } = await (await sb()).from('seasons').select('data, updated_at').eq('user_id', id).maybeSingle();
  if (error) throw error;
  return data;
}

export async function push(state) {
  const id = await userId();
  if (!id) throw new Error('signed-out');
  const { error } = await (await sb()).from('seasons').upsert({ user_id: id, data: state, updated_at: new Date().toISOString() });
  if (error) throw error;
}

export async function removeSaved() {
  const id = await userId();
  if (!id) return;
  const { error } = await (await sb()).from('seasons').delete().eq('user_id', id);
  if (error) throw error;
}

// Feedback goes to a table only the app's owner can read. None of the person's season is sent.
export async function sendFeedback(row) {
  const { error } = await (await sb()).from('feedback').insert(row);
  if (error) throw error;
}

export async function signOut() {
  try { await (await sb()).auth.signOut(); } catch { /* offline: the local session is cleared below */ }
  localStorage.removeItem('ramadan-season:auth');
}

// For the owner's admin page. The database only answers these for admins.
export async function sessionEmail() {
  const { data } = await (await sb()).auth.getSession();
  return data.session?.user?.email || null;
}

export async function isAdmin() {
  const { data, error } = await (await sb()).rpc('is_admin');
  if (error) throw error;
  return data === true;
}

export async function adminData(sinceIso) {
  const c = await sb();
  const events = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await c.from('events').select('at, anon, name, detail, source, device')
      .gte('at', sinceIso).order('id').range(from, from + 999);
    if (error) throw error;
    events.push(...data);
    if (data.length < 1000) break;
  }
  const fb = await c.from('feedback').select('created_at, kind, message, contact, page, device').order('created_at', { ascending: false }).limit(300);
  if (fb.error) throw fb.error;
  const su = await c.rpc('admin_signups');
  if (su.error) throw su.error;
  return { events, feedback: fb.data, signups: su.data };
}

// Start the counts from zero (for example, to drop test visits before a launch).
export async function clearEvents() {
  const { error } = await (await sb()).from('events').delete().gte('id', 0);
  if (error) throw error;
}

// Plain words for what went wrong.
export function cloudError(e) {
  const m = String(e?.message || e || '');
  if (/fetch|network|Failed to|Load failed|import/i.test(m)) return 'Couldn’t connect. Check your internet and try again.';
  if (/expired|invalid|token/i.test(m)) return 'That code didn’t work. Check it, or send a new one.';
  if (/rate|seconds|security purposes/i.test(m)) return 'Please wait a minute before asking for another code.';
  if (/sending|smtp|confirmation email|magic link/i.test(m)) return 'The code email couldn’t be sent right now. Your season is still saved on this device. Please try again later.';
  if (/signed-out/.test(m)) return 'You’ve been signed out. Sign in again to keep saving.';
  return m || 'Something went wrong. Please try again.';
}
