import Redis from 'ioredis';
import { after } from 'next/server';
import { estimateInr } from '@/lib/pricing';
import { CURRENT_JUDGE } from '@/evals/versions';

// What Studio's Go live tab reads: one row per Gemini call, one per roast, tagged with where it ran.
// Logging is fire-and-forget: it never delays a response and never throws into one.

const CALLS = 'tele:calls';
const ROASTS = 'tele:roasts';
const KEEP_CALLS = 2000;
const KEEP_ROASTS = 20000; // ~1.5 KB each; the photos themselves live in the Blob archive
const THUMB_TTL = 60 * 60 * 24 * 30; // small Redis thumbnail for a fast feed; the full photo is archived permanently

export const ENV = process.env.VERCEL_ENV || 'local';

let client: Redis | null = null;
function redis(): Redis | null {
  const url = process.env.REDIS_URL || process.env.KV_URL;
  if (!url) return null;
  if (!client) { client = new Redis(url, { maxRetriesPerRequest: 1 }); client.on('error', () => {}); }
  return client;
}

function later(fn: () => Promise<unknown>) {
  const run = () => fn().catch(err => console.error('[telemetry]', err?.message ?? err));
  try { after(run); } catch { void run(); } // outside a request: just run it
}

export interface CallRow { label: string; model: string; ms: number; tokensIn: number; tokensOut: number; thinking: number; ok: boolean; error?: string }

export function logCall(c: CallRow) {
  const row = { ts: Date.now(), env: ENV, ...c, inr: estimateInr(c.model, c.tokensIn, c.tokensOut + c.thinking) };
  later(async () => { const r = redis(); if (!r) return; await r.multi().lpush(CALLS, JSON.stringify(row)).ltrim(CALLS, 0, KEEP_CALLS - 1).exec(); });
}

export interface RoastRow {
  id: string; key?: string; persona: string; score: number; criteria?: Record<string, number>; roastLine?: string;
  fixes: Array<{ concept?: string; fix: string }>; praise?: string; move?: string; frame?: string; exif?: string; ms: number; photo?: string;
}

// The roast line comes from a separate (faster) call; Studio joins it to the roast by id
export function logRoastLine(id: string, line: string, persona: string) {
  later(async () => { const r = redis(); if (!r) return; await r.set(`tele:line:${id}:${persona}`, line.slice(0, 300)); });
}

// Same photo judged again (served from memory): count it on the original card instead of adding a new one
export function logRepeat(photoKey: string) {
  later(async () => { const r = redis(); if (!r) return; await r.multi().incr(`tele:repeat:${photoKey}`).expire(`tele:repeat:${photoKey}`, THUMB_TTL).exec(); });
}

export function logRoast(row: RoastRow, thumbB64?: string) {
  later(async () => {
    const r = redis(); if (!r) return;
    const m = r.multi().lpush(ROASTS, JSON.stringify({ ts: Date.now(), env: ENV, judge: CURRENT_JUDGE, ...row, thumb: !!thumbB64 })).ltrim(ROASTS, 0, KEEP_ROASTS - 1);
    if (thumbB64 && thumbB64.length < 80_000) m.set(`tele:thumb:${row.id}`, thumbB64, 'EX', THUMB_TTL);
    await m.exec();
  });
}
