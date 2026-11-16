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
    const px = await sharp(Buffer.from(base64, 'base64')).rotate().resize(9, 8, { fit: 'fill' }).grayscale().raw().toBuffer();
    let bits = '';
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) bits += px[y * 9 + x] > px[y * 9 + x + 1] ? '1' : '0';
    return BigInt('0b' + bits).toString(16).padStart(16, '0');
  } catch { return null; }
}

const k = (key: string) => `${ENV}:crit:${key}`;

export async function cachedCritique(key: string | null): Promise<RoastDeep | null> {
  const r = redis(); if (!r || !key) return null;
  try { const s = await r.get(k(key)); return s ? JSON.parse(s) : null; } catch { return null; }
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
  if (r && key) { try { await r.set(k(key), JSON.stringify(deep), 'EX', TTL); await r.del(`${k(key)}:lock`); } catch { /* still return it */ } }
  return { deep, key, cached: false };
}

// The roast line is cached per photo and voice too, so a re-scan reads the same
export async function cachedLine(key: string | null, persona: string): Promise<string | null> {
  const r = redis(); if (!r || !key) return null;
  try { return await r.get(`${k(key)}:line:${persona}`); } catch { return null; }
}
export async function saveLine(key: string | null, persona: string, line: string) {
  const r = redis(); if (!r || !key || !line) return;
  try { await r.set(`${k(key)}:line:${persona}`, line, 'EX', TTL); } catch { /* best effort */ }
}
