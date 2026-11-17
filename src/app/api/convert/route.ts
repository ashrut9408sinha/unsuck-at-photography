import { NextRequest, NextResponse } from 'next/server';
import sharp from 'sharp';
import { rateLimit } from '@/lib/guard';

// Converts photos the phone's browser can't open (TIFF, AVIF on older Safari, odd PNG/WebP/GIF variants) to JPEG.
// HEIC is converted on the phone (heic2any); RAW (DNG etc.) isn't supported. Vercel caps uploads at ~4.5 MB.
export const maxDuration = 30;
const MAX_BYTES = 4_400_000;

export async function POST(req: NextRequest) {
  const rl = await rateLimit(req, 'convert');
  if (!rl.ok) return NextResponse.json({ error: rl.error }, { status: rl.status });
  const buf = Buffer.from(await req.arrayBuffer());
  if (!buf.length) return NextResponse.json({ error: 'No photo' }, { status: 400 });
  if (buf.length > MAX_BYTES) return NextResponse.json({ error: 'That photo is too large to convert here. Export it as a JPEG first.' }, { status: 413 });
  try {
    const out = await sharp(buf, { failOn: 'none', limitInputPixels: 120_000_000 }).rotate()
      .resize(2048, 2048, { fit: 'inside', withoutEnlargement: true }).flatten({ background: '#ffffff' }).jpeg({ quality: 88 }).toBuffer();
    return new NextResponse(new Uint8Array(out), { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'This photo’s format isn’t supported (RAW files need exporting as JPEG first).' }, { status: 415 });
  }
}
