'use client';

import Link from 'next/link';
import { Session } from '@/types';
import RadarChart from './RadarChart';

interface RoundStatsProps {
  before: Session | null;
  after: Session;
}

function avg(s: Session['scores']) {
  const v = Object.values(s);
  return v.reduce((a, b) => a + b, 0) / v.length;
}

// Compact "your stats" after a battle or compare: the pentagon, how this round moved it
export default function RoundStats({ before, after }: RoundStatsProps) {
  const now = avg(after.scores);
  const delta = before ? Math.round((now - avg(before.scores)) * 10) / 10 : null;

  return (
    <div className="mx-5 mb-6 bg-ink/5 rounded-[20px] p-4">
      <div className="flex items-baseline justify-between mb-0.5">
        <p className="font-body font-black text-sm uppercase text-ink">Your stats</p>
        <p className="font-body font-black text-sm text-ink tabular-nums">
          {now.toFixed(1)}
          {delta !== null && (
            <span className={`ml-1.5 text-[11px] ${delta > 0 ? 'text-good' : delta < 0 ? 'text-danger' : 'text-ink/40'}`}>
              {delta > 0 ? `▲ ${delta}` : delta < 0 ? `▼ ${Math.abs(delta)}` : '— 0'}
            </span>
          )}
        </p>
      </div>
      <p className="font-body text-xs text-ink/55 leading-snug mb-2">
        {before ? 'Dashed line is where you were before this round.' : 'Your first round. Every battle, compare and roast reshapes this.'}
      </p>
      <RadarChart scores={after.scores} before={before?.scores} />
      <Link
        href="/stats"
        className="block text-center font-body font-black text-xs uppercase tracking-widest text-ink/60 mt-2 py-2 touch-manipulation"
      >
        All your stats →
      </Link>
    </div>
  );
}
