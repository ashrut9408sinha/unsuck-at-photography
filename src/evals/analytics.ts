// Product analytics for Studio's Go live, computed from the per-day sets written by /api/t (read-only).
import { upstash } from '@/evals/prod';
import { EVENTS, EventName, FUNNEL, istDay } from '@/lib/events';

const DAY = 864e5;

// Claude's automated test browsers from Nov 17, identified exactly by their event trails (owner/friend/spectator/compare
// test signatures, all before platform tagging). Excluded from every number. Later tests are excluded at the source.
const TEST_IDS = ['248c05e2', '58a383f9', 'f093106a', '8f41d126', '49e1c77c', '7cf636be', '53000c2a', '5f71fbd8', '44d5194c', '85a61d24', '8abede34', '5766c049', 'a0cdf6fd', 'a81e5364', '515fc2cb', '884f7885', 'e13c1b19'];
const isTest = (id: string) => TEST_IDS.some(p => id.startsWith(p));
const real = (xs: string[] | null | undefined) => (xs ?? []).filter(x => !isTest(x));
let cache: { at: number; data: unknown } | null = null;
const CACHE_MS = 10 * 60e3; // keep Upstash's free command budget: ~100 commands per refresh, at most every 10 min

export async function productAnalytics(spend30Inr: number, photos: { day: string; n: number }[], fresh = false) {
  if (!fresh && cache && Date.now() - cache.at < CACHE_MS) return { ...(cache.data as object), cachedMinAgo: Math.round((Date.now() - cache.at) / 60e3) };
  const days = Array.from({ length: 38 }, (_, i) => istDay(Date.now() - i * DAY)); // today first
  const evs = Object.keys(EVENTS) as EventName[];
  const last7 = days.slice(0, 7), last30 = days.slice(0, 30);
  const cmds: unknown[][] = [
    ...days.map(d => ['SMEMBERS', `a:dau:${d}`]),
    ['HGETALL', 'a:first'],
    ...last30.map(d => ['HGETALL', `a:ev:${d}`]),
    ...evs.map(e => ['SUNION', ...last7.map(d => `a:eu:${d}:${e}`)]),
    ...evs.map(e => ['SUNION', ...last30.map(d => `a:eu:${d}:${e}`)]),
    ['SCARD', `a:vis:${days[0]}`],
    ['HGETALL', 'a:firstscore'],
  ];
  const res = await upstash(cmds);
  let k = 0;
  const dau = new Map(days.map(d => [d, new Set(real(res[k++] as string[]))]));
  const firstRaw = (res[k++] as string[]) ?? []; const first = new Map<string, string>();
  for (let i = 0; i < firstRaw.length; i += 2) if (!isTest(firstRaw[i])) first.set(firstRaw[i], firstRaw[i + 1]);
  const evCounts: Record<string, number> = {};
  for (let i = 0; i < 30; i++) { const h = (res[k++] as string[]) ?? []; for (let j = 0; j < h.length; j += 2) evCounts[h[j]] = (evCounts[h[j]] ?? 0) + Number(h[j + 1]); }
  const users7 = new Map(evs.map(e => [e, new Set(real(res[k++] as string[]))]));
  const users30 = new Map(evs.map(e => [e, new Set(real(res[k++] as string[]))]));

  const union = (ds: string[]) => { const s = new Set<string>(); ds.forEach(d => dau.get(d)?.forEach(x => s.add(x))); return s; };
  const DAU = dau.get(days[0])!.size, WAU = union(last7).size, MAU = union(last30).size;
  const newToday = [...first.values()].filter(d => d === days[0]).length;
  const allEver = first.size;
  // Engaged = did anything beyond opening the app / seeing the welcome page
  const passive = new Set(['app_open', 'welcome_view']);
  const engaged30 = new Set<string>(); users30.forEach((s, e) => { if (!passive.has(e)) s.forEach(u => engaged30.add(u)); });
  const visitorsToday = Number(res[k++] ?? 0);

  // Retention cohorts: devices first seen on day d, active again on d+1 / d+7 / d+30
  const after = (d: string, n: number) => istDay(Date.parse(d + 'T00:00:00+05:30') + n * DAY);
  const cohorts = days.slice(1, 31).map(d => {
    const users = [...first.entries()].filter(([, f]) => f === d).map(([u]) => u);
    const ret = (n: number) => { const day = after(d, n); if (day > days[0]) return null; const s = dau.get(day); return users.length ? Math.round((users.filter(u => s?.has(u)).length / users.length) * 100) : null; };
    return { day: d, users: users.length, d1: ret(1), d7: ret(7), d30: ret(30) };
  }).filter(c => c.users > 0);
  const avg = (xs: (number | null)[]) => { const v = xs.filter((x): x is number => x !== null); return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null; };

  // Does the first roast score bring people back? Each device's first roast (a:firstscore, from /api/roast), grouped by
  // raw score band: came back the next day (D1) / on any of the next 7 days (back in 7).
  // Only devices whose window has fully passed count. Correlation, not cause (the A/B test is parked for later).
  const fsRaw = (res[k++] as string[]) ?? []; const firstScores: Array<{ d: string; raw: number; arm: string; day: string }> = [];
  for (let i = 0; i < fsRaw.length; i += 2) { if (isTest(fsRaw[i])) continue; try { const v = JSON.parse(fsRaw[i + 1]); firstScores.push({ d: fsRaw[i], raw: Number(v.raw), arm: String(v.arm), day: String(v.day) }); } catch { /* skip */ } }
  const backWithin = (u: { d: string; day: string }, from: number, to: number) => {
    if (after(u.day, to) > days[0]) return null; // window not over yet
    for (let n = from; n <= to; n++) if (dau.get(after(u.day, n))?.has(u.d)) return true;
    return false;
  };
  const retentionOf = (label: string, group: typeof firstScores) => {
    const pct = (from: number, to: number) => { const xs = group.map(u => backWithin(u, from, to)).filter((x): x is boolean => x !== null); return { n: xs.length, pct: xs.length ? Math.round((xs.filter(Boolean).length / xs.length) * 100) : null }; };
    const d1 = pct(1, 1), back7 = pct(1, 7);
    return { group: label, devices: group.length, d1: d1.pct, d1n: d1.n, back7: back7.pct, back7n: back7.n };
  };
  const scoreRetention = [
    retentionOf('First score under 5 (raw)', firstScores.filter(u => u.raw < 5)),
    retentionOf('First score 5 to 6.4 (raw)', firstScores.filter(u => u.raw >= 5 && u.raw < 6.5)),
    retentionOf('First score 6.5+ (raw)', firstScores.filter(u => u.raw >= 6.5)),
  ];
  const abLine = (r: ReturnType<typeof retentionOf>) => `${r.back7 ?? '—'}% (n=${r.back7n})`;

  // Funnel (7 days): each step counts devices that also did every earlier step
  let pool: Set<string> | null = null;
  const funnel = FUNNEL.map(e => {
    const s = users7.get(e) ?? new Set<string>();
    const kept: Set<string> = pool ? new Set([...s].filter(u => pool!.has(u))) : s;
    pool = kept; return { event: e, label: EVENTS[e], users: kept.size };
  });

  const features = evs.map(e => ({ event: e, label: EVENTS[e], users7: users7.get(e)?.size ?? 0, users30: users30.get(e)?.size ?? 0, count30: evCounts[e] ?? 0 }))
    .sort((a, b) => b.users30 - a.users30);

  const data = {
    kpis: [
      { label: 'Active today (DAU)', value: DAU }, { label: 'Active this week (WAU)', value: WAU }, { label: 'Active this month (MAU)', value: MAU },
      { label: 'Stickiness (DAU / MAU)', value: MAU ? `${Math.round((DAU / MAU) * 100)}%` : '—' },
      { label: 'Engaged users (30 d)', value: engaged30.size, hint: 'did more than open the welcome page' },
      { label: 'Visitors today (cookieless)', value: visitorsToday, hint: 'network + browser hash, rotates daily' },
      { label: 'New users today', value: newToday }, { label: 'All users ever', value: allEver },
      { label: 'D1 / D7 retention (avg)', value: `${avg(cohorts.map(c => c.d1)) ?? '—'}% / ${avg(cohorts.map(c => c.d7)) ?? '—'}%` },
      { label: 'Gemini cost per active user (30 d)', value: MAU ? `₹${(spend30Inr / MAU).toFixed(2)}` : '—' },
      { label: 'Back within 7 days, by first score', value: scoreRetention.map(r => `${r.group.replace('First score ', '').replace(' (raw)', '')}: ${abLine(r)}`).join(' · '), hint: 'raw score band; correlation, not cause' },
    ],
    scoreRetention,
    dauSeries: days.slice(0, 14).reverse().map(d => ({ day: d.slice(5), users: dau.get(d)?.size ?? 0, photos: photos.find(p => p.day === d)?.n ?? 0 })),
    cohorts, funnel, features,
    notes: `Anonymous device ids (random, no personal data). Production only; the 17 Nov-17 test browsers, later test browsers and ?internal=1 devices are excluded. One person on two browsers can count twice; “Visitors (cookieless)” is the cross-check.`,
  };
  cache = { at: Date.now(), data };
  return { ...data, cachedMinAgo: 0 };
}
