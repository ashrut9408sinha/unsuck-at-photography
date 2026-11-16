import Redis from 'ioredis';
import sharp from 'sharp';
import { roastDeep, RoastDeep } from '@/lib/claude';
import type { ExifData } from '@/types';

// ONE score per photo, everywhere (roast, battle wait screen, both sides of a battle verdict):
// the same critique model and formula at temperature 0, remembered by a visual fingerprint of the photo.
// The fingerprint is a 64-bit difference hash computed HERE from the pixels (not sent by the phone, so it can't be forged),
// and it survives resizing and re-saving, so a re-scan returns the identical critique, instantly and free.

const ENV = process.env.VERCEL_ENV || 'local';
const TTL = 60 * 60 * 24 * 30;
let client: Redis | null = null;
const redis = () => {
  const url = process.env.REDIS_URL || process.env.KV_URL; if (!url) return null;
  if (!client) { client = new Redis(url, { maxRetriesPerRequest: 1, connectTimeout: 2000 }); client.on('error', () => {}); }
  return client;
};

export async function photoKey(base64: string): Promise<string | null> {
  try {
    // Shrink to 64×64 and soften first, so JPEG noise and resize differences don't flip bits
    const small = await sharp(Buffer.from(base64, 'base64')).rotate().resize(64, 64, { fit: 'fill' }).grayscale().blur(1.2).toBuffer();
    const px = await sharp(small).resize(9, 8, { fit: 'fill' }).raw().toBuffer();
    let bits = '';
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) bits += px[y * 9 + x] > px[y * 9 + x + 1] ? '1' : '0';
    return BigInt('0b' + bits).toString(16).padStart(16, '0');
  } catch { return null; }
}

const k = (key: string) => `${ENV}:crit:${key}`;

// Re-saved or resized copies (e.g. forwarded on WhatsApp) can flip a few fingerprint bits, so lookups are tolerant:
// the 64 bits are split into 4 bands; a stored photo sharing any band is a candidate, and it matches if ≤ 6 bits differ.
const BANDS = 4, MAX_DIST = 10; // different photos differ by ~32 of 64 bits; copies by a handful
const bandsOf = (key: string) => Array.from({ length: BANDS }, (_, i) => `${ENV}:crit:band:${i}:${key.slice(i * 4, i * 4 + 4)}`);
const hamming = (a: string, b: string) => { let n = 0; for (let i = 0; i < a.length; i++) { let x = parseInt(a[i], 16) ^ parseInt(b[i] ?? '0', 16); while (x) { n += x & 1; x >>= 1; } } return n; };

async function resolveKey(r: Redis, key: string): Promise<string | null> {
  if (await r.exists(k(key))) return key;
  const cands = new Set<string>();
  for (const members of await Promise.all(bandsOf(key).map(b => r.smembers(b)))) members.forEach(m => cands.add(m));
  let best: string | null = null, bestD = MAX_DIST + 1;
  for (const c of cands) { const d = hamming(c, key); if (d < bestD) { best = c; bestD = d; } }
  return best;
}

export async function cachedCritique(key: string | null): Promise<RoastDeep | null> {
  const r = redis(); if (!r || !key) return null;
  try { const real = await resolveKey(r, key); if (!real) return null; const s = await r.get(k(real)); return s ? JSON.parse(s) : null; } catch { return null; }
}

// Score a photo once. Concurrent requests for the same photo (wait screen + battle) share one model call.
export async function scorePhoto(base64: string, opts: { persona?: 'friend' | 'editor'; exif?: ExifData; key?: string | null } = {}): Promise<{ deep: RoastDeep; key: string | null; cached: boolean }> {
  const key = opts.key !== undefined ? opts.key : await photoKey(base64);
  const hit = await cachedCritique(key); if (hit) return { deep: hit, key, cached: true };
  const r = redis();
  if (r && key) {
    const lock = `${k(key)}:lock`;
    const mine = await r.set(lock, '1', 'EX', 60, 'NX').catch(() => 'OK');
    if (!mine) { // someone else is scoring this photo right now: wait for their answer (up to ~25 s)
      for (let i = 0; i < 50; i++) { await new Promise(res => setTimeout(res, 500)); const h = await cachedCritique(key); if (h) return { deep: h, key, cached: true }; }
    }
  }
  const deep = await roastDeep(base64, opts.persona, opts.exif);
  if (r && key) {
    try {
      const m = r.multi().set(k(key), JSON.stringify(deep), 'EX', TTL).del(`${k(key)}:lock`);
      for (const b of bandsOf(key)) m.sadd(b, key).expire(b, TTL);
      await m.exec();
    } catch { /* still return it */ }
  }
  return { deep, key, cached: false };
}

// The roast line is cached per photo and voice too, so a re-scan reads the same
export async function cachedLine(key: string | null, persona: string): Promise<string | null> {
  const r = redis(); if (!r || !key) return null;
  try { const real = (await resolveKey(r, key)) ?? key; return await r.get(`${k(real)}:line:${persona}`); } catch { return null; }
}
export async function saveLine(key: string | null, persona: string, line: string) {
  const r = redis(); if (!r || !key || !line) return;
  try { await r.set(`${k(key)}:line:${persona}`, line, 'EX', TTL); } catch { /* best effort */ }
}
