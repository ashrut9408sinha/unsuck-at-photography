import { readArchived } from '@/lib/archive';
import { NextRequest, NextResponse } from 'next/server';
import { promises as dnsp } from 'node:dns';
import { execFileSync } from 'node:child_process';
import { latestRun } from '@/evals/agent';
import { versionHistory } from '@/evals/history';
import { CURRENT_JUDGE, JUDGE_VERSIONS } from '@/evals/versions';
import { benchmarkHistory } from '@/evals/benchmark';
import { productAnalytics } from '@/evals/analytics';
import { istDay } from '@/lib/events';
import { upstash } from '@/evals/prod';

// Studio's Go live tab (local development ONLY: 404 in production, loopback only).
// Reads PRODUCTION telemetry through Upstash's REST API with the read-only token, so nothing here can write.
export const dynamic = 'force-dynamic';

const TOPUP = { inr: 1000, at: Date.parse('2026-11-17T00:00:00+05:30') }; // AI Studio prepaid credit
const RETIRE_25 = Date.parse('2026-12-01T00:00:00Z');

type Row = Record<string, unknown> & { ts: number; env?: string };


const pct = (xs: number[], p: number) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const sh = (cmd: string, args: string[]) => { try { return execFileSync(cmd, args, { cwd: process.cwd(), encoding: 'utf8', timeout: 4000 }).trim(); } catch { return null; } };

// Custom-domain check: 2 s limit, remembered for an hour (a slow DNS lookup once stalled this whole page for 30 s)
let domainCache: { at: number; check: { id: string; label: string; ok: boolean | null; detail: string } } | null = null;
async function domainCheck() {
  if (domainCache && Date.now() - domainCache.at < 3600e3) return domainCache.check;
  const r = new dnsp.Resolver({ timeout: 2000, tries: 1 });
  let check: { id: string; label: string; ok: boolean | null; detail: string };
  try { const c = await r.resolveCname('unsuck.ashrutsinha.com'); check = { id: 'dns', label: 'unsuck.ashrutsinha.com', ok: true, detail: `→ ${c.join(', ')}` }; }
  catch (e) { const code = (e as { code?: string }).code; check = code === 'ETIMEOUT' || code === 'ECONNREFUSED' ? { id: 'dns', label: 'unsuck.ashrutsinha.com', ok: null, detail: 'DNS lookup timed out; try Refresh' } : { id: 'dns', label: 'unsuck.ashrutsinha.com', ok: false, detail: 'No CNAME: add unsuck → cname.vercel-dns.com at Namecheap' }; }
  if (check.ok !== null) domainCache = { at: Date.now(), check };
  return check;
}

