import { NextRequest } from 'next/server';
import { analyzeImage } from '@/lib/claude';
import { ExifData, ColorInfo } from '@/types';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { imageId, fileName, base64, exif, colors } = body as {
      imageId: string;
      fileName: string;
      base64: string;
      exif: ExifData;
      colors: ColorInfo;
    };

    if (!base64) {
      return Response.json({ error: 'No image data provided' }, { status: 400 });
    }

    const analysis = await analyzeImage(base64, exif ?? { hasExif: false }, colors, fileName || imageId);
    analysis.imageId = imageId;

    return Response.json(analysis);
  } catch (err) {
    console.error('[analyze]', err);
    return Response.json({ error: 'Analysis failed' }, { status: 500 });
  }
}
