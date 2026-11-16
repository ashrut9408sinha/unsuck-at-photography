import { notFound } from 'next/navigation';
import { getStats } from '@/lib/analytics';

export const dynamic = 'force-dynamic';

export default async function AdminPage() {
  if (process.env.VERCEL_ENV === 'production') notFound(); // replaced by Studio's Go live
  const stats = await getStats();

  return (
    <div className="min-h-dvh bg-halftone px-4 py-4">
      <div className="max-w-2xl mx-auto space-y-6">
        {/* Header */}
        <div className="border-3 border-ink bg-blast px-4 py-3">
          <h1 className="font-display text-3xl text-ink">STATS</h1>
          <p className="font-body text-sm text-ink/70">App analytics dashboard</p>
        </div>

        {/* Total Counters */}
        <div className="grid grid-cols-2 gap-3">
          <div className="border-3 border-ink bg-panel px-4 py-3">
            <div className="font-display text-xs text-ink/40 tracking-wider">PHOTOS ANALYZED</div>
            <div className="font-display text-3xl text-ink mt-1">{stats.totalPhotos}</div>
          </div>
          <div className="border-3 border-ink bg-panel px-4 py-3">
            <div className="font-display text-xs text-ink/40 tracking-wider">SESSIONS</div>
            <div className="font-display text-3xl text-ink mt-1">{stats.totalSessions}</div>
          </div>
          <div className="border-3 border-ink bg-panel px-4 py-3">
            <div className="font-display text-xs text-ink/40 tracking-wider">UNIQUE USERS</div>
            <div className="font-display text-3xl text-ink mt-1">{stats.uniqueUsers}</div>
          </div>
          <div className="border-3 border-ink bg-danger/20 px-4 py-3 border-danger">
            <div className="font-display text-xs text-danger tracking-wider">ERRORS</div>
            <div className="font-display text-3xl text-danger mt-1">{stats.totalErrors}</div>
          </div>
        </div>

        {/* Today */}
        <div className="border-3 border-ink bg-panel px-4 py-3">
          <h2 className="font-display text-lg text-ink">TODAY</h2>
          <div className="grid grid-cols-3 gap-3 mt-3">
            <div className="text-center">
              <div className="font-body text-xs text-ink/50">Photos</div>
              <div className="font-display text-2xl text-ink mt-1">{stats.todayPhotos}</div>
            </div>
            <div className="text-center">
              <div className="font-body text-xs text-ink/50">Sessions</div>
              <div className="font-display text-2xl text-ink mt-1">{stats.todaySessions}</div>
            </div>
            <div className="text-center">
              <div className="font-body text-xs text-ink/50">Users</div>
              <div className="font-display text-2xl text-ink mt-1">{stats.todayUsers}</div>
            </div>
          </div>
        </div>

        {/* Last 7 Days */}
        <div className="border-3 border-ink bg-panel px-4 py-3">
          <h2 className="font-display text-lg text-ink">LAST 7 DAYS</h2>
          <div className="space-y-2 mt-3">
            {stats.last7Days.map((day) => (
              <div key={day.date} className="flex justify-between items-center py-1 border-b border-ink/10">
                <span className="font-body text-sm text-ink/70">{formatDate(day.date)}</span>
                <div className="flex gap-4 text-sm font-body">
                  <span className="text-ink/50">
                    📸 <span className="text-ink font-semibold">{day.photos}</span>
                  </span>
                  <span className="text-ink/50">
                    📋 <span className="text-ink font-semibold">{day.sessions}</span>
                  </span>
                  <span className="text-ink/50">
                    👤 <span className="text-ink font-semibold">{day.users}</span>
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Score Distribution */}
        <div className="border-3 border-ink bg-panel px-4 py-3">
          <h2 className="font-display text-lg text-ink">AVERAGE SCORES</h2>
          <div className="space-y-3 mt-3">
            <ScoreRow
              label="Overall"
              score={stats.avgScore}
              color="bg-blast"
            />
            <ScoreRow
              label="Composition"
              score={stats.scoreDistribution.composition}
              color="bg-blue"
            />
            <ScoreRow
              label="Exposure"
              score={stats.scoreDistribution.exposure}
              color="bg-mid"
            />
            <ScoreRow
              label="Color"
              score={stats.scoreDistribution.color}
              color="bg-good"
            />
            <ScoreRow
              label="Sharpness"
              score={stats.scoreDistribution.sharpness}
              color="bg-ink"
            />
            <ScoreRow
              label="Creativity"
              score={stats.scoreDistribution.creativity}
              color="bg-danger"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="text-center py-4 border-t-3 border-ink">
          <p className="font-body text-xs text-ink/50">
            Data is auto-tracked. KV must be configured in Vercel dashboard.
          </p>
        </div>
      </div>
    </div>
  );
}

function ScoreRow({
  label,
  score,
  color,
}: {
  label: string;
  score: number;
  color: string;
}) {
  const pct = Math.min(100, (score / 10) * 100);
  return (
    <div>
      <div className="flex justify-between items-center mb-1">
        <span className="font-body text-sm text-ink/70">{label}</span>
        <span className="font-display text-sm text-ink font-bold">{score.toFixed(1)}</span>
      </div>
      <div className="h-4 border-2 border-ink bg-white">
        <div className={`${color} h-full`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function formatDate(dateStr: string): string {
  // dateStr format: YYYYMMDD
  const y = dateStr.slice(0, 4);
  const m = dateStr.slice(4, 6);
  const d = dateStr.slice(6, 8);
  const date = new Date(`${y}-${m}-${d}T00:00:00Z`);
  return date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}
