import Redis from 'ioredis';
import { NextRequest } from 'next/server';
import { istDay } from '@/lib/events';

// Protects the Gemini bill and the database from scripted abuse.
//  1. Spend caps: every Gemini action RESERVES its estimated cost before it runs (so a burst can't race past the
//     cap), against a daily and an hourly budget. Over budget → a friendly "the Judge is resting" until it resets.
//  2. Rate limits: generous per network (Jio/Airtel share IPs), tighter per device.
// Fails open if Redis is unreachable (battles would be down anyway); the prepaid Gemini balance is the last backstop.

const ENV = process.env.VERCEL_ENV || 'local';
const DAILY_CAP = Number(process.env.GEMINI_DAILY_CAP_INR) || 300;
const HOURLY_CAP = Number(process.env.GEMINI_HOURLY_CAP_INR) || 80;

// Estimated ₹ per action (from Go live's measured costs, rounded up)
export const EST_INR = { 'roast-deep': 1.1, 'roast-fast': 0.08, 'roast-adjust': 0.03, battle: 0.35, compare: 0.35, legacy: 1.2 } as const;
export type GeminiAction = keyof typeof EST_INR;

// [per network per hour, per device per hour]
const LIMITS: Record<string, [number, number]> = {
  'roast-deep': [40, 12], 'roast-fast': [120, 40], 'roast-adjust': [80, 24], battle: [60, 20], compare: [60, 20], legacy: [10, 4],
  'battle-create': [40, 15], 'battle-read': [600, 300], events: [900, 400], convert: [40, 15],
};

let client: Redis | null = null;
function redis(): Redis | null {
  const url = process.env.REDIS_URL || process.env.KV_URL; if (!url) return null;
  if (!client) { client = new Redis(url, { maxRetriesPerRequest: 1, connectTimeout: 2000 }); client.on('error', () => {}); }
  return client;
}

export function clientIp(req: NextRequest): string {
  // Vercel sets x-vercel-forwarded-for itself; x-forwarded-for's first entry is the fallback
  return (req.headers.get('x-vercel-forwarded-for') || req.headers.get('x-forwarded-for') || 'unknown').split(',')[0].trim().slice(0, 64);
}
export const deviceOf = (req: NextRequest) => { const d = req.headers.get('x-unsuck-did') || ''; return /^[0-9a-f-]{36}$/i.test(d) ? d : null; };
const hourKey = () => new Date().toISOString().slice(0, 13);

export type GuardResult = { ok: true } | { ok: false; status: number; error: string };
const RESTING: GuardResult = { ok: false, status: 503, error: 'The Judge is resting for a bit. Try again later.' };
const SLOW_DOWN: GuardResult = { ok: false, status: 429, error: 'Easy, champ. Too many photos too fast. Try again in a few minutes.' };

async function overLimit(r: Redis, scope: string, id: string, limit: number): Promise<boolean> {
  const key = `${ENV}:rl:${scope}:${id}:${hourKey()}`;
  const [[, n]] = (await r.multi().incr(key).expire(key, 3700).exec()) as [[unknown, number], unknown];
  return n > limit;
}

// Rate limit only (no spend): battle create/read, analytics events
export async function rateLimit(req: NextRequest, kind: keyof typeof LIMITS): Promise<GuardResult> {
  const r = redis(); if (!r) return { ok: true };
  try {
    const [ipMax, devMax] = LIMITS[kind];
    if (await overLimit(r, kind, clientIp(req), ipMax)) return SLOW_DOWN;
    const d = deviceOf(req); if (d && await overLimit(r, `${kind}:d`, d, devMax)) return SLOW_DOWN;
    return { ok: true };
  } catch { return { ok: true }; }
}

// Before every Gemini call: rate limits, then reserve the estimated cost against the day and hour budgets
export async function guardGemini(req: NextRequest, action: GeminiAction): Promise<GuardResult> {
  const r = redis(); if (!r) return { ok: true };
  try {
    const rl = await rateLimit(req, action); if (!rl.ok) return rl;
    const dayKey = `${ENV}:spend:day:${istDay()}`, hKey = `${ENV}:spend:hour:${hourKey()}`;
    const est = EST_INR[action];
    const res = await r.multi().incrbyfloat(dayKey, est).expire(dayKey, 3 * 86400).incrbyfloat(hKey, est).expire(hKey, 7200).exec();
    const day = Number(res?.[0]?.[1] ?? 0), hour = Number(res?.[2]?.[1] ?? 0);
    if (day > DAILY_CAP || hour > HOURLY_CAP) {
      await r.multi().incrbyfloat(dayKey, -est).incrbyfloat(hKey, -est).exec(); // refused calls don't count
      return RESTING;
    }
    return { ok: true };
  } catch { return { ok: true }; }
}

// For Go live: today's reserved spend against the caps
export async function spendStatus(): Promise<{ day: number; hour: number; dailyCap: number; hourlyCap: number }> {
  const r = redis(); let day = 0, hour = 0;
  try { if (r) { const [a, b] = await r.mget(`${ENV}:spend:day:${istDay()}`, `${ENV}:spend:hour:${hourKey()}`); day = Number(a) || 0; hour = Number(b) || 0; } } catch { /* zeros */ }
  return { day, hour, dailyCap: DAILY_CAP, hourlyCap: HOURLY_CAP };
}

// Input hygiene shared by routes
export const MAX_IMAGE_B64 = 1_600_000; // ≈ 1.2 MB JPEG; the app sends ≤ 1024 px (~200 KB)
export const cleanId = (v: unknown, fallback = 'anon') => (typeof v === 'string' && /^[\w-]{1,64}$/.test(v) ? v : fallback);
export const clip = (v: unknown, n: number) => (typeof v === 'string' ? v.slice(0, n) : undefined);
