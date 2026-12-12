// Ramadan Season: a small read-only bridge to LaunchGood (causes) and
// Quran Foundation (verses and hadith). The keys stay here, as Supabase
// secrets; the app only ever sees the public results.
//
// GET ?kind=causes&q=&cat=&zakat=1&near=lat,lng,km&sort=&offset=
// GET ?kind=verse&key=2:261
// GET ?kind=hadith&key=2:261

const ORIGINS = ['https://hamdi2008.github.io', 'http://localhost:5173', 'http://127.0.0.1:5173'];
const CATEGORIES = ['food-water', 'mosque-community', 'education', 'women', 'orphans', 'refugee',
  'emergency-relief', 'health', 'creative', 'qurbani', 'other'];
const SORTS = ['almost_funded', 'newest', 'needs_love', 'ending_soon'];
const TRANSLATION = 20; // Saheeh International
const QF_SCOPES = 'content.quran.read content.translations.read content.hadith.read';

const env = (k: string) => (Deno.env.get(k) ?? '').trim();

// ---- tokens, cached until shortly before they expire ----
type Tok = { value: string; until: number };
let lgTok: Tok | null = null;
let qfTok: Tok | null = null;

async function launchgoodToken(): Promise<string> {
  if (lgTok && lgTok.until > Date.now()) return lgTok.value;
  const r = await fetch('https://api2.launchgood.com/oauth/token', {
    method: 'POST',
    headers: {
      'content-type': 'application/x-www-form-urlencoded',
      authorization: 'Basic ' + btoa(env('LAUNCHGOOD_CLIENT_ID') + ':' + env('LAUNCHGOOD_CLIENT_SECRET')),
    },
    body: 'grant_type=client_credentials',
  });
  if (!r.ok) throw new Error('launchgood token ' + r.status);
  const j = await r.json();
  lgTok = { value: j.access_token, until: Date.now() + ((j.expires_in ?? 900) - 60) * 1000 };
  return lgTok.value;
}

async function quranToken(): Promise<string> {
  if (qfTok && qfTok.until > Date.now()) return qfTok.value;
  const r = await fetch('https://oauth2.quran.foundation/oauth2/token', {
    method: 'POST',
    headers: {
      'content-type': 'application/x-www-form-urlencoded',
      authorization: 'Basic ' + btoa(env('QF_CLIENT_ID') + ':' + env('QF_CLIENT_SECRET')),
    },
    body: 'grant_type=client_credentials&scope=' + encodeURIComponent(QF_SCOPES),
  });
  if (!r.ok) {
    let why = '';
    try { why = String((await r.json()).error ?? ''); } catch { /* ignore */ }
    throw new Error(`quran token ${r.status} ${why}`.trim());
  }
  const j = await r.json();
  qfTok = { value: j.access_token, until: Date.now() + ((j.expires_in ?? 3600) - 60) * 1000 };
  return qfTok.value;
}

// ---- small response cache, so many visitors don't use up the hourly limits ----
const cache = new Map<string, { at: number; body: unknown }>();
async function cached(key: string, ms: number, load: () => Promise<unknown>) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ms) return hit.body;
  const body = await load();
  cache.set(key, { at: Date.now(), body });
  if (cache.size > 500) cache.delete(cache.keys().next().value!);
  return body;
}

// ---- LaunchGood ----
async function causes(p: URLSearchParams) {
  const qs = new URLSearchParams({ limit: '12' });
  const q = (p.get('q') ?? '').trim().slice(0, 80);
  if (q) qs.set('q', q);
  const cat = p.get('cat') ?? '';
  if (CATEGORIES.includes(cat)) qs.set('categories', cat);
  if (p.get('zakat') === '1') qs.set('zakatVerified', 'true');
  const sort = p.get('sort') ?? '';
  if (SORTS.includes(sort)) qs.set('sort', sort);
  const near = p.get('near') ?? '';
  const m = near.match(/^(-?\d{1,2}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?),(\d{1,3})$/);
  if (m) {
    const lat = Math.round(+m[1] * 100) / 100, lng = Math.round(+m[2] * 100) / 100; // ~1 km, enough
    const km = Math.min(500, Math.max(1, +m[3]));
    if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) qs.set('nearMe', `${lat},${lng},${km}`);
  }
  const offset = Math.min(9000, Math.max(0, parseInt(p.get('offset') ?? '0') || 0));
  if (offset) qs.set('offset', String(offset));

  return cached('c:' + qs, 10 * 60_000, async () => {
    const get = async () => fetch('https://api2.launchgood.com/campaigns?' + qs, {
      headers: { authorization: 'Bearer ' + await launchgoodToken(), accept: 'application/json' },
    });
    let r = await get();
    if (r.status === 401) { lgTok = null; r = await get(); }
    if (!r.ok) throw new Error('launchgood ' + r.status);
    const j = await r.json();
    const items = (j.data ?? []).filter((c: any) => c.status === 'active').map((c: any) => ({
      id: c.id, url: c.url, name: c.name, image: c.imageUrl, by: c.organization?.name ?? c.creatorName,
      country: c.country, place: c.location, categories: c.categories,
      raised: c.raised, goal: c.goal, percent: c.fundedPercentage, daysLeft: c.daysLeft,
      zakatVerified: !!c.zakatVerified, zakatEligible: !!c.zakatEligible,
      started: c.startDate ?? c.createdAt ?? null,
    }));
    return { items, more: !!j.meta?.hasMore, next: offset + 12 };
  });
}

