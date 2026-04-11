'use client';

import { PatternReport } from '@/types';
import { ProgressComparison, formatTimestamp } from '@/lib/storage';
import RadarChart from './RadarChart';
import ComicPanel from '@/components/comic/ComicPanel';
import ActionBurst from '@/components/comic/ActionBurst';
import { scoreColor } from '@/lib/utils';

interface PatternSummaryProps {
  report: PatternReport;
  progress: ProgressComparison | null;
}

export default function PatternSummary({ report, progress }: PatternSummaryProps) {
  const avgScore =
    Object.values(report.scores).reduce((a, b) => a + b, 0) /
    Object.values(report.scores).length;

  return (
    <div className="space-y-4 pb-8">
      {/* Header */}
      <ComicPanel variant="dark" className="text-center">
        <p className="font-display text-sm text-blast/80 mb-1">CHAPTER COMPLETE</p>
        <h1 className="font-display text-4xl text-blast leading-tight">
          YOUR PHOTOGRAPHY DNA
        </h1>
        <p className="font-body text-panel/70 text-sm mt-2">
          Here&apos;s what we found after roasting your shots
        </p>
      </ComicPanel>

      {/* Overall score */}
      <ComicPanel variant="yellow" className="text-center">
        <p className="font-display text-sm text-ink mb-1">YOUR OVERALL SCORE</p>
        <div className={`font-display text-7xl leading-none ${scoreColor(avgScore)}`}>
          {avgScore.toFixed(1)}
        </div>
        <p className="font-display text-lg text-ink/70 mt-1">OUT OF 10</p>
      </ComicPanel>

      {/* Radar chart */}
      <ComicPanel>
        <p className="font-display text-lg text-ink mb-3 text-center">THE BREAKDOWN</p>
        <RadarChart scores={report.scores} />
      </ComicPanel>

      {/* Progress comparison */}
      {progress && (
        <ComicPanel variant={progress.improved ? 'green' : 'blue'}>
          <div className="flex items-center gap-2 mb-3">
            <ActionBurst
              word={progress.improved ? 'GLOW UP!' : 'SAME AS BEFORE'}
              size="sm"
              color={progress.improved ? 'green' : 'blue'}
            />
            <span className="font-body text-sm text-white/80">
              vs. {formatTimestamp(progress.previousTimestamp)}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {Object.entries(progress.scoreDeltas).map(([key, delta]) => (
              <div key={key} className="bg-white/20 rounded p-2 text-center">
                <div className="font-display text-xs text-white/70 capitalize">{key}</div>
                <div className={`font-display text-xl ${delta > 0 ? 'text-blast' : delta < 0 ? 'text-danger' : 'text-white'}`}>
                  {delta > 0 ? `+${delta}` : delta === 0 ? '—' : delta}
                </div>
              </div>
            ))}
          </div>

          {progress.resolvedIssues.length > 0 && (
            <div className="mt-3">
              <p className="font-display text-sm text-blast">FIXED SINCE LAST TIME:</p>
              {progress.resolvedIssues.map((issue, i) => (
                <p key={i} className="font-body text-xs text-white/90 mt-1">✓ {issue}</p>
              ))}
            </div>
          )}

          {progress.persistentIssues.length > 0 && (
            <div className="mt-3">
              <p className="font-display text-sm text-white/70">STILL HAPPENING:</p>
              {progress.persistentIssues.map((issue, i) => (
                <p key={i} className="font-body text-xs text-white/80 mt-1">↩ {issue}</p>
              ))}
            </div>
          )}
        </ComicPanel>
      )}

      {/* Recurring issues */}
      {report.recurringIssues.length > 0 && (
        <ComicPanel variant="red">
          <p className="font-display text-xl text-white mb-3">WE KEEP SEEING THIS...</p>
          <div className="space-y-2">
            {report.recurringIssues.map((issue, i) => (
              <div key={i} className="flex gap-3 items-start">
                <span className="font-display text-blast shrink-0">#{i + 1}</span>
                <p className="font-body text-sm text-white leading-snug">{issue}</p>
              </div>
            ))}
          </div>
        </ComicPanel>
      )}

      {/* Strengths */}
      {report.recurringStrengths.length > 0 && (
        <ComicPanel variant="green">
          <p className="font-display text-xl text-white mb-3">YOU&apos;RE ACTUALLY GOOD AT:</p>
          <div className="space-y-2">
            {report.recurringStrengths.map((s, i) => (
              <div key={i} className="flex gap-3 items-start">
                <span className="font-display text-blast shrink-0">★</span>
                <p className="font-body text-sm text-white leading-snug">{s}</p>
              </div>
            ))}
          </div>
        </ComicPanel>
      )}

      {/* Style tendencies */}
      {report.styleTendencies.length > 0 && (
        <ComicPanel>
          <p className="font-display text-lg text-ink mb-3">YOUR STYLE (FOR BETTER OR WORSE)</p>
          <div className="space-y-2">
            {report.styleTendencies.map((t, i) => (
              <p key={i} className="font-body text-sm text-ink/80 flex gap-2">
                <span className="text-mid font-bold shrink-0">~</span>
                {t}
              </p>
            ))}
          </div>
        </ComicPanel>
      )}

      {/* Top 3 drill items */}
      <ComicPanel variant="dark">
        <p className="font-display text-xl text-blast mb-3">YOUR HOMEWORK</p>
        <p className="font-body text-sm text-panel/70 mb-4">
          Do these three things before your next upload:
        </p>
        <div className="space-y-3">
          {report.top3DrillItems.map((item, i) => (
            <div key={i} className="flex gap-3 items-start">
              <div className="bg-blast border-2 border-blast/50 font-display text-ink text-sm w-8 h-8 flex items-center justify-center shrink-0 rounded-sm">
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
