import Redis from 'ioredis';

const DAY_SECONDS = 86400;
const DAY_TTL = DAY_SECONDS * 90; // 90 days

let _client: Redis | null = null;

function getClient(): Redis {
  if (!_client) {
    _client = new Redis((process.env.REDIS_URL || process.env.KV_URL)!);
    _client.on('error', (err) => console.error('[redis] connection error:', err));
  }
  return _client;
}

function getDateKey(date: Date = new Date()): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}${m}${d}`;
}

function toNum(val: string | null): number {
  return val ? parseInt(val, 10) || 0 : 0;
}

export async function trackPhoto(sessionId: string): Promise<void> {
  try {
    const redis = getClient();
    const dateKey = getDateKey();
    await Promise.all([
      redis.incr('stats:photos:total'),
      redis.incr(`stats:photos:daily:${dateKey}`),
      redis.expire(`stats:photos:daily:${dateKey}`, DAY_TTL),
      redis.pfadd('stats:users:all', sessionId),
      redis.pfadd(`stats:users:daily:${dateKey}`, sessionId),
      redis.expire(`stats:users:daily:${dateKey}`, DAY_TTL),
    ]);
  } catch (err) {
    console.error('[analytics] trackPhoto error:', err);
  }
}

export async function trackSession(
  sessionId: string,
  scores: { composition: number; exposure: number; color: number; sharpness: number; creativity: number; overall: number }
): Promise<void> {
  try {
    const redis = getClient();
    const dateKey = getDateKey();
    const scoreEntry = JSON.stringify({
      ts: Date.now(),
      avgScore: scores.overall,
      composition: scores.composition,
      exposure: scores.exposure,
      color: scores.color,
      sharpness: scores.sharpness,
      creativity: scores.creativity,
    });

    await Promise.all([
      redis.incr('stats:sessions:total'),
      redis.incr(`stats:sessions:daily:${dateKey}`),
      redis.expire(`stats:sessions:daily:${dateKey}`, DAY_TTL),
      redis.pfadd('stats:users:all', sessionId),
      redis.pfadd(`stats:users:daily:${dateKey}`, sessionId),
      redis.expire(`stats:users:daily:${dateKey}`, DAY_TTL),
      redis.lpush('stats:scores:recent', scoreEntry),
      redis.ltrim('stats:scores:recent', 0, 499),
    ]);
  } catch (err) {
    console.error('[analytics] trackSession error:', err);
  }
}

export async function trackError(sessionId: string): Promise<void> {
  try {
    const redis = getClient();
    await Promise.all([
      redis.incr('stats:errors:total'),
      redis.pfadd('stats:users:all', sessionId),
    ]);
  } catch (err) {
    console.error('[analytics] trackError error:', err);
  }
}

export interface Stats {
  totalPhotos: number;
  totalSessions: number;
  totalErrors: number;
  uniqueUsers: number;
  todayPhotos: number;
  todaySessions: number;
  todayUsers: number;
  last7Days: Array<{ date: string; photos: number; sessions: number; users: number }>;
  avgScore: number;
  scoreDistribution: {
    composition: number;
    exposure: number;
    color: number;
    sharpness: number;
    creativity: number;
  };
}

export async function getStats(): Promise<Stats> {
  try {
    const redis = getClient();
    const today = getDateKey();
    const todayDate = new Date();
    const last7Days: Array<{ date: string; photos: number; sessions: number; users: number }> = [];

    const [totalPhotos, totalSessions, totalErrors, uniqueUsers, todayPhotos, todaySessions, todayUsers] =
      await Promise.all([
        redis.get('stats:photos:total').then(toNum),
        redis.get('stats:sessions:total').then(toNum),
        redis.get('stats:errors:total').then(toNum),
        redis.pfcount('stats:users:all'),
        redis.get(`stats:photos:daily:${today}`).then(toNum),
        redis.get(`stats:sessions:daily:${today}`).then(toNum),
        redis.pfcount(`stats:users:daily:${today}`),
      ]);

    for (let i = 6; i >= 0; i--) {
      const date = new Date(todayDate);
      date.setUTCDate(date.getUTCDate() - i);
      const dateKey = getDateKey(date);
      const [photos, sessions, users] = await Promise.all([
        redis.get(`stats:photos:daily:${dateKey}`).then(toNum),
        redis.get(`stats:sessions:daily:${dateKey}`).then(toNum),
        redis.pfcount(`stats:users:daily:${dateKey}`),
      ]);
      last7Days.push({ date: dateKey, photos, sessions, users: Number(users) });
    }

    const recentScoresRaw = await redis.lrange('stats:scores:recent', 0, 499);
    const recentScores = recentScoresRaw
      .map((s) => { try { return JSON.parse(s); } catch { return null; } })
      .filter(Boolean);

    let avgScore = 0;
    let compositionAvg = 0;
    let exposureAvg = 0;
    let colorAvg = 0;
    let sharpnessAvg = 0;
    let creativityAvg = 0;

    if (recentScores.length > 0) {
      avgScore = recentScores.reduce((sum: number, s: { avgScore: number }) => sum + s.avgScore, 0) / recentScores.length;
      compositionAvg = recentScores.reduce((sum: number, s: { composition: number }) => sum + s.composition, 0) / recentScores.length;
      exposureAvg = recentScores.reduce((sum: number, s: { exposure: number }) => sum + s.exposure, 0) / recentScores.length;
      colorAvg = recentScores.reduce((sum: number, s: { color: number }) => sum + s.color, 0) / recentScores.length;
      sharpnessAvg = recentScores.reduce((sum: number, s: { sharpness: number }) => sum + s.sharpness, 0) / recentScores.length;
      creativityAvg = recentScores.reduce((sum: number, s: { creativity: number }) => sum + s.creativity, 0) / recentScores.length;
    }

    return {
      totalPhotos,
      totalSessions,
      totalErrors,
      uniqueUsers: Number(uniqueUsers),
      todayPhotos,
      todaySessions,
      todayUsers: Number(todayUsers),
      last7Days,
      avgScore,
      scoreDistribution: {
        composition: compositionAvg,
        exposure: exposureAvg,
        color: colorAvg,
        sharpness: sharpnessAvg,
        creativity: creativityAvg,
      },
    };
  } catch (err) {
    console.error('[analytics] getStats error:', err);
    return {
      totalPhotos: 0,
      totalSessions: 0,
      totalErrors: 0,
      uniqueUsers: 0,
      todayPhotos: 0,
      todaySessions: 0,
      todayUsers: 0,
      last7Days: [],
      avgScore: 0,
      scoreDistribution: { composition: 0, exposure: 0, color: 0, sharpness: 0, creativity: 0 },
    };
  }
}
