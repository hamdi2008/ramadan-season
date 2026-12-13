// Ramadan Season: a small read-only bridge to LaunchGood (causes) and
// Quran Foundation (verses and hadith). The keys stay here, as Supabase
// secrets; the app only ever sees the public results.
//
// GET ?kind=causes&q=&cat=&zakat=1&near=lat,lng,km&sort=&offset=
// GET ?kind=verse&key=2:261
// GET ?kind=hadith&key=2:261
// GET ?kind=fiqhEn&topic=travel   (Quran Foundation: the verses and hadith on a topic, in published English)
// GET ?kind=fiqh&topic=travel&from=fiqh|hadith   (Qaf: classical books, only these set topics)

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

// ---- Qaf: the fiqh of Ramadan, from classical books ----
// Only these set topics can be asked for, so visitors can't use up the weekly search allowance.
// Results don't change, so each is kept for a week.
const FIQH_GENRES = ['general-fiqh', 'hanafi-fiqh', 'maliki-fiqh', 'shafii-fiqh', 'hanbali-fiqh', 'fiqh-issues'];
const HADITH_GENRES = ['hadith-collections', 'hadith-commentary'];
// Each topic: [words for books of fiqh, opening words of the well-known hadith on it].
// Short wording finds the right chapter far better than a long question.
const TOPICS: Record<string, [string, string]> = {
  intention: ['نية الصوم من الليل', 'من لم يجمع الصيام قبل الفجر فلا صيام له'],
  suhoor: ['السحور', 'تسحروا فإن في السحور بركة'],
  iftar: ['تعجيل الفطر', 'لا يزال الناس بخير ما عجلوا الفطر'],
  breaks: ['مفسدات الصوم', 'من ذرعه القيء وهو صائم فليس عليه قضاء'],
  forgot: ['من أكل ناسيا وهو صائم', 'من نسي وهو صائم فأكل أو شرب فليتم صومه'],
  travel: ['الفطر في السفر', 'الصيام في السفر'],
  ill: ['المريض والشيخ الكبير في الصوم', 'وعلى الذين يطيقونه فدية طعام مسكين'],
  period: ['صوم الحائض والنفساء', 'كنا نؤمر بقضاء الصوم ولا نؤمر بقضاء الصلاة'],
  makeup: ['قضاء رمضان', 'كان يكون علي الصوم من رمضان فما أستطيع أن أقضي إلا في شعبان'],
  taraweeh: ['صلاة التراويح', 'من قام رمضان إيمانا واحتسابا'],
  itikaf: ['الاعتكاف', 'كان يعتكف العشر الأواخر من رمضان'],
  qadr: ['ليلة القدر', 'تحروا ليلة القدر في العشر الأواخر'],
  fitr: ['زكاة الفطر', 'فرض رسول الله زكاة الفطر صاعا من تمر'],
};

async function fiqh(topic: string, from: string) {
  const query = TOPICS[topic][from === 'hadith' ? 1 : 0];
  return cached(`f:${topic}:${from}`, 7 * 24 * 3600_000, async () => {
    const r = await fetch('https://api.qaf.ai/v1/search', {
      method: 'POST',
      headers: { authorization: 'Bearer ' + env('QAF_API_KEY'), 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ query, filters: { genres: from === 'hadith' ? HADITH_GENRES : FIQH_GENRES }, limit: 4 }),
    });
    if (!r.ok) throw new Error('qaf ' + r.status);
    const j: any = await r.json();
    return {
      topic, from,
      items: (j.results ?? []).map((x: any) => {
        const text = String(x.text ?? '').trim();
        return {
          // A long passage is cut, and the cut is marked; the full text is a tap away on Qaf.
          text: text.length > 900 ? text.slice(0, 900).replace(/\s+\S*$/, '') + ' …' : text,
          cut: text.length > 900,
          title: x.title, url: x.url, turath: x.turathUrl,
          book: x.book?.title, bookAr: x.book?.titleArabic, author: x.author?.name,
        };
      }),
    };
  });
}

