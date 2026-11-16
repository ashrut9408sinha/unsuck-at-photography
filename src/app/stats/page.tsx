'use client';

import Link from 'next/link';
import { track } from '@/lib/track';
import { BackButton } from '@/components/ui/kit';
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import PatternSummary from '@/components/summary/PatternSummary';
import { getSessionsRaw, compareWithPrevious } from '@/lib/storage';
import { PatternReport, Session } from '@/types';

const subscribe = () => () => {};
// undefined on the server = not read yet; null in the browser = nothing saved
const getServerSnapshot = () => undefined;

// The running profile: every roast, battle and compare, measured against where you started
export default function StatsPage() {
  useEffect(() => { track('stats_view'); }, []);
  const raw = useSyncExternalStore(subscribe, getSessionsRaw, getServerSnapshot);

  const data = useMemo(() => {
    if (!raw) return null;
    let sessions: Session[];
    try { sessions = JSON.parse(raw); } catch { return null; }
    const latest = sessions[0];
    if (!latest) return null;
    const report: PatternReport = {
      scores: latest.scores,
      recurringIssues: latest.issues,
      recurringStrengths: latest.strengths,
      styleTendencies: [],
      top3DrillItems: latest.homework?.length ? latest.homework : ['Roast a few shots or start a battle to get your homework'],
    };
    const first = sessions.length > 1 ? sessions[sessions.length - 1] : null;
    return { report, progress: first ? compareWithPrevious(report, first) : null, rounds: sessions.length };
  }, [raw]);

  if (raw === undefined) return null;

  if (!data) {
    return (
      <div className="min-h-dvh bg-panel flex flex-col items-center justify-center px-5 gap-4 text-center">
        <span className="w-3 h-3 rounded-full bg-ink" aria-hidden="true" />
        <p className="font-body font-black text-lg text-ink uppercase">No stats yet</p>
        <p className="font-body text-sm text-ink/55 max-w-[240px] leading-snug">
          Every battle, compare and roast shapes your stats. Play one round to start.
        </p>
        <Link href="/" className="mt-2 bg-blast text-ink rounded-full px-8 py-3.5 font-body font-black text-base uppercase touch-manipulation active:opacity-80">
          Start →
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col min-h-dvh bg-panel">
      <div className="px-5 pt-4"><BackButton href="/" /></div>
      <div className="flex-1 px-5 pb-6">
        <PatternSummary
          report={data.report}
          progress={data.progress}
          eyebrow={`${data.rounds} round${data.rounds === 1 ? '' : 's'} played`}
        />
      </div>
      <div className="border-t border-ink/10 bg-panel px-5 pt-3 pb-5">
        <Link
          href="/"
          className="block w-full text-center font-body font-black text-base uppercase bg-ink text-panel rounded-full py-4 touch-manipulation active:opacity-80"
        >
          Play a round →
        </Link>
      </div>
    </div>
  );
}
