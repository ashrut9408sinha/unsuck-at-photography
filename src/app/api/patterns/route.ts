import { NextRequest } from 'next/server';
import { analyzePatterns } from '@/lib/claude';
import { ImageAnalysis } from '@/types';

export async function POST(request: NextRequest) {
  try {
    const { analyses } = (await request.json()) as { analyses: ImageAnalysis[] };

    if (!analyses || analyses.length === 0) {
      return Response.json({ error: 'No analyses provided' }, { status: 400 });
    }

    const report = await analyzePatterns(analyses);
    return Response.json(report);
  } catch (err) {
    console.error('[patterns]', err);
    return Response.json({ error: 'Pattern analysis failed' }, { status: 500 });
  }
}
