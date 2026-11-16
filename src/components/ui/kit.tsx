'use client';

import Link from 'next/link';
import { BattleMetric, Session, SkillScores } from '@/types';

// Shared bits of the ticket look: logo, pill buttons, metric names, the stats-delta chip.

export const METRIC_LABELS: Record<BattleMetric, string> = {
  composition: 'Composition',
  vibe: 'Vibe',
  creativity: 'Creativity',
  roast: 'Roast',
  goofy: 'Goofiness',
};

export const METRICS = Object.keys(METRIC_LABELS) as BattleMetric[];

export const SKILL_LABELS: Record<keyof SkillScores, string> = {
  composition: 'Composition',
  exposure: 'Exposure',
  color: 'Color',
  sharpness: 'Sharpness',
  creativity: 'Creativity',
};

export const btnPrimary =
  'w-full h-14 rounded-full bg-blast text-on-blast flex items-center justify-center gap-2 font-body font-black text-base uppercase tracking-wide touch-manipulation active:opacity-80 disabled:opacity-40 focus-visible:outline focus-visible:outline-4 focus-visible:outline-ink/40 focus-visible:outline-offset-2';

export const btnSecondary =
  'w-full h-[52px] rounded-full border border-ink/35 text-ink flex items-center justify-center font-body font-black text-sm uppercase tracking-wide touch-manipulation active:bg-ink/5 disabled:opacity-40';

export const eyebrow = 'font-body font-black text-[10px] tracking-[0.12em] uppercase';

export function Logo({ size = 'lg', href = '/' }: { size?: 'lg' | 'sm'; href?: string | null }) {
  const inner = (
    <>
      <span className={size === 'lg' ? 'w-3 h-3 rounded-full bg-ink shrink-0' : 'w-2.5 h-2.5 rounded-full bg-ink shrink-0'} aria-hidden="true" />
      <span className={`font-display font-bold text-ink leading-none ${size === 'lg' ? 'text-2xl' : 'text-xl'}`}>unsuck</span>
    </>
  );
  if (!href) return <div className="flex items-center gap-2">{inner}</div>;
  return <Link href={href} className="flex items-center gap-2 touch-manipulation">{inner}</Link>;
}

export function BackButton({ onClick, href }: { onClick?: () => void; href?: string }) {
  const icon = (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M15 18l-6-6 6-6" />
    </svg>
  );
  const cls = 'w-11 h-11 -ml-2 flex items-center justify-center text-ink touch-manipulation';
  if (href) return <Link href={href} aria-label="Back" className={cls}>{icon}</Link>;
  return <button type="button" onClick={onClick} aria-label="Back" className={cls}>{icon}</button>;
}

// "▲ Vibe +0.4 · Your stats →" — the single skill this round moved most
export function StatsDeltaChip({ before, after }: { before: Session | null; after: Session }) {
  let text = 'Your stats started';
  let tone = 'text-ink';
  if (before) {
    const keys = Object.keys(SKILL_LABELS) as (keyof SkillScores)[];
    const best = keys
      .map(k => ({ k, d: Math.round((after.scores[k] - (before.scores[k] ?? after.scores[k])) * 10) / 10 }))
      .sort((x, y) => Math.abs(y.d) - Math.abs(x.d))[0];
    if (!best || best.d === 0) {
      text = 'Stats held steady';
      tone = 'text-ink/60';
    } else {
      text = `${best.d > 0 ? '▲' : '▼'} ${SKILL_LABELS[best.k]} ${best.d > 0 ? '+' : ''}${best.d}`;
      tone = best.d > 0 ? 'text-good' : 'text-danger';
    }
  }
  return (
    <Link href="/stats" className="self-start flex items-center gap-2 bg-ink/[0.06] rounded-full px-3.5 py-2 font-body text-[13px] touch-manipulation active:bg-ink/10">
      <span className={`font-black ${tone}`}>{text}</span>
      <span className="text-ink/55">Your stats →</span>
    </Link>
  );
}

// Native select dressed as a pill — "Judged on Vibe ▾"
export function MetricPill({ value, onChange, disabled }: { value: BattleMetric; onChange: (m: BattleMetric) => void; disabled?: boolean }) {
  return (
    <label className="relative h-9 pl-3.5 pr-3 rounded-full border border-ink/25 flex items-center gap-1 font-body text-[13px] text-ink cursor-pointer">
      Judged on <strong className="font-black">{METRIC_LABELS[value]}</strong> <span aria-hidden="true">▾</span>
      <select
        aria-label="Judged on"
        value={value}
        disabled={disabled}
        onChange={e => onChange(e.target.value as BattleMetric)}
        className="absolute inset-0 opacity-0 cursor-pointer"
      >
        {METRICS.map(m => <option key={m} value={m}>{METRIC_LABELS[m]}</option>)}
      </select>
    </label>
  );
}