// ---- Quran Foundation ----
async function quran(path: string) {
  const get = async () => fetch('https://apis.quran.foundation/content/api/v4' + path, {
    headers: { 'x-auth-token': await quranToken(), 'x-client-id': env('QF_CLIENT_ID'), accept: 'application/json' },
  });
  let r = await get();
  if (r.status === 401) { qfTok = null; r = await get(); }
  if (!r.ok) throw new Error('quran ' + r.status);
  return r.json();
}

const verseKey = (k: string | null) => (k && /^\d{1,3}:\d{1,3}$/.test(k) ? k : null);
const clean = (s: string) => s.replace(/<sup[^>]*>.*?<\/sup>/g, '').replace(/<[^>]+>/g, '')
  .replace(/\s*\n\s*\n\s*/g, '\n\n').replace(/[ \t]*\n(?!\n)[ \t]*/g, ' ').replace(/[ \t]{2,}/g, ' ').trim();

async function verse(key: string) {
  return cached('v:' + key, 24 * 3600_000, async () => {
    const j: any = await quran(`/verses/by_key/${key}?translations=${TRANSLATION}&fields=text_uthmani`);
    const v = j.verse;
    return {
      key: v.verse_key, arabic: v.text_uthmani,
      english: clean(v.translations?.[0]?.text ?? ''),
      translation: 'Saheeh International',
      link: `https://quran.com/${key.replace(':', '/')}`,
    };
  });
}

async function hadith(key: string) {
  return cached('h:' + key, 24 * 3600_000, async () => {
    const j: any = await quran(`/hadith_references/by_ayah/${key}/hadiths?language=en&limit=3`);
    return {
      key,
      items: (j.hadiths ?? []).map((h: any) => {
        const en = (h.hadith ?? []).find((x: any) => x.lang === 'en') ?? h.hadith?.[0] ?? {};
        return {
          source: `${h.name} ${h.hadithNumber}`,
          text: clean(en.body ?? ''),
          grade: en.grades?.[0]?.grade
            ? en.grades[0].grade + (en.grades[0].graded_by ? ` (${en.grades[0].graded_by})` : '')
            : null,
        };
      }).filter((h: any) => h.text),
    };
  });
}

// ---- server ----
Deno.serve(async (req) => {
  const origin = req.headers.get('origin') ?? '';
  const cors: Record<string, string> = {
    'access-control-allow-origin': ORIGINS.includes(origin) ? origin : ORIGINS[0],
    'access-control-allow-methods': 'GET, OPTIONS',
    'access-control-allow-headers': 'apikey, authorization, content-type, x-client-info',
    vary: 'origin',
  };
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
  const send = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
    status, headers: { ...cors, 'content-type': 'application/json', 'cache-control': status === 200 ? 'public, max-age=300' : 'no-store' },
  });
  if (req.method !== 'GET') return send({ error: 'Only GET' }, 405);

  const p = new URL(req.url).searchParams;
  try {
    const kind = p.get('kind');
    if (kind === 'causes') return send(await causes(p));
    if (kind === 'verse' || kind === 'hadith') {
      const key = verseKey(p.get('key'));
      if (!key) return send({ error: 'Bad verse key' }, 400);
      return send(kind === 'verse' ? await verse(key) : await hadith(key));
    }
    return send({ error: 'Unknown kind' }, 400);
  } catch (e) {
    const msg = String((e as Error)?.message ?? e);
    console.error(msg);
    // Only status codes and OAuth error names: never keys or tokens.
    return send({ error: 'Not available right now', code: msg.replace(/[^\w :.-]/g, '').slice(0, 120) }, 502);
  }
});
