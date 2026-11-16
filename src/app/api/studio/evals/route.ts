import { NextRequest, NextResponse } from 'next/server';
import { runEvals, latestRun, Roast } from '@/evals/agent';
import { upstash, localOnly } from '@/evals/prod';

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
  const limit = Math.min(50, Math.max(1, Number(body.limit) || 12));
  const budgetInr = Math.min(10, Math.max(0.5, Number(body.budgetInr) || 10)); // hard cap: never more than ₹10 a run
  let roasts: Roast[];
  try {
    const [raw] = await upstash([['LRANGE', 'tele:roasts', 0, limit * 3]]) as [string[]];
    roasts = (raw ?? []).map(s => JSON.parse(s) as Roast).filter(r => (r.env ?? 'production') === (body.env || 'production')).slice(0, limit);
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
