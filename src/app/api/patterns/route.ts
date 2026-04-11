import { NextRequest } from 'next/server';
import { analyzePatterns } from '@/lib/claude';
import { trackSession } from '@/lib/analytics';
import { ImageAnalysis, PatternReport } from '@/types';

export async function POST(request: NextRequest) {
  try {
    const { sessionId, analyses } = (await request.json()) as { sessionId: string; analyses: ImageAnalysis[] };

    if (!analyses || analyses.length === 0) {
      return Response.json({ error: 'No analyses provided' }, { status: 400 });
    }

    const report = await analyzePatterns(analyses);

    // Track session with scores (non-blocking)
    if (sessionId && report) {
      const avgComposition = report.scores.composition;
      const avgExposure = report.scores.exposure;
      const avgColor = report.scores.color;
      const avgSharpness = report.scores.sharpness;
      const avgCreativity = report.scores.creativity;
      const overallScore =
        (avgComposition + avgExposure + avgColor + avgSharpness + avgCreativity) / 5;

      trackSession(sessionId, {
        composition: avgComposition,
        exposure: avgExposure,
        color: avgColor,
        sharpness: avgSharpness,
        creativity: avgCreativity,
        overall: overallScore,
      });
    }

    return Response.json(report);
  } catch (err) {
    console.error('[patterns]', err);
    return Response.json({ error: 'Pattern analysis failed' }, { status: 500 });
  }
}
