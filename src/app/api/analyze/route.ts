import { NextRequest } from 'next/server';
import { analyzeImage } from '@/lib/claude';
import { trackPhoto, trackError } from '@/lib/analytics';
import { ExifData, ColorInfo } from '@/types';

export async function POST(request: NextRequest) {
  let sessionId = 'unknown';
  try {
    const body = await request.json();
    const { imageId, fileName, base64, exif, colors } = body as {
      sessionId: string;
      imageId: string;
      fileName: string;
      base64: string;
      exif: ExifData;
      colors: ColorInfo;
    };
    sessionId = body.sessionId ?? 'unknown';

    if (!base64) {
      return Response.json({ error: 'No image data provided' }, { status: 400 });
    }

    const analysis = await analyzeImage(base64, exif ?? { hasExif: false }, colors, fileName || imageId);
    analysis.imageId = imageId;

    // Track analytics (non-blocking)
    trackPhoto(sessionId);

    return Response.json(analysis);
  } catch (err) {
    console.error('[analyze]', err);
    // Track error (non-blocking)
    trackError(sessionId);
    return Response.json({ error: 'Analysis failed' }, { status: 500 });
  }
}
