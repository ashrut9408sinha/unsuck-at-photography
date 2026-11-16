'use client';

import { useState } from 'react';
import { BattleVerdict, BattleMetric, MatchMode } from '@/types';
import { RoundResult } from '@/lib/storage';
import { METRIC_LABELS, SKILL_LABELS, StatsDeltaChip, btnPrimary, btnSecondary, eyebrow, Logo, BackButton } from '@/components/ui/kit';

interface Action {
  label: string;
  onClick: () => void;
  busy?: boolean;
}

interface VersusCardProps {
  photoAUrl: string;
  photoBUrl: string;
  verdict: BattleVerdict;
  metric: BattleMetric;
  mode?: MatchMode;
  // Names under each photo: "You" / "Riya", or "Shot 1" / "Shot 2"
  labelA: string;
  labelB: string;
  // Which side is the viewer's (highlighted label); null for a spectator
  mine: 'A' | 'B' | null;
  // The big line: "You win", "Riya wins", "Shot 1"
  headline: string;
  kicker?: string;
  fix?: { label: string; text: string };
  round?: RoundResult | null;
  primary: Action;
  secondary?: Action;
  onBack?: () => void;
  // Shown above the buttons (e.g. "Your roast" in a battle)
  extra?: React.ReactNode;
}

const DIMS = Object.keys(SKILL_LABELS) as (keyof typeof SKILL_LABELS)[];

// One punchline per screen: winner, one reason, the stats chip. The breakdown waits behind a tap.
export default function VersusCard({
  photoAUrl, photoBUrl, verdict, metric, mode = 'battle', labelA, labelB, mine, headline, kicker, fix, round, primary, secondary, onBack, extra,
}: VersusCardProps) {
  const [open, setOpen] = useState(false);
  const isCompare = mode === 'compare';

  const sides = [
    { slot: 'A' as const, url: photoAUrl, label: labelA, roast: verdict.roastA },
    { slot: 'B' as const, url: photoBUrl, label: labelB, roast: verdict.roastB },
  ];

  return (
    <div className="min-h-dvh flex flex-col gap-3.5 px-5 py-5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1">{onBack && <BackButton onClick={onBack} />}<Logo size="sm" /></div>
        <span className={`${eyebrow} text-ink/45`}>{METRIC_LABELS[metric]} {isCompare ? 'compare' : 'battle'}</span>
      </div>

      <div className="grid grid-cols-2 gap-3">
        {sides.map(({ slot, url, label, roast }) => {
          const won = verdict.winner === slot;
          return (
            <div key={slot} className="min-w-0">
              <div className={`relative aspect-[3/4] overflow-hidden bg-ink/10 ${isCompare && !won ? 'opacity-80' : ''}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={url} alt={label} className="w-full h-full object-cover" crossOrigin="anonymous" />
                {won && (
                  <span className="absolute top-2 right-2 w-7 h-7 rounded-full bg-blast text-on-blast border-2 border-ink flex items-center justify-center font-body font-black text-[11px]" aria-label="Winner">★</span>
                )}
              </div>
              <p className={`${eyebrow} mt-1.5 ${won || mine === slot ? 'text-blast' : 'text-ink/45'} truncate`}>{label}</p>
              {!isCompare && roast && (
                <p className="font-body text-[11px] italic leading-snug text-ink/55 mt-0.5">{roast}</p>
              )}
            </div>
          );
        })}
      </div>

      <div className="py-2.5 text-center border-y-2 border-dotted border-ink/35">
        {kicker && <p className={`${eyebrow} text-blast mb-0.5`}>{kicker}</p>}
        <p className="font-body font-black text-[26px] uppercase tracking-tight leading-tight">{headline}</p>
      </div>

      <p className="font-display text-[17px] leading-snug" style={{ fontWeight: 500 }}>{verdict.verdict}</p>

      {fix?.text && (
        <div className="border-l-[3px] border-blast pl-3 py-0.5">
          <p className={`${eyebrow} text-[9px] text-blast mb-1`}>{fix.label}</p>
          <p className="font-display italic text-sm leading-snug text-ink/65" style={{ fontWeight: 500 }}>{fix.text}</p>
        </div>
      )}

      {round && <StatsDeltaChip before={round.before} after={round.after} />}

      {!isCompare && (
        <>
          {open && (
            <div className="flex flex-col gap-1.5" id="breakdown">
              {DIMS.map(dim => {
                const [a, b] = verdict.microScores[dim] ?? [5, 5];
                return (
                  <div key={dim} className="grid grid-cols-[28px_minmax(0,1fr)_28px] items-center font-body text-[13px]">
                    <span className={`font-black tabular-nums ${a >= b ? 'text-ink' : 'text-ink/35'}`}>{Math.round(a)}</span>
                    <span className="text-center text-[10px] tracking-widest uppercase text-ink/45">{SKILL_LABELS[dim]}</span>
                    <span className={`font-black tabular-nums text-right ${b > a ? 'text-ink' : 'text-ink/35'}`}>{Math.round(b)}</span>
                  </div>
                );
              })}
            </div>
          )}
          <button
            type="button"
            onClick={() => setOpen(o => !o)}
            aria-expanded={open}
            aria-controls="breakdown"
            className="self-center min-h-11 font-body text-[13px] text-ink/60 touch-manipulation"
          >
            {open ? 'Hide the breakdown' : 'See the breakdown'}
          </button>
        </>
      )}

      {extra}

      <div className="flex-1" />

      <button type="button" onClick={primary.onClick} disabled={primary.busy} className={btnPrimary}>{primary.label}</button>
      {secondary && (
        <button type="button" onClick={secondary.onClick} disabled={secondary.busy} className={btnSecondary}>{secondary.label}</button>
      )}
    </div>
  );
}
