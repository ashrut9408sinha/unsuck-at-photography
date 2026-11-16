// Product analytics for Studio's Go live, computed from the per-day sets written by /api/t (read-only).
import { upstash } from '@/evals/prod';
import { EVENTS, EventName, FUNNEL, istDay } from '@/lib/events';

const DAY = 864e5;

// Known test devices that were counted before test browsers were excluded (Claude's automated runs on Nov 17:
// 5 battle runs × 3 browsers, 3 compares, 1 failed battle run, 1 debug browser). Subtracted from user counts and labelled.
const TEST_DEVICES: Record<string, number> = { '2026-11-17': 21 };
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
  ];
  const res = await upstash(cmds);
  let k = 0;
  const dau = new Map(days.map(d => [d, new Set((res[k++] as string[]) ?? [])]));
  const firstRaw = (res[k++] as string[]) ?? []; const first = new Map<string, string>();
  for (let i = 0; i < firstRaw.length; i += 2) first.set(firstRaw[i], firstRaw[i + 1]);
  const evCounts: Record<string, number> = {};
  for (let i = 0; i < 30; i++) { const h = (res[k++] as string[]) ?? []; for (let j = 0; j < h.length; j += 2) evCounts[h[j]] = (evCounts[h[j]] ?? 0) + Number(h[j + 1]); }
  const users7 = new Map(evs.map(e => [e, new Set((res[k++] as string[]) ?? [])]));
  const users30 = new Map(evs.map(e => [e, new Set((res[k++] as string[]) ?? [])]));

  const union = (ds: string[]) => { const s = new Set<string>(); ds.forEach(d => dau.get(d)?.forEach(x => s.add(x))); return s; };
  const minus = (ds: string[]) => ds.reduce((n, d) => n + (TEST_DEVICES[d] ?? 0), 0);
  const clamp0 = (n: number) => Math.max(0, n);
  const DAU = clamp0(dau.get(days[0])!.size - minus([days[0]])), WAU = clamp0(union(last7).size - minus(last7)), MAU = clamp0(union(last30).size - minus(last30));
  const newToday = clamp0([...first.values()].filter(d => d === days[0]).length - minus([days[0]]));
  const allEver = clamp0(first.size - Object.values(TEST_DEVICES).reduce((a, b) => a + b, 0));
  const testNote = Object.entries(TEST_DEVICES).filter(([d]) => last30.includes(d)).map(([d, n]) => `~${n} test devices on ${d.slice(5)}`).join(', ');

  // Retention cohorts: devices first seen on day d, active again on d+1 / d+7 / d+30
  const after = (d: string, n: number) => istDay(Date.parse(d + 'T00:00:00+05:30') + n * DAY);
  const cohorts = days.slice(1, 31).map(d => {
    const users = [...first.entries()].filter(([, f]) => f === d).map(([u]) => u);
    const ret = (n: number) => { const day = after(d, n); if (day > days[0]) return null; const s = dau.get(day); return users.length ? Math.round((users.filter(u => s?.has(u)).length / users.length) * 100) : null; };
    return { day: d, users: users.length, d1: ret(1), d7: ret(7), d30: ret(30) };
  }).filter(c => c.users > 0);
  const avg = (xs: (number | null)[]) => { const v = xs.filter((x): x is number => x !== null); return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null; };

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
      { label: 'New users today', value: newToday }, { label: 'All users ever', value: allEver },
      { label: 'D1 / D7 retention (avg)', value: `${avg(cohorts.map(c => c.d1)) ?? '—'}% / ${avg(cohorts.map(c => c.d7)) ?? '—'}%` },
      { label: 'Gemini cost per active user (30 d)', value: MAU ? `₹${(spend30Inr / MAU).toFixed(2)}` : '—' },
    ],
    dauSeries: days.slice(0, 14).reverse().map(d => ({ day: d.slice(5), users: clamp0((dau.get(d)?.size ?? 0) - (TEST_DEVICES[d] ?? 0)), photos: photos.find(p => p.day === d)?.n ?? 0 })),
    cohorts, funnel, features,
    notes: `Anonymous device ids (random, no personal data). Production traffic only; test browsers and ?internal=1 devices excluded${testNote ? `; user counts exclude ${testNote} (funnel and features for that day still include them)` : ''}. One person on two browsers (e.g. WhatsApp's and Safari) counts twice.`,
  };
  cache = { at: Date.now(), data };
  return { ...data, cachedMinAgo: 0 };
}
