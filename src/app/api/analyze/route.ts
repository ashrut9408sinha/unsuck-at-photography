import { NextRequest, after } from 'next/server';
import { analyzeImage } from '@/lib/claude';
import { trackPhoto, trackError } from '@/lib/analytics';
import { ExifData, ColorInfo, Intent, PersonaId } from '@/types';

export async function POST(request: NextRequest) {
  // The old multi-photo flow is retired: closed in production so it can't be used to spend Gemini credit
  if (process.env.VERCEL_ENV === 'production') return Response.json({ error: 'Gone' }, { status: 410 });
  let sessionId = 'unknown';
  try {
    const body = await request.json();
    const { imageId, fileName, base64, exif, colors, persona, intent } = body as {
      sessionId: string;
      imageId: string;
      fileName: string;
      base64: string;
      exif: ExifData;
      colors: ColorInfo;
      persona?: PersonaId;
      intent?: Intent;
    };
    sessionId = body.sessionId ?? 'unknown';

    if (!base64) {
      return Response.json({ error: 'No image data provided' }, { status: 400 });
    }

    const analysis = await analyzeImage(
      base64,
      exif ?? { hasExif: false },
      colors,
      fileName || imageId,
      persona,
      intent,
    );
    analysis.imageId = imageId;

    after(() => trackPhoto(sessionId));

    return Response.json(analysis);
  } catch (err) {
    console.error('[analyze]', err);
    after(() => trackError(sessionId));
    return Response.json({ error: 'Analysis failed' }, { status: 500 });
  }
}
