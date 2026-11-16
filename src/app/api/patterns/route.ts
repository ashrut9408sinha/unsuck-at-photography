import { NextRequest, after } from 'next/server';
import { analyzePatterns } from '@/lib/claude';
import { trackSession } from '@/lib/analytics';
import { ImageAnalysis } from '@/types';

export async function POST(request: NextRequest) {
  // The old multi-photo flow is retired: closed in production so it can't be used to spend Gemini credit
  if (process.env.VERCEL_ENV === 'production') return Response.json({ error: 'Gone' }, { status: 410 });
  try {
    const { sessionId, analyses } = (await request.json()) as { sessionId: string; analyses: ImageAnalysis[] };

    if (!analyses || analyses.length === 0) {
      return Response.json({ error: 'No analyses provided' }, { status: 400 });
    }

    const report = await analyzePatterns(analyses);

    if (sessionId && report) {
      const { composition, exposure, color, sharpness, creativity } = report.scores;
      const overall = (composition + exposure + color + sharpness + creativity) / 5;
      after(() =>
        trackSession(sessionId, { composition, exposure, color, sharpness, creativity, overall })
      );
    }

    return Response.json(report);
  } catch (err) {
    console.error('[patterns]', err);
    return Response.json({ error: 'Pattern analysis failed' }, { status: 500 });
  }
}
