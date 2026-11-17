import Redis from 'ioredis';
import sharp from 'sharp';
import { createHash } from 'node:crypto';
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

// The cache key is an EXACT hash of the image bytes (the app always sends the same bytes for the same photo).
// Re-saved copies are matched separately: dHash nominates candidates, and a 32×32 pixel correlation must confirm.
export async function photoKey(base64: string): Promise<string | null> {
  try { return createHash('sha256').update(base64).digest('hex').slice(0, 32); } catch { return null; }
}

// 32×32 grayscale normalised to zero mean / unit variance (brightness-proof), plus colourfulness,
// so a black-and-white edit never counts as the same photo as its colour original
type Sig = { v: number[]; c: number };
async function signature(base64: string): Promise<Sig | null> {
  try {
    const { data } = await sharp(Buffer.from(base64, 'base64')).rotate().resize(32, 32, { fit: 'fill' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const gray: number[] = []; let chroma = 0;
    for (let i = 0; i < data.length; i += 3) {
      const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
      gray.push(0.299 * r + 0.587 * g + 0.114 * b); chroma += (Math.max(r, g, b) - Math.min(r, g, b)) / 255;
    }
    const m = gray.reduce((a, b) => a + b, 0) / gray.length;
    const sd = Math.sqrt(gray.reduce((a, b) => a + (b - m) ** 2, 0) / gray.length) || 1;
    return { v: gray.map(x => Math.round(((x - m) / sd) * 100) / 100), c: Math.round((chroma / gray.length) * 1000) / 1000 };
  } catch { return null; }
}
const correlation = (a: number[], b: number[]) => a.reduce((s, x, i) => s + x * (b[i] ?? 0), 0) / a.length;
const SAME_COLOUR = 0.05; // colourfulness 0 (B&W) … ~0.4 (vivid); copies differ by ~0.01
const SAME_PHOTO = 0.93; // unrelated photos, even two dark ones, correlate far lower

async function dhash(base64: string): Promise<string | null> {
  try {
    // Shrink to 64×64 and soften first, so JPEG noise and resize differences don't flip bits
    const small = await sharp(Buffer.from(base64, 'base64')).rotate().resize(64, 64, { fit: 'fill' }).grayscale().blur(1.2).toBuffer();
    const px = await sharp(small).resize(9, 8, { fit: 'fill' }).raw().toBuffer();
    let bits = '';
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) bits += px[y * 9 + x] > px[y * 9 + x + 1] ? '1' : '0';
    return BigInt('0b' + bits).toString(16).padStart(16, '0');
  } catch { return null; }
}

// v2 namespace: the v1 cache (tolerant dHash only) could return another photo's critique; it is never read again
const k = (key: string) => `${ENV}:crit5:${key}`;

// Re-saved or resized copies (e.g. forwarded on WhatsApp) can flip a few fingerprint bits, so lookups are tolerant:
// the 64 bits are split into 4 bands; a stored photo sharing any band is a candidate, and it matches if ≤ 6 bits differ.
const BANDS = 4, MAX_DIST = 12; // dHash only nominates candidates now; the pixel correlation decides
const bandsOf = (dh: string) => Array.from({ length: BANDS }, (_, i) => `${ENV}:crit5:band:${i}:${dh.slice(i * 4, i * 4 + 4)}`);
const hamming = (a: string, b: string) => { let n = 0; for (let i = 0; i < a.length; i++) { let x = parseInt(a[i], 16) ^ parseInt(b[i] ?? '0', 16); while (x) { n += x & 1; x >>= 1; } } return n; };

// Exact key first; otherwise a re-saved copy: candidates by dHash, confirmed by pixel correlation
async function resolveKey(r: Redis, key: string, base64?: string): Promise<string | null> {
  if (await r.exists(k(key))) return key;
  if (!base64) return null;
  const [dh, sig] = await Promise.all([dhash(base64), signature(base64)]);
  if (!dh || !sig) return null;
  const cands = new Set<string>();
  for (const members of await Promise.all(bandsOf(dh).map(b => r.smembers(b)))) members.forEach(m => cands.add(m));
  let best: string | null = null, bestC = SAME_PHOTO;
  for (const c of cands) {
    const [cdh, ckey] = c.split('|'); if (!cdh || !ckey || hamming(cdh, dh) > MAX_DIST) continue;
    const raw = await r.get(`${k(ckey)}:sig`); if (!raw) continue;
    const other = JSON.parse(raw) as Sig; if (!other.v || Math.abs(other.c - sig.c) > SAME_COLOUR) continue;
    const cc = correlation(sig.v, other.v); if (cc >= bestC) { best = ckey; bestC = cc; }
  }
  return best;
}

export async function cachedCritique(key: string | null, base64?: string): Promise<RoastDeep | null> {
  const r = redis(); if (!r || !key) return null;
  try { const real = await resolveKey(r, key, base64); if (!real) return null; const s = await r.get(k(real)); return s ? JSON.parse(s) : null; } catch { return null; }
}

// Score a photo once. Concurrent requests for the same photo (wait screen + battle) share one model call.
export async function scorePhoto(base64: string, opts: { persona?: 'friend' | 'editor'; exif?: ExifData; key?: string | null } = {}): Promise<{ deep: RoastDeep; key: string | null; cached: boolean }> {
  const key = opts.key !== undefined ? opts.key : await photoKey(base64);
  const hit = await cachedCritique(key, base64); if (hit) return { deep: hit, key, cached: true };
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
      const [dh, sig] = await Promise.all([dhash(base64), signature(base64)]);
      const m = r.multi().set(k(key), JSON.stringify(deep), 'EX', TTL).del(`${k(key)}:lock`);
      if (dh && sig) { m.set(`${k(key)}:sig`, JSON.stringify(sig), 'EX', TTL); for (const b of bandsOf(dh)) m.sadd(b, `${dh}|${key}`).expire(b, TTL); }
      await m.exec();
    } catch { /* still return it */ }
  }
  return { deep, key, cached: false };
}

// The roast line is cached per photo and voice too, so a re-scan reads the same
export async function cachedLine(key: string | null, persona: string, base64?: string): Promise<string | null> {
  const r = redis(); if (!r || !key) return null;
  try { const real = (await resolveKey(r, key, base64)) ?? key; return await r.get(`${k(real)}:line:${persona}`); } catch { return null; }
}
export async function saveLine(key: string | null, persona: string, line: string) {
  const r = redis(); if (!r || !key || !line) return;
  try { await r.set(`${k(key)}:line:${persona}`, line, 'EX', TTL); } catch { /* best effort */ }
}
