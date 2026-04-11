'use client';

import { PatternReport } from '@/types';
import { ProgressComparison, formatTimestamp } from '@/lib/storage';
import RadarChart from './RadarChart';
import ComicPanel from '@/components/comic/ComicPanel';
import { scoreColor } from '@/lib/utils';

interface PatternSummaryProps {
  report: PatternReport;
  progress: ProgressComparison | null;
}

const SCORE_LABELS: Record<string, string> = {
  composition: 'Composition',
  exposure: 'Exposure',
  color: 'Color',
  sharpness: 'Sharpness',
  creativity: 'Creativity',
};

function TrendBar({ label, current, previous }: { label: string; current: number; previous: number | null }) {
  const delta = previous !== null ? current - previous : null;
  const improved = delta !== null && delta > 0;
  const declined = delta !== null && delta < 0;

  const currentPct = (current / 10) * 100;
  const previousPct = previous !== null ? (previous / 10) * 100 : null;

  return (
    <div className="space-y-1">
      <div className="flex justify-between items-baseline">
        <span className="font-body text-xs text-ink/60">{label}</span>
        <span className="font-display text-sm flex items-center gap-1">
          {previous !== null && (
            <span className="text-ink/30 text-xs">{previous.toFixed(1)} →</span>
          )}
          <span className={scoreColor(current)}>{current.toFixed(1)}</span>
          {delta !== null && delta !== 0 && (
            <span className={`text-xs ${improved ? 'text-good' : 'text-danger'}`}>
              {improved ? `▲+${delta.toFixed(1)}` : `▼${delta.toFixed(1)}`}
            </span>
          )}
        </span>
      </div>
      <div className="relative h-2.5 bg-ink/10 border border-ink/20 rounded-full overflow-hidden">
        {previousPct !== null && (
          <div
            className="absolute top-0 left-0 h-full bg-ink/20 rounded-full"
            style={{ width: `${previousPct}%` }}
          />
        )}
        <div
          className={`absolute top-0 left-0 h-full rounded-full transition-all ${
            declined ? 'bg-danger/80' : improved ? 'bg-good/80' : 'bg-blast/70'
          }`}
          style={{ width: `${currentPct}%` }}
        />
        {previousPct !== null && (
          <div
            className="absolute top-0 h-full w-0.5 bg-ink/40"
            style={{ left: `${previousPct}%` }}
          />
        )}
      </div>
    </div>
  );
}

export default function PatternSummary({ report, progress }: PatternSummaryProps) {
  const avgScore =
    Object.values(report.scores).reduce((a, b) => a + b, 0) /
    Object.values(report.scores).length;

  const keys = Object.keys(report.scores) as (keyof typeof report.scores)[];

  return (
    <div className="space-y-4 pb-8">
      {/* Header */}
      <ComicPanel variant="dark" className="text-center">
        <p className="font-display text-sm text-blast/70 mb-1">SESSION COMPLETE</p>
        <h1 className="font-display text-4xl text-blast leading-tight">YOUR PHOTOGRAPHER STATS</h1>
        <p className="font-body text-panel/60 text-sm mt-2">
          Here&apos;s what we found after roasting your shots
        </p>
      </ComicPanel>

      {/* Overall score + trend bars */}
      <ComicPanel>
        <div className="flex items-center justify-between mb-4">
          <div>
            <p className="font-display text-xs text-ink/40 mb-0.5">OVERALL SCORE</p>
            <div className={`font-display text-6xl leading-none ${scoreColor(avgScore)}`}>
              {avgScore.toFixed(1)}
            </div>
          </div>
          {progress && (
            <div
              className={`text-right border-l border-ink/20 pl-4 ${
                progress.trend === 'up' ? 'text-good' : progress.trend === 'down' ? 'text-danger' : 'text-ink/60'
              }`}
            >
              <p className="font-display text-base">
                {progress.trend === 'up' ? '▲ IMPROVING' : progress.trend === 'down' ? '▼ DROPPED' : '— HOLDING STEADY'}
              </p>
              <p className="font-body text-xs text-ink/40 mt-0.5">
                vs {formatTimestamp(progress.previousTimestamp)}
              </p>
            </div>
          )}
        </div>

        {/* Trend bars */}
        <div className="space-y-3 border-t border-ink/20 pt-4">
          {keys.map((key) => {
            const previousScore = progress
              ? report.scores[key] - (progress.scoreDeltas[key] ?? 0)
              : null;
            return (
              <TrendBar
                key={key}
                label={SCORE_LABELS[key] ?? key}
                current={report.scores[key]}
                previous={previousScore}
              />
            );
          })}
        </div>
      </ComicPanel>

      {/* Radar chart */}
      <ComicPanel>
        <p className="font-display text-lg text-ink mb-2 text-center">THE BREAKDOWN</p>
        <RadarChart scores={report.scores} />
      </ComicPanel>

      {/* Progress resolved/persistent */}
      {progress && (progress.resolvedIssues.length > 0 || progress.persistentIssues.length > 0) && (
        <ComicPanel variant={progress.improved ? 'green' : 'blue'}>
          {progress.resolvedIssues.length > 0 && (
            <div className="mb-3">
              <p className="font-display text-sm text-white/80 mb-1">FIXED SINCE LAST TIME ✓</p>
              {progress.resolvedIssues.map((issue, i) => (
                <p key={i} className="font-body text-xs text-white/90 mt-1">✓ {issue}</p>
              ))}
            </div>
          )}
          {progress.persistentIssues.length > 0 && (
            <div>
              <p className="font-display text-sm text-white/70 mb-1">STILL HAPPENING ↩</p>
              {progress.persistentIssues.map((issue, i) => (
                <p key={i} className="font-body text-xs text-white/80 mt-1">↩ {issue}</p>
              ))}
            </div>
          )}
        </ComicPanel>
      )}

      {/* Issues + Strengths */}
      {(report.recurringIssues.length > 0 || report.recurringStrengths.length > 0) && (
        <ComicPanel>
          {report.recurringIssues.length > 0 && (
            <div className="mb-4">
              <p className="font-display text-lg text-danger mb-2">KEEPS HAPPENING</p>
              {report.recurringIssues.map((issue, i) => (
                <div key={i} className="flex gap-2 items-start mb-1">
                  <span className="font-display text-danger shrink-0">#{i + 1}</span>
                  <p className="font-body text-sm text-ink leading-snug">{issue}</p>
                </div>
              ))}
            </div>
          )}
          {report.recurringStrengths.length > 0 && (
            <div>
              <p className="font-display text-lg text-good mb-2">DOING WELL</p>
              {report.recurringStrengths.map((s, i) => (
                <div key={i} className="flex gap-2 items-start mb-1">
                  <span className="font-display text-good shrink-0">★</span>
                  <p className="font-body text-sm text-ink leading-snug">{s}</p>
                </div>
              ))}
            </div>
          )}
        </ComicPanel>
      )}

      {/* Homework */}
      <ComicPanel variant="dark">
        <p className="font-display text-xl text-blast mb-3">YOUR HOMEWORK</p>
        <p className="font-body text-sm text-panel/60 mb-3">Do these before your next upload:</p>
        <div className="space-y-3">
          {report.top3DrillItems.map((item, i) => (
            <div key={i} className="flex gap-3 items-start">
              <div className="bg-blast border-2 border-ink font-display text-ink text-sm w-8 h-8 flex items-center justify-center shrink-0 rounded-sm">
                {i + 1}
              </div>
              <p className="font-body text-sm text-panel leading-snug pt-1">{item}</p>
            </div>
          ))}
        </div>
      </ComicPanel>
    </div>
  );
}