export async function GET(req: NextRequest) {
  const host = req.headers.get('host') ?? '';
  if (process.env.NODE_ENV === 'production' || !/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)) return new NextResponse(null, { status: 404 });

  // Thumbnails for the feed
  const thumb = req.nextUrl.searchParams.get('thumb');
  if (thumb) {
    try {
      // Feed: the small Redis thumbnail while it lasts (free reads), then the permanent archive
      const [b64] = await upstash([['GET', `tele:thumb:${thumb}`]]) as [string | null];
      if (b64) return new NextResponse(new Uint8Array(Buffer.from(b64, 'base64')), { headers: { 'Content-Type': 'image/jpeg' } });
      const photo = req.nextUrl.searchParams.get('photo') || `production/roasts/backfill/${thumb.replace(/[^\w-]/g, '')}.jpg`;
      const full = await readArchived(photo).catch(() => null);
      return full ? new NextResponse(full as BodyInit, { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=604800' } }) : new NextResponse(null, { status: 404 });
    } catch { return new NextResponse(null, { status: 404 }); }
  }

  // Raw recent calls (agent, model, ms, tokens) for latency investigations
  if (req.nextUrl.searchParams.get('calls') === '1') {
    const [c] = await upstash([['LRANGE', 'tele:calls', 0, 79]]) as [string[]];
    return NextResponse.json((c ?? []).map(x => JSON.parse(x)));
  }

  // Per-device breakdown (anonymous ids, shortened): which events each device triggered, platform, first day
  if (req.nextUrl.searchParams.get('devices') === '1') {
    const { EVENTS } = await import('@/lib/events');
    const days = [istDay(), istDay(Date.now() - 864e5)];
    const evs = Object.keys(EVENTS);
    const res = await upstash([...days.map(d => ['SMEMBERS', `a:dau:${d}`]), ['HGETALL', 'a:first'], ['HGETALL', 'a:platform'], ...days.flatMap(d => evs.map(e => ['SMEMBERS', `a:eu:${d}:${e}`]))]);
    let k = 0; const ids = new Set<string>(); days.forEach(() => ((res[k++] as string[]) ?? []).forEach(x => ids.add(x)));
    const toMap = (a: string[] | null) => { const m = new Map<string, string>(); for (let i = 0; a && i < a.length; i += 2) m.set(a[i], a[i + 1]); return m; };
    const first = toMap(res[k++] as string[]), plat = toMap(res[k++] as string[]);
    const did: Record<string, string[]> = {};
    for (let di = 0; di < days.length; di++) for (const e of evs) for (const u of ((res[k++] as string[]) ?? [])) (did[u] ??= []).push(e);
    return NextResponse.json([...ids].map(u => ({ id: u.slice(0, 8), first: first.get(u), platform: plat.get(u) ?? '?', events: [...new Set(did[u] ?? [])] })));
  }

  const envWanted = req.nextUrl.searchParams.get('env') || 'production';
  const now = Date.now(), day = 864e5;
  const checks: Array<{ id: string; label: string; ok: boolean | null; detail: string }> = [];
  let calls: Row[] = [], roasts: Row[] = [], connected = true, connErr = '';
  try {
    const [c, r] = await upstash([['LRANGE', 'tele:calls', 0, 1999], ['LRANGE', 'tele:roasts', 0, 19999]]) as [string[], string[]];
    calls = (c ?? []).map(s => JSON.parse(s)); roasts = (r ?? []).map(s => JSON.parse(s));
  } catch (e) { connected = false; connErr = (e as Error).message; }

  const mine = (x: Row) => envWanted === 'all' || (x.env ?? 'production') === envWanted;
  calls = calls.filter(mine); roasts = roasts.filter(mine);

  // Direct API calls (scripts/tests) never send a thumbnail or ask for a roast line; real app use always does
  roasts = roasts.filter(r => r.thumb || r.roastLine);

  // One card per photo: older duplicates (same critique + score, logged before repeats were counted) are merged
  {
    const seen = new Map<string, Row>();
    roasts = roasts.filter(r => {
      const fixes = (r.fixes as Array<{ fix: string }> | undefined)?.map(f => f.fix).join('|') ?? '';
      const sig = `${r.score}|${fixes}`;
      const first = seen.get(sig);
      if (first) { first.scans = ((first.scans as number) ?? 1) + 1; return false; }
      seen.set(sig, r); return true;
    });
    const keyed = roasts.filter(r => r.key);
    if (connected && keyed.length) {
      try {
        const counts = await upstash(keyed.map(r => ['GET', `tele:repeat:${r.key}`])) as Array<string | null>;
        keyed.forEach((r, i) => { r.scans = ((r.scans as number) ?? 1) + (Number(counts[i]) || 0); });
      } catch { /* counts are optional */ }
    }
  }

  // Join each roast to its roast line (separate, faster call)
  if (connected && roasts.length) {
    try {
      const lines = await upstash(roasts.map(r => ['GET', `tele:line:${r.id}:${r.persona ?? 'friend'}`])) as Array<string | null>;
      roasts.forEach((r, i) => { if (!r.roastLine && lines[i]) r.roastLine = lines[i]; });
    } catch { /* lines are optional */ }
  }

  // Per agent: count, success, p50/p95, spend
  const agents: Record<string, { label: string; model: string; n: number; fail: number; p50: number | null; p95: number | null; inr: number; inr7: number }> = {};
  const byLabel: Record<string, Row[]> = {};
  for (const c of calls) (byLabel[c.label as string] ??= []).push(c);
  for (const [label, rows] of Object.entries(byLabel)) {
    const ok = rows.filter(r => r.ok); const ms = ok.map(r => r.ms as number);
    agents[label] = {
      label, model: String(rows[0].model), n: rows.length, fail: rows.length - ok.length, p50: pct(ms, 0.5), p95: pct(ms, 0.95),
      inr: Math.round(rows.reduce((s, r) => s + ((r.inr as number) || 0), 0) * 100) / 100,
      inr7: Math.round(rows.filter(r => now - r.ts < 7 * day).reduce((s, r) => s + ((r.inr as number) || 0), 0) * 100) / 100,
    };
  }
  // Today's reserved spend against the safety caps (production keys)
  let capLine = '—';
  try {
    const hour = new Date().toISOString().slice(0, 13);
    const [dayV, hourV] = await upstash([['GET', `production:spend:day:${istDay()}`], ['GET', `production:spend:hour:${hour}`]]) as [string | null, string | null];
    const dc = Number(process.env.GEMINI_DAILY_CAP_INR) || 300, hc = Number(process.env.GEMINI_HOURLY_CAP_INR) || 80;
    capLine = `₹${(Number(dayV) || 0).toFixed(0)} / ₹${dc} today · ₹${(Number(hourV) || 0).toFixed(0)} / ₹${hc} this hour`;
  } catch { /* not connected */ }
  const spentSinceTopup = calls.filter(c => c.ts >= TOPUP.at).reduce((s, r) => s + ((r.inr as number) || 0), 0);
  const count = (labels: string[], since: number) => calls.filter(c => labels.includes(c.label as string) && c.ok && now - c.ts < since).length;
  const kpis = [
    { label: 'Roasts today', value: count(['roast-deep'], day) },
    { label: 'Battles judged (7 d)', value: count(['battle'], 7 * day) },
    { label: 'Compares (7 d)', value: count(['compare'], 7 * day) },
    { label: 'Gemini spend since top-up', value: `₹${spentSinceTopup.toFixed(2)}`, hint: 'estimate from tokens × list price' },
    { label: 'Safety cap (pauses the Judge when hit)', value: capLine.split(' · ')[0], hint: capLine.split(' · ')[1] },
    { label: 'Credit left (estimate)', value: `₹${Math.max(0, TOPUP.inr - spentSinceTopup).toFixed(0)}`, hint: 'check AI Studio for the real balance', warn: TOPUP.inr - spentSinceTopup < 150 },
    { label: 'Cost per roast (avg)', value: (() => { const n = count(['roast-deep'], 30 * day); const s = calls.filter(c => ['roast-fast', 'roast-deep', 'roast-adjust'].includes(c.label as string) && now - c.ts < 30 * day).reduce((a, r) => a + ((r.inr as number) || 0), 0); return n ? `₹${(s / n).toFixed(2)}` : '—'; })() },
  ];

  // Health checks
  checks.push({ id: 'telemetry', label: 'Production data connected', ok: connected, detail: connected ? `${calls.length} calls, ${roasts.length} roasts (${envWanted})` : connErr === 'not-connected' ? 'Add KV_REST_API_URL + KV_REST_API_READ_ONLY_TOKEN to .env.local' : connErr });
  const recent = calls.filter(c => now - c.ts < day); const failed = recent.filter(c => !c.ok);
  const credit = failed.find(c => /402|prepay|credit/i.test(String(c.error)));
  checks.push({ id: 'gemini', label: 'Gemini answering (last 24 h)', ok: recent.length ? (credit ? false : failed.length / recent.length < 0.1) : null, detail: credit ? 'Credits ran out (402): top up in AI Studio' : recent.length ? `${recent.length - failed.length}/${recent.length} calls ok` : 'no calls in 24 h' });
  checks.push(await domainCheck());
  const daysLeft = Math.ceil((RETIRE_25 - now) / day);
  const on25 = Object.values(agents).filter(a => a.model.startsWith('gemini-2.5')).map(a => a.label);
  checks.push({ id: 'retire', label: 'Gemini 2.5 retires Dec 1', ok: on25.length === 0, detail: on25.length ? `${daysLeft} days left; still on 2.5: ${on25.join(', ')}` : 'nothing on 2.5' });
  const dirty = sh('git', ['status', '--porcelain']); const ahead = sh('git', ['rev-list', '--count', '@{u}..HEAD']);
  checks.push({ id: 'git', label: 'Code saved to GitHub', ok: dirty === '' && ahead === '0', detail: `${dirty ? dirty.split('\n').length + ' uncommitted files' : 'committed'}; ${ahead === null ? 'branch not tracking GitHub' : ahead + ' commits not pushed'}` });

  // Product analytics (users, retention, funnel, features), production only
  let product: unknown = null;
  if (connected) {
    const spend30 = calls.filter(c => now - c.ts < 30 * day).reduce((s, r) => s + ((r.inr as number) || 0), 0);
    const photoCalls: Record<string, number> = { 'roast-deep': 1, battle: 2, compare: 2 };
    const perDay: Record<string, number> = {};
    for (const c of calls) if (c.ok && photoCalls[c.label as string]) perDay[istDay(c.ts)] = (perDay[istDay(c.ts)] ?? 0) + photoCalls[c.label as string];
    try { product = await productAnalytics(spend30, Object.entries(perDay).map(([d, n]) => ({ day: d, n })), req.nextUrl.searchParams.get('fresh') === '1'); }
    catch (e) { product = { error: (e as Error).message }; }
  }

  // Eval results (saved locally by the eval agent) ride along on each roast
  const run = await latestRun();
  const evals = new Map((run?.results ?? []).map(e => [e.id, e]));
  return NextResponse.json({
    env: envWanted, checks, kpis, product, judgeVersions: await versionHistory(), currentJudge: CURRENT_JUDGE,
    evalImprovements: JUDGE_VERSIONS.filter(v => v.fromEval).map(v => ({ id: v.id, since: v.since, ...v.fromEval })),
    benchmark: await benchmarkHistory(),
    evalRun: run ? { at: run.at, n: run.n, passRate: run.passRate, spentInr: run.spentInr, budgetInr: run.budgetInr, stoppedForBudget: run.stoppedForBudget, judgeModel: run.judgeModel, byCheck: run.byCheck, worst: run.worst, recommendations: run.recommendations } : null,
    agents: Object.values(agents).sort((a, b) => b.inr - a.inr),
    feed: roasts.map(r => ({ ...r, eval: evals.get(String(r.id)) ?? null, thumbUrl: r.thumb || r.photo ? `/api/studio/golive?thumb=${encodeURIComponent(String(r.id))}${r.photo ? `&photo=${encodeURIComponent(String(r.photo))}` : ''}` : null })),
    recentFailures: failed.slice(0, 10).map(f => ({ ts: f.ts, label: f.label, model: f.model, error: f.error })),
  });
}
