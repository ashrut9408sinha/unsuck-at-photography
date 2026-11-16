'use client';

import Link from 'next/link';
import { useSyncExternalStore } from 'react';
import { getSessionsRaw } from '@/lib/storage';
import { Session } from '@/types';

const subscribe = () => () => {};
const avg = (s: Session['scores']) => { const v = Object.values(s); return v.reduce((a, b) => a + b, 0) / v.length; };

// Home's top-right: your score right now and how far you've come since your first round. Taps through to /stats.
export default function StatsChip() {
  const raw = useSyncExternalStore(subscribe, getSessionsRaw, () => null);
  let now: number | null = null, delta = 0;
  try {
    const sessions: Session[] = raw ? JSON.parse(raw) : [];
    if (sessions.length) {
      now = avg(sessions[0].scores);
      if (sessions.length > 1) delta = Math.round((now - avg(sessions[sessions.length - 1].scores)) * 10) / 10;
    }
  } catch { /* unreadable: show the plain chip */ }

  return (
    <Link href="/stats" aria-label={now === null ? 'Your stats' : `Your score ${now.toFixed(1)}, ${delta >= 0 ? 'up' : 'down'} ${Math.abs(delta)} since you started`}
      className="h-10 pl-1.5 pr-3.5 rounded-full bg-ink text-panel flex items-center gap-2 touch-manipulation">
      <span className="h-7 min-w-7 px-1.5 rounded-full bg-blast text-ink flex items-center justify-center font-body font-black text-[13px] tabular-nums">
        {now === null ? '–' : now.toFixed(1)}
      </span>
      <span className="font-body font-black text-[11px] tracking-[0.08em] uppercase">
        {now === null ? 'Your stats' : delta > 0 ? <span className="text-[#8BD48E]">▲ {delta}</span> : delta < 0 ? <span className="text-[#F2A08A]">▼ {Math.abs(delta)}</span> : 'You'}
      </span>
      <span aria-hidden="true" className="text-panel/60">›</span>
    </Link>
  );
}
