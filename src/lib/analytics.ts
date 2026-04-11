import { kv } from '@vercel/kv';

const DAY_SECONDS = 86400;
const DAY_TTL = DAY_SECONDS * 90; // 90 days

function getDateKey(date: Date = new Date()): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}${m}${d}`;
}

export async function trackPhoto(sessionId: string): Promise<void> {
  try {
    const dateKey = getDateKey();
    await Promise.all([
      kv.incr('stats:photos:total'),
      kv.incr(`stats:photos:daily:${dateKey}`),
      kv.expire(`stats:photos:daily:${dateKey}`, DAY_TTL),
      kv.pfadd('stats:users:all', sessionId),
      kv.pfadd(`stats:users:daily:${dateKey}`, sessionId),
      kv.expire(`stats:users:daily:${dateKey}`, DAY_TTL),
    ]);
  } catch (err) {
    // Silently fail — KV not configured or network error
    console.error('[analytics] trackPhoto error:', err);
  }
}

export async function trackSession(
  sessionId: string,
  scores: { composition: number; exposure: number; color: number; sharpness: number; creativity: number; overall: number }
): Promise<void> {
  try {
    const dateKey = getDateKey();
    const scoreEntry = {
      ts: Date.now(),
      avgScore: scores.overall,
      composition: scores.composition,
      exposure: scores.exposure,
      color: scores.color,
      sharpness: scores.sharpness,
      creativity: scores.creativity,
    };

    await Promise.all([
      kv.incr('stats:sessions:total'),
      kv.incr(`stats:sessions:daily:${dateKey}`),
      kv.expire(`stats:sessions:daily:${dateKey}`, DAY_TTL),
      kv.pfadd('stats:users:all', sessionId),
      kv.pfadd(`stats:users:daily:${dateKey}`, sessionId),
      kv.expire(`stats:users:daily:${dateKey}`, DAY_TTL),
      // Add score to list (capped at 500 entries)
      kv.lpush('stats:scores:recent', JSON.stringify(scoreEntry)),
      kv.ltrim('stats:scores:recent', 0, 499),
    ]);
  } catch (err) {
    // Silently fail
    console.error('[analytics] trackSession error:', err);
  }
}

export async function trackError(sessionId: string): Promise<void> {
  try {
    await Promise.all([
      kv.incr('stats:errors:total'),
      kv.pfadd('stats:users:all', sessionId),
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
    const today = getDateKey();
    const todayDate = new Date();
    const last7Days: Array<{ date: string; photos: number; sessions: number; users: number }> = [];

    // Get total counters
    const totalPhotos = ((await kv.get<number>('stats:photos:total')) ?? 0) as number;
    const totalSessions = ((await kv.get<number>('stats:sessions:total')) ?? 0) as number;
    const totalErrors = ((await kv.get<number>('stats:errors:total')) ?? 0) as number;
    const uniqueUsers = ((await kv.pfcount('stats:users:all')) ?? 0) as number;

    // Get today's stats
    const todayPhotos = ((await kv.get<number>(`stats:photos:daily:${today}`)) ?? 0) as number;
    const todaySessions = ((await kv.get<number>(`stats:sessions:daily:${today}`)) ?? 0) as number;
    const todayUsers = ((await kv.pfcount(`stats:users:daily:${today}`)) ?? 0) as number;

    // Get last 7 days
    for (let i = 6; i >= 0; i--) {
      const date = new Date(todayDate);
      date.setUTCDate(date.getUTCDate() - i);
      const dateKey = getDateKey(date);
      const photos = ((await kv.get<number>(`stats:photos:daily:${dateKey}`)) ?? 0) as number;
      const sessions = ((await kv.get<number>(`stats:sessions:daily:${dateKey}`)) ?? 0) as number;
      const users = ((await kv.pfcount(`stats:users:daily:${dateKey}`)) ?? 0) as number;
      last7Days.push({ date: dateKey, photos, sessions, users });
    }

    // Get recent scores and compute averages
    const recentScoresRaw = (await kv.lrange('stats:scores:recent', 0, 499)) ?? [];
    const recentScores = recentScoresRaw
      .map((s) => {
        try {
          return JSON.parse(s);
        } catch {
          return null;
        }
      })
      .filter(Boolean);

    let avgScore = 0;
    let compositionAvg = 0;
    let exposureAvg = 0;
    let colorAvg = 0;
    let sharpnessAvg = 0;
    let creativityAvg = 0;

    if (recentScores.length > 0) {
      avgScore = recentScores.reduce((sum, s) => sum + s.avgScore, 0) / recentScores.length;
      compositionAvg = recentScores.reduce((sum, s) => sum + s.composition, 0) / recentScores.length;
      exposureAvg = recentScores.reduce((sum, s) => sum + s.exposure, 0) / recentScores.length;
      colorAvg = recentScores.reduce((sum, s) => sum + s.color, 0) / recentScores.length;
      sharpnessAvg = recentScores.reduce((sum, s) => sum + s.sharpness, 0) / recentScores.length;
      creativityAvg = recentScores.reduce((sum, s) => sum + s.creativity, 0) / recentScores.length;
    }

    return {
      totalPhotos,
      totalSessions,
      totalErrors,
      uniqueUsers,
      todayPhotos,
      todaySessions,
      todayUsers,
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
