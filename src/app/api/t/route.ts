import { NextRequest, NextResponse } from 'next/server';
import Redis from 'ioredis';
import { EVENTS, istDay } from '@/lib/events';
import { rateLimit } from '@/lib/guard';

// Product event sink. Per India-time day: who was active, how often each event happened, who did each event,
// plus the day each device was first seen (for new users and retention). Keys expire after 100 days.
const TTL = 60 * 60 * 24 * 100;
let client: Redis | null = null;
const redis = () => {
  const url = process.env.REDIS_URL || process.env.KV_URL; if (!url) return null;
  if (!client) { client = new Redis(url, { maxRetriesPerRequest: 1 }); client.on('error', () => {}); }
  return client;
};

export async function POST(req: NextRequest) {
  try {
    const { d, e } = await req.json();
    if (typeof d !== 'string' || !/^[0-9a-f-]{36}$/i.test(d) || typeof e !== 'string' || !(e in EVENTS)) return new NextResponse(null, { status: 204 });
    const env = process.env.VERCEL_ENV || 'local';
    if (env !== 'production') return new NextResponse(null, { status: 204 }); // only real traffic counts
    // Automated browsers (tests, bots) never count
    const ua = req.headers.get('user-agent') || '';
    if (/HeadlessChrome|Playwright|puppeteer|bot|crawler|spider/i.test(ua)) return new NextResponse(null, { status: 204 });
    const r = redis(); if (!r) return new NextResponse(null, { status: 204 });
    if (!(await rateLimit(req, 'events')).ok) return new NextResponse(null, { status: 204 });
    const day = istDay();
    if ((await r.hlen('a:first')) > 200_000) return new NextResponse(null, { status: 204 }); // flood guard on the one growing key
    await r.multi()
      .sadd(`a:dau:${day}`, d).expire(`a:dau:${day}`, TTL)
      .hsetnx('a:first', d, day)
      .hsetnx('a:platform', d, /iPhone|iPad/.test(ua) ? 'iphone' : /Android/.test(ua) ? 'android' : /Mac|Windows|Linux/.test(ua) ? 'desktop' : 'other')
      .hincrby(`a:ev:${day}`, e, 1).expire(`a:ev:${day}`, TTL)
      .sadd(`a:eu:${day}:${e}`, d).expire(`a:eu:${day}:${e}`, TTL)
      .exec();
  } catch { /* never fail the beacon */ }
  return new NextResponse(null, { status: 204 });
}
