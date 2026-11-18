import { NextRequest, NextResponse } from 'next/server';
import { runEvals, latestRun, Roast } from '@/evals/agent';
import { upstash, localOnly } from '@/evals/prod';
import { versionAt, JUDGE_VERSIONS } from '@/evals/versions';
import { runBenchmark, judgeFresh } from '@/evals/benchmark';
import { readArchived } from '@/lib/archive';

// Studio's "Run evals" (local development only). Grades recent production roasts; results stay on this Mac.
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

export async function GET(req: NextRequest) {
  if (!localOnly(req.headers.get('host'))) return new NextResponse(null, { status: 404 });
  return NextResponse.json({ run: await latestRun() });
}

export async function POST(req: NextRequest) {
  if (!localOnly(req.headers.get('host'))) return new NextResponse(null, { status: 404 });
  const key = process.env.EVAL_GOOGLE_API_KEY || process.env.GOOGLE_API_KEY;
  if (!key) return NextResponse.json({ error: 'The eval agent needs a Gemini key: add GOOGLE_API_KEY to .env.local, then restart npm run dev.' });
  const body = await req.json().catch(() => ({}));
  if (body.benchmark) return NextResponse.json({ run: await runBenchmark(key) }); // the fixed exam (~₹7)
  // Re-test: judge photos from past roasts again with the current Judge (from the permanent archive)
  if (Array.isArray(body.retest)) {
    const ids = body.retest.filter((x: unknown) => typeof x === 'string' && /^[\w-]{1,64}$/.test(x)).slice(0, 15) as string[];
    const photos = (await Promise.all(ids.map(async id => { const b = await readArchived(`production/roasts/backfill/${id}.jpg`).catch(() => null); return b ? { id, b64: Buffer.from(b).toString('base64') } : null; }))).filter(Boolean) as Array<{ id: string; b64: string }>;
    return NextResponse.json({ run: await judgeFresh(key, photos, 'retest'), missing: ids.length - photos.length });
  }
  const limit = Math.min(50, Math.max(1, Number(body.limit) || 12));
  const budgetInr = Math.min(10, Math.max(0.5, Number(body.budgetInr) || 10)); // hard cap: never more than ₹10 a run
  let roasts: Roast[];
  try {
    const perVersion = Math.min(6, Math.max(0, Number(body.perVersion) || 0));
    const [raw] = await upstash([['LRANGE', 'tele:roasts', 0, perVersion ? 999 : limit * 3]]) as [string[]];
    const all = (raw ?? []).map(s => JSON.parse(s) as Roast & { thumb?: boolean })
      .filter(r => (r.env ?? 'production') === (body.env || 'production') && (r.thumb || r.roastLine)); // skip API test calls
    if (perVersion) {
      // A few roasts from EVERY Judge version, graded as they were produced, so versions can be compared
      roasts = JUDGE_VERSIONS.flatMap(v => all.filter(r => ((r as { judge?: string }).judge ?? versionAt(r.ts)) === v.id).slice(0, perVersion));
    } else roasts = all.slice(0, limit);
    const lines = roasts.length ? await upstash(roasts.map(r => ['GET', `tele:line:${r.id}:${r.persona ?? 'friend'}`])) as Array<string | null> : [];
    roasts.forEach((r, i) => { if (!r.roastLine && lines[i]) r.roastLine = lines[i]!; });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message === 'not-connected' ? 'Add KV_REST_API_URL and KV_REST_API_READ_ONLY_TOKEN to .env.local' : (e as Error).message });
  }
  if (!roasts.length) return NextResponse.json({ error: 'No production roasts to evaluate yet.' });
  const run = await runEvals({
    roasts, budgetInr, key,
    thumb: async id => { try { const [b] = await upstash([['GET', `tele:thumb:${id}`]]) as [string | null]; return b; } catch { return null; } },
  });
  return NextResponse.json({ run });
}
