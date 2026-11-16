import { NextRequest, NextResponse, after } from 'next/server';
import fs from 'node:fs/promises';
import { roastFast, roastDeep, roastAdjust, isQuotaError, RoastDeep } from '@/lib/claude';
import { trackPhoto, trackError } from '@/lib/analytics';
import { PersonaId } from '@/types';

export const maxDuration = 60;

// Demo photo for /roast?demo=1 — local development only, never served in production
const DEMO_PHOTO = process.env.ROAST_DEMO_PHOTO;

export async function GET(req: NextRequest) {
  if (process.env.NODE_ENV === 'production' || !DEMO_PHOTO || req.nextUrl.searchParams.get('demo') !== 'photo') {
    return new NextResponse(null, { status: 404 });
  }
  try {
    return new NextResponse(new Uint8Array(await fs.readFile(DEMO_PHOTO)), { headers: { 'Content-Type': 'image/jpeg' } });
  } catch {
    return new NextResponse(null, { status: 404 });
  }
}

export async function POST(req: NextRequest) {
  let sessionId = 'unknown';
  try {
    const body = await req.json();
    sessionId = typeof body.sessionId === 'string' ? body.sessionId : 'unknown';
    const persona = (body.persona === 'editor' ? 'editor' : 'friend') as PersonaId;

    if (body.action === 'fast' || body.action === 'deep') {
      if (typeof body.base64 !== 'string' || !body.base64) {
        return NextResponse.json({ error: 'No photo' }, { status: 400 });
      }
      if (body.action === 'fast') return NextResponse.json(await roastFast(body.base64, persona));
      const deep = await roastDeep(body.base64, persona, body.exif && typeof body.exif === 'object' ? body.exif : undefined);
      after(() => trackPhoto(sessionId));
      return NextResponse.json(deep);
    }

    if (body.action === 'adjust') {
      const deep = body.deep as RoastDeep;
      const answers = Array.isArray(body.answers) ? body.answers.slice(0, 3) : [];
      if (!deep || typeof deep.score !== 'number' || answers.length === 0) {
        return NextResponse.json({ error: 'Nothing to adjust' }, { status: 400 });
      }
      return NextResponse.json(await roastAdjust(deep, answers, String(body.roastLine ?? '')));
    }

    return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
  } catch (err) {
    console.error('[roast]', err);
    after(() => trackError(sessionId));
    if (isQuotaError(err)) {
      return NextResponse.json({ error: 'The Judge is taking a break. Try again in a bit.' }, { status: 503 });
    }
    return NextResponse.json({ error: 'The Judge tripped up. Try again.' }, { status: 500 });
  }
}
