import { archivePhoto, archiveRecord } from '@/lib/archive';
import { NextRequest, NextResponse, after } from 'next/server';
import fs from 'node:fs/promises';
import { roastFast, roastAdjust, isQuotaError, RoastDeep } from '@/lib/claude';
import { trackPhoto, trackError } from '@/lib/analytics';
import { logRoast, logRoastLine, logRepeat } from '@/lib/telemetry';
import { guardGemini, cleanId, clip, MAX_IMAGE_B64, deviceOf } from '@/lib/guard';
import { scoreArm, shownScore } from '@/lib/scoreWeights';
import { logFirstScore } from '@/lib/scoreLog';
import { photoKey, cachedCritique, scorePhoto, cachedLine, saveLine } from '@/lib/photoScore';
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
    sessionId = cleanId(body.sessionId, 'unknown');
    const persona = (body.persona === 'editor' ? 'editor' : 'friend') as PersonaId;

    if (body.action === 'fast' || body.action === 'deep') {
      if (typeof body.base64 !== 'string' || !body.base64) {
        return NextResponse.json({ error: 'No photo' }, { status: 400 });
      }
      if (body.base64.length > MAX_IMAGE_B64) return NextResponse.json({ error: 'That photo is too big.' }, { status: 413 });
      // Same photo → same answer: a fingerprint of the pixels finds earlier results (no Gemini call, no spend)
      const key = await photoKey(body.base64);
      const hit = body.action === 'fast' ? await cachedLine(key, persona, body.base64) : await cachedCritique(key, body.base64);
      if (!hit) {
        const g = await guardGemini(req, body.action === 'fast' ? 'roast-fast' : 'roast-deep');
        if (!g.ok) return NextResponse.json({ error: g.error }, { status: g.status });
      }
      if (body.action === 'fast' && typeof hit === 'string') {
        const cachedFast = JSON.parse(hit);
        if (cachedFast.roastLine) logRoastLine(sessionId, cachedFast.roastLine, persona);
        return NextResponse.json(cachedFast);
      }
      if (body.action === 'fast') {
        const fast = await roastFast(body.base64, persona);
        if (fast.roastLine) { logRoastLine(sessionId, fast.roastLine, persona); saveLine(key, persona, JSON.stringify(fast)); }
        return NextResponse.json(fast);
      }
      const started = Date.now();
      const e = body.exif && typeof body.exif === 'object' ? body.exif : null;
      const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
      const exif = e ? { hasExif: !!e.hasExif, iso: num(e.iso), aperture: num(e.aperture), focalLength: num(e.focalLength), shutterSpeedRaw: num(e.shutterSpeedRaw), shutterSpeed: clip(e.shutterSpeed, 12), camera: clip(e.camera, 40), lens: clip(e.lens, 40), takenAt: clip(e.takenAt, 5) } : undefined;
      const { deep, cached } = await scorePhoto(body.base64, { persona, exif, key });
      after(() => trackPhoto(sessionId));
      // For Studio's Go live tab: the critique, plus a small thumbnail kept 30 days (once per photo; repeats only count)
      const internal = req.headers.get('x-unsuck-internal') === '1'; // test scripts: never stored as a user roast
      if (internal) { /* not logged */ } else if (cached && key) logRepeat(key); else logRoast({
        photo: archivePhoto('roasts', sessionId, body.base64),
        id: sessionId, key: key ?? undefined, persona, score: deep.score, criteria: deep.criteria, roastLine: clip(body.roastLine, 300),
        fixes: deep.fixes.map(f => ({ concept: f.concept, fix: f.fix })), praise: deep.praise,
        move: deep.move ? `${deep.move.action} ${deep.move.dir}` : undefined, frame: deep.frame?.technique,
        exif: exif?.hasExif ? [exif.shutterSpeed, exif.iso && `ISO ${exif.iso}`, exif.aperture && `f/${exif.aperture}`, exif.focalLength && `${exif.focalLength}mm`, exif.takenAt].filter(Boolean).join(' · ') : undefined,
        ms: cached ? 0 : Date.now() - started,
      }, typeof body.thumb === 'string' && body.thumb.length < 80_000 ? body.thumb : undefined);
      if (!internal && !(cached && key)) archiveRecord('roasts', sessionId, { ts: Date.now(), env: process.env.VERCEL_ENV || 'local', persona, key, exif, deep });
      // Shown score: the raw score through the lift, per the device's A/B arm (the stored critique stays raw)
      const device = deviceOf(req), arm = scoreArm(device), shown = shownScore(deep.score, arm);
      if (!internal) after(() => logFirstScore(device, deep.score, shown, arm));
      return NextResponse.json({ ...deep, score: shown, rawScore: deep.score, arm });
    }

    if (body.action === 'adjust') {
      // Only the fields the re-score needs, all size-capped (this text goes into a prompt)
      const d = body.deep as Partial<RoastDeep> | undefined;
      const answers = (Array.isArray(body.answers) ? body.answers : []).slice(0, 3)
        .map((a: { question?: unknown; answer?: unknown }) => ({ question: clip(a?.question, 200) ?? '', answer: clip(a?.answer, 200) ?? '' }))
        .filter((a: { answer: string }) => a.answer);
      if (!d || typeof d.score !== 'number' || !Number.isFinite(d.score) || answers.length === 0) {
        return NextResponse.json({ error: 'Nothing to adjust' }, { status: 400 });
      }
      const g = await guardGemini(req, 'roast-adjust');
      if (!g.ok) return NextResponse.json({ error: g.error }, { status: g.status });
      const deep = { score: Math.min(10, Math.max(1, d.score)), fixes: (Array.isArray(d.fixes) ? d.fixes : []).slice(0, 1).map(f => ({ observation: clip(f?.observation, 300) ?? '', fix: clip(f?.fix, 300) ?? '' })), skills: { composition: 5, exposure: 5, color: 5, sharpness: 5, creativity: 5 } } as RoastDeep;
      return NextResponse.json(await roastAdjust(deep, answers, clip(body.roastLine, 300) ?? ''));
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
