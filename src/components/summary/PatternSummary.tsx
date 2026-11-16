'use client';

import { PatternReport } from '@/types';
import { ProgressComparison, formatTimestamp } from '@/lib/storage';
import RadarChart from './RadarChart';

interface PatternSummaryProps {
  report: PatternReport;
  progress: ProgressComparison | null;
  eyebrow?: string;
}

const SCORE_LABELS: Record<string, string> = {
  composition: 'Composition',
  exposure: 'Exposure',
  color: 'Color',
  sharpness: 'Sharpness',
  creativity: 'Creativity',
};

function RingDial({ score }: { score: number }) {
  const R = 45;
  const circumference = 2 * Math.PI * R;
  const pct = Math.min(score / 10, 1);
  const dashArray = `${circumference * pct} ${circumference}`;

  return (
    <div className="relative w-[118px] h-[118px] shrink-0">
      {/* Dark circle background */}
      <div className="absolute inset-0 rounded-full bg-ink" />
      <svg
        viewBox="0 0 118 118"
        className="absolute inset-0 w-[118px] h-[118px]"
        aria-label={`Score ${score.toFixed(1)} out of 10`}
      >
        <g transform="rotate(-90 59 59)" fill="none">
          {/* Track */}
          <circle cx="59" cy="59" r={R} stroke="#E9E3D5" strokeOpacity="0.18" strokeWidth="11" />
          {/* Progress */}
          <circle
            cx="59" cy="59" r={R}
            stroke="#E14A1E"
            strokeWidth="11"
            strokeLinecap="round"
            strokeDasharray={dashArray}
          />
        </g>
      </svg>
      {/* Center labels */}
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-body font-black text-[9px] tracking-widest text-panel/55 uppercase">SCORE</span>
        <span className="font-body font-black text-sm text-panel leading-none mt-0.5">/ 10</span>
      </div>
    </div>
  );
}

function TrendBar({ label, current, previous }: { label: string; current: number; previous: number | null }) {
  const delta = previous !== null ? current - previous : null;
  const improved = delta !== null && delta > 0;
  const declined = delta !== null && delta < 0;
  const currentPct = (current / 10) * 100;
  const previousPct = previous !== null ? (previous / 10) * 100 : null;

  return (
    <div className="space-y-1.5">
      <div className="flex justify-between items-baseline">
        <span className="font-body text-xs text-ink/60">{label}</span>
        <span className="font-body text-sm flex items-center gap-1.5">
          {previous !== null && (
            <span className="text-ink/25 text-xs">{previous.toFixed(1)} →</span>
          )}
          <span className="font-black text-ink">{current.toFixed(1)}</span>
          {delta !== null && delta !== 0 && (
            <span className={`text-xs ${improved ? 'text-good' : 'text-danger'}`}>
              {improved ? `▲+${delta.toFixed(1)}` : `▼${delta.toFixed(1)}`}
            </span>
          )}
        </span>
      </div>
      <div className="relative h-2 bg-ink/8 rounded-full overflow-hidden">
        {previousPct !== null && (
          <div
            className="absolute top-0 left-0 h-full bg-ink/15 rounded-full"
            style={{ width: `${previousPct}%` }}
          />
        )}
        <div
          className={`absolute top-0 left-0 h-full rounded-full transition-all ${
            declined ? 'bg-danger/70' : improved ? 'bg-good/70' : 'bg-blast/60'
          }`}
          style={{ width: `${currentPct}%` }}
        />
        {previousPct !== null && (
          <div
            className="absolute top-0 h-full w-px bg-ink/30"
            style={{ left: `${previousPct}%` }}
          />
        )}
      </div>
    </div>
  );
}

