import Redis from 'ioredis';
import { istDay } from '@/lib/events';
import type { ScoreArm } from '@/lib/scoreWeights';

// Each device's FIRST roast score, for Studio's Go live: does a harsh first score lose people? (D1/D7 by score band
// and by score-lift arm.) One field per device in a hash, written once (HSETNX). Production, real devices only.
let client: Redis | null = null;
const redis = () => {
  const url = process.env.REDIS_URL || process.env.KV_URL; if (!url) return null;
  if (!client) { client = new Redis(url, { maxRetriesPerRequest: 1 }); client.on('error', () => {}); }
  return client;
};

export type FirstScore = { raw: number; shown: number; arm: ScoreArm; day: string };

export async function logFirstScore(deviceId: string | null, raw: number, shown: number, arm: ScoreArm): Promise<void> {
  if (!deviceId || (process.env.VERCEL_ENV || 'local') !== 'production') return;
  const r = redis(); if (!r) return;
  try {
    if ((await r.hlen('a:firstscore')) > 200_000) return; // flood guard, as for a:first
    const v: FirstScore = { raw, shown, arm, day: istDay() };
    await r.hsetnx('a:firstscore', deviceId, JSON.stringify(v));
  } catch { /* analytics never breaks a roast */ }
}