// ---- the same topics in English: Quran verses (Saheeh International) and hadith (Sunnah.com English) ----
// Hadith are picked by their Sunnah.com number (URN), so each topic shows the right ones.
const TOPICS_EN: Record<string, { verses: string[]; urns: number[] }> = {
  intention: { verses: ['2:183'], urns: [370, 17890] },        // Bukhari 38, 1903
  suhoor: { verses: ['2:187'], urns: [18080, 5980] },          // Bukhari 1923, 621
  iftar: { verses: ['2:187'], urns: [18400] },                 // Bukhari 1957
  breaks: { verses: ['2:187'], urns: [17900, 17890] },         // Bukhari 1904, 1903
  forgot: { verses: ['2:286'], urns: [18161] },                // Bukhari 1933
  travel: { verses: ['2:184'], urns: [18280, 224720] },        // Bukhari 1945, Muslim 1114a
  ill: { verses: ['2:184'], urns: [41870] },                   // Bukhari 4505
  period: { verses: ['2:185'], urns: [18340, 18330] },         // Bukhari 1951, 1950
  makeup: { verses: ['2:185'], urns: [18330] },                // Bukhari 1950
  taraweeh: { verses: ['17:79'], urns: [18891, 10640] },       // Bukhari 2009, 1129
  itikaf: { verses: ['2:187'], urns: [19050] },                // Bukhari 2026
  qadr: { verses: ['97:1', '97:3'], urns: [18960, 18930] },    // Bukhari 2017, 2014
  fitr: { verses: ['87:14'], urns: [14180] },                  // Bukhari 1503
};
const COLLECTIONS: Record<string, string> = { bukhari: 'Sahih al-Bukhari', muslim: 'Sahih Muslim' };

async function hadithByUrn(urn: number) {
  return cached('u:' + urn, 7 * 24 * 3600_000, async () => {
    const j: any = await quran(`/hadith_references/by_urn/${urn}?language=en`);
    const en = (j.hadith ?? []).find((x: any) => x.lang === 'en') ?? j.hadith?.[0] ?? {};
    const g = en.grades?.[0];
    return {
      source: `${COLLECTIONS[j.collection] ?? j.name ?? j.collection} ${j.hadithNumber}`,
      link: `https://sunnah.com/${encodeURIComponent(j.collection)}:${encodeURIComponent(String(j.hadithNumber).replace(/\s+/g, ''))}`,
      text: clean(en.body ?? ''),
      grade: g?.grade ? g.grade + (g.graded_by ? ` (${g.graded_by})` : '') : null,
    };
  });
}

async function fiqhEn(topic: string) {
  const t = TOPICS_EN[topic];
  const [verses, hadith] = await Promise.all([
    Promise.all(t.verses.map((k) => verse(k))),
    Promise.all(t.urns.map((u) => hadithByUrn(u).catch(() => null))),
  ]);
  return { topic, verses, hadith: hadith.filter((h: any) => h && h.text) };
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
    if (kind === 'fiqhEn') {
      const topic = p.get('topic') ?? '';
      if (!TOPICS_EN[topic]) return send({ error: 'Unknown topic' }, 400);
      return send(await fiqhEn(topic));
    }
    if (kind === 'fiqh') {
      const topic = p.get('topic') ?? '';
      if (!TOPICS[topic]) return send({ error: 'Unknown topic' }, 400);
      return send(await fiqh(topic, p.get('from') === 'hadith' ? 'hadith' : 'fiqh'));
    }
    return send({ error: 'Unknown kind' }, 400);
  } catch (e) {
    const msg = String((e as Error)?.message ?? e);
    console.error(msg);
    // Only status codes and OAuth error names: never keys or tokens.
    return send({ error: 'Not available right now', code: msg.replace(/[^\w :.-]/g, '').slice(0, 120) }, 502);
  }
});