export default function PatternSummary({ report, progress, eyebrow = 'Session complete' }: PatternSummaryProps) {
  const avgScore =
    Object.values(report.scores).reduce((a, b) => a + b, 0) /
    Object.values(report.scores).length;

  const keys = Object.keys(report.scores) as (keyof typeof report.scores)[];

  return (
    <div className="space-y-0 -mx-5">
      {/* Full orange background section */}
      <div className="bg-blast px-5 pt-6 pb-6">
        {/* Logo row */}
        <div className="flex items-center gap-2 mb-1.5">
          <span className="w-[11px] h-[11px] rounded-full bg-ink shrink-0" aria-hidden="true" />
          <span className="font-display font-bold text-xl text-ink leading-none">unsuck</span>
        </div>

        <p className="font-body font-black text-[11px] tracking-widest text-ink/55 uppercase mb-1.5">
          {eyebrow}
        </p>
        <h1
          className="font-body font-black text-ink uppercase leading-none mb-5"
          style={{ fontSize: 38, lineHeight: 0.9 }}
        >
          Your stats
        </h1>

        {/* Score + ring dial row */}
        <div className="flex items-center justify-between gap-4">
          <div>
            <div
              className="font-body font-black text-ink leading-none tabular-nums"
              style={{ fontSize: 80, letterSpacing: '-0.04em', lineHeight: 0.78 }}
            >
              {avgScore.toFixed(1)}
            </div>
            {progress && (
              <div className="mt-2.5 inline-block bg-ink text-panel rounded-full px-3 py-1.5">
                <p className="font-body font-black text-[11px] tracking-wider leading-none">
                  {progress.trend === 'up'
                    ? `▲ IMPROVING · WAS ${(avgScore - (Object.values(progress.scoreDeltas).reduce((a,b) => a+b,0)/Object.values(progress.scoreDeltas).length)).toFixed(1)}`
                    : progress.trend === 'down'
                      ? '▼ DROPPED'
                      : '— STEADY'}
                </p>
              </div>
            )}
            {progress?.previousTimestamp && (
              <p className="font-body text-[11px] text-ink/50 mt-1.5">
                vs {formatTimestamp(progress.previousTimestamp)}
              </p>
            )}
          </div>
          <RingDial score={avgScore} />
        </div>

        {/* Pentagon in bone card */}
        <div className="bg-panel rounded-[20px] p-4 mt-4">
          <p className="font-body font-black text-sm uppercase text-ink mb-0.5">The shape of you</p>
          <p className="font-body text-xs text-ink/55 leading-snug mb-2">
            Five skills, one silhouette. The bigger the shape, the stronger you are.
          </p>
          <RadarChart
            scores={report.scores}
            before={progress ? Object.fromEntries(
              keys.map(k => [k, report.scores[k] - (progress.scoreDeltas[k] ?? 0)])
            ) as typeof report.scores : undefined}
          />
        </div>

        {/* Keeps happening / Doing well — on orange bg */}
        {(report.recurringIssues.length > 0 || report.recurringStrengths.length > 0) && (
          <div className="mt-5" style={{ borderTop: '2px dotted rgba(22,19,15,0.35)' }}>
            {report.recurringIssues.length > 0 && (
              <div className="pt-4 mb-4">
                <p className="font-body font-black text-sm uppercase text-ink mb-2">Keeps happening</p>
                {report.recurringIssues.map((issue, i) => (
                  <div key={i} className="flex gap-2.5 mb-1.5">
                    <span className="w-2 h-2 rounded-full bg-ink mt-1.5 shrink-0" aria-hidden="true" />
                    <span className="font-body text-sm text-ink leading-snug">{issue}</span>
                  </div>
                ))}
              </div>
            )}
            {report.recurringStrengths.length > 0 && (
              <div className="mb-2">
                <p className="font-body font-black text-sm uppercase text-ink mb-2">Doing well</p>
                {report.recurringStrengths.map((s, i) => (
                  <div key={i} className="flex gap-2.5 mb-1.5">
                    <span className="w-2 h-2 rounded-full bg-panel border border-ink mt-1.5 shrink-0" aria-hidden="true" />
                    <span className="font-body text-sm text-ink leading-snug">{s}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Homework — dark rounded card */}
        <div className="bg-ink rounded-[18px] p-5 mt-4">
          <p className="font-body font-black text-base uppercase text-blast mb-3.5">Your homework</p>
          {report.top3DrillItems.map((item, i) => (
            <div
              key={i}
              className={`flex gap-3 items-baseline py-3 ${i < report.top3DrillItems.length - 1 ? '' : ''}`}
              style={i < report.top3DrillItems.length - 1 ? { borderBottom: '2px dotted rgba(233,227,213,0.25)' } : {}}
            >
              <span className="font-body font-black text-blast leading-none shrink-0" style={{ fontSize: 22 }}>
                {String(i + 1).padStart(2, '0')}
              </span>
              <p className="font-body text-sm text-panel leading-snug">{item}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Score breakdown — on bone */}
      <div className="bg-panel px-5 pt-5 pb-5 space-y-3">
        <p className="font-body font-black text-xs uppercase tracking-widest text-ink/40 mb-3">
          Score breakdown
        </p>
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

        {/* Progress: resolved / persistent */}
        {progress && (progress.resolvedIssues.length > 0 || progress.persistentIssues.length > 0) && (
          <div className="space-y-3 pt-3" style={{ borderTop: '2px dotted rgba(22,19,15,0.25)' }}>
            {progress.resolvedIssues.length > 0 && (
              <div>
                <p className="font-body font-black text-xs text-good uppercase tracking-widest mb-2">Fixed since last time</p>
                {progress.resolvedIssues.map((issue, i) => (
                  <p key={i} className="font-body text-sm text-ink/60 flex gap-2 mt-1">
                    <span className="text-good shrink-0">✓</span> {issue}
                  </p>
                ))}
              </div>
            )}
            {progress.persistentIssues.length > 0 && (
              <div>
                <p className="font-body font-black text-xs text-ink/40 uppercase tracking-widest mb-2">Still happening</p>
                {progress.persistentIssues.map((issue, i) => (
                  <p key={i} className="font-body text-sm text-ink/55 flex gap-2 mt-1">
                    <span className="text-blast shrink-0">↩</span> {issue}
                  </p>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
